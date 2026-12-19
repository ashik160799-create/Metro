import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CalendarCheck,
  CreditCard,
  History,
  PiggyBank,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import { FinanceState, NavSection, UnifiedTransaction, UnifiedTxType } from '../types/finance';
import { formatMoney } from '../utils/currency';

interface TransactionsViewProps {
  state: FinanceState;
  transactions: UnifiedTransaction[];
  onNavigate?: (nav: NavSection) => void;
  onQuickAddIncome: () => void;
  onQuickAddExpense: () => void;
  onQuickAddTransfer: () => void;
  onDeleteUnified: (tx: UnifiedTransaction) => void;
}

const TX_TYPE_LABELS: Record<UnifiedTxType, string> = {
  income: 'Income',
  expense: 'Expense',
  loan_payment: 'Loan Payment',
  credit_card_purchase: 'Card Purchase',
  credit_card_payment: 'Card Bill Payment',
  savings_contribution: 'Savings Deposit',
  savings_withdrawal: 'Savings Withdrawal',
  investment_purchase: 'Investment Buy',
  investment_sale: 'Investment Sale',
  transfer: 'Transfer',
};

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  state,
  transactions,
  onNavigate,
  onQuickAddIncome,
  onQuickAddExpense,
  onQuickAddTransfer,
  onDeleteUnified,
}) => {
  const [viewMode, setViewMode] = useState<'ledger' | 'audit'>('ledger');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [currencyFilter, setCurrencyFilter] = useState<string>('ALL');
  const [accountFilter, setAccountFilter] = useState<string>('ALL');
  const [scopeMonthOnly, setScopeMonthOnly] = useState<boolean>(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (scopeMonthOnly && t.monthKey !== state.selectedMonth) return false;
      if (typeFilter !== 'ALL' && t.txType !== typeFilter) return false;
      if (currencyFilter !== 'ALL' && t.currency !== currencyFilter) return false;
      if (accountFilter !== 'ALL' && t.accountId !== accountFilter) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.category.toLowerCase().includes(q) &&
        !(t.notes || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [transactions, search, typeFilter, currencyFilter, accountFilter, scopeMonthOnly, state.selectedMonth]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">Transactions</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Unified history across income, expenses, loans, credit cards, savings, investments, and transfers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onQuickAddIncome}
            className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Income</span>
          </button>
          <button
            type="button"
            onClick={onQuickAddExpense}
            className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-[#0B1F3A] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Expense</span>
          </button>
          <button
            type="button"
            onClick={onQuickAddTransfer}
            className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-[#0B1F3A] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ArrowLeftRight className="w-4 h-4 text-emerald-700" />
            <span>Transfer</span>
          </button>
        </div>
      </div>

      {/* Simple Section Hub for Android / Mobile */}
      {onNavigate && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1" aria-label="Transaction categories">
          {[
            { id: 'income' as NavSection, label: 'Income', icon: Banknote },
            { id: 'expenses' as NavSection, label: 'Expenses', icon: Receipt },
            { id: 'transfers' as NavSection, label: 'Transfers', icon: ArrowLeftRight },
            { id: 'accounts' as NavSection, label: 'Accounts', icon: Building2 },
            { id: 'cards' as NavSection, label: 'Cards', icon: CreditCard },
            { id: 'savings' as NavSection, label: 'Savings', icon: PiggyBank },
            { id: 'emi-payments' as NavSection, label: 'EMI Payments', icon: CalendarCheck },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-white border border-slate-200 hover:border-emerald-300 text-xs font-bold text-[#0B1F3A] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Icon className="w-3.5 h-3.5 text-emerald-700" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Mode toggle: Ledger vs Audit Trail */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setViewMode('ledger')}
          className={`min-h-[40px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-colors ${
            viewMode === 'ledger'
              ? 'bg-[#0B1F3A] text-white'
              : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          All Transactions ({transactions.length})
        </button>
        <button
          type="button"
          onClick={() => setViewMode('audit')}
          className={`min-h-[40px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors ${
            viewMode === 'audit'
              ? 'bg-[#0B1F3A] text-white'
              : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Audit Trail ({state.auditLogs.length})</span>
        </button>
      </div>

      {viewMode === 'ledger' ? (
        <>
          {/* Filter Bar */}
          <section className="bg-white border border-slate-200 rounded-3xl p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, category, or notes..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Filter by transaction type"
                className="min-h-[42px] px-3 py-2 rounded-2xl border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1F3A]"
              >
                <option value="ALL">All Types</option>
                {Object.entries(TX_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>

              <select
                value={currencyFilter}
                onChange={(e) => setCurrencyFilter(e.target.value)}
                aria-label="Filter by currency"
                className="min-h-[42px] px-3 py-2 rounded-2xl border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1F3A]"
              >
                <option value="ALL">All Currencies</option>
                {state.currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>

              <select
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                aria-label="Filter by account"
                className="min-h-[42px] px-3 py-2 rounded-2xl border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1F3A]"
              >
                <option value="ALL">All Accounts</option>
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.bankName} · {a.nickname}
                  </option>
                ))}
              </select>

              <label className="min-h-[42px] px-3 py-2 rounded-2xl border border-slate-200 bg-slate-50 flex items-center gap-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={scopeMonthOnly}
                  onChange={(e) => setScopeMonthOnly(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
                <span>Selected month only</span>
              </label>
            </div>
          </section>

          {/* Transaction List */}
          <section className="bg-white border border-slate-200 rounded-3xl overflow-hidden">
            {filtered.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                No matching transactions found.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filtered.map((tx) => (
                  <div
                    key={tx.id}
                    className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                          tx.direction === 'in'
                            ? 'bg-emerald-50 text-emerald-700'
                            : tx.direction === 'out'
                            ? 'bg-red-50 text-red-600'
                            : 'bg-slate-100 text-[#0B1F3A]'
                        }`}
                      >
                        {tx.direction === 'in' ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : tx.direction === 'out' ? (
                          <ArrowUpRight className="w-4 h-4" />
                        ) : (
                          <ArrowLeftRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0B1F3A] truncate">{tx.title}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {tx.date} · {TX_TYPE_LABELS[tx.txType]} · {tx.category}
                          {tx.accountLabel ? ` · ${tx.accountLabel}` : ''}
                        </p>
                        {tx.notes && (
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">{tx.notes}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right">
                        <p
                          className={`font-num text-sm font-bold ${
                            tx.direction === 'in'
                              ? 'text-emerald-700'
                              : tx.direction === 'out'
                              ? 'text-red-600'
                              : 'text-[#0B1F3A]'
                          }`}
                        >
                          {tx.direction === 'in' ? '+' : tx.direction === 'out' ? '-' : ''}
                          {formatMoney(tx.amount, tx.currency, state.currencies)}
                        </p>
                        {tx.currency !== state.dashboardCurrency && (
                          <p className="font-num text-[11px] text-slate-500">
                            ≈ {formatMoney(tx.convertedAmount, state.dashboardCurrency, state.currencies)}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteUnified(tx)}
                        aria-label={`Delete ${tx.title}`}
                        className="w-9 h-9 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <section className="bg-white border border-slate-200 rounded-3xl overflow-hidden">
          {state.auditLogs.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Audit trail records will appear here whenever financial entries are added, edited, or deleted.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {state.auditLogs.map((log) => (
                <div key={log.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0B1F3A]">{log.summary}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {log.action.toUpperCase()} · {log.entityType}
                    </p>
                  </div>
                  <span className="font-num text-[11px] text-slate-500 shrink-0">
                    {log.createdAt.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
