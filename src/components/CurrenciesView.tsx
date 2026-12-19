import React, { useState } from 'react';
import { ArrowLeftRight, Check, Plus, RefreshCw } from 'lucide-react';
import { CurrencyCode, CurrencyInfo, FinanceState } from '../types/finance';
import {
  convertCurrency,
  fetchLiveExchangeRates,
  formatMoney,
  getExchangeRate,
} from '../utils/currency';

interface CurrenciesViewProps {
  state: FinanceState;
  onChangeDashboardCurrency: (code: CurrencyCode) => void;
  onUpdateCurrencies: (currencies: CurrencyInfo[], updatedAt: string) => void;
  onAddCustomCurrency: (currency: CurrencyInfo) => void;
}

export const CurrenciesView: React.FC<CurrenciesViewProps> = ({
  state,
  onChangeDashboardCurrency,
  onUpdateCurrencies,
  onAddCustomCurrency,
}) => {
  const [fromCurr, setFromCurr] = useState<CurrencyCode>('AED');
  const [toCurr, setToCurr] = useState<CurrencyCode>('INR');
  const [amountStr, setAmountStr] = useState<string>('1000');

  const [refreshing, setRefreshing] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [editingRate, setEditingRate] = useState<string>('');

  const [showAddForm, setShowAddForm] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newSymbol, setNewSymbol] = useState('');
  const [newRate, setNewRate] = useState('');

  const numericAmount = parseFloat(amountStr) || 0;
  const convertedVal = convertCurrency(numericAmount, fromCurr, toCurr, state.currencies);
  const unitRate = getExchangeRate(fromCurr, toCurr, state.currencies);

  const handleRefreshLiveRates = async () => {
    setRefreshing(true);
    setRefreshError(null);
    setRefreshMessage(null);
    try {
      const result = await fetchLiveExchangeRates(state.currencies);
      onUpdateCurrencies(result.currencies, result.updatedAt);
      setRefreshMessage('Latest exchange rates updated.');
    } catch {
      setRefreshError('Could not load live rates right now. You can edit any rate below.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSaveManualRate = (code: string) => {
    const val = parseFloat(editingRate);
    if (!Number.isFinite(val) || val <= 0) return;
    const updated = state.currencies.map((c) =>
      c.code === code ? { ...c, rateFromUSD: Number(val.toFixed(6)) } : c
    );
    onUpdateCurrencies(updated, new Date().toISOString());
    setEditingCode(null);
  };

  const handleAddCurrency = (e: React.FormEvent) => {
    e.preventDefault();
    const code = newCode.trim().toUpperCase();
    const rate = parseFloat(newRate);
    if (!code || code.length < 3 || !Number.isFinite(rate) || rate <= 0) return;
    if (state.currencies.some((c) => c.code === code)) return;

    onAddCustomCurrency({
      code,
      name: newName.trim() || code,
      symbol: newSymbol.trim() || code,
      locale: 'en-US',
      decimals: 2,
      rateFromUSD: Number(rate.toFixed(6)),
      isCustom: true,
    });
    setNewCode('');
    setNewName('');
    setNewSymbol('');
    setNewRate('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0B1F3A]">Currencies &amp; Rates</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Convert money quickly and keep exchange rates up to date.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefreshLiveRates}
          disabled={refreshing}
          className="min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : 'Get Latest Rates'}</span>
        </button>
      </div>

      {refreshMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
          {refreshMessage}
        </div>
      )}
      {refreshError && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
          {refreshError}
        </div>
      )}

      {/* Main Currency + Quick Converter */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-3xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-[#0B1F3A]">Main App Currency</h2>
            <p className="text-xs text-slate-600 mt-1">
              Your dashboard totals and reports show in this currency. Individual loans still keep their own currency.
            </p>
            <select
              value={state.dashboardCurrency}
              onChange={(e) => onChangeDashboardCurrency(e.target.value)}
              className="mt-4 w-full min-h-[48px] px-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-bold text-[#0B1F3A]"
            >
              {state.currencies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name} ({c.symbol})
                </option>
              ))}
            </select>
          </div>
          <div className="pt-3 border-t border-slate-100 text-xs text-slate-600">
            Updated:{' '}
            <span className="font-num text-[#0B1F3A] font-semibold">
              {state.ratesLastUpdated
                ? new Date(state.ratesLastUpdated).toLocaleDateString()
                : 'Default rates'}
            </span>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-5 space-y-4">
          <h2 className="text-base font-extrabold text-[#0B1F3A]">Convert Money</h2>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-[#0B1F3A] mb-1.5">Amount</label>
              <input
                type="number"
                step="0.01"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl border border-slate-200 bg-slate-50 font-num text-base font-bold text-[#0B1F3A] focus:bg-white"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-[#0B1F3A] mb-1.5">From</label>
              <select
                value={fromCurr}
                onChange={(e) => setFromCurr(e.target.value)}
                className="w-full min-h-[46px] px-3 py-2 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-bold text-[#0B1F3A]"
              >
                {state.currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setFromCurr(toCurr);
                  setToCurr(fromCurr);
                }}
                className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#0B1F3A]"
                aria-label="Swap currencies"
              >
                <ArrowLeftRight className="w-4 h-4 text-emerald-700" />
              </button>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-[#0B1F3A] mb-1.5">To</label>
              <select
                value={toCurr}
                onChange={(e) => setToCurr(e.target.value)}
                className="w-full min-h-[46px] px-3 py-2 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-bold text-[#0B1F3A]"
              >
                {state.currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-emerald-900">Result</p>
              <p className="font-num text-2xl font-extrabold text-emerald-700 mt-0.5">
                {formatMoney(convertedVal, toCurr, state.currencies)}
              </p>
            </div>
            <p className="text-xs text-slate-700 font-num font-semibold">
              1 {fromCurr} = {unitRate.toFixed(4)} {toCurr}
            </p>
          </div>
        </section>
      </div>

      {/* Exchange Rates List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-[#0B1F3A]">All Exchange Rates</h2>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="min-h-[42px] px-4 py-2 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-[#0B1F3A] inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4 text-emerald-700" />
            <span>Add Currency</span>
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleAddCurrency}
            className="bg-white border border-slate-200 rounded-3xl p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-bold text-[#0B1F3A] mb-1">Code</label>
              <input
                type="text"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="MYR"
                maxLength={5}
                required
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm uppercase focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0B1F3A] mb-1">Name</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Malaysian Ringgit"
                maxLength={35}
                required
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0B1F3A] mb-1">Symbol</label>
              <input
                type="text"
                value={newSymbol}
                onChange={(e) => setNewSymbol(e.target.value)}
                placeholder="RM"
                maxLength={5}
                required
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0B1F3A] mb-1">Per 1 USD</label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                value={newRate}
                onChange={(e) => setNewRate(e.target.value)}
                placeholder="4.45"
                required
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-num text-sm focus:bg-white"
              />
            </div>
            <button
              type="submit"
              className="col-span-2 sm:col-span-1 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              Add
            </button>
          </form>
        )}

        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-bold">Currency</th>
                  <th className="py-3 px-4 font-bold text-right">1 {state.dashboardCurrency} =</th>
                  <th className="py-3 px-4 font-bold text-right">1 USD =</th>
                  <th className="py-3 px-4 font-bold text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.currencies.map((curr) => {
                  const isEditing = editingCode === curr.code;
                  const fromDash = getExchangeRate(state.dashboardCurrency, curr.code, state.currencies);
                  return (
                    <tr key={curr.code} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4">
                        <span className="font-bold text-[#0B1F3A]">{curr.code}</span>
                        <span className="text-xs text-slate-600 ml-2">{curr.name}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-num font-bold text-emerald-700">
                        {fromDash.toFixed(4)} {curr.code}
                      </td>
                      <td className="py-3 px-4 text-right font-num text-slate-700">
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.0001"
                            value={editingRate}
                            onChange={(e) => setEditingRate(e.target.value)}
                            className="w-28 px-2.5 py-1.5 rounded-xl border border-emerald-500 font-num text-right text-sm"
                          />
                        ) : (
                          curr.rateFromUSD.toFixed(4)
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {curr.code === 'USD' ? (
                          <span className="text-xs text-slate-500">Base</span>
                        ) : isEditing ? (
                          <button
                            type="button"
                            onClick={() => handleSaveManualRate(curr.code)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Save
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCode(curr.code);
                              setEditingRate(String(curr.rateFromUSD));
                            }}
                            className="text-xs font-bold text-emerald-700 hover:underline"
                          >
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
