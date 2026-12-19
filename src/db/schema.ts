import {
  boolean,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. profiles (user account & preferences, linked to Firebase Auth UID)
export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().default(''),
  fullName: text('full_name').notNull().default('MY FINANCE User'),
  occupation: text('occupation').notNull().default('Personal Finance'),
  avatarColor: text('avatar_color').notNull().default('navy'),
  dashboardCurrency: text('dashboard_currency').notNull().default('AED'),
  defaultExpenseCurrency: text('default_expense_currency').notNull().default('AED'),
  salaryPayDay: integer('salary_pay_day').notNull().default(1),
  monthlySavingsGoal: numeric('monthly_savings_goal', { precision: 18, scale: 2 })
    .notNull()
    .default('1500.00'),
  showIntroOnStartup: boolean('show_intro_on_startup').notNull().default(false),
  pinHash: text('pin_hash'),
  notificationPrefs: text('notification_prefs').notNull().default('{}'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. currencies
export const currencies = pgTable(
  'currencies',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    symbol: text('symbol').notNull(),
    locale: text('locale').notNull().default('en-US'),
    decimals: integer('decimals').notNull().default(2),
    rateFromUsd: numeric('rate_from_usd', { precision: 18, scale: 6 }).notNull().default('1.000000'),
    isCustom: boolean('is_custom').notNull().default(false),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('currencies_user_code_idx').on(table.userId, table.code)]
);

// 3. exchange_rates (historical rate snapshots)
export const exchangeRates = pgTable('exchange_rates', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  baseCode: text('base_code').notNull().default('USD'),
  quoteCode: text('quote_code').notNull(),
  rate: numeric('rate', { precision: 18, scale: 6 }).notNull(),
  source: text('source').notNull().default('manual'),
  recordedAt: timestamp('recorded_at').defaultNow().notNull(),
});

// 4. accounts (bank accounts & cash wallets)
export const accounts = pgTable('accounts', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  bankName: text('bank_name').notNull(),
  nickname: text('nickname').notNull(),
  accountType: text('account_type').notNull().default('Savings'),
  currency: text('currency').notNull().default('AED'),
  openingBalance: numeric('opening_balance', { precision: 18, scale: 2 }).notNull().default('0.00'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. income_categories
export const incomeCategories = pgTable('income_categories', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  isDefault: boolean('is_default').notNull().default(false),
});

// 6. expense_categories
export const expenseCategories = pgTable('expense_categories', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  isDefault: boolean('is_default').notNull().default(false),
});

// 7. budgets
export const budgets = pgTable('budgets', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull(),
  monthKey: text('month_key').notNull(),
  limitAmount: numeric('limit_amount', { precision: 18, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('AED'),
  alertThresholdPct: integer('alert_threshold_pct').notNull().default(80),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 8. loans
export const loans = pgTable('loans', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  lender: text('lender').notNull(),
  loanType: text('loan_type').notNull().default('Personal Loan'),
  originalAmount: numeric('original_amount', { precision: 18, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('AED'),
  interestRate: numeric('interest_rate', { precision: 8, scale: 4 }).notNull().default('0.0000'),
  monthlyEmi: numeric('monthly_emi', { precision: 18, scale: 2 }).notNull(),
  totalTenure: integer('total_tenure').notNull(),
  emiStartDate: text('emi_start_date').notNull(),
  emiDueDay: integer('emi_due_day').notNull().default(5),
  initialEmisPaid: integer('initial_emis_paid').notNull().default(0),
  initialPrincipalPaid: numeric('initial_principal_paid', { precision: 18, scale: 2 })
    .notNull()
    .default('0.00'),
  initialTotalPaid: numeric('initial_total_paid', { precision: 18, scale: 2 })
    .notNull()
    .default('0.00'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 9. loan_installments
export const loanInstallments = pgTable('loan_installments', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  loanId: text('loan_id')
    .references(() => loans.id, { onDelete: 'cascade' })
    .notNull(),
  installmentNumber: integer('installment_number').notNull(),
  dueDate: text('due_date').notNull(),
  emiAmount: numeric('emi_amount', { precision: 18, scale: 2 }).notNull(),
  principalAmount: numeric('principal_amount', { precision: 18, scale: 2 }).notNull(),
  interestAmount: numeric('interest_amount', { precision: 18, scale: 2 }).notNull(),
  status: text('status').notNull().default('upcoming'),
});

// 10. loan_payments
export const loanPayments = pgTable('loan_payments', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  loanId: text('loan_id')
    .references(() => loans.id, { onDelete: 'cascade' })
    .notNull(),
  accountId: text('account_id'),
  billingMonth: text('billing_month').notNull(),
  paymentDate: text('payment_date').notNull(),
  installmentNumber: integer('installment_number').notNull(),
  paymentType: text('payment_type').notNull().default('emi'),
  totalAmount: numeric('total_amount', { precision: 18, scale: 2 }).notNull(),
  principalComponent: numeric('principal_component', { precision: 18, scale: 2 }).notNull(),
  interestComponent: numeric('interest_component', { precision: 18, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('AED'),
  exchangeRateToBase: numeric('exchange_rate_to_base', { precision: 18, scale: 6 })
    .notNull()
    .default('1.000000'),
  isManualSplit: boolean('is_manual_split').notNull().default(false),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 11. credit_cards
export const creditCards = pgTable('credit_cards', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  cardName: text('card_name').notNull(),
  bankName: text('bank_name').notNull(),
  creditLimit: numeric('credit_limit', { precision: 18, scale: 2 }).notNull(),
  openingOutstanding: numeric('opening_outstanding', { precision: 18, scale: 2 })
    .notNull()
    .default('0.00'),
  billingCycleDay: integer('billing_cycle_day').notNull().default(1),
  statementDay: integer('statement_day').notNull().default(20),
  paymentDueDay: integer('payment_due_day').notNull().default(5),
  currency: text('currency').notNull().default('AED'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 12. credit_card_transactions
export const creditCardTransactions = pgTable('credit_card_transactions', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  cardId: text('card_id')
    .references(() => creditCards.id, { onDelete: 'cascade' })
    .notNull(),
  txType: text('tx_type').notNull().default('purchase'),
  accountId: text('account_id'),
  title: text('title').notNull(),
  category: text('category').notNull().default('Other'),
  amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('AED'),
  exchangeRateToBase: numeric('exchange_rate_to_base', { precision: 18, scale: 6 })
    .notNull()
    .default('1.000000'),
  date: text('date').notNull(),
  monthKey: text('month_key').notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. savings_goals
export const savingsGoals = pgTable('savings_goals', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  goalType: text('goal_type').notNull().default('Savings Goal'),
  targetAmount: numeric('target_amount', { precision: 18, scale: 2 }).notNull(),
  openingSaved: numeric('opening_saved', { precision: 18, scale: 2 }).notNull().default('0.00'),
  currency: text('currency').notNull().default('AED'),
  targetDate: text('target_date').notNull(),
  linkedAccountId: text('linked_account_id'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. savings_contributions
export const savingsContributions = pgTable('savings_contributions', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  goalId: text('goal_id')
    .references(() => savingsGoals.id, { onDelete: 'cascade' })
    .notNull(),
  accountId: text('account_id'),
  txType: text('tx_type').notNull().default('contribution'),
  amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('AED'),
  exchangeRateToBase: numeric('exchange_rate_to_base', { precision: 18, scale: 6 })
    .notNull()
    .default('1.000000'),
  date: text('date').notNull(),
  monthKey: text('month_key').notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 15. investments
export const investments = pgTable('investments', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  category: text('category').notNull().default('Stocks'),
  purchaseDate: text('purchase_date').notNull(),
  purchaseAmount: numeric('purchase_amount', { precision: 18, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('AED'),
  units: numeric('units', { precision: 18, scale: 6 }).notNull().default('1.000000'),
  currentValuation: numeric('current_valuation', { precision: 18, scale: 2 }).notNull(),
  accountId: text('account_id'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 16. investment_transactions
export const investmentTransactions = pgTable('investment_transactions', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  investmentId: text('investment_id')
    .references(() => investments.id, { onDelete: 'cascade' })
    .notNull(),
  txType: text('tx_type').notNull().default('buy'),
  amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
  units: numeric('units', { precision: 18, scale: 6 }).notNull().default('0.000000'),
  currency: text('currency').notNull().default('AED'),
  exchangeRateToBase: numeric('exchange_rate_to_base', { precision: 18, scale: 6 })
    .notNull()
    .default('1.000000'),
  date: text('date').notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 17. transfers
export const transfers = pgTable('transfers', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  fromAccountId: text('from_account_id').notNull(),
  toAccountId: text('to_account_id').notNull(),
  transferLabel: text('transfer_label').notNull().default('Own Bank Transfer'),
  fromAmount: numeric('from_amount', { precision: 18, scale: 2 }).notNull(),
  fromCurrency: text('from_currency').notNull().default('AED'),
  toAmount: numeric('to_amount', { precision: 18, scale: 2 }).notNull(),
  toCurrency: text('to_currency').notNull().default('AED'),
  exchangeRate: numeric('exchange_rate', { precision: 18, scale: 6 }).notNull().default('1.000000'),
  transferFee: numeric('transfer_fee', { precision: 18, scale: 2 }).notNull().default('0.00'),
  date: text('date').notNull(),
  monthKey: text('month_key').notNull(),
  reference: text('reference'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 18. financial_goals
export const financialGoals = pgTable('financial_goals', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  category: text('category').notNull().default('Savings'),
  targetAmount: numeric('target_amount', { precision: 18, scale: 2 }).notNull(),
  currentAmount: numeric('current_amount', { precision: 18, scale: 2 }).notNull().default('0.00'),
  currency: text('currency').notNull().default('AED'),
  targetDate: text('target_date').notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 19. transactions (unified income & expense entries + ledger links)
export const transactions = pgTable('transactions', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  txType: text('tx_type').notNull(), // income | expense
  incomeSubType: text('income_sub_type'), // salary | additional
  monthKey: text('month_key').notNull(),
  date: text('date').notNull(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
  basicSalary: numeric('basic_salary', { precision: 18, scale: 2 }).notNull().default('0.00'),
  allowances: numeric('allowances', { precision: 18, scale: 2 }).notNull().default('0.00'),
  currency: text('currency').notNull().default('AED'),
  exchangeRateToBase: numeric('exchange_rate_to_base', { precision: 18, scale: 6 })
    .notNull()
    .default('1.000000'),
  paymentMethod: text('payment_method').notNull().default('Bank Transfer'),
  accountId: text('account_id'),
  creditCardId: text('credit_card_id'),
  isRecurring: boolean('is_recurring').notNull().default(false),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 20. reminders
export const reminders = pgTable('reminders', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  reminderType: text('reminder_type').notNull().default('emi'),
  dueDate: text('due_date').notNull(),
  amount: numeric('amount', { precision: 18, scale: 2 }).notNull().default('0.00'),
  currency: text('currency').notNull().default('AED'),
  isRead: boolean('is_read').notNull().default(false),
  isEnabled: boolean('is_enabled').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 21. attachments
export const attachments = pgTable('attachments', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  transactionId: text('transaction_id')
    .references(() => transactions.id, { onDelete: 'cascade' })
    .notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull().default('image/jpeg'),
  sizeBytes: integer('size_bytes').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 22. audit_logs
export const auditLogs = pgTable('audit_logs', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  summary: text('summary').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
