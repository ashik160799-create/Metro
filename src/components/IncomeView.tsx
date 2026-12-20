import React, { useEffect, useMemo, useState } from 'react';
import { Banknote, Calendar, CheckCircle2, Clock, Pencil, Plus, Repeat, RotateCcw, Trash2, X } from 'lucide-react';
import { CurrencyCode, FinanceState, IncomeEntry, IncomeType, UpcomingSalary } from '../types/finance';
import { convertCurrency, formatDualMoney, formatMoney } from '../utils/currency';
import { addMoney, roundMoney, sumMoney } from '../utils/decimal';
import { getCurrentRateToAed } from '../utils/financeEngine';
import {
  addMonthsToMonthKey,
  formatMonthLabel,
  getBudgetMonthForSalaryDate,
  getDueDateForMonth,
  getTodayDateString,
} from '../utils/loanMath';

interface IncomeViewProps {
  state: FinanceState;
  openModalSignal?: number;
  onSaveIncome: (entry: Omit<IncomeEntry, 'id' | 'createdAt'>, editingId?: string) => void;
  onDeleteIncome: (entry: IncomeEntry) => void;
  onSaveUpcomingSalary: (entry: Omit<UpcomingSalary, 'id' | 'createdAt'>, editingId?: string) => void;
  onDeleteUpcomingSalary: (entry: UpcomingSalary) => void;
  onMarkSalaryReceived: (entry: UpcomingSalary) => void;
  onRevertSalaryPending: (entry: UpcomingSalary) => void;
  onSelectMonth: (monthKey: string) => void;
}

export const IncomeView: React.FC<IncomeViewProps> = ({
  state,
  openModalSignal,
  onSaveIncome,
  onDeleteIncome,
  onSaveUpcomingSalary,
  onDeleteUpcomingSalary,
  onMarkSalaryReceived,
  onRevertSalaryPending,
  onSelectMonth,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<IncomeEntry | null>(null);
  const [type, setType] = useState<IncomeType>('salary');
  const [category, setCategory] = useState('Monthly Salary');
  const [title, setTitle] = useState('Monthly Salary');
  const [monthKey, setMonthKey] = useState(state.selectedMonth);
  const [receivedDate, setReceivedDate] = useState(`${state.selectedMonth}-01`);
  const [currency, setCurrency] = useState<CurrencyCode>(state.dashboardCurrency);
  const [accountId, setAccountId] = useState('');
  const [basicSalary, setBasicSalary] = useState('');
  const [allowances, setAllowances] = useState('');
  const [additionalAmount, setAdditionalAmount] = useState('');
  const [isRecurring, setIsRecurring] = useState(true);
  const [notes, setNotes] = useState('');

  // Upcoming / Expected Salary modal state
  const [salaryModalOpen, setSalaryModalOpen] = useState(false);
  const [editingUpcoming, setEditingUpcoming] = useState<UpcomingSalary | null>(null);
  const [upTitle, setUpTitle] = useState('Monthly Salary');
  const [upDate, setUpDate] = useState(`${state.selectedMonth}-01`);
  const [upAmount, setUpAmount] = useState('');
  const [upCurrency, setUpCurrency] = useState<CurrencyCode>(state.dashboardCurrency);
  const [upAccountId, setUpAccountId] = useState('');
  const [upNotes, setUpNotes] = useState('');

  const dashCurr = state.dashboardCurrency;
  const activeMonth = state.selectedMonth;
  const monthLabel = formatMonthLabel(activeMonth);

  useEffect(() => {
    if (openModalSignal && openModalSignal > 0) {
      openAddModal('salary');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openModalSignal]);

  const allocateNext = state.profile.allocateSalaryToNextMonth === true;
  const payDayNum = Math.min(31, Math.max(1, state.profile.salaryPayDay || 26));

  const openAddModal = (initialType: IncomeType) => {
    setEditingEntry(null);
    setType(initialType);
    setCategory(initialType === 'salary' ? 'Monthly Salary' : 'Overtime');
    setTitle(initialType === 'salary' ? 'Monthly Salary' : '');
    const defaultSalaryCurr = state.profile.salaryCurrency || state.dashboardCurrency;
    setCurrency(initialType === 'salary' ? defaultSalaryCurr : state.dashboardCurrency);

    const targetCurr = initialType === 'salary' ? defaultSalaryCurr : state.dashboardCurrency;
    const defaultAccId =
      (initialType === 'salary' && state.profile.salaryAccountId) ||
      state.accounts.find((a) => a.currency === targetCurr)?.id ||
      state.accounts[0]?.id ||
      '';
    setAccountId(defaultAccId);

    if (initialType === 'salary') {
      const defaultPayDate = allocateNext
        ? getDueDateForMonth(addMonthsToMonthKey(activeMonth, -1), payDayNum)
        : getDueDateForMonth(activeMonth, payDayNum);
      setReceivedDate(defaultPayDate);
      setMonthKey(getBudgetMonthForSalaryDate(defaultPayDate, allocateNext, payDayNum));
      const profSal = Number(state.profile.expectedMonthlySalary) || 0;
      setBasicSalary(profSal > 0 ? String(profSal) : '');
    } else {
      const today = getTodayDateString();
      const d = today.startsWith(activeMonth) ? today : `${activeMonth}-01`;
      setReceivedDate(d);
      setMonthKey(activeMonth);
      setBasicSalary('');
    }
    setAllowances('');
    setAdditionalAmount('');
    setIsRecurring(initialType === 'salary');
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (entry: IncomeEntry) => {
    setEditingEntry(entry);
    setType(entry.type);
    setCategory(entry.category || (entry.type === 'salary' ? 'Monthly Salary' : 'Other Income'));
    setTitle(entry.title);
    setMonthKey(entry.monthKey);
    setReceivedDate(entry.receivedDate);
    setCurrency(entry.currency);
    setAccountId(entry.accountId || '');
    setBasicSalary(String(entry.basicSalary || ''));
    setAllowances(String(entry.allowances || ''));
    setAdditionalAmount(String(entry.totalAmount || ''));
    setIsRecurring(Boolean(entry.isRecurring));
    setNotes(entry.notes || '');
    setModalOpen(true);
  };

  const monthEntries = useMemo(
    () =>
      state.incomes
        .filter((i) => i.monthKey === activeMonth)
        .sort((a, b) => b.receivedDate.localeCompare(a.receivedDate)),
    [state.incomes, activeMonth]
  );

  const monthTotals = useMemo(() => {
    const basic = sumMoney(
      monthEntries
        .filter((i) => i.type === 'salary')
        .map((i) => roundMoney(convertCurrency(i.basicSalary, i.currency, dashCurr, state.currencies)))
    );
    const allow = sumMoney(
      monthEntries
        .filter((i) => i.type === 'salary')
        .map((i) => roundMoney(convertCurrency(i.allowances, i.currency, dashCurr, state.currencies)))
    );
    const extra = sumMoney(
      monthEntries
        .filter((i) => i.type === 'additional')
        .map((i) => roundMoney(convertCurrency(i.totalAmount, i.currency, dashCurr, state.currencies)))
    );
    return { basic, allow, extra, total: addMoney(addMoney(basic, allow), extra) };
  }, [monthEntries, dashCurr, state.currencies]);

  const yearTotal = useMemo(() => {
    const yr = activeMonth.slice(0, 4);
    return sumMoney(
      state.incomes
        .filter((i) => i.monthKey.startsWith(yr))
        .map((i) => roundMoney(convertCurrency(i.totalAmount, i.currency, dashCurr, state.currencies)))
    );
  }, [state.incomes, activeMonth, dashCurr, state.currencies]);

  const monthlyHistory = useMemo(() => {
    const map = new Map<string, number>();
    state.incomes.forEach((i) => {
      const val = roundMoney(convertCurrency(i.totalAmount, i.currency, dashCurr, state.currencies));
      map.set(i.monthKey, addMoney(map.get(i.monthKey) || 0, val));
    });
    return Array.from(map.entries())
      .map(([mk, total]) => ({ monthKey: mk, total }))
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [state.incomes, dashCurr, state.currencies]);

  const accountMap = useMemo(
    () => new Map(state.accounts.map((a) => [a.id, `${a.bankName} · ${a.nickname}`])),
    [state.accounts]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const basic = type === 'salary' ? Math.max(0, roundMoney(parseFloat(basicSalary) || 0)) : 0;
    const allow = type === 'salary' ? Math.max(0, roundMoney(parseFloat(allowances) || 0)) : 0;
    const total =
      type === 'salary'
        ? addMoney(basic, allow)
        : Math.max(0, roundMoney(parseFloat(additionalAmount) || 0));

    if (total <= 0) return;

    onSaveIncome(
      {
        type,
        category,
        monthKey,
        receivedDate,
        title: title.trim() || category,
        currency,
        exchangeRateToBase: getCurrentRateToAed(currency, state.currencies),
        basicSalary: basic,
        allowances: allow,
        totalAmount: total,
        accountId: accountId || undefined,
        isRecurring,
        notes: notes.trim() || undefined,
      },
      editingEntry?.id
    );
    setModalOpen(false);
  };

  const upcomingSalariesSorted = useMemo(
    () =>
      [...(state.upcomingSalaries || [])].sort((a, b) => {
        if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
        return a.expectedDate.localeCompare(b.expectedDate);
      }),
    [state.upcomingSalaries]
  );

  const openAddUpcomingModal = () => {
    setEditingUpcoming(null);
    setUpTitle('Monthly Salary');
    const today = getTodayDateString();
    const baseMonth = allocateNext
      ? today.slice(0, 7)
      : activeMonth;
    const candidate = getDueDateForMonth(baseMonth, payDayNum);
    const nextExpected =
      candidate >= today
        ? candidate
        : getDueDateForMonth(addMonthsToMonthKey(baseMonth, 1), payDayNum);
    setUpDate(nextExpected);
    const profSal = Number(state.profile.expectedMonthlySalary) || 0;
    setUpAmount(profSal > 0 ? String(profSal) : '');
    const defaultSalaryCurr = state.profile.salaryCurrency || state.dashboardCurrency;
    setUpCurrency(defaultSalaryCurr);
    setUpAccountId(
      state.profile.salaryAccountId ||
        state.accounts.find((a) => a.currency === defaultSalaryCurr)?.id ||
        state.accounts[0]?.id ||
        ''
    );
    setUpNotes('');
    setSalaryModalOpen(true);
  };

  const openEditUpcomingModal = (entry: UpcomingSalary) => {
    setEditingUpcoming(entry);
    setUpTitle(entry.title);
    setUpDate(entry.expectedDate);
    setUpAmount(String(entry.amount));
    setUpCurrency(entry.currency);
    setUpAccountId(entry.accountId || '');
    setUpNotes(entry.notes || '');
    setSalaryModalOpen(true);
  };

  const handleSubmitUpcoming = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0, roundMoney(parseFloat(upAmount) || 0));
    if (amt <= 0 || !upDate) return;
    const assignedBudgetMonth = getBudgetMonthForSalaryDate(upDate, allocateNext, payDayNum);
    onSaveUpcomingSalary(
      {
        title: upTitle.trim() || 'Monthly Salary',
        monthKey: assignedBudgetMonth,
        expectedDate: upDate,
        amount: amt,
        currency: upCurrency,
        status: editingUpcoming?.status || 'pending',
        accountId: upAccountId || undefined,
        receivedIncomeId: editingUpcoming?.receivedIncomeId,
        notes: upNotes.trim() || undefined,
      },
      editingUpcoming?.id
    );
    setSalaryModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">Salary &amp; Income</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Track monthly salary, overtime, business income, and commissions for {monthLabel}.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2">
          <button
            type="button"
            onClick={() => openAddModal('salary')}
            className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Salary</span>
          </button>
          <button
            type="button"
            onClick={() => openAddModal('additional')}
            className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#0B1F3A] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Extra Income</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-3xl p-4">
          <p className="text-xs text-slate-600">Basic Pay</p>
          <p className="font-num text-lg font-bold text-[#0B1F3A] mt-0.5">
            {formatMoney(monthTotals.basic, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-3xl p-4">
          <p className="text-xs text-slate-600">Allowances</p>
          <p className="font-num text-lg font-bold text-[#0B1F3A] mt-0.5">
            {formatMoney(monthTotals.allow, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-3xl p-4">
          <p className="text-xs text-slate-600">Extra Income</p>
          <p className="font-num text-lg font-bold text-emerald-700 mt-0.5">
            {formatMoney(monthTotals.extra, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
          </p>
        </div>
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-3xl p-4">
          <p className="text-xs font-medium text-emerald-900">Month Total</p>
          <p className="font-num text-lg font-bold text-emerald-700 mt-0.5">
            {formatMoney(monthTotals.total, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
          </p>
        </div>
        <div className="col-span-2 lg:col-span-1 bg-white border border-slate-200 rounded-3xl p-4">
          <p className="text-xs text-slate-600">{activeMonth.slice(0, 4)} Year Total</p>
          <p className="font-num text-lg font-bold text-[#0B1F3A] mt-0.5">
            {formatMoney(yearTotal, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
          </p>
        </div>
      </section>

      {/* Upcoming / Expected Salary Section */}
      <section className="bg-white border border-slate-200 rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#0B1F3A]">Upcoming / Expected Salary</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pending salary is excluded from cash balance until you mark it Received.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddUpcomingModal}
            className="min-h-[40px] px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-[#0B1F3A] text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            <Plus className="w-4 h-4 text-emerald-700" />
            <span>Schedule Salary</span>
          </button>
        </div>

        {upcomingSalariesSorted.length === 0 ? (
          <div className="py-8 text-center px-4">
            <Clock className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-600">No expected salary scheduled yet.</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Add your expected salary date and amount to power your monthly comparison and 3-month forecast.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {upcomingSalariesSorted.map((item) => {
              const isReceived = item.status === 'received';
              return (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-[#0B1F3A] truncate">{item.title}</p>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          isReceived
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {isReceived ? 'Received' : 'Pending'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Expected <span className="font-num font-semibold">{item.expectedDate}</span> ·{' '}
                      {formatMonthLabel(item.monthKey)}
                      {item.accountId && accountMap.get(item.accountId)
                        ? ` · ${accountMap.get(item.accountId)}`
                        : ''}
                    </p>
                    {item.notes && (
                      <p className="text-[11px] text-slate-400 mt-0.5 truncate">{item.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 flex-wrap">
                    <p className="font-num text-sm sm:text-base font-bold text-[#0B1F3A] mr-1">
                      {formatDualMoney(item.amount, item.currency, dashCurr, state.currencies)}
                    </p>

                    {!isReceived ? (
                      <button
                        type="button"
                        onClick={() => onMarkSalaryReceived(item)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Received</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onRevertSalaryPending(item)}
                        title="Revert to Pending"
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Revert</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditUpcomingModal(item)}
                      aria-label={`Edit ${item.title}`}
                      className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteUpcomingSalary(item)}
                      aria-label={`Delete ${item.title}`}
                      className="w-9 h-9 rounded-xl hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Current Month Income Entries */}
      <section className="bg-white border border-slate-200 rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0B1F3A]">Income in {monthLabel}</h2>
          <span className="text-xs text-slate-500">{monthEntries.length} entries</span>
        </div>

        {monthEntries.length === 0 ? (
          <div className="py-10 text-center px-4">
            <Banknote className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-600">No income added for {monthLabel} yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {monthEntries.map((entry) => (
              <div
                key={entry.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="text-sm font-bold text-[#0B1F3A] break-words">{entry.title}</p>
                    {entry.isRecurring && (
                      <Repeat
                        className="w-3.5 h-3.5 text-emerald-600 shrink-0"
                        aria-label="Recurring"
                      />
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    {entry.receivedDate} ·{' '}
                    {entry.category || (entry.type === 'salary' ? 'Monthly Salary' : 'Other Income')}
                    {entry.accountId && accountMap.get(entry.accountId)
                      ? ` · ${accountMap.get(entry.accountId)}`
                      : ''}
                  </p>
                  {entry.type === 'salary' && (
                    <p className="text-[11px] text-slate-500 font-num mt-0.5">
                      Basic {formatDualMoney(entry.basicSalary, entry.currency, dashCurr, state.currencies)} + Allowances{' '}
                      {formatDualMoney(entry.allowances, entry.currency, dashCurr, state.currencies)}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 pt-1 sm:pt-0 border-t border-slate-100/80 sm:border-t-0 shrink-0">
                  <p className="font-num text-sm sm:text-base font-bold text-emerald-700 whitespace-nowrap">
                    +{formatDualMoney(entry.totalAmount, entry.currency, dashCurr, state.currencies)}
                  </p>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(entry)}
                      aria-label={`Edit ${entry.title}`}
                      className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteIncome(entry)}
                      aria-label={`Delete ${entry.title}`}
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

      {/* Past Months History */}
      {monthlyHistory.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-[#0B1F3A]">Monthly Income History</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {monthlyHistory.map((item) => (
              <button
                key={item.monthKey}
                type="button"
                onClick={() => onSelectMonth(item.monthKey)}
                className={`w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors ${
                  item.monthKey === activeMonth ? 'bg-emerald-50/40' : ''
                }`}
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A]">
                  <Calendar className="w-4 h-4 text-slate-400" />
                  {formatMonthLabel(item.monthKey)}
                </span>
                <span className="font-num text-sm font-bold text-emerald-700">
                  {formatMoney(item.total, dashCurr, state.currencies)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Add / Edit Income Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl max-h-[92dvh] pb-safe overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white">
              <h2 className="text-lg font-bold text-[#0B1F3A]">
                {editingEntry ? 'Edit Income' : 'Add Income'}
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
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setType('salary');
                    setCategory('Monthly Salary');
                    if (!title) setTitle('Monthly Salary');
                  }}
                  className={`min-h-[40px] rounded-xl text-xs font-bold transition-colors ${
                    type === 'salary' ? 'bg-white text-[#0B1F3A] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Monthly Salary
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setType('additional');
                    if (category === 'Monthly Salary') setCategory('Overtime');
                  }}
                  className={`min-h-[40px] rounded-xl text-xs font-bold transition-colors ${
                    type === 'additional' ? 'bg-white text-[#0B1F3A] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Additional Income
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Title</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Monthly Salary, Bonus"
                    required
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1F3A]"
                  >
                    {state.incomeCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Received Date</label>
                  <input
                    type="date"
                    value={receivedDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setReceivedDate(val);
                      if (val.length >= 10) {
                        setMonthKey(
                          type === 'salary'
                            ? getBudgetMonthForSalaryDate(val, allocateNext, payDayNum)
                            : val.slice(0, 7)
                        );
                      }
                    }}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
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
                        {c.code} ({c.symbol})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {type === 'salary' && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-900">Assigned Budget Month</span>
                    <input
                      type="month"
                      value={monthKey}
                      onChange={(e) => {
                        if (e.target.value) setMonthKey(e.target.value);
                      }}
                      className="px-2 py-1 rounded-lg border border-emerald-300 bg-white font-num text-xs font-bold text-emerald-800"
                    />
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    {allocateNext
                      ? `Salary received on ${receivedDate} is assigned to your ${formatMonthLabel(monthKey)} budget.`
                      : `Budget month set to ${formatMonthLabel(monthKey)}.`}
                  </p>
                  {!editingEntry &&
                    state.incomes.some((i) => i.type === 'salary' && i.monthKey === monthKey) && (
                      <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5">
                        A salary is already recorded for {formatMonthLabel(monthKey)}. Check before saving to avoid counting salary twice.
                      </p>
                    )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                  Deposit to Bank Account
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

              {type === 'salary' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                      Basic Pay ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={basicSalary}
                      onChange={(e) => setBasicSalary(e.target.value)}
                      required
                      className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold text-[#0B1F3A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                      Allowances ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={allowances}
                      onChange={(e) => setAllowances(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold text-[#0B1F3A]"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                    Amount ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={additionalAmount}
                    onChange={(e) => setAdditionalAmount(e.target.value)}
                    required
                    className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl border border-slate-200 font-num text-base font-bold text-emerald-700"
                  />
                </div>
              )}

              <label className="flex items-center gap-2.5 text-sm font-medium text-[#0B1F3A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
                <span>Recurring monthly income</span>
              </label>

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
                  {editingEntry ? 'Save Changes' : 'Save Income'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Schedule / Edit Upcoming Salary Modal */}
      {salaryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSalaryModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl max-h-[92dvh] pb-safe overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white">
              <h2 className="text-lg font-bold text-[#0B1F3A]">
                {editingUpcoming ? 'Edit Expected Salary' : 'Schedule Expected Salary'}
              </h2>
              <button
                type="button"
                onClick={() => setSalaryModalOpen(false)}
                aria-label="Close"
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitUpcoming} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Title</label>
                <input
                  type="text"
                  value={upTitle}
                  onChange={(e) => setUpTitle(e.target.value)}
                  placeholder="e.g. Monthly Salary"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                    Expected Date
                  </label>
                  <input
                    type="date"
                    value={upDate}
                    onChange={(e) => setUpDate(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Currency</label>
                  <select
                    value={upCurrency}
                    onChange={(e) => setUpCurrency(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1F3A]"
                  >
                    {state.currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                  Expected Amount ({upCurrency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={upAmount}
                  onChange={(e) => setUpAmount(e.target.value)}
                  placeholder="5500"
                  required
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl border border-slate-200 font-num text-base font-bold text-[#0B1F3A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                  Target Bank Account (used when marked Received)
                </label>
                <select
                  value={upAccountId}
                  onChange={(e) => setUpAccountId(e.target.value)}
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

              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Notes (optional)</label>
                <input
                  type="text"
                  value={upNotes}
                  onChange={(e) => setUpNotes(e.target.value)}
                  placeholder="Optional details"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-800 space-y-1">
                <p>
                  Status starts as <strong>Pending</strong>. This amount will NOT be added to your available cash balance until you mark it Received.
                </p>
                {upDate && (
                  <p className="font-semibold text-[#0B1F3A]">
                    Budget allocation: {upDate} →{' '}
                    {formatMonthLabel(getBudgetMonthForSalaryDate(upDate, allocateNext, payDayNum))}{' '}
                    budget
                  </p>
                )}
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSalaryModalOpen(false)}
                  className="flex-1 min-h-[46px] rounded-2xl border border-slate-200 text-sm font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
                >
                  {editingUpcoming ? 'Save Changes' : 'Save Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
