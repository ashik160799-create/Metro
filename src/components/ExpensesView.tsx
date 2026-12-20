import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Paperclip,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_EXPENSE_CATEGORIES } from '../data/seedData';
import {
  BudgetLimit,
  CreditCardTransaction,
  CurrencyCode,
  ExpenseEntry,
  FinanceState,
  PaymentMethod,
} from '../types/finance';
import { convertCurrency, formatDualMoney, formatMoney } from '../utils/currency';
import { addMoney, percentOf, roundMoney, subMoney, sumMoney } from '../utils/decimal';
import { getCurrentRateToAed, getPendingRecurringExpensesForMonth } from '../utils/financeEngine';
import { formatMonthLabel, getTodayDateString } from '../utils/loanMath';

interface ExpensesViewProps {
  state: FinanceState;
  openModalSignal?: number;
  onSaveExpense: (entry: Omit<ExpenseEntry, 'id' | 'createdAt'>, editingId?: string) => void;
  onSaveCreditCardPurchase: (tx: Omit<CreditCardTransaction, 'id' | 'createdAt'>) => void;
  onDeleteExpense: (entry: ExpenseEntry) => void;
  onAddPendingRecurring?: (template: ExpenseEntry) => void;
  onAddAllPendingRecurring?: (templates: ExpenseEntry[]) => void;
  onStopRecurring?: (template: ExpenseEntry) => void;
  onAddCategory: (category: string) => void;
  onDeleteCategory: (category: string) => void;
  onSaveBudget: (budget: Omit<BudgetLimit, 'id'>) => void;
  onDeleteBudget: (budgetId: string) => void;
  onNavigateToEmi: () => void;
}

const PAYMENT_METHODS: PaymentMethod[] = [
  'Bank Transfer',
  'Debit Card',
  'Cash',
  'Credit Card',
  'UPI / Wallet',
  'Other',
];

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  state,
  openModalSignal,
  onSaveExpense,
  onSaveCreditCardPurchase,
  onDeleteExpense,
  onAddPendingRecurring,
  onAddAllPendingRecurring,
  onStopRecurring,
  onAddCategory,
  onDeleteCategory,
  onSaveBudget,
  onDeleteBudget,
  onNavigateToEmi,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ExpenseEntry | null>(null);
  const [category, setCategory] = useState('Food');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(
    state.profile.defaultExpenseCurrency || state.dashboardCurrency
  );
  const [date, setDate] = useState(`${state.selectedMonth}-01`);
  const [monthKey, setMonthKey] = useState(state.selectedMonth);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Bank Transfer');
  const [accountId, setAccountId] = useState('');
  const [creditCardId, setCreditCardId] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [receiptName, setReceiptName] = useState('');
  const [notes, setNotes] = useState('');

  // Search & category filter
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [newCatName, setNewCatName] = useState('');
  const [showCatManager, setShowCatManager] = useState(false);

  // Budget form
  const [budgetCat, setBudgetCat] = useState('Food');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [budgetThreshold, setBudgetThreshold] = useState('80');

  const dashCurr = state.dashboardCurrency;
  const activeMonth = state.selectedMonth;
  const monthLabel = formatMonthLabel(activeMonth);

  useEffect(() => {
    if (openModalSignal && openModalSignal > 0) {
      openAddModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openModalSignal]);

  const openAddModal = () => {
    setEditingEntry(null);
    setCategory(state.expenseCategories[0] || 'Food');
    setDescription('');
    setAmount('');
    const defCurr = state.profile.defaultExpenseCurrency || state.dashboardCurrency;
    setCurrency(defCurr);
    const today = getTodayDateString();
    setDate(today.startsWith(activeMonth) ? today : `${activeMonth}-01`);
    setMonthKey(activeMonth);
    setPaymentMethod('Bank Transfer');
    setAccountId(
      state.accounts.find((a) => a.currency === defCurr)?.id || state.accounts[0]?.id || ''
    );
    setCreditCardId(state.creditCards[0]?.id || '');
    setIsRecurring(false);
    setReceiptName('');
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (entry: ExpenseEntry) => {
    setEditingEntry(entry);
    setCategory(entry.category);
    setDescription(entry.description);
    setAmount(String(entry.amount));
    setCurrency(entry.currency);
    setDate(entry.date);
    setMonthKey(entry.monthKey);
    setPaymentMethod(entry.paymentMethod || 'Bank Transfer');
    setAccountId(entry.accountId || '');
    setCreditCardId(entry.creditCardId || '');
    setIsRecurring(Boolean(entry.isRecurring));
    setReceiptName(entry.receiptName || '');
    setNotes(entry.notes || '');
    setModalOpen(true);
  };

  const monthExpenses = useMemo(
    () =>
      state.expenses
        .filter((e) => e.monthKey === activeMonth)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.expenses, activeMonth]
  );

  const monthCcPurchases = useMemo(
    () =>
      state.creditCardTransactions.filter(
        (t) => t.monthKey === activeMonth && t.txType === 'purchase'
      ),
    [state.creditCardTransactions, activeMonth]
  );

  const monthEmis = useMemo(
    () => state.emiPayments.filter((p) => p.billingMonth === activeMonth),
    [state.emiPayments, activeMonth]
  );

  const pendingRecurring = useMemo(
    () => getPendingRecurringExpensesForMonth(state.expenses, activeMonth),
    [state.expenses, activeMonth]
  );

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthExpenses.filter((e) => {
      if (categoryFilter !== 'ALL' && e.category !== categoryFilter) return false;
      if (q && !e.description.toLowerCase().includes(q) && !e.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [monthExpenses, search, categoryFilter]);

  const monthTotals = useMemo(() => {
    const income = sumMoney(
      state.incomes
        .filter((i) => i.monthKey === activeMonth)
        .map((i) => roundMoney(convertCurrency(i.totalAmount, i.currency, dashCurr, state.currencies)))
    );
    const emiTotal = sumMoney(
      monthEmis.map((p) =>
        roundMoney(convertCurrency(p.totalAmount, p.currency, dashCurr, state.currencies))
      )
    );
    const effectiveDirectExpenses =
      emiTotal > 0
        ? monthExpenses.filter((e) => e.category.toLowerCase() !== 'loan emi')
        : monthExpenses;
    const directExp = sumMoney(
      effectiveDirectExpenses.map((e) =>
        roundMoney(convertCurrency(e.amount, e.currency, dashCurr, state.currencies))
      )
    );
    const ccExp = sumMoney(
      monthCcPurchases.map((t) =>
        roundMoney(convertCurrency(t.amount, t.currency, dashCurr, state.currencies))
      )
    );
    const totalSpent = addMoney(addMoney(directExp, ccExp), emiTotal);
    return {
      income,
      directExp,
      ccExp,
      emiTotal,
      totalSpent,
      remaining: subMoney(income, totalSpent),
    };
  }, [state.incomes, monthExpenses, monthCcPurchases, monthEmis, activeMonth, dashCurr, state.currencies]);

  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>();
    const effectiveDirectExpenses =
      monthTotals.emiTotal > 0
        ? monthExpenses.filter((e) => e.category.toLowerCase() !== 'loan emi')
        : monthExpenses;
    effectiveDirectExpenses.forEach((e) => {
      const val = roundMoney(convertCurrency(e.amount, e.currency, dashCurr, state.currencies));
      const key = e.category.toLowerCase();
      map.set(key, addMoney(map.get(key) || 0, val));
    });
    monthCcPurchases.forEach((t) => {
      const val = roundMoney(convertCurrency(t.amount, t.currency, dashCurr, state.currencies));
      const key = (t.category || 'Credit Card').toLowerCase();
      map.set(key, addMoney(map.get(key) || 0, val));
    });
    if (monthTotals.emiTotal > 0) {
      map.set('loan emi', addMoney(map.get('loan emi') || 0, monthTotals.emiTotal));
    }
    return map;
  }, [monthExpenses, monthCcPurchases, monthTotals.emiTotal, dashCurr, state.currencies]);

  const monthBudgets = useMemo(
    () => state.budgets.filter((b) => b.monthKey === activeMonth),
    [state.budgets, activeMonth]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = roundMoney(parseFloat(amount) || 0);
    if (!description.trim() || amt <= 0) return;

    // If paying by a tracked Credit Card (new entry), record as credit card purchase so it never double-counts!
    if (!editingEntry && paymentMethod === 'Credit Card' && creditCardId) {
      onSaveCreditCardPurchase({
        cardId: creditCardId,
        txType: 'purchase',
        title: description.trim(),
        category,
        amount: amt,
        currency,
        exchangeRateToBase: getCurrentRateToAed(currency, state.currencies),
        date,
        monthKey,
        notes: notes.trim() || undefined,
      });
      setModalOpen(false);
      return;
    }

    onSaveExpense(
      {
        monthKey,
        date,
        category,
        description: description.trim(),
        amount: amt,
        currency,
        exchangeRateToBase: getCurrentRateToAed(currency, state.currencies),
        paymentMethod,
        accountId: paymentMethod !== 'Credit Card' ? accountId || undefined : undefined,
        creditCardId: paymentMethod === 'Credit Card' ? creditCardId || undefined : undefined,
        isRecurring,
        receiptName: receiptName || undefined,
        notes: notes.trim() || undefined,
      },
      editingEntry?.id
    );
    setModalOpen(false);
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const lim = roundMoney(parseFloat(budgetLimit) || 0);
    if (lim <= 0) return;
    onSaveBudget({
      category: budgetCat,
      monthKey: activeMonth,
      limitAmount: lim,
      currency: dashCurr,
      alertThresholdPct: Math.min(100, Math.max(50, parseInt(budgetThreshold, 10) || 80)),
    });
    setBudgetLimit('');
    setBudgetModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">Monthly Expenses</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Track daily spending, budgets, and categories for {monthLabel}. Card bill payments are never double-counted.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBudgetModalOpen(true)}
            className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-[#0B1F3A]"
          >
            Set Budget Limit
          </button>
          <button
            type="button"
            onClick={() => setShowCatManager((v) => !v)}
            className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-[#0B1F3A] inline-flex items-center gap-1.5"
          >
            <Tag className="w-3.5 h-3.5 text-emerald-700" />
            <span>Categories</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[44px] px-4 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-3xl p-4">
          <p className="text-xs text-slate-600">Bank &amp; Cash Expenses</p>
          <p className="font-num text-lg font-bold text-red-600 mt-0.5">
            {formatMoney(monthTotals.directExp, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-3xl p-4">
          <p className="text-xs text-slate-600">Card Spends + EMIs</p>
          <p className="font-num text-lg font-bold text-[#0B1F3A] mt-0.5">
            {formatMoney(addMoney(monthTotals.ccExp, monthTotals.emiTotal), dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-3xl p-4">
          <p className="text-xs text-slate-600">Total Month Spending</p>
          <p className="font-num text-lg font-bold text-red-600 mt-0.5">
            {formatMoney(monthTotals.totalSpent, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
          </p>
        </div>
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-3xl p-4">
          <p className="text-xs font-medium text-emerald-900">Salary Left After Expenses</p>
          <p
            className={`font-num text-lg font-bold mt-0.5 ${
              monthTotals.remaining >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatMoney(monthTotals.remaining, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
          </p>
        </div>
      </section>

      {/* Budget Limits & Alerts */}
      {monthBudgets.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
          <h2 className="text-base font-bold text-[#0B1F3A]">Monthly Budgets · {monthLabel}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {monthBudgets.map((b) => {
              const spent = spentByCategory.get(b.category.toLowerCase()) || 0;
              const limitInDash = roundMoney(
                convertCurrency(b.limitAmount, b.currency, dashCurr, state.currencies)
              );
              const pct = percentOf(spent, limitInDash);
              const over = pct >= 100;
              const warn = !over && pct >= b.alertThresholdPct;
              return (
                <div
                  key={b.id}
                  className={`p-3.5 rounded-2xl border ${
                    over
                      ? 'bg-red-50/60 border-red-200'
                      : warn
                      ? 'bg-amber-50/60 border-amber-200'
                      : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0B1F3A] flex items-center gap-1.5">
                      {(over || warn) && (
                        <AlertTriangle
                          className={`w-3.5 h-3.5 ${over ? 'text-red-600' : 'text-amber-600'}`}
                        />
                      )}
                      {b.category}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteBudget(b.id)}
                      aria-label={`Remove ${b.category} budget`}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white mt-2 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        over ? 'bg-red-600' : warn ? 'bg-amber-500' : 'bg-emerald-600'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-num mt-1.5 text-slate-600">
                    <span>
                      Spent {formatMoney(spent, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                    </span>
                    <span>
                      Limit {formatMoney(limitInDash, dashCurr, state.currencies, { hideDecimalsIfWhole: true })} ({pct.toFixed(0)}%)
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Custom Category Manager */}
      {showCatManager && (
        <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0B1F3A]">Manage Expense Categories</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newCatName.trim()) return;
              onAddCategory(newCatName.trim());
              setNewCatName('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name (e.g. Gym, Education)"
              className="flex-1 min-h-[42px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 py-2 rounded-2xl bg-[#0B1F3A] text-white text-xs font-bold"
            >
              Add
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {state.expenseCategories.map((cat) => {
              const isDef = DEFAULT_EXPENSE_CATEGORIES.includes(cat);
              return (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-semibold text-[#0B1F3A]"
                >
                  {cat}
                  {!isDef && (
                    <button
                      type="button"
                      onClick={() => onDeleteCategory(cat)}
                      aria-label={`Remove ${cat}`}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        </section>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expenses..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-2xl border border-slate-200 bg-white text-sm text-[#0B1F3A]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-[#0B1F3A]"
        >
          <option value="ALL">All Categories</option>
          {state.expenseCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Auto-Repeating Recurring Expenses from Earlier Months */}
      {pendingRecurring.length > 0 && (
        <section className="bg-emerald-50/50 border border-emerald-200 rounded-3xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-emerald-200/70 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0B1F3A] flex items-center gap-1.5">
                <Repeat className="w-4 h-4 text-emerald-700" />
                <span>Auto-Repeating for {monthLabel} ({pendingRecurring.length})</span>
              </h2>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Carried over from your earlier recurring expenses. Tap Add when paid.
              </p>
            </div>
            {onAddAllPendingRecurring && (
              <button
                type="button"
                onClick={() => onAddAllPendingRecurring(pendingRecurring)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap"
              >
                Add All ({pendingRecurring.length})
              </button>
            )}
          </div>
          <div className="divide-y divide-emerald-100 bg-white/80">
            {pendingRecurring.map((item) => (
              <div
                key={item.id}
                className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0B1F3A] truncate">{item.description}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {item.date} · {item.category}
                    {item.paymentMethod ? ` · ${item.paymentMethod}` : ''}
                  </p>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                  <p className="font-num text-sm font-bold text-[#0B1F3A]">
                    {formatDualMoney(item.amount, item.currency, dashCurr, state.currencies)}
                  </p>
                  {onAddPendingRecurring && (
                    <button
                      type="button"
                      onClick={() => onAddPendingRecurring(item)}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap"
                    >
                      Add
                    </button>
                  )}
                  {onStopRecurring && (
                    <button
                      type="button"
                      onClick={() => onStopRecurring(item)}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold whitespace-nowrap"
                    >
                      Stop
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Expenses List */}
      <section className="bg-white border border-slate-200 rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0B1F3A]">Expenses in {monthLabel}</h2>
          {monthEmis.length > 0 && (
            <button
              type="button"
              onClick={onNavigateToEmi}
              className="text-xs font-bold text-emerald-700"
            >
              +{monthEmis.length} EMI paid →
            </button>
          )}
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="py-10 text-center px-4">
            <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-600">No expenses matching your filter in {monthLabel}.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredExpenses.map((entry) => (
              <div
                key={entry.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="text-sm font-bold text-[#0B1F3A] break-words">
                      {entry.description}
                    </p>
                    {entry.isRecurring && (
                      <Repeat
                        className="w-3.5 h-3.5 text-emerald-600 shrink-0"
                        aria-label="Recurring monthly"
                      />
                    )}
                    {entry.receiptName && (
                      <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    {entry.date} · {entry.category}
                    {entry.paymentMethod ? ` · ${entry.paymentMethod}` : ''}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 pt-1 sm:pt-0 border-t border-slate-100/80 sm:border-t-0 shrink-0">
                  <p className="font-num text-sm sm:text-base font-bold text-red-600 whitespace-nowrap">
                    -{formatDualMoney(entry.amount, entry.currency, dashCurr, state.currencies)}
                  </p>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(entry)}
                      aria-label={`Edit ${entry.description}`}
                      className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(entry)}
                      aria-label={`Delete ${entry.description}`}
                      className="w-9 h-9 rounded-xl hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add / Edit Expense Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl max-h-[92dvh] pb-safe overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white">
              <h2 className="text-lg font-bold text-[#0B1F3A]">
                {editingEntry ? 'Edit Expense' : 'Add Expense'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-2">Category</label>
                <div className="flex flex-wrap gap-1.5">
                  {state.expenseCategories
                    .filter((c) => c !== 'Loan EMI')
                    .map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                          category === cat
                            ? 'bg-[#0B1F3A] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Title</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Groceries, Room Rent, Taxi"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Amount</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 font-num text-base font-bold text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1F3A]"
                  >
                    {state.currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Date</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      if (e.target.value.length >= 7) setMonthKey(e.target.value.slice(0, 7));
                    }}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-[#0B1F3A]"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {paymentMethod === 'Credit Card' ? (
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                    Select Credit Card
                  </label>
                  <select
                    value={creditCardId}
                    onChange={(e) => setCreditCardId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1F3A]"
                  >
                    <option value="">No specific card</option>
                    {state.creditCards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.bankName} · {c.cardName} ({c.currency})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Recorded as a card purchase &amp; expense now; paying the card bill later won&apos;t double-count.
                  </p>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                    Paid From Account
                  </label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1F3A]"
                  >
                    <option value="">No linked account</option>
                    {state.accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.bankName} · {acc.nickname} ({acc.currency})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => setIsRecurring(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                  <span>Repeat automatically every month</span>
                </label>

                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-[#0B1F3A] cursor-pointer">
                  <Paperclip className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[130px]">{receiptName || 'Attach receipt'}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => setReceiptName(e.target.files?.[0]?.name || '')}
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Notes (optional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional details"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 min-h-[46px] rounded-2xl border border-slate-200 text-sm font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
                >
                  {editingEntry ? 'Save Changes' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Budget Limit Modal */}
      {budgetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBudgetModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0B1F3A]">Set Monthly Budget Limit</h2>
              <button
                type="button"
                onClick={() => setBudgetModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBudget} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Category</label>
                <select
                  value={budgetCat}
                  onChange={(e) => setBudgetCat(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1F3A]"
                >
                  {state.expenseCategories
                    .filter((c) => c.toLowerCase() !== 'loan emi')
                    .map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                  Monthly Limit ({dashCurr})
                </label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  value={budgetLimit}
                  onChange={(e) => setBudgetLimit(e.target.value)}
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold text-[#0B1F3A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Alert at (%)</label>
                <input
                  type="number"
                  min="50"
                  max="100"
                  value={budgetThreshold}
                  onChange={(e) => setBudgetThreshold(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 font-num text-sm text-[#0B1F3A]"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                Save Budget
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
