import {
  AppAlert,
  BankAccountComputed,
  CreditCardComputed,
  CurrencyCode,
  CurrencyInfo,
  EmiScheduleItem,
  ExpenseEntry,
  FinanceState,
  LoanComputed,
  SavingsGoalComputed,
  UnifiedTransaction,
  UpcomingSalary,
} from '../types/finance';
import { convertCurrency } from './currency';
import { addMoney, clampZero, mulRate, percentOf, roundMoney, subMoney, sumMoney } from './decimal';
import {
  addMonthsToMonthKey,
  calculateNextEmiSplit,
  computeLoanState,
  formatShortMonthLabel,
  getBudgetMonthForSalaryDate,
  getDefaultPaymentDateForMonth,
  getDueDateForMonth,
  getMonthKeyFromDate,
  getOverdueInstallmentsForLoan,
  getScheduledEmiForMonth,
  getTodayDateString,
  isLoanEmiPaidForMonth,
} from './loanMath';

/**
 * Convert an amount into the target dashboard currency using exact decimal math.
 * If a historical rate to AED (base) was recorded on the transaction, preserve it
 * when displaying in AED, and derive target display amount via AED -> target rate.
 */
export function convertWithHistoricalLock(
  amount: number,
  fromCurrency: CurrencyCode,
  targetCurrency: CurrencyCode,
  currencies: CurrencyInfo[],
  historicalRateToBase?: number
): number {
  if (fromCurrency === targetCurrency) return roundMoney(amount);
  if (historicalRateToBase && historicalRateToBase > 0) {
    const inBaseAed = mulRate(amount, historicalRateToBase);
    if (targetCurrency === 'AED') return inBaseAed;
    return roundMoney(convertCurrency(inBaseAed, 'AED', targetCurrency, currencies));
  }
  return roundMoney(convertCurrency(amount, fromCurrency, targetCurrency, currencies));
}

/** Rate of 1 unit of `currency` in base currency AED at current exchange rates */
export function getCurrentRateToAed(currency: CurrencyCode, currencies: CurrencyInfo[]): number {
  if (currency === 'AED') return 1;
  const converted = convertCurrency(1, currency, 'AED', currencies);
  return Math.round(converted * 1_000_000) / 1_000_000;
}

export function computeBankAccounts(state: FinanceState): BankAccountComputed[] {
  const dashCurr = state.dashboardCurrency;

  return state.accounts.map((acc) => {
    let bal = roundMoney(acc.openingBalance);

    // + Income credited to this account
    for (const inc of state.incomes) {
      if (inc.accountId === acc.id) {
        const amt =
          inc.currency === acc.currency
            ? inc.totalAmount
            : convertCurrency(inc.totalAmount, inc.currency, acc.currency, state.currencies);
        bal = addMoney(bal, amt);
      }
    }

    // - Direct bank/cash expenses (exclude credit card purchases!)
    for (const exp of state.expenses) {
      if (exp.accountId === acc.id && exp.paymentMethod !== 'Credit Card') {
        const amt =
          exp.currency === acc.currency
            ? exp.amount
            : convertCurrency(exp.amount, exp.currency, acc.currency, state.currencies);
        bal = subMoney(bal, amt);
      }
    }

    // - Loan EMI payments paid from this account
    for (const emi of state.emiPayments) {
      if (emi.accountId === acc.id) {
        const amt =
          emi.currency === acc.currency
            ? emi.totalAmount
            : convertCurrency(emi.totalAmount, emi.currency, acc.currency, state.currencies);
        bal = subMoney(bal, amt);
      }
    }

    // - Credit card bill payments settled from this account
    for (const ccTx of state.creditCardTransactions) {
      if (ccTx.txType === 'bill_payment' && ccTx.accountId === acc.id) {
        const amt =
          ccTx.currency === acc.currency
            ? ccTx.amount
            : convertCurrency(ccTx.amount, ccTx.currency, acc.currency, state.currencies);
        bal = subMoney(bal, amt);
      }
    }

    // -/+ Savings contributions and withdrawals (only if goal is NOT linked to this same account)
    const goalMap = new Map(state.savingsGoals.map((g) => [g.id, g]));
    for (const sc of state.savingsContributions) {
      const linkedSame = goalMap.get(sc.goalId)?.linkedAccountId === acc.id;
      if (sc.accountId === acc.id && !linkedSame) {
        const amt =
          sc.currency === acc.currency
            ? sc.amount
            : convertCurrency(sc.amount, sc.currency, acc.currency, state.currencies);
        bal = sc.txType === 'contribution' ? subMoney(bal, amt) : addMoney(bal, amt);
      }
    }

    // -/+ Investment buys & sells
    const invMap = new Map(state.investments.map((inv) => [inv.id, inv]));
    for (const itx of state.investmentTransactions) {
      const inv = invMap.get(itx.investmentId);
      if (inv?.accountId === acc.id) {
        const amt =
          itx.currency === acc.currency
            ? itx.amount
            : convertCurrency(itx.amount, itx.currency, acc.currency, state.currencies);
        if (itx.txType === 'buy') bal = subMoney(bal, amt);
        if (itx.txType === 'sell') bal = addMoney(bal, amt);
      }
    }

    // -/+ Account-to-account money transfers (no income/expense double-counting)
    for (const tr of state.transfers) {
      if (tr.fromAccountId === acc.id) {
        const outAmt = addMoney(tr.fromAmount, tr.transferFee);
        const amt =
          tr.fromCurrency === acc.currency
            ? outAmt
            : convertCurrency(outAmt, tr.fromCurrency, acc.currency, state.currencies);
        bal = subMoney(bal, amt);
      }
      if (tr.toAccountId === acc.id) {
        const amt =
          tr.toCurrency === acc.currency
            ? tr.toAmount
            : convertCurrency(tr.toAmount, tr.toCurrency, acc.currency, state.currencies);
        bal = addMoney(bal, amt);
      }
    }

    const convertedBalance = roundMoney(
      convertCurrency(bal, acc.currency, dashCurr, state.currencies)
    );

    return {
      ...acc,
      currentBalance: bal,
      convertedBalance,
    };
  });
}

export function computeCreditCards(state: FinanceState): CreditCardComputed[] {
  return state.creditCards.map((card) => {
    const txs = state.creditCardTransactions.filter((t) => t.cardId === card.id);
    const purchases = sumMoney(
      txs.filter((t) => t.txType === 'purchase').map((t) => t.amount)
    );
    const payments = sumMoney(
      txs.filter((t) => t.txType === 'bill_payment').map((t) => t.amount)
    );
    const outstandingBalance = clampZero(
      subMoney(addMoney(card.openingOutstanding, purchases), payments)
    );
    const availableCredit = clampZero(subMoney(card.creditLimit, outstandingBalance));
    const utilizationPct = percentOf(outstandingBalance, card.creditLimit);

    return {
      ...card,
      outstandingBalance,
      availableCredit,
      utilizationPct,
      totalPurchases: purchases,
      totalPayments: payments,
    };
  });
}

export function computeSavingsGoals(state: FinanceState): SavingsGoalComputed[] {
  return state.savingsGoals.map((goal) => {
    const txs = state.savingsContributions.filter((c) => c.goalId === goal.id);
    const contrib = sumMoney(
      txs.filter((t) => t.txType === 'contribution').map((t) => t.amount)
    );
    const withdraw = sumMoney(
      txs.filter((t) => t.txType === 'withdrawal').map((t) => t.amount)
    );
    const currentSaved = clampZero(subMoney(addMoney(goal.openingSaved, contrib), withdraw));
    const remainingAmount = clampZero(subMoney(goal.targetAmount, currentSaved));
    const progressPercent = Math.min(100, percentOf(currentSaved, goal.targetAmount));

    return {
      ...goal,
      currentSaved,
      remainingAmount,
      progressPercent,
    };
  });
}

export function buildUnifiedTransactions(state: FinanceState): UnifiedTransaction[] {
  const dashCurr = state.dashboardCurrency;
  const accountMap = new Map(state.accounts.map((a) => [a.id, `${a.bankName} · ${a.nickname}`]));
  const cardMap = new Map(state.creditCards.map((c) => [c.id, `${c.bankName} ${c.cardName}`]));
  const loanMap = new Map(state.loans.map((l) => [l.id, l.name]));
  const goalMap = new Map(state.savingsGoals.map((g) => [g.id, g.name]));
  const invMap = new Map(state.investments.map((i) => [i.id, i.name]));

  const rows: UnifiedTransaction[] = [];

  for (const inc of state.incomes) {
    rows.push({
      id: `u-inc-${inc.id}`,
      sourceId: inc.id,
      txType: 'income',
      date: inc.receivedDate,
      monthKey: inc.monthKey,
      title: inc.title,
      category: inc.category || (inc.type === 'salary' ? 'Monthly Salary' : 'Other Income'),
      amount: inc.totalAmount,
      currency: inc.currency,
      convertedAmount: convertWithHistoricalLock(
        inc.totalAmount,
        inc.currency,
        dashCurr,
        state.currencies,
        inc.exchangeRateToBase
      ),
      accountId: inc.accountId,
      accountLabel: inc.accountId ? accountMap.get(inc.accountId) : undefined,
      direction: 'in',
      notes: inc.notes,
    });
  }

  for (const exp of state.expenses) {
    rows.push({
      id: `u-exp-${exp.id}`,
      sourceId: exp.id,
      txType: 'expense',
      date: exp.date,
      monthKey: exp.monthKey,
      title: exp.description,
      category: exp.category,
      amount: exp.amount,
      currency: exp.currency,
      convertedAmount: convertWithHistoricalLock(
        exp.amount,
        exp.currency,
        dashCurr,
        state.currencies,
        exp.exchangeRateToBase
      ),
      accountId: exp.accountId,
      accountLabel: exp.accountId ? accountMap.get(exp.accountId) : exp.paymentMethod,
      direction: 'out',
      notes: exp.notes,
    });
  }

  for (const emi of state.emiPayments) {
    const loanName = loanMap.get(emi.loanId) || 'Loan';
    rows.push({
      id: `u-emi-${emi.id}`,
      sourceId: emi.id,
      txType: 'loan_payment',
      date: emi.paymentDate,
      monthKey: emi.billingMonth,
      title: `${loanName} · EMI #${emi.installmentNumber}`,
      category: 'Loan EMI',
      amount: emi.totalAmount,
      currency: emi.currency,
      convertedAmount: convertWithHistoricalLock(
        emi.totalAmount,
        emi.currency,
        dashCurr,
        state.currencies,
        emi.exchangeRateToBase
      ),
      accountId: emi.accountId,
      accountLabel: emi.accountId ? accountMap.get(emi.accountId) : undefined,
      direction: 'out',
      notes: emi.notes,
    });
  }

  for (const ccTx of state.creditCardTransactions) {
    const cardLabel = cardMap.get(ccTx.cardId) || 'Credit Card';
    rows.push({
      id: `u-cc-${ccTx.id}`,
      sourceId: ccTx.id,
      txType: ccTx.txType === 'purchase' ? 'credit_card_purchase' : 'credit_card_payment',
      date: ccTx.date,
      monthKey: ccTx.monthKey,
      title:
        ccTx.txType === 'purchase'
          ? ccTx.title
          : `${cardLabel} Bill Payment`,
      category: ccTx.txType === 'purchase' ? ccTx.category : 'Credit Card Payment',
      amount: ccTx.amount,
      currency: ccTx.currency,
      convertedAmount: convertWithHistoricalLock(
        ccTx.amount,
        ccTx.currency,
        dashCurr,
        state.currencies,
        ccTx.exchangeRateToBase
      ),
      accountId: ccTx.accountId,
      accountLabel:
        ccTx.txType === 'purchase'
          ? cardLabel
          : ccTx.accountId
          ? `${accountMap.get(ccTx.accountId) || 'Bank'} -> ${cardLabel}`
          : cardLabel,
      direction: ccTx.txType === 'purchase' ? 'out' : 'neutral',
      notes: ccTx.notes,
    });
  }

  for (const sc of state.savingsContributions) {
    const goalName = goalMap.get(sc.goalId) || 'Savings';
    rows.push({
      id: `u-sav-${sc.id}`,
      sourceId: sc.id,
      txType: sc.txType === 'contribution' ? 'savings_contribution' : 'savings_withdrawal',
      date: sc.date,
      monthKey: sc.monthKey,
      title:
        sc.txType === 'contribution'
          ? `Saved to ${goalName}`
          : `Withdrew from ${goalName}`,
      category: 'Savings',
      amount: sc.amount,
      currency: sc.currency,
      convertedAmount: convertWithHistoricalLock(
        sc.amount,
        sc.currency,
        dashCurr,
        state.currencies,
        sc.exchangeRateToBase
      ),
      accountId: sc.accountId,
      accountLabel: sc.accountId ? accountMap.get(sc.accountId) : goalName,
      direction: 'neutral',
      notes: sc.notes,
    });
  }

  for (const itx of state.investmentTransactions) {
    if (itx.txType === 'valuation_update') continue;
    const invName = invMap.get(itx.investmentId) || 'Investment';
    rows.push({
      id: `u-inv-${itx.id}`,
      sourceId: itx.id,
      txType: itx.txType === 'buy' ? 'investment_purchase' : 'investment_sale',
      date: itx.date,
      monthKey: itx.date.slice(0, 7),
      title: `${itx.txType === 'buy' ? 'Bought' : 'Sold'} ${invName}`,
      category: 'Investment',
      amount: itx.amount,
      currency: itx.currency,
      convertedAmount: convertWithHistoricalLock(
        itx.amount,
        itx.currency,
        dashCurr,
        state.currencies,
        itx.exchangeRateToBase
      ),
      direction: itx.txType === 'sell' ? 'in' : 'neutral',
      notes: itx.notes,
    });
  }

  for (const tr of state.transfers) {
    const fromName = accountMap.get(tr.fromAccountId) || 'Source';
    const toName = accountMap.get(tr.toAccountId) || 'Destination';
    rows.push({
      id: `u-tr-${tr.id}`,
      sourceId: tr.id,
      txType: 'transfer',
      date: tr.date,
      monthKey: tr.monthKey,
      title: `${tr.transferLabel}: ${fromName} → ${toName}`,
      category: 'Transfer',
      amount: tr.fromAmount,
      currency: tr.fromCurrency,
      convertedAmount: roundMoney(
        convertCurrency(tr.fromAmount, tr.fromCurrency, dashCurr, state.currencies)
      ),
      accountId: tr.fromAccountId,
      accountLabel: `${fromName} → ${toName}`,
      direction: 'neutral',
      notes: tr.notes || tr.reference,
    });
  }

  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export interface SalaryComparisonSnapshot {
  expectedSalary: number;
  expectedSalaryStatus: 'pending' | 'received' | 'unset';
  expectedSalaryDate: string | null;
  expectedSalaryRecord: UpcomingSalary | null;
  salaryReceived: number;
  additionalIncome: number;
  familyTransfers: number;
  roomExpenses: number;
  foodExpenses: number;
  otherExpenses: number;
  totalMonthlyExpenses: number; // Actual non-EMI expenses (family + room + food + other)
  plannedExpenses: number; // Respects active monthly budgets if higher than actuals
  upcomingEmi: number;
  paidEmi: number;
  totalEmi: number; // Paid + Upcoming for selectedMonth (each loan counted once)
  totalOutflowPlanned: number; // plannedExpenses + totalEmi
  remainingSalary: number; // Expected Salary + Additional Income - Planned Expenses - Total EMI
  isExceedingSalary: boolean;
  deficitAmount: number;
}

export interface ForecastMonth {
  monthKey: string;
  label: string;
  expectedSalary: number;
  salarySource: 'scheduled' | 'recurring' | 'latest' | 'none';
  plannedExpenses: number;
  expenseSource: 'budget' | 'recurring' | 'current' | 'none';
  upcomingEmi: number;
  totalPayments: number;
  expectedRemainingBalance: number;
}

export interface ExpectedNextSalaryInfo {
  amount: number;
  currency: CurrencyCode;
  expectedDate: string | null;
  budgetMonth: string | null;
  status: 'pending' | 'received' | 'unset';
  source: 'scheduled' | 'profile' | 'recurring' | 'latest' | 'none';
  record: UpcomingSalary | null;
}

export interface MonthlyBudgetSnapshot {
  monthKey: string;
  allocatedSalary: number;
  additionalIncome: number;
  carryForward: number;
  budgetAvailable: number; // allocatedSalary + carryForward
  plannedExpenses: number; // active budgets + unbudgeted actual non-EMI spend (never deducted as actual)
  plannedExpensesRemaining: number; // remaining unspent portion of plannedExpenses
  budgetLimitTotal: number; // pure sum of set non-EMI budgets for this month
  plannedEmi: number; // paid + upcoming EMI for this month (counted once)
  upcomingEmi: number;
  actualExpenses: number; // actual non-EMI + CC purchases + paid EMI
  remainingBudget: number; // allocatedSalary + carryForward - plannedExpenses - plannedEmi
  exceedsBudget: boolean;
  budgetDeficit: number;
  exceedsAvailableCash: boolean;
  cashShortfall: number;
  priorMonthBreakdown: { monthKey: string; carryAmount: number }[];
}

export interface MonthlySeriesPoint {
  monthKey: string;
  label: string;
  income: number;
  salary: number;
  expenses: number; // actual non-EMI + CC purchases + paid EMI (never double-counted)
  emiPaid: number;
  emiPrincipalPaid?: number;
  savingsAdded: number;
  netCashFlow: number;
}

export interface NetWorthHistoryPoint {
  monthKey: string;
  label: string;
  netWorth: number;
}

export interface FinancialSnapshot {
  computedAccounts: BankAccountComputed[];
  computedLoans: LoanComputed[];
  computedCards: CreditCardComputed[];
  computedSavings: SavingsGoalComputed[];
  unifiedTransactions: UnifiedTransaction[];
  // Monthly overview (selectedMonth)
  monthlySalary: number;
  additionalIncome: number;
  totalMonthIncome: number;
  directExpensesMonth: number;
  ccPurchasesMonth: number;
  monthlyNonEmiExpenses: number; // Actual non-EMI expenses + CC purchases + pending recurring for selectedMonth
  actualNonEmiExpenses: number; // Actual recorded non-EMI expenses + CC purchases only
  recurringPendingForMonth: ExpenseEntry[]; // Recurring expenses from earlier months continuing into selectedMonth (not yet recorded)
  recurringPendingExpensesTotal: number;
  totalMonthExpenses: number; // Direct non-EMI expenses + CC purchases + EMI paid (never double-counted!)
  totalMonthEmiPaid: number;
  totalMonthSavingsAdded: number;
  monthlySaveBalance: number; // Monthly Salary - Monthly Non-EMI Expenses - Monthly Total EMI (Paid + Payable)
  remainingMonthMoney: number;
  // Enhanced Loan & EMI metrics
  totalEmiPaidAllTime: number;
  upcomingEmiThisMonth: number;
  upcomingEmiCountThisMonth: number;
  totalMonthEmiCommitment: number;
  overdueEmiTotal: number;
  overdueEmiCount: number;
  overdueEmiItems: EmiScheduleItem[];
  selectedMonthEmiSchedule: EmiScheduleItem[];
  nextEmiDueDate: string | null;
  nextEmiLoanName: string | null;
  nextEmiMonthTotal: number;
  nextEmiMonthCount: number;
  totalUnpaidEmiAmount: number;
  totalUnpaidEmiCount: number;
  totalRemainingInstallments: number;
  dataPresence: {
    latestIncomeMonth: string | null;
    latestIncomeAmount: number;
    latestExpenseMonth: string | null;
    latestExpenseAmount: number;
    otherMonthsWithData: string[];
  };
  // Automatic Budget & Carry Forward
  monthlyBudget: MonthlyBudgetSnapshot;
  expectedNextSalary: ExpectedNextSalaryInfo;
  // Salary vs Expenses vs EMI & Expected Salary
  salaryComparison: SalaryComparisonSnapshot;
  // 3-Month Forecast
  monthlyForecast: ForecastMonth[];
  // Central historical series (single source of truth for Dashboard & Reports)
  sixMonthSeries: MonthlySeriesPoint[];
  selectedYearSeries: MonthlySeriesPoint[];
  netWorthHistory: NetWorthHistoryPoint[];
  // All-time / position summary
  totalBankBalance: number;
  availableBalance: number;
  totalSavingsBalance: number;
  totalLoanOutstanding: number;
  totalCreditCardOutstanding: number;
  totalInvestmentsValue: number;
  totalInvestmentsCost: number;
  totalInvestmentsProfit: number;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  // Expense breakdown for selectedMonth
  expenseCategoryBreakdown: { category: string; amount: number; pct: number }[];
  // Alerts & Notifications
  alerts: AppAlert[];
}

export function getPendingRecurringExpensesForMonth(
  expenses: ExpenseEntry[],
  targetMonthKey: string
): ExpenseEntry[] {
  const actualKeys = new Set(
    expenses
      .filter((e) => e.monthKey === targetMonthKey && e.category.toLowerCase() !== 'loan emi')
      .map((e) => `${e.category.toLowerCase()}::${e.description.toLowerCase().trim()}`)
  );
  const seen = new Set<string>();
  const latestEarlier = [...expenses]
    .filter(
      (e) =>
        Boolean(e.isRecurring) &&
        e.monthKey < targetMonthKey &&
        e.category.toLowerCase() !== 'loan emi'
    )
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey) || b.date.localeCompare(a.date));

  const pending: ExpenseEntry[] = [];
  for (const exp of latestEarlier) {
    const key = `${exp.category.toLowerCase()}::${exp.description.toLowerCase().trim()}`;
    if (seen.has(key) || actualKeys.has(key)) continue;
    seen.add(key);
    const origDay = parseInt((exp.date || '').slice(8, 10), 10) || 1;
    pending.push({
      ...exp,
      id: `rec-pending-${exp.id}-${targetMonthKey}`,
      date: getDefaultPaymentDateForMonth(targetMonthKey, origDay),
      monthKey: targetMonthKey,
    });
  }
  return pending.sort(
    (a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description)
  );
}

function classifyExpenseBucket(category: string): 'family' | 'room' | 'food' | 'other' {
  const c = (category || '').toLowerCase();
  if (c.includes('family') || c.includes('remit') || c.includes('parent') || c.includes('home transfer')) {
    return 'family';
  }
  if (c.includes('room') || c.includes('rent') || c.includes('housing') || c.includes('accommodation')) {
    return 'room';
  }
  if (c.includes('food') || c.includes('grocer') || c.includes('dining') || c.includes('meal')) {
    return 'food';
  }
  return 'other';
}

export function computeFinancialSnapshot(state: FinanceState): FinancialSnapshot {
  const dashCurr = state.dashboardCurrency;
  const monthKey = state.selectedMonth;
  const todayStr = getTodayDateString();

  const computedAccounts = computeBankAccounts(state);
  const computedLoans = state.loans.map((l) => computeLoanState(l, state.emiPayments, monthKey, todayStr));
  const computedCards = computeCreditCards(state);
  const computedSavings = computeSavingsGoals(state);
  const unifiedTransactions = buildUnifiedTransactions(state);

  // Monthly Income
  const monthIncomes = state.incomes.filter((i) => i.monthKey === monthKey);
  const monthlySalary = sumMoney(
    monthIncomes
      .filter((i) => i.type === 'salary')
      .map((i) =>
        convertWithHistoricalLock(
          i.totalAmount,
          i.currency,
          dashCurr,
          state.currencies,
          i.exchangeRateToBase
        )
      )
  );
  const additionalIncome = sumMoney(
    monthIncomes
      .filter((i) => i.type === 'additional')
      .map((i) =>
        convertWithHistoricalLock(
          i.totalAmount,
          i.currency,
          dashCurr,
          state.currencies,
          i.exchangeRateToBase
        )
      )
  );
  const totalMonthIncome = addMoney(monthlySalary, additionalIncome);

  // Monthly Expenses (Direct Expenses + Credit Card Purchases; NEVER Credit Card Bill Payments!)
  const monthExpensesAll = state.expenses.filter((e) => e.monthKey === monthKey);
  const monthEmis = state.emiPayments.filter((p) => p.billingMonth === monthKey);
  const totalMonthEmiPaid = sumMoney(
    monthEmis.map((p) =>
      convertWithHistoricalLock(
        p.totalAmount,
        p.currency,
        dashCurr,
        state.currencies,
        p.exchangeRateToBase
      )
    )
  );

  // Guard against double-counting: exclude manual 'Loan EMI' expense entries when EMI payments exist
  const monthExpenses =
    totalMonthEmiPaid > 0
      ? monthExpensesAll.filter((e) => e.category.toLowerCase() !== 'loan emi')
      : monthExpensesAll;

  const directExpensesMonth = sumMoney(
    monthExpenses.map((e) =>
      convertWithHistoricalLock(
        e.amount,
        e.currency,
        dashCurr,
        state.currencies,
        e.exchangeRateToBase
      )
    )
  );

  const monthCcPurchases = state.creditCardTransactions.filter(
    (t) => t.monthKey === monthKey && t.txType === 'purchase'
  );
  const ccPurchasesMonth = sumMoney(
    monthCcPurchases.map((t) =>
      convertWithHistoricalLock(
        t.amount,
        t.currency,
        dashCurr,
        state.currencies,
        t.exchangeRateToBase
      )
    )
  );

  const totalMonthExpenses = addMoney(
    addMoney(directExpensesMonth, ccPurchasesMonth),
    totalMonthEmiPaid
  );

  const monthSavingsContribs = state.savingsContributions.filter(
    (s) => s.monthKey === monthKey && s.txType === 'contribution'
  );
  const totalMonthSavingsAdded = sumMoney(
    monthSavingsContribs.map((s) =>
      convertWithHistoricalLock(
        s.amount,
        s.currency,
        dashCurr,
        state.currencies,
        s.exchangeRateToBase
      )
    )
  );

  // Monthly Cash Flow = Income - Expenses (direct + cc purchases + EMI) - Savings contributions
  const remainingMonthMoney = subMoney(
    subMoney(totalMonthIncome, totalMonthExpenses),
    totalMonthSavingsAdded
  );

  // Expense Category Breakdown (selectedMonth)
  const catMap = new Map<string, number>();
  for (const e of monthExpenses) {
    const val = convertWithHistoricalLock(
      e.amount,
      e.currency,
      dashCurr,
      state.currencies,
      e.exchangeRateToBase
    );
    catMap.set(e.category, addMoney(catMap.get(e.category) || 0, val));
  }
  for (const t of monthCcPurchases) {
    const val = convertWithHistoricalLock(
      t.amount,
      t.currency,
      dashCurr,
      state.currencies,
      t.exchangeRateToBase
    );
    const cat = t.category || 'Credit Card';
    catMap.set(cat, addMoney(catMap.get(cat) || 0, val));
  }
  if (totalMonthEmiPaid > 0) {
    catMap.set('Loan EMI', addMoney(catMap.get('Loan EMI') || 0, totalMonthEmiPaid));
  }
  const catMapLower = new Map<string, number>();
  for (const [k, v] of catMap.entries()) {
    const lk = k.toLowerCase();
    catMapLower.set(lk, addMoney(catMapLower.get(lk) || 0, v));
  }

  const expenseCategoryBreakdown = Array.from(catMap.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      pct: percentOf(amount, totalMonthExpenses),
    }))
    .sort((a, b) => b.amount - a.amount);

  // Loan & EMI Schedule Analytics (selectedMonth + overdue across past unpaid months)
  const totalEmiPaidAllTime = sumMoney(
    computedLoans.map((l) =>
      roundMoney(convertCurrency(l.totalPaid, l.currency, dashCurr, state.currencies))
    )
  );

  const selectedMonthEmiSchedule: EmiScheduleItem[] = [];
  for (const loan of computedLoans) {
    if (loan.status !== 'Active') {
      const paidClosed = isLoanEmiPaidForMonth(loan.id, monthKey, state.emiPayments);
      if (paidClosed) {
        selectedMonthEmiSchedule.push({
          id: `emi-sched-${loan.id}-${monthKey}`,
          loanId: loan.id,
          loanName: loan.name,
          lender: loan.lender,
          currency: loan.currency,
          billingMonth: monthKey,
          dueDate: getDueDateForMonth(monthKey, loan.emiDueDay),
          installmentNumber: paidClosed.installmentNumber,
          amount: paidClosed.totalAmount,
          principalComponent: paidClosed.principalComponent,
          interestComponent: paidClosed.interestComponent,
          convertedAmount: convertWithHistoricalLock(
            paidClosed.totalAmount,
            paidClosed.currency,
            dashCurr,
            state.currencies,
            paidClosed.exchangeRateToBase
          ),
          status: 'Paid',
          paidPayment: paidClosed,
        });
      }
      continue;
    }

    const paidRecord = isLoanEmiPaidForMonth(loan.id, monthKey, state.emiPayments);
    const dueDate = getDueDateForMonth(monthKey, loan.emiDueDay);
    if (paidRecord) {
      selectedMonthEmiSchedule.push({
        id: `emi-sched-${loan.id}-${monthKey}`,
        loanId: loan.id,
        loanName: loan.name,
        lender: loan.lender,
        currency: loan.currency,
        billingMonth: monthKey,
        dueDate,
        installmentNumber: paidRecord.installmentNumber,
        amount: paidRecord.totalAmount,
        principalComponent: paidRecord.principalComponent,
        interestComponent: paidRecord.interestComponent,
        convertedAmount: convertWithHistoricalLock(
          paidRecord.totalAmount,
          paidRecord.currency,
          dashCurr,
          state.currencies,
          paidRecord.exchangeRateToBase
        ),
        status: 'Paid',
        paidPayment: paidRecord,
      });
    } else {
      // Only treat as due in selectedMonth if month >= loan start month
      const loanStartMonth = getMonthKeyFromDate(loan.emiStartDate);
      if (monthKey >= loanStartMonth) {
        const schedRow = getScheduledEmiForMonth(loan, state.emiPayments, monthKey);
        const split =
          schedRow && schedRow.status === 'Upcoming'
            ? {
                totalAmount: schedRow.emi,
                principalComponent: schedRow.principal,
                interestComponent: schedRow.interest,
              }
            : calculateNextEmiSplit(loan.outstandingBalance, loan.interestRate, loan.monthlyEmi);
        const emiStatus: EmiScheduleItem['status'] =
          dueDate === todayStr ? 'Due Today' : dueDate < todayStr ? 'Overdue' : 'Upcoming';
        selectedMonthEmiSchedule.push({
          id: `emi-sched-${loan.id}-${monthKey}`,
          loanId: loan.id,
          loanName: loan.name,
          lender: loan.lender,
          currency: loan.currency,
          billingMonth: monthKey,
          dueDate,
          installmentNumber: schedRow?.installment ?? loan.nextInstallmentNumber,
          amount: split.totalAmount,
          principalComponent: split.principalComponent,
          interestComponent: split.interestComponent,
          convertedAmount: roundMoney(
            convertCurrency(split.totalAmount, loan.currency, dashCurr, state.currencies)
          ),
          status: emiStatus,
        });
      }
    }
  }
  selectedMonthEmiSchedule.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const unpaidSelectedMonth = selectedMonthEmiSchedule.filter((item) => item.status !== 'Paid');
  const upcomingEmiThisMonth = sumMoney(unpaidSelectedMonth.map((item) => item.convertedAmount));
  const upcomingEmiCountThisMonth = unpaidSelectedMonth.length;
  const totalMonthEmiCommitment = addMoney(totalMonthEmiPaid, upcomingEmiThisMonth);

  const overdueEmiItems: EmiScheduleItem[] = [];
  for (const loan of computedLoans) {
    if (loan.status !== 'Active') continue;
    const overdueList = getOverdueInstallmentsForLoan(loan, state.emiPayments, todayStr);
    for (const ov of overdueList) {
      overdueEmiItems.push({
        id: `emi-ov-${loan.id}-${ov.billingMonth}`,
        loanId: loan.id,
        loanName: loan.name,
        lender: loan.lender,
        currency: loan.currency,
        billingMonth: ov.billingMonth,
        dueDate: ov.dueDate,
        installmentNumber: ov.installmentNumber,
        amount: ov.amount,
        principalComponent: ov.principal,
        interestComponent: ov.interest,
        convertedAmount: roundMoney(convertCurrency(ov.amount, loan.currency, dashCurr, state.currencies)),
        status: 'Overdue',
      });
    }
  }
  overdueEmiItems.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const overdueEmiTotal = sumMoney(overdueEmiItems.map((i) => i.convertedAmount));
  const overdueEmiCount = overdueEmiItems.length;

  // Deduplicated total unpaid EMI across overdue past months + selected month unpaid (never counts same loan+month twice)
  const unpaidSeenKeys = new Set<string>();
  const allUnpaidItems = [...overdueEmiItems, ...unpaidSelectedMonth].filter((item) => {
    const key = `${item.loanId}::${item.billingMonth}`;
    if (unpaidSeenKeys.has(key)) return false;
    unpaidSeenKeys.add(key);
    return true;
  });
  const totalUnpaidEmiAmount = sumMoney(allUnpaidItems.map((i) => i.convertedAmount));
  const totalUnpaidEmiCount = allUnpaidItems.length;

  // Next EMI Due Date across all active loans + total scheduled commitment in that next due month
  const activeLoansWithNext = computedLoans
    .filter((l) => l.status === 'Active' && l.nextEmiDueDate)
    .sort((a, b) => (a.nextEmiDueDate || '').localeCompare(b.nextEmiDueDate || ''));
  const nextEmiDueDate = activeLoansWithNext[0]?.nextEmiDueDate ?? null;
  const nextEmiLoanName = activeLoansWithNext[0]?.name ?? null;
  const nextEmiMonthKey = nextEmiDueDate ? nextEmiDueDate.slice(0, 7) : null;
  let nextEmiMonthTotal = 0;
  let nextEmiMonthCount = 0;
  if (nextEmiMonthKey) {
    for (const loan of computedLoans) {
      if (loan.status !== 'Active') continue;
      const row = getScheduledEmiForMonth(loan, state.emiPayments, nextEmiMonthKey);
      if (row && row.status !== 'Paid' && row.status !== 'Recorded') {
        nextEmiMonthTotal = addMoney(
          nextEmiMonthTotal,
          roundMoney(convertCurrency(row.emi, loan.currency, dashCurr, state.currencies))
        );
        nextEmiMonthCount++;
      }
    }
  }

  const totalRemainingInstallments = computedLoans
    .filter((l) => l.status === 'Active')
    .reduce((sum, l) => sum + l.emisRemaining, 0);

  // Salary vs Expenses vs EMI Comparison (always excludes 'Loan EMI' from non-EMI buckets so zero double-count!)
  const monthUpcomingSalaries = (state.upcomingSalaries || []).filter((s) => s.monthKey === monthKey);
  const expectedSalaryRecord =
    monthUpcomingSalaries.find((s) => s.status === 'pending') || monthUpcomingSalaries[0] || null;
  const expectedSalaryFromRecords = sumMoney(
    monthUpcomingSalaries.map((s) =>
      roundMoney(convertCurrency(s.amount, s.currency, dashCurr, state.currencies))
    )
  );
  const profileSalaryRaw = Math.max(0, Number(state.profile.expectedMonthlySalary) || 0);
  const profileSalaryDash =
    profileSalaryRaw > 0
      ? roundMoney(
          convertCurrency(
            profileSalaryRaw,
            state.profile.salaryCurrency || dashCurr,
            dashCurr,
            state.currencies
          )
        )
      : 0;
  const expectedSalary =
    monthUpcomingSalaries.length > 0
      ? expectedSalaryFromRecords
      : monthlySalary > 0
      ? monthlySalary
      : profileSalaryDash;
  const expectedSalaryStatus: 'pending' | 'received' | 'unset' =
    monthUpcomingSalaries.length > 0
      ? monthUpcomingSalaries.every((s) => s.status === 'received')
        ? 'received'
        : 'pending'
      : monthlySalary > 0
      ? 'received'
      : profileSalaryDash > 0
      ? 'pending'
      : 'unset';
  const expectedSalaryDate = expectedSalaryRecord?.expectedDate ?? null;

  let familyTransfers = 0;
  let roomExpenses = 0;
  let foodExpenses = 0;
  let otherExpenses = 0;
  const nonEmiActualByCat = new Map<string, number>();

  for (const e of monthExpensesAll) {
    if (e.category.toLowerCase() === 'loan emi') continue;
    const val = convertWithHistoricalLock(
      e.amount,
      e.currency,
      dashCurr,
      state.currencies,
      e.exchangeRateToBase
    );
    const lk = e.category.toLowerCase();
    nonEmiActualByCat.set(lk, addMoney(nonEmiActualByCat.get(lk) || 0, val));
    const bucket = classifyExpenseBucket(e.category);
    if (bucket === 'family') familyTransfers = addMoney(familyTransfers, val);
    else if (bucket === 'room') roomExpenses = addMoney(roomExpenses, val);
    else if (bucket === 'food') foodExpenses = addMoney(foodExpenses, val);
    else otherExpenses = addMoney(otherExpenses, val);
  }
  for (const t of monthCcPurchases) {
    if ((t.category || '').toLowerCase() === 'loan emi') continue;
    const val = convertWithHistoricalLock(
      t.amount,
      t.currency,
      dashCurr,
      state.currencies,
      t.exchangeRateToBase
    );
    const cat = t.category || 'Credit Card';
    const lk = cat.toLowerCase();
    nonEmiActualByCat.set(lk, addMoney(nonEmiActualByCat.get(lk) || 0, val));
    const bucket = classifyExpenseBucket(cat);
    if (bucket === 'family') familyTransfers = addMoney(familyTransfers, val);
    else if (bucket === 'room') roomExpenses = addMoney(roomExpenses, val);
    else if (bucket === 'food') foodExpenses = addMoney(foodExpenses, val);
    else otherExpenses = addMoney(otherExpenses, val);
  }
  const totalMonthlyExpenses = addMoney(
    addMoney(familyTransfers, roomExpenses),
    addMoney(foodExpenses, otherExpenses)
  );
  const actualNonEmiExpenses = totalMonthlyExpenses;
  const recurringPendingForMonth = getPendingRecurringExpensesForMonth(state.expenses, monthKey);
  const recurringPendingExpensesTotal = sumMoney(
    recurringPendingForMonth.map((e) =>
      roundMoney(convertCurrency(e.amount, e.currency, dashCurr, state.currencies))
    )
  );
  const monthlyNonEmiExpenses = addMoney(actualNonEmiExpenses, recurringPendingExpensesTotal);
  const monthlySaveBalance = subMoney(
    subMoney(monthlySalary, monthlyNonEmiExpenses),
    totalMonthEmiCommitment
  );

  // Planned expenses respect active monthly budgets and due recurring expenses (<= monthKey),
  // without ever double-counting an expense that is already recorded or covered by a category budget.
  const getRecurringMapForMonth = (targetMk: string): Map<string, { category: string; amount: number; key: string }> => {
    const res = new Map<string, { category: string; amount: number; key: string }>();
    const sorted = [...state.expenses]
      .filter((e) => e.isRecurring && e.category.toLowerCase() !== 'loan emi' && e.monthKey <= targetMk)
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey) || b.date.localeCompare(a.date));
    for (const exp of sorted) {
      const key = `${exp.category.toLowerCase()}::${exp.description.toLowerCase().trim()}`;
      if (res.has(key)) continue;
      res.set(key, {
        category: exp.category,
        amount: roundMoney(convertCurrency(exp.amount, exp.currency, dashCurr, state.currencies)),
        key,
      });
    }
    return res;
  };

  let plannedExpenses = totalMonthlyExpenses;
  const monthBudgetsNonEmi = state.budgets.filter(
    (b) => b.monthKey === monthKey && b.category.toLowerCase() !== 'loan emi'
  );
  const budgetedCatsMonth = new Set(monthBudgetsNonEmi.map((b) => b.category.toLowerCase()));
  if (monthBudgetsNonEmi.length > 0) {
    for (const b of monthBudgetsNonEmi) {
      const limitDash = roundMoney(convertCurrency(b.limitAmount, b.currency, dashCurr, state.currencies));
      const actualCat = nonEmiActualByCat.get(b.category.toLowerCase()) || 0;
      if (limitDash > actualCat) {
        plannedExpenses = addMoney(plannedExpenses, subMoney(limitDash, actualCat));
      }
    }
  }
  const actualRecurringKeysMonth = new Set(
    monthExpensesAll
      .filter((e) => e.category.toLowerCase() !== 'loan emi')
      .map((e) => `${e.category.toLowerCase()}::${e.description.toLowerCase().trim()}`)
  );
  const monthRecurringEntries = getRecurringMapForMonth(monthKey);
  for (const item of monthRecurringEntries.values()) {
    if (budgetedCatsMonth.has(item.category.toLowerCase())) continue;
    if (actualRecurringKeysMonth.has(item.key)) continue;
    plannedExpenses = addMoney(plannedExpenses, item.amount);
  }

  const totalOutflowPlanned = addMoney(plannedExpenses, totalMonthEmiCommitment);
  const totalPlannedIncome = addMoney(expectedSalary, additionalIncome);
  const remainingSalary = subMoney(totalPlannedIncome, totalOutflowPlanned);
  const isExceedingSalary = remainingSalary < 0;
  const deficitAmount = isExceedingSalary ? Math.abs(remainingSalary) : 0;

  const salaryComparison: SalaryComparisonSnapshot = {
    expectedSalary,
    expectedSalaryStatus,
    expectedSalaryDate,
    expectedSalaryRecord,
    salaryReceived: monthlySalary,
    additionalIncome,
    familyTransfers,
    roomExpenses,
    foodExpenses,
    otherExpenses,
    totalMonthlyExpenses,
    plannedExpenses,
    upcomingEmi: upcomingEmiThisMonth,
    paidEmi: totalMonthEmiPaid,
    totalEmi: totalMonthEmiCommitment,
    totalOutflowPlanned,
    remainingSalary,
    isExceedingSalary,
    deficitAmount,
  };

  // 3-Month Forecast (next 3 months after selectedMonth)
  const recurringSalaryEntries = state.incomes
    .filter((i) => i.type === 'salary' && i.isRecurring)
    .sort((a, b) => b.receivedDate.localeCompare(a.receivedDate));
  const latestSalaryEntry = state.incomes
    .filter((i) => i.type === 'salary')
    .sort((a, b) => b.receivedDate.localeCompare(a.receivedDate))[0];
  const latestUpcomingSalary = [...(state.upcomingSalaries || [])].sort((a, b) =>
    b.expectedDate.localeCompare(a.expectedDate)
  )[0];

  const monthlyForecast: ForecastMonth[] = [1, 2, 3].map((offset) => {
    const fk = addMonthsToMonthKey(monthKey, offset);
    const label = formatShortMonthLabel(fk);

    // Expected salary for forecast month
    const scheduledForMonth = (state.upcomingSalaries || []).filter((s) => s.monthKey === fk);
    let fSalary = 0;
    let salarySource: ForecastMonth['salarySource'] = 'none';
    if (scheduledForMonth.length > 0) {
      fSalary = sumMoney(
        scheduledForMonth.map((s) =>
          roundMoney(convertCurrency(s.amount, s.currency, dashCurr, state.currencies))
        )
      );
      salarySource = 'scheduled';
    } else if (profileSalaryDash > 0) {
      fSalary = profileSalaryDash;
      salarySource = 'scheduled';
    } else if (recurringSalaryEntries.length > 0) {
      const latestMk = recurringSalaryEntries[0].monthKey;
      fSalary = sumMoney(
        recurringSalaryEntries
          .filter((i) => i.monthKey === latestMk)
          .map((i) => roundMoney(convertCurrency(i.totalAmount, i.currency, dashCurr, state.currencies)))
      );
      salarySource = 'recurring';
    } else if (latestUpcomingSalary) {
      fSalary = roundMoney(
        convertCurrency(latestUpcomingSalary.amount, latestUpcomingSalary.currency, dashCurr, state.currencies)
      );
      salarySource = 'latest';
    } else if (latestSalaryEntry) {
      fSalary = roundMoney(
        convertCurrency(latestSalaryEntry.totalAmount, latestSalaryEntry.currency, dashCurr, state.currencies)
      );
      salarySource = 'latest';
    }

    // Planned expenses for forecast month (uses recurring expenses active on or before fk without duplicating budgets or actuals)
    const fkBudgets = state.budgets.filter(
      (b) => b.monthKey === fk && b.category.toLowerCase() !== 'loan emi'
    );
    const fkRecurringEntries = getRecurringMapForMonth(fk);
    const fkRecurringByCat = new Map<string, number>();
    for (const item of fkRecurringEntries.values()) {
      const ck = item.category.toLowerCase();
      fkRecurringByCat.set(ck, addMoney(fkRecurringByCat.get(ck) || 0, item.amount));
    }
    const fkRecurringTotal = sumMoney(Array.from(fkRecurringByCat.values()));
    let fExpenses = 0;
    let expenseSource: ForecastMonth['expenseSource'] = 'none';
    if (fkBudgets.length > 0) {
      fExpenses = sumMoney(
        fkBudgets.map((b) =>
          roundMoney(convertCurrency(b.limitAmount, b.currency, dashCurr, state.currencies))
        )
      );
      // Add recurring expenses from categories not already covered by a budget
      const budgetedCats = new Set(fkBudgets.map((b) => b.category.toLowerCase()));
      for (const [ck, amt] of fkRecurringByCat.entries()) {
        if (!budgetedCats.has(ck)) {
          fExpenses = addMoney(fExpenses, amt);
        }
      }
      expenseSource = 'budget';
    } else if (fkRecurringTotal > 0) {
      fExpenses = fkRecurringTotal;
      expenseSource = 'recurring';
    } else if (totalMonthlyExpenses > 0) {
      fExpenses = totalMonthlyExpenses;
      expenseSource = 'current';
    }

    // Upcoming EMI for forecast month directly from each active loan's amortization schedule
    let fEmi = 0;
    for (const loan of computedLoans) {
      if (loan.status !== 'Active') continue;
      const row = getScheduledEmiForMonth(loan, state.emiPayments, fk);
      if (row && row.status !== 'Paid' && row.status !== 'Recorded') {
        fEmi = addMoney(
          fEmi,
          roundMoney(convertCurrency(row.emi, loan.currency, dashCurr, state.currencies))
        );
      }
    }

    const totalPayments = addMoney(fExpenses, fEmi);
    const expectedRemainingBalance = subMoney(fSalary, totalPayments);

    return {
      monthKey: fk,
      label,
      expectedSalary: fSalary,
      salarySource,
      plannedExpenses: fExpenses,
      expenseSource,
      upcomingEmi: fEmi,
      totalPayments,
      expectedRemainingBalance,
    };
  });

  // Central helper for any single month's deduplicated actual cash flow (prevents EMI double-counting everywhere)
  const computeMonthActuals = (mk: string): MonthlySeriesPoint => {
    const mInc = state.incomes.filter((i) => i.monthKey === mk);
    const salary = sumMoney(
      mInc
        .filter((i) => i.type === 'salary')
        .map((i) =>
          convertWithHistoricalLock(i.totalAmount, i.currency, dashCurr, state.currencies, i.exchangeRateToBase)
        )
    );
    const extra = sumMoney(
      mInc
        .filter((i) => i.type === 'additional')
        .map((i) =>
          convertWithHistoricalLock(i.totalAmount, i.currency, dashCurr, state.currencies, i.exchangeRateToBase)
        )
    );
    const income = addMoney(salary, extra);
    const monthEmisForActuals = state.emiPayments.filter((p) => p.billingMonth === mk);
    const emiPaid = sumMoney(
      monthEmisForActuals.map((p) =>
        convertWithHistoricalLock(p.totalAmount, p.currency, dashCurr, state.currencies, p.exchangeRateToBase)
      )
    );
    const emiPrincipalPaid = sumMoney(
      monthEmisForActuals.map((p) =>
        convertWithHistoricalLock(
          p.principalComponent,
          p.currency,
          dashCurr,
          state.currencies,
          p.exchangeRateToBase
        )
      )
    );
    const directExp = sumMoney(
      state.expenses
        .filter((e) => e.monthKey === mk && (emiPaid <= 0 || e.category.toLowerCase() !== 'loan emi'))
        .map((e) =>
          convertWithHistoricalLock(e.amount, e.currency, dashCurr, state.currencies, e.exchangeRateToBase)
        )
    );
    const ccExp = sumMoney(
      state.creditCardTransactions
        .filter((t) => t.monthKey === mk && t.txType === 'purchase')
        .map((t) =>
          convertWithHistoricalLock(t.amount, t.currency, dashCurr, state.currencies, t.exchangeRateToBase)
        )
    );
    const expenses = addMoney(addMoney(directExp, ccExp), emiPaid);
    const savingsAdded = sumMoney(
      state.savingsContributions
        .filter((s) => s.monthKey === mk && s.txType === 'contribution')
        .map((s) =>
          convertWithHistoricalLock(s.amount, s.currency, dashCurr, state.currencies, s.exchangeRateToBase)
        )
    );
    return {
      monthKey: mk,
      label: formatShortMonthLabel(mk).split(' ')[0] || mk,
      income,
      salary,
      expenses,
      emiPaid,
      emiPrincipalPaid,
      savingsAdded,
      netCashFlow: subMoney(income, expenses),
    };
  };

  // Automatic Carry Forward of unused actual received income minus actual expenses/EMIs across prior months (up to 12 prior months)
  const earlierActivityMonths = Array.from(
    new Set([
      ...state.incomes.filter((i) => i.monthKey < monthKey).map((i) => i.monthKey),
      ...state.expenses.filter((e) => e.monthKey < monthKey).map((e) => e.monthKey),
      ...state.creditCardTransactions
        .filter((t) => t.txType === 'purchase' && t.monthKey < monthKey)
        .map((t) => t.monthKey),
      ...state.emiPayments.filter((p) => p.billingMonth < monthKey).map((p) => p.billingMonth),
    ])
  ).sort();
  let runningCarry = 0;
  const priorMonthBreakdown: { monthKey: string; carryAmount: number }[] = [];
  if (earlierActivityMonths.length > 0) {
    const earliestLimit = addMonthsToMonthKey(monthKey, -12);
    let cursorMonth = earlierActivityMonths[0] > earliestLimit ? earlierActivityMonths[0] : earliestLimit;
    while (cursorMonth < monthKey) {
      const pmStats = computeMonthActuals(cursorMonth);
      runningCarry = subMoney(addMoney(runningCarry, pmStats.income), pmStats.expenses);
      priorMonthBreakdown.push({ monthKey: cursorMonth, carryAmount: Math.max(0, runningCarry) });
      cursorMonth = addMonthsToMonthKey(cursorMonth, 1);
    }
  }
  const carryForward = Math.max(0, runningCarry);

  // Expected Next Salary (never added to actual cash balance!)
  const pendingUpcomingSorted = [...(state.upcomingSalaries || [])]
    .filter((s) => s.status === 'pending')
    .sort((a, b) => a.expectedDate.localeCompare(b.expectedDate));
  const salaryPayDay = Math.min(31, Math.max(1, state.profile.salaryPayDay || 26));
  const allocateNext = state.profile.allocateSalaryToNextMonth !== false;
  const profileSalaryAmount = Math.max(0, Number(state.profile.expectedMonthlySalary) || 0);
  const profileSalaryCurrency = state.profile.salaryCurrency || dashCurr;

  let expectedNextSalary: ExpectedNextSalaryInfo;
  const computeNextPayDate = () => {
    const todayMonth = todayStr.slice(0, 7);
    const thisMonthPayDate = getDueDateForMonth(todayMonth, salaryPayDay);
    return thisMonthPayDate >= todayStr
      ? thisMonthPayDate
      : getDueDateForMonth(addMonthsToMonthKey(todayMonth, 1), salaryPayDay);
  };
  if (pendingUpcomingSorted.length > 0) {
    const next = pendingUpcomingSorted[0];
    expectedNextSalary = {
      amount: roundMoney(convertCurrency(next.amount, next.currency, dashCurr, state.currencies)),
      currency: dashCurr,
      expectedDate: next.expectedDate,
      budgetMonth: next.monthKey,
      status: 'pending',
      source: 'scheduled',
      record: next,
    };
  } else if (profileSalaryAmount > 0) {
    const nextDate = computeNextPayDate();
    const targetBudgetMonth = getBudgetMonthForSalaryDate(nextDate, allocateNext, salaryPayDay);
    expectedNextSalary = {
      amount: roundMoney(convertCurrency(profileSalaryAmount, profileSalaryCurrency, dashCurr, state.currencies)),
      currency: dashCurr,
      expectedDate: nextDate,
      budgetMonth: targetBudgetMonth,
      status: 'pending',
      source: 'profile',
      record: null,
    };
  } else if (expectedSalaryRecord) {
    expectedNextSalary = {
      amount: roundMoney(
        convertCurrency(expectedSalaryRecord.amount, expectedSalaryRecord.currency, dashCurr, state.currencies)
      ),
      currency: dashCurr,
      expectedDate: expectedSalaryRecord.expectedDate,
      budgetMonth: expectedSalaryRecord.monthKey,
      status: expectedSalaryRecord.status,
      source: 'scheduled',
      record: expectedSalaryRecord,
    };
  } else if (recurringSalaryEntries.length > 0) {
    const latestMk = recurringSalaryEntries[0].monthKey;
    const estAmount = sumMoney(
      recurringSalaryEntries
        .filter((i) => i.monthKey === latestMk)
        .map((i) => roundMoney(convertCurrency(i.totalAmount, i.currency, dashCurr, state.currencies)))
    );
    const nextDate = computeNextPayDate();
    const targetBudgetMonth = getBudgetMonthForSalaryDate(nextDate, allocateNext, salaryPayDay);
    expectedNextSalary = {
      amount: estAmount,
      currency: dashCurr,
      expectedDate: nextDate,
      budgetMonth: targetBudgetMonth,
      status: 'pending',
      source: 'recurring',
      record: null,
    };
  } else if (latestSalaryEntry) {
    const nextDate = computeNextPayDate();
    const targetBudgetMonth = getBudgetMonthForSalaryDate(nextDate, allocateNext, salaryPayDay);
    expectedNextSalary = {
      amount: roundMoney(
        convertCurrency(latestSalaryEntry.totalAmount, latestSalaryEntry.currency, dashCurr, state.currencies)
      ),
      currency: dashCurr,
      expectedDate: nextDate,
      budgetMonth: targetBudgetMonth,
      status: 'pending',
      source: 'latest',
      record: null,
    };
  } else {
    expectedNextSalary = {
      amount: 0,
      currency: dashCurr,
      expectedDate: null,
      budgetMonth: null,
      status: 'unset',
      source: 'none',
      record: null,
    };
  }

  // Locate where user's entered income/expenses/next EMI live when selected month has little or no activity
  const incomeByMonth = new Map<string, number>();
  for (const inc of state.incomes) {
    const val = convertWithHistoricalLock(
      inc.totalAmount,
      inc.currency,
      dashCurr,
      state.currencies,
      inc.exchangeRateToBase
    );
    incomeByMonth.set(inc.monthKey, addMoney(incomeByMonth.get(inc.monthKey) || 0, val));
  }
  const expenseByMonth = new Map<string, number>();
  for (const exp of state.expenses) {
    const val = convertWithHistoricalLock(
      exp.amount,
      exp.currency,
      dashCurr,
      state.currencies,
      exp.exchangeRateToBase
    );
    expenseByMonth.set(exp.monthKey, addMoney(expenseByMonth.get(exp.monthKey) || 0, val));
  }
  for (const cc of state.creditCardTransactions) {
    if (cc.txType !== 'purchase') continue;
    const val = convertWithHistoricalLock(
      cc.amount,
      cc.currency,
      dashCurr,
      state.currencies,
      cc.exchangeRateToBase
    );
    expenseByMonth.set(cc.monthKey, addMoney(expenseByMonth.get(cc.monthKey) || 0, val));
  }
  const incomeMonthsSorted = Array.from(incomeByMonth.keys()).sort((a, b) => b.localeCompare(a));
  const expenseMonthsSorted = Array.from(expenseByMonth.keys()).sort((a, b) => b.localeCompare(a));
  const latestIncomeMonth = incomeMonthsSorted[0] ?? null;
  const latestIncomeAmount = latestIncomeMonth ? incomeByMonth.get(latestIncomeMonth) || 0 : 0;
  const latestExpenseMonth = expenseMonthsSorted[0] ?? null;
  const latestExpenseAmount = latestExpenseMonth ? expenseByMonth.get(latestExpenseMonth) || 0 : 0;
  const otherMonthSet = new Set<string>();
  for (const mk of incomeMonthsSorted) if (mk !== monthKey) otherMonthSet.add(mk);
  for (const mk of expenseMonthsSorted) if (mk !== monthKey) otherMonthSet.add(mk);
  if (nextEmiMonthKey && nextEmiMonthKey !== monthKey && nextEmiMonthTotal > 0) {
    otherMonthSet.add(nextEmiMonthKey);
  }
  const dataPresence = {
    latestIncomeMonth,
    latestIncomeAmount,
    latestExpenseMonth,
    latestExpenseAmount,
    otherMonthsWithData: Array.from(otherMonthSet).sort(),
  };

  // Position Totals: Bank Accounts, Savings, Investments, Loans, Credit Cards, Net Worth
  const totalBankBalance = sumMoney(computedAccounts.map((a) => a.convertedBalance));
  // If user has bank accounts, Available Balance is total cash/bank balance; otherwise cumulative net cash flow
  let availableBalance = totalBankBalance;
  if (computedAccounts.length === 0) {
    const monthsWithEmi = new Set(state.emiPayments.map((p) => p.billingMonth));
    const allInc = sumMoney(
      state.incomes.map((i) =>
        convertWithHistoricalLock(i.totalAmount, i.currency, dashCurr, state.currencies, i.exchangeRateToBase)
      )
    );
    const allExp = sumMoney(
      state.expenses
        .filter(
          (e) =>
            e.paymentMethod !== 'Credit Card' &&
            (!monthsWithEmi.has(e.monthKey) || e.category.toLowerCase() !== 'loan emi')
        )
        .map((e) =>
          convertWithHistoricalLock(e.amount, e.currency, dashCurr, state.currencies, e.exchangeRateToBase)
        )
    );
    const allEmi = sumMoney(
      state.emiPayments.map((p) =>
        convertWithHistoricalLock(p.totalAmount, p.currency, dashCurr, state.currencies, p.exchangeRateToBase)
      )
    );
    const allCcPayments = sumMoney(
      state.creditCardTransactions
        .filter((t) => t.txType === 'bill_payment')
        .map((t) =>
          convertWithHistoricalLock(t.amount, t.currency, dashCurr, state.currencies, t.exchangeRateToBase)
        )
    );
    const allSavingsOut = sumMoney(
      state.savingsContributions
        .filter((s) => s.txType === 'contribution')
        .map((s) =>
          convertWithHistoricalLock(s.amount, s.currency, dashCurr, state.currencies, s.exchangeRateToBase)
        )
    );
    const allSavingsIn = sumMoney(
      state.savingsContributions
        .filter((s) => s.txType === 'withdrawal')
        .map((s) =>
          convertWithHistoricalLock(s.amount, s.currency, dashCurr, state.currencies, s.exchangeRateToBase)
        )
    );
    availableBalance = addMoney(
      subMoney(subMoney(subMoney(subMoney(allInc, allExp), allEmi), allCcPayments), allSavingsOut),
      allSavingsIn
    );
  }

  // Automatic Monthly Budget Snapshot using exact required formula:
  // Remaining Budget = Allocated Salary + Carry Forward - Planned Expenses - Planned EMI
  const budgetLimitTotal = sumMoney(
    monthBudgetsNonEmi.map((b) =>
      roundMoney(convertCurrency(b.limitAmount, b.currency, dashCurr, state.currencies))
    )
  );
  const plannedExpensesRemaining = Math.max(0, subMoney(plannedExpenses, totalMonthlyExpenses));
  const budgetAvailable = addMoney(monthlySalary, carryForward);
  const remainingBudget = subMoney(
    subMoney(budgetAvailable, plannedExpenses),
    totalMonthEmiCommitment
  );
  const exceedsBudget = remainingBudget < 0;
  const budgetDeficit = exceedsBudget ? Math.abs(remainingBudget) : 0;
  const unpaidCommitmentNow = addMoney(plannedExpensesRemaining, upcomingEmiThisMonth);
  const exceedsAvailableCash =
    unpaidCommitmentNow > 0 && unpaidCommitmentNow > Math.max(0, availableBalance);
  const cashShortfall = exceedsAvailableCash
    ? subMoney(unpaidCommitmentNow, Math.max(0, availableBalance))
    : 0;

  const monthlyBudget: MonthlyBudgetSnapshot = {
    monthKey,
    allocatedSalary: monthlySalary,
    additionalIncome,
    carryForward,
    budgetAvailable,
    plannedExpenses,
    plannedExpensesRemaining,
    budgetLimitTotal,
    plannedEmi: totalMonthEmiCommitment,
    upcomingEmi: upcomingEmiThisMonth,
    actualExpenses: totalMonthExpenses,
    remainingBudget,
    exceedsBudget,
    budgetDeficit,
    exceedsAvailableCash,
    cashShortfall,
    priorMonthBreakdown,
  };

  // Deduplicated Central Historical Series (for Dashboard & Reports)
  const sixMonthSeries = [-5, -4, -3, -2, -1, 0].map((offset) =>
    computeMonthActuals(addMonthsToMonthKey(monthKey, offset))
  );
  const selectedYear = monthKey.slice(0, 4) || '2026';
  const selectedYearSeries = Array.from({ length: 12 }, (_, idx) =>
    computeMonthActuals(`${selectedYear}-${String(idx + 1).padStart(2, '0')}`)
  );

  const totalSavingsBalance = sumMoney(
    computedSavings.map((s) =>
      roundMoney(convertCurrency(s.currentSaved, s.currency, dashCurr, state.currencies))
    )
  );
  // Standalone savings (not already counted inside a linked bank account)
  const unlinkedSavingsBalance = sumMoney(
    computedSavings
      .filter((s) => !s.linkedAccountId)
      .map((s) =>
        roundMoney(convertCurrency(s.currentSaved, s.currency, dashCurr, state.currencies))
      )
  );

  const totalInvestmentsValue = sumMoney(
    state.investments.map((inv) =>
      roundMoney(convertCurrency(inv.currentValuation, inv.currency, dashCurr, state.currencies))
    )
  );
  const totalInvestmentsCost = sumMoney(
    state.investments.map((inv) =>
      roundMoney(convertCurrency(inv.purchaseAmount, inv.currency, dashCurr, state.currencies))
    )
  );
  const totalInvestmentsProfit = subMoney(totalInvestmentsValue, totalInvestmentsCost);

  const totalLoanOutstanding = sumMoney(
    computedLoans.map((l) =>
      roundMoney(convertCurrency(l.outstandingBalance, l.currency, dashCurr, state.currencies))
    )
  );
  const totalCreditCardOutstanding = sumMoney(
    computedCards.map((c) =>
      roundMoney(convertCurrency(c.outstandingBalance, c.currency, dashCurr, state.currencies))
    )
  );

  const totalAssets = addMoney(
    addMoney(availableBalance, unlinkedSavingsBalance),
    totalInvestmentsValue
  );
  const totalLiabilities = addMoney(totalLoanOutstanding, totalCreditCardOutstanding);
  const netWorth = subMoney(totalAssets, totalLiabilities);

  // Net Worth History (6-month trajectory derived backwards from current live netWorth using actual monthly cash flows)
  const netWorthHistory: NetWorthHistoryPoint[] = (() => {
    const pts: NetWorthHistoryPoint[] = new Array(sixMonthSeries.length);
    let cursorNw = netWorth;
    for (let i = sixMonthSeries.length - 1; i >= 0; i--) {
      const s = sixMonthSeries[i];
      pts[i] = {
        monthKey: s.monthKey,
        label: s.label,
        netWorth: roundMoney(cursorNw),
      };
      // Subtract this month's net worth change: principal repaid reduces cash AND loan liability equally, so only interest lowers net worth
      const netWorthDelta = addMoney(s.netCashFlow, s.emiPrincipalPaid || 0);
      cursorNw = subMoney(cursorNw, netWorthDelta);
    }
    return pts;
  })();

  // Notifications & Alerts
  const alerts: AppAlert[] = [];
  const prefs = state.profile.notificationPrefs;

  // Upcoming / Due Today / Overdue Loan EMIs
  for (const item of selectedMonthEmiSchedule) {
    if (item.status === 'Paid') continue;
    if (prefs.overdueEmi && item.status === 'Overdue') {
      alerts.push({
        id: `emi-overdue-${item.loanId}-${item.billingMonth}`,
        type: 'emi_overdue',
        severity: 'danger',
        title: `EMI Overdue: ${item.loanName}`,
        detail: `Due ${item.dueDate} (${item.currency} ${item.amount.toLocaleString()})`,
        date: item.dueDate,
      });
    } else if (prefs.upcomingEmi && item.status === 'Due Today') {
      alerts.push({
        id: `emi-today-${item.loanId}-${item.billingMonth}`,
        type: 'emi_due',
        severity: 'warning',
        title: `EMI Due Today: ${item.loanName}`,
        detail: `Due today · ${item.currency} ${item.amount.toLocaleString()}`,
        date: item.dueDate,
      });
    } else if (prefs.upcomingEmi) {
      alerts.push({
        id: `emi-due-${item.loanId}-${item.billingMonth}`,
        type: 'emi_due',
        severity: 'warning',
        title: `Upcoming EMI: ${item.loanName}`,
        detail: `Due ${item.dueDate} · ${item.currency} ${item.amount.toLocaleString()}`,
        date: item.dueDate,
      });
    }
  }

  // Credit Card Payment Due
  if (prefs.creditCardDue) {
    for (const card of computedCards) {
      if (card.outstandingBalance > 0) {
        alerts.push({
          id: `cc-due-${card.id}-${monthKey}`,
          type: 'card_due',
          severity: card.utilizationPct >= 75 ? 'danger' : 'warning',
          title: `Card Due: ${card.bankName} ${card.cardName}`,
          detail: `Outstanding ${card.currency} ${card.outstandingBalance.toLocaleString()} · Due day ${card.paymentDueDay}`,
          date: `${monthKey}-${String(card.paymentDueDay).padStart(2, '0')}`,
        });
      }
    }
  }

  // Budget Limit Alerts
  if (prefs.budgetExceeded) {
    for (const b of state.budgets) {
      if (b.monthKey !== monthKey) continue;
      const spent = catMapLower.get(b.category.toLowerCase()) || 0;
      const limitInDash = roundMoney(
        convertCurrency(b.limitAmount, b.currency, dashCurr, state.currencies)
      );
      const pct = percentOf(spent, limitInDash);
      if (pct >= 100) {
        alerts.push({
          id: `budget-over-${b.id}`,
          type: 'budget_exceeded',
          severity: 'danger',
          title: `Budget Exceeded: ${b.category}`,
          detail: `Spent ${pct.toFixed(0)}% of your ${b.category} monthly budget`,
        });
      } else if (pct >= b.alertThresholdPct) {
        alerts.push({
          id: `budget-warn-${b.id}`,
          type: 'budget_exceeded',
          severity: 'warning',
          title: `Budget Alert: ${b.category}`,
          detail: `Reached ${pct.toFixed(0)}% of your ${b.category} monthly budget`,
        });
      }
    }
  }

  // Salary Received
  if (prefs.salaryReceived && monthlySalary > 0) {
    alerts.push({
      id: `salary-rec-${monthKey}`,
      type: 'salary',
      severity: 'success',
      title: 'Monthly Salary Recorded',
      detail: `Salary recorded for ${monthKey}`,
    });
  }

  // Planned budget warning vs available money
  if (prefs.budgetExceeded && monthlyBudget.exceedsBudget) {
    alerts.push({
      id: `monthly-budget-exceeded-${monthKey}`,
      type: 'budget_exceeded',
      severity: 'danger',
      title: `Planned Budget Exceeds Available Salary`,
      detail: `Deficit of ${dashCurr} ${monthlyBudget.budgetDeficit.toLocaleString()} for ${monthKey}`,
    });
  } else if (prefs.budgetExceeded && monthlyBudget.exceedsAvailableCash) {
    alerts.push({
      id: `cash-shortfall-${monthKey}`,
      type: 'budget_exceeded',
      severity: 'warning',
      title: `Upcoming Payments Exceed Cash Balance`,
      detail: `Short by ${dashCurr} ${monthlyBudget.cashShortfall.toLocaleString()} based on current cash`,
    });
  }

  return {
    computedAccounts,
    computedLoans,
    computedCards,
    computedSavings,
    unifiedTransactions,
    monthlySalary,
    additionalIncome,
    totalMonthIncome,
    directExpensesMonth,
    ccPurchasesMonth,
    monthlyNonEmiExpenses,
    actualNonEmiExpenses,
    recurringPendingForMonth,
    recurringPendingExpensesTotal,
    totalMonthExpenses,
    totalMonthEmiPaid,
    totalMonthSavingsAdded,
    monthlySaveBalance,
    remainingMonthMoney,
    totalEmiPaidAllTime,
    upcomingEmiThisMonth,
    upcomingEmiCountThisMonth,
    totalMonthEmiCommitment,
    overdueEmiTotal,
    overdueEmiCount,
    overdueEmiItems,
    selectedMonthEmiSchedule,
    nextEmiDueDate,
    nextEmiLoanName,
    nextEmiMonthTotal,
    nextEmiMonthCount,
    totalUnpaidEmiAmount,
    totalUnpaidEmiCount,
    totalRemainingInstallments,
    dataPresence,
    monthlyBudget,
    expectedNextSalary,
    salaryComparison,
    monthlyForecast,
    sixMonthSeries,
    selectedYearSeries,
    netWorthHistory,
    totalBankBalance,
    availableBalance,
    totalSavingsBalance,
    totalLoanOutstanding,
    totalCreditCardOutstanding,
    totalInvestmentsValue,
    totalInvestmentsCost,
    totalInvestmentsProfit,
    totalAssets,
    totalLiabilities,
    netWorth,
    expenseCategoryBreakdown,
    alerts: alerts.filter((a) => !state.dismissedAlertIds.includes(a.id)),
  };
}
