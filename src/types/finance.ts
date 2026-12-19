export type CurrencyCode = string;

export interface CurrencyInfo {
  code: CurrencyCode;
  name: string;
  symbol: string;
  locale: string;
  decimals: number;
  /** Units of this currency per 1 USD */
  rateFromUSD: number;
  isCustom?: boolean;
}

export interface NotificationPrefs {
  upcomingEmi: boolean;
  overdueEmi: boolean;
  creditCardDue: boolean;
  budgetExceeded: boolean;
  salaryReceived: boolean;
  savingsProgress: boolean;
}

export interface UserProfile {
  fullName: string;
  email: string;
  occupation: string;
  avatarColor: 'navy' | 'emerald' | 'teal' | 'slate';
  salaryPayDay: number;
  monthlySavingsGoal: number;
  defaultExpenseCurrency: CurrencyCode;
  showIntroOnStartup: boolean;
  /** Expected monthly salary amount for automatic planning & forecasts */
  expectedMonthlySalary?: number;
  /** Currency of the expected monthly salary (defaults to dashboardCurrency) */
  salaryCurrency?: CurrencyCode;
  /** Default bank account where monthly salary is deposited */
  salaryAccountId?: string;
  /** Automatically assign salary received late in a month (e.g. 26th) to next month's budget */
  allocateSalaryToNextMonth?: boolean;
  notificationPrefs: NotificationPrefs;
}

export type AccountType = 'Savings' | 'Current' | 'NRE' | 'NRO' | 'Cash' | 'Other';

export interface BankAccount {
  id: string;
  bankName: string;
  nickname: string;
  accountType: AccountType;
  currency: CurrencyCode;
  openingBalance: number;
  notes?: string;
  createdAt: string;
}

export interface BankAccountComputed extends BankAccount {
  currentBalance: number;
  convertedBalance: number;
}

export type LoanType =
  | 'Personal Loan'
  | 'Bank Loan'
  | 'Family Loan'
  | 'Vehicle Loan'
  | 'Credit Loan'
  | 'Other';

export interface Loan {
  id: string;
  name: string;
  lender: string;
  loanType?: LoanType;
  originalAmount: number;
  currency: CurrencyCode;
  /** Annual interest rate percentage, e.g., 9.5 for 9.5% p.a. */
  interestRate: number;
  monthlyEmi: number;
  totalTenure: number;
  /** YYYY-MM-DD */
  emiStartDate: string;
  /** Day of month EMI is due (1-31) */
  emiDueDay: number;
  /** Number of EMIs already paid before tracking */
  initialEmisPaid: number;
  /** Principal already paid before tracking */
  initialPrincipalPaid: number;
  /** Total cash paid before tracking */
  initialTotalPaid: number;
  notes?: string;
  createdAt: string;
}

export type EmiStatus = 'Paid' | 'Upcoming' | 'Due Today' | 'Overdue';

export interface EmiScheduleItem {
  id: string;
  loanId: string;
  loanName: string;
  lender: string;
  currency: CurrencyCode;
  billingMonth: string; // YYYY-MM
  dueDate: string; // YYYY-MM-DD
  installmentNumber: number;
  amount: number;
  principalComponent: number;
  interestComponent: number;
  convertedAmount: number;
  status: EmiStatus;
  paidPayment?: EmiPayment;
}

export interface LoanComputed extends Loan {
  emisPaid: number;
  emisRemaining: number;
  outstandingBalance: number;
  totalPaid: number;
  totalPrincipalPaid: number;
  totalInterestPaid: number;
  progressPercent: number;
  status: 'Active' | 'Closed';
  nextInstallmentNumber: number;
  nextEmiDueDate: string | null;
  selectedMonthDueDate: string;
  selectedMonthEmiStatus: EmiStatus | 'Closed';
}

export type SalaryStatus = 'pending' | 'received';

export interface UpcomingSalary {
  id: string;
  title: string;
  /** YYYY-MM month this expected salary belongs to */
  monthKey: string;
  /** YYYY-MM-DD expected receipt date */
  expectedDate: string;
  amount: number;
  currency: CurrencyCode;
  status: SalaryStatus;
  accountId?: string;
  /** Linked IncomeEntry id created when marked as received */
  receivedIncomeId?: string;
  notes?: string;
  createdAt: string;
}

export type EmiPaymentType = 'emi' | 'partial' | 'extra_principal' | 'early_settlement';

export interface EmiPayment {
  id: string;
  loanId: string;
  accountId?: string;
  /** YYYY-MM billing month this EMI covers */
  billingMonth: string;
  /** YYYY-MM-DD actual payment date */
  paymentDate: string;
  installmentNumber: number;
  paymentType?: EmiPaymentType;
  totalAmount: number;
  principalComponent: number;
  interestComponent: number;
  currency: CurrencyCode;
  /** Historical rate to AED locked when recorded */
  exchangeRateToBase?: number;
  isManualSplit: boolean;
  notes?: string;
  createdAt: string;
}

export type IncomeType = 'salary' | 'additional';

export interface IncomeEntry {
  id: string;
  type: IncomeType;
  category?: string;
  /** YYYY-MM month this income belongs to */
  monthKey: string;
  /** YYYY-MM-DD received date */
  receivedDate: string;
  title: string;
  currency: CurrencyCode;
  exchangeRateToBase?: number;
  basicSalary: number;
  allowances: number;
  totalAmount: number;
  accountId?: string;
  isRecurring?: boolean;
  notes?: string;
  createdAt: string;
}

export type PaymentMethod = 'Bank Transfer' | 'Debit Card' | 'Cash' | 'Credit Card' | 'UPI / Wallet' | 'Other';

export interface ExpenseEntry {
  id: string;
  monthKey: string;
  date: string;
  category: string;
  description: string;
  amount: number;
  currency: CurrencyCode;
  exchangeRateToBase?: number;
  paymentMethod?: PaymentMethod;
  accountId?: string;
  creditCardId?: string;
  isRecurring?: boolean;
  receiptName?: string;
  notes?: string;
  createdAt: string;
}

export interface BudgetLimit {
  id: string;
  category: string;
  monthKey: string;
  limitAmount: number;
  currency: CurrencyCode;
  alertThresholdPct: number;
}

export interface CreditCard {
  id: string;
  cardName: string;
  bankName: string;
  creditLimit: number;
  openingOutstanding: number;
  billingCycleDay: number;
  statementDay: number;
  paymentDueDay: number;
  currency: CurrencyCode;
  notes?: string;
  createdAt: string;
}

export interface CreditCardComputed extends CreditCard {
  outstandingBalance: number;
  availableCredit: number;
  utilizationPct: number;
  totalPurchases: number;
  totalPayments: number;
}

export interface CreditCardTransaction {
  id: string;
  cardId: string;
  txType: 'purchase' | 'bill_payment';
  /** Paying bank account for bill_payment */
  accountId?: string;
  title: string;
  category: string;
  amount: number;
  currency: CurrencyCode;
  exchangeRateToBase?: number;
  date: string;
  monthKey: string;
  notes?: string;
  createdAt: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  goalType: 'Savings Goal' | 'Emergency Fund';
  targetAmount: number;
  openingSaved: number;
  currency: CurrencyCode;
  targetDate: string;
  linkedAccountId?: string;
  notes?: string;
  createdAt: string;
}

export interface SavingsGoalComputed extends SavingsGoal {
  currentSaved: number;
  remainingAmount: number;
  progressPercent: number;
}

export interface SavingsContribution {
  id: string;
  goalId: string;
  accountId?: string;
  txType: 'contribution' | 'withdrawal';
  amount: number;
  currency: CurrencyCode;
  exchangeRateToBase?: number;
  date: string;
  monthKey: string;
  notes?: string;
  createdAt: string;
}

export type InvestmentCategory =
  | 'Stocks'
  | 'ETFs'
  | 'Mutual Funds'
  | 'Gold'
  | 'Fixed Deposits'
  | 'Other';

export interface InvestmentItem {
  id: string;
  name: string;
  category: InvestmentCategory;
  purchaseDate: string;
  purchaseAmount: number;
  currency: CurrencyCode;
  units: number;
  currentValuation: number;
  accountId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvestmentTransaction {
  id: string;
  investmentId: string;
  txType: 'buy' | 'sell' | 'valuation_update';
  amount: number;
  units: number;
  currency: CurrencyCode;
  exchangeRateToBase?: number;
  date: string;
  notes?: string;
  createdAt: string;
}

export type TransferLabel =
  | 'Own Bank Transfer'
  | 'UAE to India'
  | 'India to UAE'
  | 'Cash Transfer'
  | 'Other';

export interface MoneyTransfer {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  transferLabel: TransferLabel;
  fromAmount: number;
  fromCurrency: CurrencyCode;
  toAmount: number;
  toCurrency: CurrencyCode;
  exchangeRate: number;
  transferFee: number;
  date: string;
  monthKey: string;
  reference?: string;
  notes?: string;
  createdAt: string;
}

export type FinancialGoalCategory =
  | 'Debt-Free'
  | 'Buy a Car'
  | 'Emergency Savings'
  | 'Family'
  | 'Investment Target'
  | 'Other';

export interface FinancialGoal {
  id: string;
  name: string;
  category: FinancialGoalCategory;
  targetAmount: number;
  currentAmount: number;
  currency: CurrencyCode;
  targetDate: string;
  notes?: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface AppAlert {
  id: string;
  type: 'emi_due' | 'emi_overdue' | 'card_due' | 'budget_exceeded' | 'salary' | 'savings';
  severity: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  detail: string;
  date?: string;
}

export type UnifiedTxType =
  | 'income'
  | 'expense'
  | 'loan_payment'
  | 'credit_card_purchase'
  | 'credit_card_payment'
  | 'savings_contribution'
  | 'savings_withdrawal'
  | 'investment_purchase'
  | 'investment_sale'
  | 'transfer';

export interface UnifiedTransaction {
  id: string;
  sourceId: string;
  txType: UnifiedTxType;
  date: string;
  monthKey: string;
  title: string;
  category: string;
  amount: number;
  currency: CurrencyCode;
  convertedAmount: number;
  accountId?: string;
  accountLabel?: string;
  direction: 'in' | 'out' | 'neutral';
  notes?: string;
}

export type NavSection =
  | 'dashboard'
  | 'transactions'
  | 'loans'
  | 'emi-payments'
  | 'income'
  | 'expenses'
  | 'cards'
  | 'accounts'
  | 'savings'
  | 'investments'
  | 'transfers'
  | 'goals'
  | 'currencies'
  | 'reports'
  | 'profile';

export interface FinanceState {
  version: number;
  hasSeenIntro: boolean;
  profile: UserProfile;
  dashboardCurrency: CurrencyCode;
  selectedMonth: string; // YYYY-MM
  accounts: BankAccount[];
  loans: Loan[];
  emiPayments: EmiPayment[];
  creditCards: CreditCard[];
  creditCardTransactions: CreditCardTransaction[];
  incomes: IncomeEntry[];
  upcomingSalaries: UpcomingSalary[];
  expenses: ExpenseEntry[];
  budgets: BudgetLimit[];
  savingsGoals: SavingsGoal[];
  savingsContributions: SavingsContribution[];
  investments: InvestmentItem[];
  investmentTransactions: InvestmentTransaction[];
  transfers: MoneyTransfer[];
  financialGoals: FinancialGoal[];
  incomeCategories: string[];
  expenseCategories: string[];
  currencies: CurrencyInfo[];
  ratesLastUpdated: string | null;
  auditLogs: AuditLogEntry[];
  dismissedAlertIds: string[];
}
