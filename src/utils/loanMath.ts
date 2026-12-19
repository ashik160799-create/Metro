import { EmiPayment, Loan, LoanComputed } from '../types/finance';

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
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
    return new Date().toISOString().slice(0, 10);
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
export function computeLoanState(loan: Loan, allPayments: EmiPayment[]): LoanComputed {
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
  return date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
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
  loanPayments.forEach((payment, idx) => {
    const instNum = priorCount + idx + 1;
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
  let inst = rows.length + 1;
  const maxRows = Math.max(loan.totalTenure + 12, 360);
  let guard = 0;
  while (balance > 0.01 && inst <= maxRows && guard < 360) {
    guard++;
    const split = calculateEmiSplit(balance, loan.interestRate, loan.monthlyEmi);
    if (split.principalComponent <= 0) break; // Interest exceeds EMI, stop projection
    const closing = round2(Math.max(0, balance - split.principalComponent));
    rows.push({
      installment: inst,
      monthKey: addMonthsToMonthKey(startMonth, inst - 1),
      openingBalance: balance,
      emi: split.totalAmount,
      principal: split.principalComponent,
      interest: split.interestComponent,
      closingBalance: closing,
      status: 'Upcoming',
    });
    balance = closing;
    inst++;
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
