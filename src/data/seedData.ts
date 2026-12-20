import { FinanceState, NotificationPrefs, UserProfile } from '../types/finance';
import { DEFAULT_CURRENCIES } from '../utils/currency';

export const DEFAULT_INCOME_CATEGORIES: string[] = [
  'Monthly Salary',
  'Overtime',
  'Business Income',
  'Commission',
  'Other Income',
];

export const DEFAULT_EXPENSE_CATEGORIES: string[] = [
  'Family',
  'Room / Rent',
  'Food',
  'Transport',
  'Shopping',
  'Medical',
  'Utilities',
  'Mobile / Internet',
  'Credit Card',
  'Loan EMI',
  'Personal',
  'Other',
];

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  upcomingEmi: false,
  overdueEmi: false,
  creditCardDue: false,
  budgetExceeded: false,
  salaryReceived: false,
  savingsProgress: false,
};

export const DEFAULT_PROFILE: UserProfile = {
  fullName: 'MY FINANCE User',
  email: '',
  occupation: 'Personal Finance',
  avatarColor: 'navy',
  salaryPayDay: 26,
  monthlySavingsGoal: 1500,
  defaultExpenseCurrency: 'AED',
  showIntroOnStartup: false,
  expectedMonthlySalary: 0,
  salaryCurrency: 'AED',
  allocateSalaryToNextMonth: false,
  notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS },
};

export const STORAGE_KEY = 'my_finance_manager_state_v1';

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function createEmptyState(
  selectedMonth = getCurrentMonthKey(),
  dashboardCurrency = 'AED',
  profile?: Partial<UserProfile>,
  hasSeenIntro = true
): FinanceState {
  return {
    version: 3,
    hasSeenIntro,
    profile: {
      ...DEFAULT_PROFILE,
      defaultExpenseCurrency: dashboardCurrency,
      ...(profile || {}),
      notificationPrefs: {
        ...DEFAULT_NOTIFICATION_PREFS,
        ...(profile?.notificationPrefs || {}),
      },
    },
    dashboardCurrency,
    selectedMonth,
    accounts: [],
    loans: [],
    emiPayments: [],
    creditCards: [],
    creditCardTransactions: [],
    incomes: [],
    upcomingSalaries: [],
    expenses: [],
    budgets: [],
    savingsGoals: [],
    savingsContributions: [],
    investments: [],
    investmentTransactions: [],
    transfers: [],
    financialGoals: [],
    incomeCategories: [...DEFAULT_INCOME_CATEGORIES],
    expenseCategories: [...DEFAULT_EXPENSE_CATEGORIES],
    currencies: DEFAULT_CURRENCIES,
    ratesLastUpdated: null,
    auditLogs: [],
    dismissedAlertIds: [],
  };
}

export function createInitialSeedState(overrides?: {
  hasSeenIntro?: boolean;
  profile?: Partial<UserProfile>;
  dashboardCurrency?: string;
}): FinanceState {
  const currentMonth = '2026-12';
  const prevMonth = '2026-11';
  const dashCurr = overrides?.dashboardCurrency || 'AED';

  return {
    ...createEmptyState(currentMonth, dashCurr, overrides?.profile, overrides?.hasSeenIntro ?? true),
    ratesLastUpdated: '2026-12-13T09:00:00.000Z',
    accounts: [
      {
        id: 'acc-enbd-aed',
        bankName: 'Emirates NBD',
        nickname: 'Salary Current',
        accountType: 'Current',
        currency: 'AED',
        openingBalance: 6400,
        notes: 'Primary UAE salary account',
        createdAt: '2026-01-01T08:00:00.000Z',
      },
      {
        id: 'acc-hdfc-nre',
        bankName: 'HDFC Bank',
        nickname: 'NRE Savings',
        accountType: 'NRE',
        currency: 'INR',
        openingBalance: 145000,
        notes: 'India NRE account for EMI & family support',
        createdAt: '2026-01-01T08:00:00.000Z',
      },
      {
        id: 'acc-cash-aed',
        bankName: 'Cash Wallet',
        nickname: 'Daily Cash',
        accountType: 'Cash',
        currency: 'AED',
        openingBalance: 450,
        createdAt: '2026-01-01T08:00:00.000Z',
      },
    ],
    creditCards: [
      {
        id: 'cc-enbd-go4it',
        cardName: 'Go4it Platinum',
        bankName: 'Emirates NBD',
        creditLimit: 12000,
        openingOutstanding: 1250,
        billingCycleDay: 1,
        statementDay: 18,
        paymentDueDay: 12,
        currency: 'AED',
        notes: 'Primary UAE credit card',
        createdAt: '2026-01-05T08:00:00.000Z',
      },
    ],
    creditCardTransactions: [
      {
        id: 'cctx-dec-1',
        cardId: 'cc-enbd-go4it',
        txType: 'purchase',
        title: 'Carrefour Groceries',
        category: 'Food',
        amount: 240,
        currency: 'AED',
        exchangeRateToBase: 1,
        date: '2026-12-05',
        monthKey: currentMonth,
        notes: 'Weekly household shopping',
        createdAt: '2026-12-05T17:00:00.000Z',
      },
      {
        id: 'cctx-nov-pay',
        cardId: 'cc-enbd-go4it',
        txType: 'bill_payment',
        accountId: 'acc-enbd-aed',
        title: 'Card Bill Settlement',
        category: 'Credit Card Payment',
        amount: 600,
        currency: 'AED',
        exchangeRateToBase: 1,
        date: '2026-11-10',
        monthKey: prevMonth,
        notes: 'Settled from Salary Current',
        createdAt: '2026-11-10T12:00:00.000Z',
      },
    ],
    loans: [
      {
        id: 'loan-personal-inr',
        name: 'Personal Loan',
        lender: 'HDFC Bank',
        loanType: 'Personal Loan',
        originalAmount: 1000000,
        currency: 'INR',
        interestRate: 9.5,
        monthlyEmi: 12940,
        totalTenure: 120,
        emiStartDate: '2026-02-05',
        emiDueDay: 5,
        initialEmisPaid: 9,
        initialPrincipalPaid: 77580,
        initialTotalPaid: 116460,
        notes: 'Primary personal loan tracked in INR',
        createdAt: '2026-02-05T08:00:00.000Z',
      },
      {
        id: 'loan-auto-aed',
        name: 'Car Finance',
        lender: 'Emirates NBD',
        loanType: 'Vehicle Loan',
        originalAmount: 48000,
        currency: 'AED',
        interestRate: 4.2,
        monthlyEmi: 1088,
        totalTenure: 48,
        emiStartDate: '2026-06-10',
        emiDueDay: 10,
        initialEmisPaid: 5,
        initialPrincipalPaid: 4635,
        initialTotalPaid: 5440,
        notes: 'Monthly auto loan deducted in AED',
        createdAt: '2026-06-10T08:00:00.000Z',
      },
    ],
    emiPayments: [
      {
        id: 'emi-nov-personal',
        loanId: 'loan-personal-inr',
        accountId: 'acc-hdfc-nre',
        billingMonth: prevMonth,
        paymentDate: '2026-11-05',
        installmentNumber: 10,
        paymentType: 'emi',
        totalAmount: 12940,
        principalComponent: 5820,
        interestComponent: 7120,
        currency: 'INR',
        exchangeRateToBase: 0.0434,
        isManualSplit: false,
        notes: 'November installment paid from NRE account',
        createdAt: '2026-11-05T10:30:00.000Z',
      },
      {
        id: 'emi-nov-auto',
        loanId: 'loan-auto-aed',
        accountId: 'acc-enbd-aed',
        billingMonth: prevMonth,
        paymentDate: '2026-11-10',
        installmentNumber: 6,
        paymentType: 'emi',
        totalAmount: 1088,
        principalComponent: 936.22,
        interestComponent: 151.78,
        currency: 'AED',
        exchangeRateToBase: 1,
        isManualSplit: false,
        notes: 'Auto-debit November',
        createdAt: '2026-11-10T09:00:00.000Z',
      },
    ],
    incomes: [
      {
        id: 'inc-dec-salary',
        type: 'salary',
        category: 'Monthly Salary',
        monthKey: currentMonth,
        receivedDate: '2026-11-26',
        title: 'Monthly Salary (Dec Budget)',
        currency: 'AED',
        exchangeRateToBase: 1,
        basicSalary: 4200,
        allowances: 1300,
        totalAmount: 5500,
        accountId: 'acc-enbd-aed',
        isRecurring: true,
        notes: 'Received 26 Nov 2026 · Allocated to December 2026 budget',
        createdAt: '2026-11-26T08:00:00.000Z',
      },
      {
        id: 'inc-nov-salary',
        type: 'salary',
        category: 'Monthly Salary',
        monthKey: prevMonth,
        receivedDate: '2026-10-26',
        title: 'Monthly Salary (Nov Budget)',
        currency: 'AED',
        exchangeRateToBase: 1,
        basicSalary: 4200,
        allowances: 1300,
        totalAmount: 5500,
        accountId: 'acc-enbd-aed',
        isRecurring: true,
        notes: 'Received 26 Oct 2026 · Allocated to November 2026 budget',
        createdAt: '2026-10-26T08:00:00.000Z',
      },
      {
        id: 'inc-nov-extra',
        type: 'additional',
        category: 'Overtime',
        monthKey: prevMonth,
        receivedDate: '2026-11-18',
        title: 'Overtime & Bonus',
        currency: 'AED',
        exchangeRateToBase: 1,
        basicSalary: 0,
        allowances: 0,
        totalAmount: 650,
        accountId: 'acc-enbd-aed',
        isRecurring: false,
        notes: 'Weekend shift bonus',
        createdAt: '2026-11-18T14:00:00.000Z',
      },
    ],
    upcomingSalaries: [
      {
        id: 'upsal-dec-2026',
        title: 'Monthly Salary (Dec Budget)',
        monthKey: currentMonth,
        expectedDate: '2026-11-26',
        amount: 5500,
        currency: 'AED',
        status: 'received',
        accountId: 'acc-enbd-aed',
        receivedIncomeId: 'inc-dec-salary',
        notes: 'Received 26 Nov 2026 · December 2026 budget',
        createdAt: '2026-11-26T08:00:00.000Z',
      },
      {
        id: 'upsal-jan-2027',
        title: 'Monthly Salary (Jan Budget)',
        monthKey: '2027-01',
        expectedDate: '2026-12-26',
        amount: 5500,
        currency: 'AED',
        status: 'pending',
        accountId: 'acc-enbd-aed',
        notes: 'Expected 26 Dec 2026 · Automatically assigned to January 2027 budget',
        createdAt: '2026-12-15T08:00:00.000Z',
      },
    ],
    expenses: [
      {
        id: 'exp-dec-rent',
        monthKey: currentMonth,
        date: '2026-12-02',
        category: 'Room / Rent',
        description: 'Monthly studio room rent',
        amount: 850,
        currency: 'AED',
        exchangeRateToBase: 1,
        paymentMethod: 'Bank Transfer',
        accountId: 'acc-enbd-aed',
        isRecurring: true,
        createdAt: '2026-12-02T09:00:00.000Z',
      },
      {
        id: 'exp-dec-food',
        monthKey: currentMonth,
        date: '2026-12-04',
        category: 'Food',
        description: 'Groceries & dining',
        amount: 320,
        currency: 'AED',
        exchangeRateToBase: 1,
        paymentMethod: 'Debit Card',
        accountId: 'acc-enbd-aed',
        createdAt: '2026-12-04T19:00:00.000Z',
      },
      {
        id: 'exp-dec-transport',
        monthKey: currentMonth,
        date: '2026-12-06',
        category: 'Transport',
        description: 'Metro pass & fuel',
        amount: 180,
        currency: 'AED',
        exchangeRateToBase: 1,
        paymentMethod: 'Cash',
        accountId: 'acc-cash-aed',
        createdAt: '2026-12-06T08:30:00.000Z',
      },
      {
        id: 'exp-dec-bills',
        monthKey: currentMonth,
        date: '2026-12-08',
        category: 'Mobile / Internet',
        description: 'Mobile & Wi-Fi bill',
        amount: 200,
        currency: 'AED',
        exchangeRateToBase: 1,
        paymentMethod: 'Bank Transfer',
        accountId: 'acc-enbd-aed',
        isRecurring: true,
        createdAt: '2026-12-08T11:00:00.000Z',
      },
    ],
    budgets: [
      {
        id: 'bud-dec-food',
        category: 'Food',
        monthKey: currentMonth,
        limitAmount: 700,
        currency: 'AED',
        alertThresholdPct: 80,
      },
      {
        id: 'bud-dec-transport',
        category: 'Transport',
        monthKey: currentMonth,
        limitAmount: 300,
        currency: 'AED',
        alertThresholdPct: 80,
      },
    ],
    savingsGoals: [
      {
        id: 'sav-emergency',
        name: 'Emergency Fund',
        goalType: 'Emergency Fund',
        targetAmount: 15000,
        openingSaved: 5200,
        currency: 'AED',
        targetDate: '2027-06-30',
        notes: '6-month safety buffer',
        createdAt: '2026-01-10T08:00:00.000Z',
      },
    ],
    savingsContributions: [
      {
        id: 'sc-dec-1',
        goalId: 'sav-emergency',
        accountId: 'acc-enbd-aed',
        txType: 'contribution',
        amount: 600,
        currency: 'AED',
        exchangeRateToBase: 1,
        date: '2026-12-03',
        monthKey: currentMonth,
        notes: 'Monthly emergency transfer',
        createdAt: '2026-12-03T10:00:00.000Z',
      },
    ],
    investments: [
      {
        id: 'inv-gold-1',
        name: '24K Gold Savings',
        category: 'Gold',
        purchaseDate: '2026-03-15',
        purchaseAmount: 4500,
        currency: 'AED',
        units: 14.2,
        currentValuation: 5120,
        accountId: 'acc-enbd-aed',
        notes: 'Physical gold bars & coins',
        createdAt: '2026-03-15T10:00:00.000Z',
        updatedAt: '2026-12-10T10:00:00.000Z',
      },
      {
        id: 'inv-mf-inr',
        name: 'Nifty 50 Index Fund',
        category: 'Mutual Funds',
        purchaseDate: '2026-04-01',
        purchaseAmount: 90000,
        currency: 'INR',
        units: 410,
        currentValuation: 102500,
        accountId: 'acc-hdfc-nre',
        notes: 'Long-term SIP portfolio',
        createdAt: '2026-04-01T10:00:00.000Z',
        updatedAt: '2026-12-10T10:00:00.000Z',
      },
    ],
    investmentTransactions: [
      {
        id: 'itx-gold-buy',
        investmentId: 'inv-gold-1',
        txType: 'buy',
        amount: 4500,
        units: 14.2,
        currency: 'AED',
        exchangeRateToBase: 1,
        date: '2026-03-15',
        createdAt: '2026-03-15T10:00:00.000Z',
      },
    ],
    transfers: [
      {
        id: 'tr-uae-ind-1',
        fromAccountId: 'acc-enbd-aed',
        toAccountId: 'acc-hdfc-nre',
        transferLabel: 'UAE to India',
        fromAmount: 1000,
        fromCurrency: 'AED',
        toAmount: 22950,
        toCurrency: 'INR',
        exchangeRate: 22.95,
        transferFee: 15,
        date: '2026-12-03',
        monthKey: currentMonth,
        reference: 'REM-20261203',
        notes: 'Monthly remittance to NRE for India EMI & family',
        createdAt: '2026-12-03T14:00:00.000Z',
      },
    ],
    financialGoals: [
      {
        id: 'fg-debt-free',
        name: 'Become Debt-Free',
        category: 'Debt-Free',
        targetAmount: 50000,
        currentAmount: 12500,
        currency: 'AED',
        targetDate: '2028-12-31',
        notes: 'Pay off personal loan & car finance ahead of schedule',
        createdAt: '2026-01-15T08:00:00.000Z',
      },
      {
        id: 'fg-family',
        name: 'Family Home Upgrade',
        category: 'Family',
        targetAmount: 25000,
        currentAmount: 8500,
        currency: 'AED',
        targetDate: '2027-10-01',
        createdAt: '2026-02-01T08:00:00.000Z',
      },
    ],
  };
}

export function normalizeFinanceState(parsed: Partial<FinanceState> | null | undefined): FinanceState {
  if (!parsed || typeof parsed !== 'object') {
    return createEmptyState(getCurrentMonthKey(), 'AED', undefined, false);
  }
  const dashCurr = parsed.dashboardCurrency || 'AED';
  return {
    version: 3,
    hasSeenIntro: typeof parsed.hasSeenIntro === 'boolean' ? parsed.hasSeenIntro : true,
    profile: {
      ...DEFAULT_PROFILE,
      ...(parsed.profile || {}),
      defaultExpenseCurrency: parsed.profile?.defaultExpenseCurrency || dashCurr,
      salaryCurrency: parsed.profile?.salaryCurrency || dashCurr,
      allocateSalaryToNextMonth:
        typeof parsed.profile?.allocateSalaryToNextMonth === 'boolean'
          ? parsed.profile.allocateSalaryToNextMonth
          : false,
      notificationPrefs: {
        ...DEFAULT_NOTIFICATION_PREFS,
        ...(parsed.profile?.notificationPrefs || {}),
      },
    },
    dashboardCurrency: dashCurr,
    selectedMonth: parsed.selectedMonth || getCurrentMonthKey(),
    accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
    loans: Array.isArray(parsed.loans) ? parsed.loans : [],
    emiPayments: Array.isArray(parsed.emiPayments) ? parsed.emiPayments : [],
    creditCards: Array.isArray(parsed.creditCards) ? parsed.creditCards : [],
    creditCardTransactions: Array.isArray(parsed.creditCardTransactions)
      ? parsed.creditCardTransactions
      : [],
    incomes: Array.isArray(parsed.incomes) ? parsed.incomes : [],
    upcomingSalaries: Array.isArray(parsed.upcomingSalaries) ? parsed.upcomingSalaries : [],
    expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
    budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
    savingsGoals: Array.isArray(parsed.savingsGoals) ? parsed.savingsGoals : [],
    savingsContributions: Array.isArray(parsed.savingsContributions)
      ? parsed.savingsContributions
      : [],
    investments: Array.isArray(parsed.investments) ? parsed.investments : [],
    investmentTransactions: Array.isArray(parsed.investmentTransactions)
      ? parsed.investmentTransactions
      : [],
    transfers: Array.isArray(parsed.transfers) ? parsed.transfers : [],
    financialGoals: Array.isArray(parsed.financialGoals) ? parsed.financialGoals : [],
    incomeCategories:
      Array.isArray(parsed.incomeCategories) && parsed.incomeCategories.length > 0
        ? parsed.incomeCategories
        : [...DEFAULT_INCOME_CATEGORIES],
    expenseCategories:
      Array.isArray(parsed.expenseCategories) && parsed.expenseCategories.length > 0
        ? parsed.expenseCategories
        : [...DEFAULT_EXPENSE_CATEGORIES],
    currencies:
      Array.isArray(parsed.currencies) && parsed.currencies.length > 0
        ? parsed.currencies
        : DEFAULT_CURRENCIES,
    ratesLastUpdated: parsed.ratesLastUpdated || null,
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    dismissedAlertIds: Array.isArray(parsed.dismissedAlertIds) ? parsed.dismissedAlertIds : [],
  };
}

export function getStorageKey(uid?: string | null): string {
  return uid ? `my_finance_manager_state_u_${uid}_v1` : STORAGE_KEY;
}

export function hasStoredFinanceState(uid?: string | null): boolean {
  try {
    return Boolean(localStorage.getItem(getStorageKey(uid)));
  } catch {
    return false;
  }
}

export function loadFinanceState(uid?: string | null): FinanceState {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) {
      // Production clean start (no fake transaction records by default)
      return createEmptyState(getCurrentMonthKey(), 'AED', undefined, false);
    }
    const parsed = JSON.parse(raw) as Partial<FinanceState>;
    return normalizeFinanceState(parsed);
  } catch {
    return createEmptyState(getCurrentMonthKey(), 'AED', undefined, false);
  }
}

export function saveFinanceState(state: FinanceState, uid?: string | null): void {
  try {
    localStorage.setItem(getStorageKey(uid), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearFinanceState(uid?: string | null): void {
  try {
    localStorage.removeItem(getStorageKey(uid));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function countUserRecords(s: FinanceState): number {
  return (
    s.loans.length +
    s.emiPayments.length +
    s.incomes.length +
    s.upcomingSalaries.length +
    s.expenses.length +
    s.accounts.length +
    s.creditCards.length +
    s.creditCardTransactions.length +
    s.savingsGoals.length +
    s.savingsContributions.length +
    s.investments.length +
    s.investmentTransactions.length +
    s.transfers.length +
    s.financialGoals.length
  );
}

function mergeById<T extends { id: string }>(primary: T[], secondary: T[]): T[] {
  const seen = new Set(primary.map((item) => item.id));
  const extras = secondary.filter((item) => !seen.has(item.id));
  return [...primary, ...extras];
}

export function mergeFinanceStates(primary: FinanceState, localGuest: FinanceState): FinanceState {
  const mergedExpenseCategories = Array.from(
    new Set([...primary.expenseCategories, ...localGuest.expenseCategories])
  );
  const mergedIncomeCategories = Array.from(
    new Set([...primary.incomeCategories, ...localGuest.incomeCategories])
  );
  const seenBudgetKeys = new Set(
    primary.budgets.map((b) => `${b.monthKey || 'default'}:${b.category}`)
  );
  const extraBudgets = localGuest.budgets.filter(
    (b) => !seenBudgetKeys.has(`${b.monthKey || 'default'}:${b.category}`)
  );
  return {
    ...primary,
    loans: mergeById(primary.loans, localGuest.loans),
    emiPayments: mergeById(primary.emiPayments, localGuest.emiPayments),
    incomes: mergeById(primary.incomes, localGuest.incomes),
    upcomingSalaries: mergeById(primary.upcomingSalaries, localGuest.upcomingSalaries),
    expenses: mergeById(primary.expenses, localGuest.expenses),
    accounts: mergeById(primary.accounts, localGuest.accounts),
    creditCards: mergeById(primary.creditCards, localGuest.creditCards),
    creditCardTransactions: mergeById(
      primary.creditCardTransactions,
      localGuest.creditCardTransactions
    ),
    savingsGoals: mergeById(primary.savingsGoals, localGuest.savingsGoals),
    savingsContributions: mergeById(primary.savingsContributions, localGuest.savingsContributions),
    investments: mergeById(primary.investments, localGuest.investments),
    investmentTransactions: mergeById(
      primary.investmentTransactions,
      localGuest.investmentTransactions
    ),
    transfers: mergeById(primary.transfers, localGuest.transfers),
    financialGoals: mergeById(primary.financialGoals, localGuest.financialGoals),
    budgets: [...primary.budgets, ...extraBudgets],
    incomeCategories: mergedIncomeCategories,
    expenseCategories: mergedExpenseCategories,
  };
}

