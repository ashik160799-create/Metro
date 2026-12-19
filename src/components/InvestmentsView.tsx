import React, { useMemo, useState } from 'react';
import { Pencil, Plus, RefreshCw, Trash2, TrendingUp, X } from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CurrencyCode, FinanceState, InvestmentCategory, InvestmentItem } from '../types/finance';
import { convertCurrency, formatMoney } from '../utils/currency';
import { addMoney, percentOf, roundMoney, subMoney, sumMoney } from '../utils/decimal';
import { getTodayDateString } from '../utils/loanMath';

interface InvestmentsViewProps {
  state: FinanceState;
  onSaveInvestment: (inv: Omit<InvestmentItem, 'id' | 'createdAt' | 'updatedAt'>, editingId?: string) => void;
  onUpdateValuation: (investmentId: string, newValuation: number) => void;
  onDeleteInvestment: (inv: InvestmentItem) => void;
}

const INV_CATEGORIES: InvestmentCategory[] = [
  'Stocks',
  'ETFs',
  'Mutual Funds',
  'Gold',
  'Fixed Deposits',
  'Other',
];

const COLORS = ['#059669', '#0B1F3A', '#0D9488', '#334155', '#10B981', '#64748B'];

export const InvestmentsView: React.FC<InvestmentsViewProps> = ({
  state,
  onSaveInvestment,
  onUpdateValuation,
  onDeleteInvestment,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InvestmentItem | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InvestmentCategory>('Stocks');
  const [purchaseDate, setPurchaseDate] = useState(() => getTodayDateString());
  const [purchaseAmount, setPurchaseAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(state.dashboardCurrency);
  const [units, setUnits] = useState('1');
  const [currentValuation, setCurrentValuation] = useState('');
  const [accountId, setAccountId] = useState('');
  const [notes, setNotes] = useState('');

  // Quick manual valuation update modal
  const [valModal, setValModal] = useState<InvestmentItem | null>(null);
  const [newValInput, setNewValInput] = useState('');

  const dashCurr = state.dashboardCurrency;

  const totals = useMemo(() => {
    const invested = sumMoney(
      state.investments.map((i) =>
        roundMoney(convertCurrency(i.purchaseAmount, i.currency, dashCurr, state.currencies))
      )
    );
    const current = sumMoney(
      state.investments.map((i) =>
        roundMoney(convertCurrency(i.currentValuation, i.currency, dashCurr, state.currencies))
      )
    );
    const profit = subMoney(current, invested);
    const pct = invested > 0 ? percentOf(profit, invested) : 0;

    const allocMap = new Map<string, number>();
    state.investments.forEach((i) => {
      const val = roundMoney(convertCurrency(i.currentValuation, i.currency, dashCurr, state.currencies));
      allocMap.set(i.category, addMoney(allocMap.get(i.category) || 0, val));
    });
    const allocation = Array.from(allocMap.entries())
      .map(([cat, value]) => ({ category: cat, value }))
      .sort((a, b) => b.value - a.value);

    return { invested, current, profit, pct, allocation };
  }, [state.investments, dashCurr, state.currencies]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setCategory('Stocks');
    setPurchaseDate(getTodayDateString());
    setPurchaseAmount('');
    setCurrency(state.dashboardCurrency);
    setUnits('1');
    setCurrentValuation('');
    setAccountId(state.accounts[0]?.id || '');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (inv: InvestmentItem) => {
    setEditing(inv);
    setName(inv.name);
    setCategory(inv.category);
    setPurchaseDate(inv.purchaseDate);
    setPurchaseAmount(String(inv.purchaseAmount));
    setCurrency(inv.currency);
    setUnits(String(inv.units));
    setCurrentValuation(String(inv.currentValuation));
    setAccountId(inv.accountId || '');
    setNotes(inv.notes || '');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cost = roundMoney(parseFloat(purchaseAmount) || 0);
    const val = roundMoney(parseFloat(currentValuation) || cost);
    if (!name.trim() || cost <= 0) return;
    onSaveInvestment(
      {
        name: name.trim(),
        category,
        purchaseDate,
        purchaseAmount: cost,
        currency,
        units: Math.max(0.0001, parseFloat(units) || 1),
        currentValuation: Math.max(0, val),
        accountId: accountId || undefined,
        notes: notes.trim() || undefined,
      },
      editing?.id
    );
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">Investments</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Track Stocks, ETFs, Mutual Funds, Gold, and Fixed Deposits with manual valuation updates.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Add Investment</span>
        </button>
      </div>

      {/* Portfolio Totals */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-3xl p-4">
          <p className="text-xs text-slate-600">Total Invested ({dashCurr})</p>
          <p className="font-num text-xl font-bold text-[#0B1F3A] mt-1">
            {formatMoney(totals.invested, dashCurr, state.currencies)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-3xl p-4">
          <p className="text-xs text-slate-600">Current Portfolio Value</p>
          <p className="font-num text-xl font-bold text-[#0B1F3A] mt-1">
            {formatMoney(totals.current, dashCurr, state.currencies)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-3xl p-4">
          <p className="text-xs text-slate-600">Total Profit / Loss</p>
          <p
            className={`font-num text-xl font-bold mt-1 ${
              totals.profit >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {totals.profit >= 0 ? '+' : ''}
            {formatMoney(totals.profit, dashCurr, state.currencies)} ({totals.pct >= 0 ? '+' : ''}
            {totals.pct.toFixed(1)}%)
          </p>
        </div>
      </section>

      {/* Asset Allocation Chart */}
      {totals.allocation.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-3xl p-5">
          <h2 className="text-base font-bold text-[#0B1F3A] mb-3">Asset Allocation ({dashCurr})</h2>
          <div className="w-full min-w-0">
            <ResponsiveContainer width="100%" height={Math.max(160, totals.allocation.length * 42)}>
              <BarChart data={totals.allocation} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis type="category" dataKey="category" width={104} tick={{ fontSize: 12, fill: '#0B1F3A' }} />
                <Tooltip
                  formatter={(v) => formatMoney(Number(v) || 0, dashCurr, state.currencies)}
                  contentStyle={{ borderRadius: '14px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                />
                <Bar dataKey="value" radius={[0, 8, 8, 0]}>
                  {totals.allocation.map((entry, idx) => (
                    <Cell key={entry.category} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Holdings List */}
      {state.investments.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-3xl p-10 text-center space-y-3">
          <TrendingUp className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-[#0B1F3A]">No investments tracked yet</p>
          <button
            type="button"
            onClick={openAdd}
            className="min-h-[44px] px-5 py-2 rounded-2xl bg-emerald-600 text-white text-sm font-bold"
          >
            + Add Your First Investment
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {state.investments.map((inv) => {
            const pl = subMoney(inv.currentValuation, inv.purchaseAmount);
            const pct = percentOf(pl, inv.purchaseAmount);
            return (
              <div key={inv.id} className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-emerald-700">
                      {inv.category} · {inv.currency}
                    </p>
                    <h3 className="text-base font-bold text-[#0B1F3A]">{inv.name}</h3>
                    <p className="text-xs text-slate-500">
                      Bought {inv.purchaseDate} · {inv.units} units
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(inv)}
                      className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteInvestment(inv)}
                      className="w-9 h-9 rounded-xl hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                  <div>
                    <p className="text-[11px] text-slate-500">Invested</p>
                    <p className="font-num text-sm font-bold text-slate-700">
                      {formatMoney(inv.purchaseAmount, inv.currency, state.currencies, {
                        hideDecimalsIfWhole: true,
                      })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Current Value</p>
                    <p className="font-num text-sm font-bold text-[#0B1F3A]">
                      {formatMoney(inv.currentValuation, inv.currency, state.currencies, {
                        hideDecimalsIfWhole: true,
                      })}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">Profit / Loss</p>
                    <p
                      className={`font-num text-sm font-bold ${
                        pl >= 0 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {pl >= 0 ? '+' : ''}
                      {pct.toFixed(1)}%
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setValModal(inv);
                    setNewValInput(String(inv.currentValuation));
                  }}
                  className="w-full min-h-[42px] rounded-2xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-[#0B1F3A] inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Update Current Valuation</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Investment Modal */}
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
                {editing ? 'Edit Investment' : 'Add Investment'}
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
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Investment Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. S&P 500 ETF, 24K Gold, Nifty Fund"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as InvestmentCategory)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold"
                  >
                    {INV_CATEGORIES.map((c) => (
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
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Purchase Date</label>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Units / Grams</label>
                  <input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    value={units}
                    onChange={(e) => setUnits(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Purchase Amount</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={purchaseAmount}
                    onChange={(e) => setPurchaseAmount(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Current Valuation</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={currentValuation}
                    onChange={(e) => setCurrentValuation(e.target.value)}
                    placeholder="Same as cost"
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold text-emerald-700"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                {editing ? 'Save Changes' : 'Add Investment'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Manual Valuation Update Modal */}
      {valModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setValModal(null);
          }}
        >
          <div className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0B1F3A]">Update Valuation</h2>
              <button
                type="button"
                onClick={() => setValModal(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Enter your current manual valuation for <strong>{valModal.name}</strong> ({valModal.currency}).
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const val = Math.max(0, roundMoney(parseFloat(newValInput) || 0));
                onUpdateValuation(valModal.id, val);
                setValModal(null);
              }}
              className="space-y-3"
            >
              <input
                type="number"
                step="0.01"
                min="0"
                value={newValInput}
                onChange={(e) => setNewValInput(e.target.value)}
                required
                className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl border border-slate-200 font-num text-base font-bold text-[#0B1F3A]"
              />
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                Save Valuation
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
