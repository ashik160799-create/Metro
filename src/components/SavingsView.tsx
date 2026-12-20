import React, { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Pencil, PiggyBank, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import {
  CurrencyCode,
  FinanceState,
  SavingsContribution,
  SavingsGoal,
  SavingsGoalComputed,
} from '../types/finance';
import { formatDualMoney, formatMoney } from '../utils/currency';
import { roundMoney, sumMoney } from '../utils/decimal';
import { getCurrentRateToAed } from '../utils/financeEngine';
import { convertCurrency } from '../utils/currency';
import { getTodayDateString } from '../utils/loanMath';

interface SavingsViewProps {
  state: FinanceState;
  computedSavings: SavingsGoalComputed[];
  openModalSignal?: number;
  onSaveGoal: (goal: Omit<SavingsGoal, 'id' | 'createdAt'>, editingId?: string) => void;
  onDeleteGoal: (goal: SavingsGoalComputed) => void;
  onSaveContribution: (c: Omit<SavingsContribution, 'id' | 'createdAt'>) => void;
  onDeleteContribution: (c: SavingsContribution) => void;
}

export const SavingsView: React.FC<SavingsViewProps> = ({
  state,
  computedSavings,
  openModalSignal,
  onSaveGoal,
  onDeleteGoal,
  onSaveContribution,
  onDeleteContribution,
}) => {
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [name, setName] = useState('');
  const [goalType, setGoalType] = useState<'Savings Goal' | 'Emergency Fund'>('Savings Goal');
  const [targetAmount, setTargetAmount] = useState('');
  const [openingSaved, setOpeningSaved] = useState('0');
  const [currency, setCurrency] = useState<CurrencyCode>(state.dashboardCurrency);
  const [targetDate, setTargetDate] = useState('2027-12-31');
  const [linkedAccountId, setLinkedAccountId] = useState('');

  // Contribution / Withdrawal modal
  const [txModal, setTxModal] = useState<{ goal: SavingsGoalComputed; mode: 'contribution' | 'withdrawal' } | null>(null);
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(() => getTodayDateString());
  const [txAccountId, setTxAccountId] = useState('');
  const [txNotes, setTxNotes] = useState('');

  const dashCurr = state.dashboardCurrency;

  useEffect(() => {
    if (openModalSignal && openModalSignal > 0) {
      if (computedSavings.length > 0) {
        openTxModal(computedSavings[0], 'contribution');
      } else {
        openAddGoal();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openModalSignal]);

  const openAddGoal = () => {
    setEditingGoal(null);
    setName('');
    setGoalType('Savings Goal');
    setTargetAmount('');
    setOpeningSaved('0');
    setCurrency(state.dashboardCurrency);
    setTargetDate('2027-12-31');
    setLinkedAccountId('');
    setGoalModalOpen(true);
  };

  const openEditGoal = (g: SavingsGoal) => {
    setEditingGoal(g);
    setName(g.name);
    setGoalType(g.goalType);
    setTargetAmount(String(g.targetAmount));
    setOpeningSaved(String(g.openingSaved));
    setCurrency(g.currency);
    setTargetDate(g.targetDate);
    setLinkedAccountId(g.linkedAccountId || '');
    setGoalModalOpen(true);
  };

  const openTxModal = (goal: SavingsGoalComputed, mode: 'contribution' | 'withdrawal') => {
    setTxModal({ goal, mode });
    setTxAmount('');
    const today = getTodayDateString();
    setTxDate(today.startsWith(state.selectedMonth) ? today : `${state.selectedMonth}-01`);
    setTxAccountId(
      state.accounts.find((a) => a.currency === goal.currency)?.id || state.accounts[0]?.id || ''
    );
    setTxNotes('');
  };

  const totalSaved = sumMoney(
    computedSavings.map((s) =>
      roundMoney(convertCurrency(s.currentSaved, s.currency, dashCurr, state.currencies))
    )
  );
  const emergencySaved = sumMoney(
    computedSavings
      .filter((s) => s.goalType === 'Emergency Fund')
      .map((s) =>
        roundMoney(convertCurrency(s.currentSaved, s.currency, dashCurr, state.currencies))
      )
  );

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = roundMoney(parseFloat(targetAmount) || 0);
    if (!name.trim() || target <= 0) return;
    onSaveGoal(
      {
        name: name.trim(),
        goalType,
        targetAmount: target,
        openingSaved: Math.max(0, roundMoney(parseFloat(openingSaved) || 0)),
        currency,
        targetDate,
        linkedAccountId: linkedAccountId || undefined,
      },
      editingGoal?.id
    );
    setGoalModalOpen(false);
  };

  const handleSaveTx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!txModal) return;
    const amt = roundMoney(parseFloat(txAmount) || 0);
    if (amt <= 0) return;
    onSaveContribution({
      goalId: txModal.goal.id,
      accountId: txAccountId || undefined,
      txType: txModal.mode,
      amount: amt,
      currency: txModal.goal.currency,
      exchangeRateToBase: getCurrentRateToAed(txModal.goal.currency, state.currencies),
      date: txDate,
      monthKey: txDate.slice(0, 7),
      notes: txNotes.trim() || undefined,
    });
    setTxModal(null);
  };

  const goalMap = new Map(state.savingsGoals.map((g) => [g.id, g.name]));
  const recentContribs = [...state.savingsContributions].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">Savings &amp; Emergency Fund</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Track emergency funds and savings goals. Transfers into savings are never counted as expenses.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddGoal}
          className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>New Savings Fund</span>
        </button>
      </div>

      {/* Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-3xl p-4">
          <p className="text-xs font-medium text-emerald-900">Total Saved ({dashCurr})</p>
          <p className="font-num text-xl font-bold text-emerald-700 mt-1">
            {formatMoney(totalSaved, dashCurr, state.currencies)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-3xl p-4">
          <p className="text-xs text-slate-600 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Emergency Fund ({dashCurr})
          </p>
          <p className="font-num text-xl font-bold text-[#0B1F3A] mt-1">
            {formatMoney(emergencySaved, dashCurr, state.currencies)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-3xl p-4">
          <p className="text-xs text-slate-600">Monthly Savings Target</p>
          <p className="font-num text-xl font-bold text-[#0B1F3A] mt-1">
            {formatMoney(state.profile.monthlySavingsGoal || 0, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
        </div>
      </section>

      {/* Savings Funds Grid */}
      {computedSavings.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-3xl p-10 text-center space-y-3">
          <PiggyBank className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-[#0B1F3A]">No savings funds created yet</p>
          <button
            type="button"
            onClick={openAddGoal}
            className="min-h-[44px] px-5 py-2 rounded-2xl bg-emerald-600 text-white text-sm font-bold"
          >
            + Create Emergency Fund or Goal
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {computedSavings.map((goal) => (
            <div key={goal.id} className="bg-white border border-slate-200 rounded-3xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-emerald-700">{goal.goalType}</p>
                  <h2 className="text-lg font-bold text-[#0B1F3A]">{goal.name}</h2>
                  <p className="text-xs text-slate-500">Target date: {goal.targetDate}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditGoal(goal)}
                    className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteGoal(goal)}
                    className="w-9 h-9 rounded-xl hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between mb-1.5">
                  <span className="font-num text-xl font-bold text-emerald-700">
                    {formatDualMoney(goal.currentSaved, goal.currency, dashCurr, state.currencies)}
                  </span>
                  <span className="font-num text-xs font-bold text-[#0B1F3A]">
                    {goal.progressPercent.toFixed(0)}% of{' '}
                    {formatDualMoney(goal.targetAmount, goal.currency, dashCurr, state.currencies)}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full"
                    style={{ width: `${goal.progressPercent}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => openTxModal(goal, 'contribution')}
                  className="min-h-[44px] px-3 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <ArrowDownLeft className="w-4 h-4" />
                  <span>Add Savings</span>
                </button>
                <button
                  type="button"
                  onClick={() => openTxModal(goal, 'withdrawal')}
                  className="min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 hover:bg-slate-50 text-[#0B1F3A] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <ArrowUpRight className="w-4 h-4" />
                  <span>Withdraw</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Savings History */}
      {recentContribs.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-[#0B1F3A]">Contributions &amp; Withdrawals</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {recentContribs.map((c) => (
              <div
                key={c.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#0B1F3A] break-words">
                    {c.txType === 'contribution' ? 'Added to' : 'Withdrew from'}{' '}
                    {goalMap.get(c.goalId) || 'Savings'}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    {c.date}
                    {c.notes ? ` · ${c.notes}` : ''}
                  </p>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-2 pt-1 sm:pt-0 border-t border-slate-100/80 sm:border-t-0 shrink-0">
                  <span
                    className={`font-num text-sm font-bold whitespace-nowrap ${
                      c.txType === 'contribution' ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {c.txType === 'contribution' ? '+' : '-'}
                    {formatDualMoney(c.amount, c.currency, dashCurr, state.currencies)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteContribution(c)}
                    className="w-8 h-8 rounded-xl hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Goal Form Modal */}
      {goalModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGoalModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B1F3A]">
                {editingGoal ? 'Edit Savings Fund' : 'New Savings Fund'}
              </h2>
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveGoal} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
                {(['Savings Goal', 'Emergency Fund'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setGoalType(t)}
                    className={`min-h-[38px] rounded-xl text-xs font-bold ${
                      goalType === t ? 'bg-white text-[#0B1F3A] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Fund Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. 6-Month Emergency Fund, Travel"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold"
                  >
                    {state.currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Target</label>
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
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Already Saved</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={openingSaved}
                    onChange={(e) => setOpeningSaved(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Target Date</label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Linked Account</label>
                  <select
                    value={linkedAccountId}
                    onChange={(e) => setLinkedAccountId(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 py-2 rounded-2xl border border-slate-200 bg-white text-xs font-semibold"
                  >
                    <option value="">Standalone Fund</option>
                    {state.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.bankName} · {a.nickname}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                {editingGoal ? 'Save Changes' : 'Create Savings Fund'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Contribution / Withdrawal Modal */}
      {txModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTxModal(null);
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#0B1F3A]">
                  {txModal.mode === 'contribution' ? 'Add to Savings' : 'Withdraw from Savings'}
                </h2>
                <p className="text-xs text-slate-500">{txModal.goal.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setTxModal(null)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTx} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                    Amount ({txModal.goal.currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-base font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Date</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                  {txModal.mode === 'contribution' ? 'Transfer From Account' : 'Deposit To Account'}
                </label>
                <select
                  value={txAccountId}
                  onChange={(e) => setTxAccountId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold"
                >
                  <option value="">No linked account</option>
                  {state.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.bankName} · {a.nickname} ({a.currency})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Notes (optional)</label>
                <input
                  type="text"
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                {txModal.mode === 'contribution' ? 'Save Contribution' : 'Confirm Withdrawal'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
