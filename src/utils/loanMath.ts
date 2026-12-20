import { EmiPayment, EmiStatus, Loan, LoanComputed } from '../types/finance';

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function getDueDateForMonth(monthKey: string, dueDay: number): string {
  return getDefaultPaymentDateForMonth(monthKey, dueDay);
}

/**
 * Standard reducing-balance EMI formula:
 * E = P * r * (1 + r)^n / ((1 + r)^n - 1)
 * Supports 0% interest rate cleanly (E = P / n).
 */
export function calculateMonthlyEmi(
  principal: number,
  annualInterestRate: number,
  tenureMonths: number
): number {
  if (principal <= 0 || tenureMonths <= 0) return 0;
  if (annualInterestRate <= 0) {
    return round2(principal / tenureMonths);
  }
  const r = annualInterestRate / 100 / 12;
  const factor = Math.pow(1 + r, tenureMonths);
  const emi = (principal * r * factor) / (factor - 1);
  return round2(emi);
}

/**
 * Solve the exact reducing-balance annual interest rate (%) given:
 * - principal (original loan amount)
 * - monthlyEmi (per month EMI)
 * - tenureMonths (number of months)
 * Uses bisection for guaranteed convergence and high precision.
 * Returns 0 if total repayment <= principal.
 */
export function calculateAnnualInterestRate(
  principal: number,
  monthlyEmi: number,
  tenureMonths: number
): number {
  if (principal <= 0 || monthlyEmi <= 0 || tenureMonths <= 0) return 0;

  const totalPayment = monthlyEmi * tenureMonths;
  if (totalPayment <= principal + 0.01) return 0;

  const emiAtMonthlyRate = (r: number): number => {
    if (r <= 0) return principal / tenureMonths;
    const factor = Math.pow(1 + r, tenureMonths);
    if (!Number.isFinite(factor)) return monthlyEmi + 1;
    return (principal * r * factor) / (factor - 1);
  };

  let low = 0;
  let high = 0.01; // 12% annual
  while (emiAtMonthlyRate(high) < monthlyEmi && high < 10) {
    high *= 2;
  }

  if (emiAtMonthlyRate(high) < monthlyEmi) {
    return round2(high * 12 * 100);
  }

  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2;
    const guess = emiAtMonthlyRate(mid);
    if (Math.abs(guess - monthlyEmi) < 1e-9) {
      return round2(mid * 12 * 100);
    }
    if (guess < monthlyEmi) {
      low = mid;
    } else {
      high = mid;
    }
  }

  return round2(((low + high) / 2) * 12 * 100);
}

/**
 * Calculate the exact reducing-balance interest and principal components for the next EMI.
 */
export function calculateEmiSplit(
  outstandingPrincipal: number,
  annualInterestRate: number,
  emiAmount: number
): {
  interestComponent: number;
  principalComponent: number;
  totalAmount: number;
} {
  const safeOutstanding = Math.max(0, round2(outstandingPrincipal));
  if (safeOutstanding === 0) {
    return { interestComponent: 0, principalComponent: 0, totalAmount: 0 };
  }

  const monthlyRate = Math.max(0, annualInterestRate) / 100 / 12;
  const interestComponent = round2(safeOutstanding * monthlyRate);

  // If this is the final payment where remaining principal + interest <= standard EMI
  const payoffTotal = round2(safeOutstanding + interestComponent);
  if (emiAmount >= payoffTotal) {
    return {
      interestComponent,
      principalComponent: safeOutstanding,
      totalAmount: payoffTotal,
    };
  }

  // Standard EMI where emiAmount > interestComponent
  const principalComponent = round2(Math.max(0, emiAmount - interestComponent));
  const clampedPrincipal = Math.min(safeOutstanding, principalComponent);
  const totalAmount = round2(clampedPrincipal + interestComponent);

  return {
    interestComponent,
    principalComponent: clampedPrincipal,
    totalAmount,
  };
}

export const calculateNextEmiSplit = calculateEmiSplit;

export function getDefaultPaymentDateForMonth(monthKey: string, dueDay = 5): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) {
    return getTodayDateString();
  }
  const daysInMonth = new Date(y, m, 0).getDate();
  const clampedDay = Math.max(1, Math.min(daysInMonth, dueDay || 5));
  return `${y}-${String(m).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Estimate initial principal paid & total paid if user enters an existing loan
 * that already had `initialEmisPaid` paid before tracking started.
 */
export function simulatePriorPayments(
  originalAmount: number,
  annualInterestRate: number,
  monthlyEmi: number,
  priorEmisPaid: number
): {
  initialPrincipalPaid: number;
  initialTotalPaid: number;
  remainingPrincipal: number;
} {
  let balance = Math.max(0, originalAmount);
  let totalPrincipal = 0;
  let totalCash = 0;

  for (let i = 0; i < priorEmisPaid && balance > 0.005; i++) {
    const split = calculateEmiSplit(balance, annualInterestRate, monthlyEmi);
    balance = round2(Math.max(0, balance - split.principalComponent));
    totalPrincipal = round2(totalPrincipal + split.principalComponent);
    totalCash = round2(totalCash + split.totalAmount);
  }

  return {
    initialPrincipalPaid: totalPrincipal,
    initialTotalPaid: totalCash,
    remainingPrincipal: balance,
  };
}

/**
 * Deterministically compute live loan metrics from the loan definition + recorded EMI payments.
 * Editing or deleting any EMI payment automatically recalculates the exact state with zero drift.
 */
export function computeLoanState(
  loan: Loan,
  allPayments: EmiPayment[],
  selectedMonth?: string,
  todayStr: string = getTodayDateString()
): LoanComputed {
  const loanPayments = allPayments.filter((p) => p.loanId === loan.id);

  const recordedPrincipal = loanPayments.reduce((sum, p) => sum + p.principalComponent, 0);
  const recordedInterest = loanPayments.reduce((sum, p) => sum + p.interestComponent, 0);
  const recordedTotal = loanPayments.reduce((sum, p) => sum + p.totalAmount, 0);

  const initialPrincipal = Math.max(0, loan.initialPrincipalPaid || 0);
  const initialTotal = Math.max(initialPrincipal, loan.initialTotalPaid || 0);
  const initialInterest = Math.max(0, round2(initialTotal - initialPrincipal));

  const totalPrincipalPaid = round2(Math.min(loan.originalAmount, initialPrincipal + recordedPrincipal));
  const totalInterestPaid = round2(initialInterest + recordedInterest);
  const totalPaid = round2(initialTotal + recordedTotal);
  const outstandingBalance = round2(Math.max(0, loan.originalAmount - totalPrincipalPaid));

  const regularEmisCount = loanPayments.filter((p) => (p.paymentType || 'emi') === 'emi').length;
  const emisPaid = (loan.initialEmisPaid || 0) + regularEmisCount;
  const emisRemaining = outstandingBalance <= 0.01 ? 0 : Math.max(0, loan.totalTenure - emisPaid);

  const progressPercent =
    loan.originalAmount > 0
      ? Math.min(100, Math.max(0, round2((totalPrincipalPaid / loan.originalAmount) * 100)))
      : 100;

  const status: 'Active' | 'Closed' = outstandingBalance <= 0.01 ? 'Closed' : 'Active';

  const activeMonth = selectedMonth || todayStr.slice(0, 7);
  const selectedMonthDueDate = getDueDateForMonth(activeMonth, loan.emiDueDay);

  let selectedMonthEmiStatus: EmiStatus | 'Closed' = 'Closed';
  if (status === 'Active') {
    const paidForMonth = isLoanEmiPaidForMonth(loan.id, activeMonth, allPayments);
    if (paidForMonth) {
      selectedMonthEmiStatus = 'Paid';
    } else if (selectedMonthDueDate === todayStr) {
      selectedMonthEmiStatus = 'Due Today';
    } else if (selectedMonthDueDate < todayStr && activeMonth >= getMonthKeyFromDate(loan.emiStartDate)) {
      selectedMonthEmiStatus = 'Overdue';
    } else {
      selectedMonthEmiStatus = 'Upcoming';
    }
  }

  let nextEmiDueDate: string | null = null;
  if (status === 'Active') {
    const nextUnpaid = findNextUnpaidInstallment(loan, allPayments);
    nextEmiDueDate = nextUnpaid?.dueDate ?? null;
  }

  return {
    ...loan,
    emisPaid,
    emisRemaining,
    outstandingBalance,
    totalPaid,
    totalPrincipalPaid,
    totalInterestPaid,
    progressPercent,
    status,
    nextInstallmentNumber: emisPaid + 1,
    nextEmiDueDate,
    selectedMonthDueDate,
    selectedMonthEmiStatus,
  };
}

export interface AmortizationRow {
  installment: number;
  monthKey: string;
  openingBalance: number;
  emi: number;
  principal: number;
  interest: number;
  closingBalance: number;
  status: 'Paid' | 'Recorded' | 'Upcoming';
}

export function addMonthsToMonthKey(monthKey: string, offset: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1 + offset, 1);
  const ny = date.getFullYear();
  const nm = String(date.getMonth() + 1).padStart(2, '0');
  return `${ny}-${nm}`;
}

export function getMonthKeyFromDate(dateStr: string): string {
  if (!dateStr || dateStr.length < 7) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  return dateStr.slice(0, 7);
}

/**
 * Cutoff day of month after which received salary is automatically allocated
 * to the following month's budget (e.g., payDay 26 -> cutoff 21, so 21st-31st
 * assigns to next month's budget).
 */
export function getSalaryAllocationCutoffDay(salaryPayDay = 26): number {
  const safeDay = Math.min(31, Math.max(1, Math.round(salaryPayDay || 26)));
  if (safeDay >= 20) return Math.max(15, safeDay - 5);
  return safeDay;
}

/**
 * Determine which budget month (YYYY-MM) a salary received on `dateStr` belongs to.
 * Example: 2026-12-26 with allocateToNextMonth=true, payDay=26 -> 2027-01 (January 2027 budget).
 */
export function getBudgetMonthForSalaryDate(
  dateStr: string,
  allocateToNextMonth = false,
  salaryPayDay = 26
): string {
  const baseMonth = getMonthKeyFromDate(dateStr);
  if (!allocateToNextMonth) return baseMonth;
  const day = parseInt((dateStr || '').slice(8, 10), 10);
  if (!Number.isFinite(day) || day < 1) return baseMonth;
  const cutoff = getSalaryAllocationCutoffDay(salaryPayDay);
  return day >= cutoff ? addMonthsToMonthKey(baseMonth, 1) : baseMonth;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatShortMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

/**
 * Generate full amortization schedule combining prior EMIs, recorded payments, and future projections.
 */
export function buildAmortizationSchedule(
  loan: Loan,
  allPayments: EmiPayment[]
): AmortizationRow[] {
  const rows: AmortizationRow[] = [];
  const startMonth = getMonthKeyFromDate(loan.emiStartDate);
  const loanPayments = allPayments
    .filter((p) => p.loanId === loan.id)
    .sort((a, b) => a.installmentNumber - b.installmentNumber || a.paymentDate.localeCompare(b.paymentDate));

  let balance = round2(loan.originalAmount);
  const priorCount = loan.initialEmisPaid || 0;

  // 1. Prior pre-app EMIs
  if (priorCount > 0) {
    // Distribute initial principal/interest accurately using schedule simulation, or fallback cleanly
    const sim = simulatePriorPayments(loan.originalAmount, loan.interestRate, loan.monthlyEmi, priorCount);
    const matchesSim = Math.abs(sim.initialPrincipalPaid - (loan.initialPrincipalPaid || 0)) < 5;

    if (matchesSim) {
      for (let i = 1; i <= priorCount && balance > 0.01; i++) {
        const split = calculateEmiSplit(balance, loan.interestRate, loan.monthlyEmi);
        const closing = round2(Math.max(0, balance - split.principalComponent));
        rows.push({
          installment: i,
          monthKey: addMonthsToMonthKey(startMonth, i - 1),
          openingBalance: balance,
          emi: split.totalAmount,
          principal: split.principalComponent,
          interest: split.interestComponent,
          closingBalance: closing,
          status: 'Paid',
        });
        balance = closing;
      }
    } else {
      const perPrincipal = round2((loan.initialPrincipalPaid || 0) / priorCount);
      const totalInitialInterest = Math.max(0, round2((loan.initialTotalPaid || 0) - (loan.initialPrincipalPaid || 0)));
      const perInterest = round2(totalInitialInterest / priorCount);
      for (let i = 1; i <= priorCount && balance > 0.01; i++) {
        const isLast = i === priorCount;
        const principal = isLast
          ? round2(Math.max(0, (loan.initialPrincipalPaid || 0) - perPrincipal * (priorCount - 1)))
          : perPrincipal;
        const interest = isLast
          ? round2(Math.max(0, totalInitialInterest - perInterest * (priorCount - 1)))
          : perInterest;
        const closing = round2(Math.max(0, balance - principal));
        rows.push({
          installment: i,
          monthKey: addMonthsToMonthKey(startMonth, i - 1),
          openingBalance: balance,
          emi: round2(principal + interest),
          principal,
          interest,
          closingBalance: closing,
          status: 'Paid',
        });
        balance = closing;
      }
    }
  }

  // 2. Recorded in-app EMI payments
  let regularRecordedCount = 0;
  let lastRegularMonth: string | null = null;
  const paidRegularMonths = new Set<string>();
  loanPayments.forEach((payment, idx) => {
    const instNum = priorCount + idx + 1;
    const isRegular = (payment.paymentType || 'emi') === 'emi';
    if (isRegular) {
      regularRecordedCount++;
      paidRegularMonths.add(payment.billingMonth);
      if (!lastRegularMonth || payment.billingMonth > lastRegularMonth) {
        lastRegularMonth = payment.billingMonth;
      }
    }
    const closing = round2(Math.max(0, balance - payment.principalComponent));
    rows.push({
      installment: instNum,
      monthKey: payment.billingMonth,
      openingBalance: balance,
      emi: payment.totalAmount,
      principal: payment.principalComponent,
      interest: payment.interestComponent,
      closingBalance: closing,
      status: 'Recorded',
    });
    balance = closing;
  });

  // 3. Remaining projected installments (cap at max 360 extra rows to prevent infinite loops if EMI <= interest)
  // Keep future scheduled monthKeys anchored to the regular EMI schedule so extra_principal prepayments never shift due months.
  let inst = rows.length + 1;
  let nextScheduleMonth = lastRegularMonth
    ? addMonthsToMonthKey(lastRegularMonth, 1)
    : addMonthsToMonthKey(startMonth, priorCount + regularRecordedCount);
  const maxRows = Math.max(loan.totalTenure + 12, 360);
  let guard = 0;
  while (balance > 0.01 && inst <= maxRows && guard < 360) {
    guard++;
    while (paidRegularMonths.has(nextScheduleMonth)) {
      nextScheduleMonth = addMonthsToMonthKey(nextScheduleMonth, 1);
    }
    const split = calculateEmiSplit(balance, loan.interestRate, loan.monthlyEmi);
    if (split.principalComponent <= 0) break; // Interest exceeds EMI, stop projection
    const closing = round2(Math.max(0, balance - split.principalComponent));
    rows.push({
      installment: inst,
      monthKey: nextScheduleMonth,
      openingBalance: balance,
      emi: split.totalAmount,
      principal: split.principalComponent,
      interest: split.interestComponent,
      closingBalance: closing,
      status: 'Upcoming',
    });
    balance = closing;
    inst++;
    nextScheduleMonth = addMonthsToMonthKey(nextScheduleMonth, 1);
  }

  return rows;
}

/**
 * Check if an EMI is due in a given billingMonth (YYYY-MM) for a loan, and whether it has been paid.
 */
export function isLoanEmiPaidForMonth(
  loanId: string,
  monthKey: string,
  allPayments: EmiPayment[]
): EmiPayment | undefined {
  return allPayments.find(
    (p) => p.loanId === loanId && p.billingMonth === monthKey && (p.paymentType || 'emi') === 'emi'
  );
}

/**
 * Find the earliest unpaid scheduled installment month for an active loan.
 */
export function findNextUnpaidInstallment(
  loan: Loan,
  allPayments: EmiPayment[]
): { billingMonth: string; dueDate: string; installmentNumber: number } | null {
  const startMonth = getMonthKeyFromDate(loan.emiStartDate);
  const firstTrackMonth = addMonthsToMonthKey(startMonth, Math.max(0, loan.initialEmisPaid || 0));
  const paidMonths = new Set(
    allPayments
      .filter((p) => p.loanId === loan.id && (p.paymentType || 'emi') === 'emi')
      .map((p) => p.billingMonth)
  );
  const totalCheck = Math.max(loan.totalTenure + 12, 24);
  for (let offset = 0; offset < totalCheck; offset++) {
    const mk = addMonthsToMonthKey(firstTrackMonth, offset);
    if (!paidMonths.has(mk)) {
      return {
        billingMonth: mk,
        dueDate: getDueDateForMonth(mk, loan.emiDueDay),
        installmentNumber: (loan.initialEmisPaid || 0) + offset + 1,
      };
    }
  }
  return null;
}

/**
 * Return the scheduled EMI row for a specific loan and future/current month
 * from the reducing-balance amortization schedule.
 */
export function getScheduledEmiForMonth(
  loan: Loan,
  allPayments: EmiPayment[],
  monthKey: string
): AmortizationRow | null {
  const schedule = buildAmortizationSchedule(loan, allPayments);
  return schedule.find((row) => row.monthKey === monthKey) || null;
}

/**
 * Collect all genuinely overdue (unpaid, past due date) scheduled installments for a loan.
 */
export function getOverdueInstallmentsForLoan(
  loan: LoanComputed,
  allPayments: EmiPayment[],
  todayStr: string = getTodayDateString()
): { billingMonth: string; dueDate: string; installmentNumber: number; amount: number; principal: number; interest: number }[] {
  if (loan.status !== 'Active' || loan.outstandingBalance <= 0.01) return [];

  const startMonth = getMonthKeyFromDate(loan.emiStartDate);
  const firstTrackMonth = addMonthsToMonthKey(startMonth, Math.max(0, loan.initialEmisPaid || 0));
  const currentMonth = todayStr.slice(0, 7);
  if (firstTrackMonth > currentMonth) return [];

  const paidMonths = new Set(
    allPayments
      .filter((p) => p.loanId === loan.id && (p.paymentType || 'emi') === 'emi')
      .map((p) => p.billingMonth)
  );

  const overdue: {
    billingMonth: string;
    dueDate: string;
    installmentNumber: number;
    amount: number;
    principal: number;
    interest: number;
  }[] = [];

  let cursorBalance = loan.outstandingBalance;
  const maxMonths = 36; // safety cap
  for (let offset = 0; offset < maxMonths && cursorBalance > 0.01; offset++) {
    const mk = addMonthsToMonthKey(firstTrackMonth, offset);
    if (mk > currentMonth) break;
    if (paidMonths.has(mk)) continue;

    const dueDate = getDueDateForMonth(mk, loan.emiDueDay);
    if (dueDate < todayStr && dueDate >= loan.emiStartDate) {
      const split = calculateEmiSplit(cursorBalance, loan.interestRate, loan.monthlyEmi);
      overdue.push({
        billingMonth: mk,
        dueDate,
        installmentNumber: (loan.initialEmisPaid || 0) + offset + 1,
        amount: split.totalAmount,
        principal: split.principalComponent,
        interest: split.interestComponent,
      });
      cursorBalance = round2(Math.max(0, cursorBalance - split.principalComponent));
    }
  }

  return overdue;
}

