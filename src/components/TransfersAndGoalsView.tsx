import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, ArrowRight, Pencil, Plus, Target, Trash2, X } from 'lucide-react';
import {
  CurrencyCode,
  FinanceState,
  FinancialGoal,
  FinancialGoalCategory,
  MoneyTransfer,
  TransferLabel,
} from '../types/finance';
import { convertCurrency, formatDualMoney, formatMoney } from '../utils/currency';
import { clampZero, mulRate, percentOf, roundMoney, subMoney } from '../utils/decimal';
import { getTodayDateString } from '../utils/loanMath';

interface TransfersViewProps {
  state: FinanceState;
  openModalSignal?: number;
  onSaveTransfer: (tr: Omit<MoneyTransfer, 'id' | 'createdAt'>) => void;
  onDeleteTransfer: (tr: MoneyTransfer) => void;
  onNavigateToAccounts: () => void;
}

const TRANSFER_LABELS: TransferLabel[] = [
  'UAE to India',
  'India to UAE',
  'Own Bank Transfer',
  'Cash Transfer',
  'Other',
];

export const TransfersView: React.FC<TransfersViewProps> = ({
  state,
  openModalSignal,
  onSaveTransfer,
  onDeleteTransfer,
  onNavigateToAccounts,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [fromAccountId, setFromAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [transferLabel, setTransferLabel] = useState<TransferLabel>('UAE to India');
  const [fromAmount, setFromAmount] = useState('');
  const [exchangeRate, setExchangeRate] = useState('1');
  const [transferFee, setTransferFee] = useState('0');
  const [date, setDate] = useState(() => getTodayDateString());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (openModalSignal && openModalSignal > 0 && state.accounts.length >= 2) {
      openAdd();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openModalSignal]);

  const openAdd = () => {
    const first = state.accounts[0];
    const second = state.accounts[1] || state.accounts[0];
    setFromAccountId(first?.id || '');
    setToAccountId(second?.id || '');
    setTransferLabel(
      first && second && first.currency !== second.currency ? 'UAE to India' : 'Own Bank Transfer'
    );
    setFromAmount('');
    if (first && second) {
      const autoRate = convertCurrency(1, first.currency, second.currency, state.currencies);
      setExchangeRate(String(Math.round(autoRate * 10000) / 10000));
    } else {
      setExchangeRate('1');
    }
    setTransferFee('0');
    const today = getTodayDateString();
    setDate(today.startsWith(state.selectedMonth) ? today : `${state.selectedMonth}-01`);
    setReference('');
    setNotes('');
    setModalOpen(true);
  };

  const fromAcc = state.accounts.find((a) => a.id === fromAccountId);
  const toAcc = state.accounts.find((a) => a.id === toAccountId);
  const parsedFrom = roundMoney(parseFloat(fromAmount) || 0);
  const parsedRate = Math.max(0.000001, parseFloat(exchangeRate) || 1);
  const computedToAmount = mulRate(parsedFrom, parsedRate);

  const handleAccountPairChange = (nextFromId: string, nextToId: string) => {
    setFromAccountId(nextFromId);
    setToAccountId(nextToId);
    const f = state.accounts.find((a) => a.id === nextFromId);
    const t = state.accounts.find((a) => a.id === nextToId);
    if (f && t) {
      const r = convertCurrency(1, f.currency, t.currency, state.currencies);
      setExchangeRate(String(Math.round(r * 10000) / 10000));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromAcc || !toAcc || fromAcc.id === toAcc.id || parsedFrom <= 0) return;
    onSaveTransfer({
      fromAccountId: fromAcc.id,
      toAccountId: toAcc.id,
      transferLabel,
      fromAmount: parsedFrom,
      fromCurrency: fromAcc.currency,
      toAmount: computedToAmount,
      toCurrency: toAcc.currency,
      exchangeRate: parsedRate,
      transferFee: Math.max(0, roundMoney(parseFloat(transferFee) || 0)),
      date,
      monthKey: date.slice(0, 7),
      reference: reference.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    setModalOpen(false);
  };

  const accountMap = new Map(state.accounts.map((a) => [a.id, `${a.bankName} · ${a.nickname}`]));
  const sorted = [...state.transfers].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">Money Transfers</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Move money between UAE, India, or your own accounts. Transfers never inflate income or expenses.
          </p>
        </div>

        <button
          type="button"
          onClick={state.accounts.length >= 2 ? openAdd : onNavigateToAccounts}
          className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>{state.accounts.length >= 2 ? 'New Transfer' : 'Add 2 Accounts First'}</span>
        </button>
      </div>

      {sorted.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-3xl p-10 text-center space-y-3">
          <ArrowLeftRight className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-[#0B1F3A]">No money transfers recorded yet</p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Record UAE to India remittances, own-bank transfers, or cash withdrawals with exact exchange rates and fees.
          </p>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-3xl overflow-hidden">
          <div className="divide-y divide-slate-100">
            {sorted.map((tr) => (
              <div key={tr.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-700">{tr.transferLabel}</p>
                  <p className="text-sm font-bold text-[#0B1F3A] flex items-center gap-1.5 flex-wrap">
                    <span>{accountMap.get(tr.fromAccountId) || 'Source'}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    <span>{accountMap.get(tr.toAccountId) || 'Destination'}</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {tr.date}
                    {tr.fromCurrency !== tr.toCurrency ? ` · Rate ${tr.exchangeRate}` : ''}
                    {tr.transferFee > 0
                      ? ` · Fee ${formatMoney(tr.transferFee, tr.fromCurrency, state.currencies)}`
                      : ''}
                    {tr.reference ? ` · Ref: ${tr.reference}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right font-num">
                    <p className="text-sm font-bold text-[#0B1F3A]">
                      {formatMoney(tr.fromAmount, tr.fromCurrency, state.currencies)}
                    </p>
                    {tr.fromCurrency !== tr.toCurrency && (
                      <p className="text-xs text-emerald-700 font-semibold">
                        → {formatMoney(tr.toAmount, tr.toCurrency, state.currencies)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteTransfer(tr)}
                    aria-label="Delete transfer"
                    className="w-9 h-9 rounded-xl hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 space-y-4 max-h-[92dvh] pb-safe overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B1F3A]">Record Money Transfer</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Transfer Type</label>
                <select
                  value={transferLabel}
                  onChange={(e) => setTransferLabel(e.target.value as TransferLabel)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold"
                >
                  {TRANSFER_LABELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">From Account</label>
                  <select
                    value={fromAccountId}
                    onChange={(e) => handleAccountPairChange(e.target.value, toAccountId)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-xs font-semibold"
                  >
                    {state.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.bankName} · {a.nickname} ({a.currency})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">To Account</label>
                  <select
                    value={toAccountId}
                    onChange={(e) => handleAccountPairChange(fromAccountId, e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-xs font-semibold"
                  >
                    {state.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.bankName} · {a.nickname} ({a.currency})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {fromAcc && toAcc && fromAcc.id === toAcc.id && (
                <p className="text-xs text-red-600 font-semibold">
                  Please choose two different accounts.
                </p>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                    Send ({fromAcc?.currency || 'AED'})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={fromAmount}
                    onChange={(e) => setFromAmount(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Exch. Rate</label>
                  <input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    value={exchangeRate}
                    onChange={(e) => setExchangeRate(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Fee</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={transferFee}
                    onChange={(e) => setTransferFee(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm"
                  />
                </div>
              </div>

              {fromAcc && toAcc && parsedFrom > 0 && (
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex justify-between text-xs">
                  <span className="text-emerald-900 font-medium">Destination Receives</span>
                  <span className="font-num font-bold text-emerald-700">
                    {formatMoney(computedToAmount, toAcc.currency, state.currencies)}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Date</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Reference</label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Optional ref #"
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={!fromAcc || !toAcc || fromAcc.id === toAcc.id || parsedFrom <= 0}
                className="w-full min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-sm font-bold"
              >
                Confirm Transfer
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

interface GoalsViewProps {
  state: FinanceState;
  onSaveGoal: (goal: Omit<FinancialGoal, 'id' | 'createdAt'>, editingId?: string) => void;
  onDeleteGoal: (goal: FinancialGoal) => void;
}

const GOAL_CATEGORIES: FinancialGoalCategory[] = [
  'Debt-Free',
  'Buy a Car',
  'Emergency Savings',
  'Family',
  'Investment Target',
  'Other',
];

export const GoalsView: React.FC<GoalsViewProps> = ({ state, onSaveGoal, onDeleteGoal }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FinancialGoal | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<FinancialGoalCategory>('Debt-Free');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [currency, setCurrency] = useState<CurrencyCode>(state.dashboardCurrency);
  const [targetDate, setTargetDate] = useState('2028-12-31');
  const [notes, setNotes] = useState('');

  const openAdd = () => {
    setEditing(null);
    setName('');
    setCategory('Debt-Free');
    setTargetAmount('');
    setCurrentAmount('0');
    setCurrency(state.dashboardCurrency);
    setTargetDate('2028-12-31');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (g: FinancialGoal) => {
    setEditing(g);
    setName(g.name);
    setCategory(g.category);
    setTargetAmount(String(g.targetAmount));
    setCurrentAmount(String(g.currentAmount));
    setCurrency(g.currency);
    setTargetDate(g.targetDate);
    setNotes(g.notes || '');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = roundMoney(parseFloat(targetAmount) || 0);
    if (!name.trim() || target <= 0) return;
    onSaveGoal(
      {
        name: name.trim(),
        category,
        targetAmount: target,
        currentAmount: Math.max(0, roundMoney(parseFloat(currentAmount) || 0)),
        currency,
        targetDate,
        notes: notes.trim() || undefined,
      },
      editing?.id
    );
    setModalOpen(false);
  };

  const dashCurr = state.dashboardCurrency;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">Financial Goals</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Set personal milestones like becoming debt-free, buying a car, or supporting family.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Add Financial Goal</span>
        </button>
      </div>

      {state.financialGoals.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-3xl p-10 text-center space-y-3">
          <Target className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-[#0B1F3A]">No financial goals yet</p>
          <button
            type="button"
            onClick={openAdd}
            className="min-h-[44px] px-5 py-2 rounded-2xl bg-emerald-600 text-white text-sm font-bold"
          >
            + Create First Goal
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {state.financialGoals.map((g) => {
            const pct = Math.min(100, percentOf(g.currentAmount, g.targetAmount));
            const remaining = clampZero(subMoney(g.targetAmount, g.currentAmount));
            return (
              <div key={g.id} className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-emerald-700">{g.category}</p>
                    <h2 className="text-lg font-bold text-[#0B1F3A]">{g.name}</h2>
                    <p className="text-xs text-slate-500">Target date: {g.targetDate}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(g)}
                      className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteGoal(g)}
                      className="w-9 h-9 rounded-xl hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between mb-1.5">
                    <span className="font-num text-lg font-bold text-emerald-700">
                      {formatDualMoney(g.currentAmount, g.currency, dashCurr, state.currencies)}
                    </span>
                    <span className="font-num text-xs font-bold text-[#0B1F3A]">
                      {pct.toFixed(0)}% complete
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex justify-between text-xs text-slate-500 font-num mt-1.5 gap-2">
                    <span>
                      Remaining: {formatDualMoney(remaining, g.currency, dashCurr, state.currencies)}
                    </span>
                    <span className="text-right">
                      Target: {formatDualMoney(g.targetAmount, g.currency, dashCurr, state.currencies)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B1F3A]">
                {editing ? 'Edit Goal' : 'New Financial Goal'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Goal Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Become Debt-Free, Buy a Car"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as FinancialGoalCategory)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold"
                  >
                    {GOAL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold"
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
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Target Amount</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Achieved So Far</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={currentAmount}
                    onChange={(e) => setCurrentAmount(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold text-emerald-700"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Target Date</label>
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                {editing ? 'Save Goal' : 'Create Goal'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
