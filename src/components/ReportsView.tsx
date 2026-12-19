import React, { useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Download,
  FileSpreadsheet,
  FileText,
  PiggyBank,
  RotateCcw,
  Share2,
  Table,
  Target,
  Trash2,
  TrendingUp,
  Upload,
  Wallet,
} from 'lucide-react';
import { FinanceState, NavSection } from '../types/finance';
import { formatDualMoney, formatMoney } from '../utils/currency';
import { addMoney, subMoney, sumMoney } from '../utils/decimal';
import {
  downloadJsonBackup,
  exportToExcel,
  exportToPdf,
  exportTransactionsToCsv,
} from '../utils/exportTools';
import { FinancialSnapshot } from '../utils/financeEngine';
import { formatMonthLabel, getTodayDateString } from '../utils/loanMath';

function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

type PeriodFilter = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

interface ReportsViewProps {
  state: FinanceState;
  snapshot: FinancialSnapshot;
  onNavigate?: (nav: NavSection) => void;
  onRestoreBackup: (jsonText: string) => void;
  onRequestClearData: () => void;
  onRequestResetSample: () => void;
  onNotify: (msg: string) => void;
}

const CHART_COLORS = ['#059669', '#0B1F3A', '#DC2626', '#0D9488', '#334155', '#64748B', '#10B981'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const ReportsView: React.FC<ReportsViewProps> = ({
  state,
  snapshot,
  onNavigate,
  onRestoreBackup,
  onRequestClearData,
  onRequestResetSample,
  onNotify,
}) => {
  const [period, setPeriod] = useState<PeriodFilter>('monthly');
  const todayStr = getTodayDateString();
  const [customFrom, setCustomFrom] = useState(`${state.selectedMonth}-01`);
  const [customTo, setCustomTo] = useState(todayStr);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const dashCurr = state.dashboardCurrency;
  const selectedYear = state.selectedMonth.slice(0, 4) || '2026';

  // Determine active date range based on Daily / Weekly / Monthly / Yearly / Custom
  const range = useMemo(() => {
    if (period === 'daily') {
      return { from: todayStr, to: todayStr, label: `Today (${todayStr})` };
    }
    if (period === 'weekly') {
      const end = new Date();
      const start = new Date();
      start.setDate(end.getDate() - 6);
      const from = formatLocalDate(start);
      const to = formatLocalDate(end);
      return { from, to, label: `Last 7 Days (${from} to ${to})` };
    }
    if (period === 'monthly') {
      return {
        from: `${state.selectedMonth}-01`,
        to: `${state.selectedMonth}-31`,
        label: formatMonthLabel(state.selectedMonth),
      };
    }
    if (period === 'yearly') {
      return {
        from: `${selectedYear}-01-01`,
        to: `${selectedYear}-12-31`,
        label: `Year ${selectedYear}`,
      };
    }
    return {
      from: customFrom,
      to: customTo,
      label: `${customFrom} to ${customTo}`,
    };
  }, [period, todayStr, state.selectedMonth, selectedYear, customFrom, customTo]);

  // Period-filtered report totals (no double-counting CC bill payments or transfers)
  // Monthly view uses budget monthKey so salaries received on the 26th (allocated to next month) match Home & Annual charts.
  const periodStats = useMemo(() => {
    const txs = snapshot.unifiedTransactions.filter((t) =>
      period === 'monthly'
        ? t.monthKey === state.selectedMonth
        : t.date >= range.from && t.date <= range.to
    );

    const income = sumMoney(
      txs.filter((t) => t.txType === 'income').map((t) => t.convertedAmount)
    );
    const emiPaid = sumMoney(
      txs.filter((t) => t.txType === 'loan_payment').map((t) => t.convertedAmount)
    );
    const monthsWithEmi = new Set(
      txs.filter((t) => t.txType === 'loan_payment').map((t) => t.monthKey)
    );
    const expensesOnly = sumMoney(
      txs
        .filter(
          (t) =>
            (t.txType === 'expense' &&
              (!monthsWithEmi.has(t.monthKey) || t.category.toLowerCase() !== 'loan emi')) ||
            t.txType === 'credit_card_purchase'
        )
        .map((t) => t.convertedAmount)
    );
    const totalExpenses = addMoney(expensesOnly, emiPaid);
    const savingsAdded = sumMoney(
      txs.filter((t) => t.txType === 'savings_contribution').map((t) => t.convertedAmount)
    );
    const netCashFlow = subMoney(subMoney(income, totalExpenses), savingsAdded);

    const catMap = new Map<string, number>();
    txs
      .filter(
        (t) =>
          (t.txType === 'expense' &&
            (!monthsWithEmi.has(t.monthKey) || t.category.toLowerCase() !== 'loan emi')) ||
          t.txType === 'credit_card_purchase' ||
          t.txType === 'loan_payment'
      )
      .forEach((t) => {
        catMap.set(t.category, addMoney(catMap.get(t.category) || 0, t.convertedAmount));
      });
    const categories = Array.from(catMap.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);

    return { income, totalExpenses, emiPaid, savingsAdded, netCashFlow, categories };
  }, [snapshot.unifiedTransactions, range]);

  // 12-month chart for selectedYear from central single-source-of-truth engine
  const annualChart = useMemo(
    () =>
      snapshot.selectedYearSeries.map((s, idx) => ({
        label: MONTH_NAMES[idx] || s.label,
        income: s.income,
        expenses: s.expenses,
      })),
    [snapshot.selectedYearSeries]
  );

  const handleShareReport = async () => {
    const summaryText = [
      `MY FINANCE Report (${range.label})`,
      `Currency: ${dashCurr}`,
      `Total Income: ${formatMoney(periodStats.income, dashCurr, state.currencies)}`,
      `Total Expenses: ${formatMoney(periodStats.totalExpenses, dashCurr, state.currencies)}`,
      `EMI Paid: ${formatMoney(periodStats.emiPaid, dashCurr, state.currencies)}`,
      `Net Cash Flow: ${formatMoney(periodStats.netCashFlow, dashCurr, state.currencies)}`,
      `Loan Outstanding: ${formatMoney(snapshot.totalLoanOutstanding, dashCurr, state.currencies)}`,
      `Credit Card Due: ${formatMoney(snapshot.totalCreditCardOutstanding, dashCurr, state.currencies)}`,
      `Total Savings: ${formatMoney(snapshot.totalSavingsBalance, dashCurr, state.currencies)}`,
      `Total Investments: ${formatMoney(snapshot.totalInvestmentsValue, dashCurr, state.currencies)}`,
      `Net Worth: ${formatMoney(snapshot.netWorth, dashCurr, state.currencies)}`,
    ].join('\n');

    try {
      if (navigator.share) {
        await navigator.share({ title: `MY FINANCE Report — ${range.label}`, text: summaryText });
        onNotify('Report shared.');
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(summaryText);
        onNotify('Monthly report copied to clipboard.');
      }
    } catch {
      onNotify('Share canceled.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onRestoreBackup(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {/* Header + Export & Share Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">Reports &amp; Analytics</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Daily, weekly, monthly, yearly, and custom reports with PDF, CSV, Excel, and sharing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportTransactionsToCsv(
                state,
                range.from,
                range.to,
                period === 'monthly' ? state.selectedMonth : undefined
              )
            }
            className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-[#0B1F3A] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Table className="w-4 h-4 text-emerald-700" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => exportToExcel(state)}
            className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => exportToPdf(state)}
            className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-[#0B1F3A] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <FileText className="w-4 h-4" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShareReport()}
            className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-[#0B1F3A] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Share2 className="w-4 h-4 text-emerald-700" />
            <span>Share</span>
          </button>
        </div>
      </div>

      {/* Quick Wealth & Settings Links for Mobile Navigation */}
      {onNavigate && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1" aria-label="Wealth sections">
          {[
            { id: 'savings' as NavSection, label: 'Savings', icon: PiggyBank },
            { id: 'investments' as NavSection, label: 'Investments', icon: TrendingUp },
            { id: 'goals' as NavSection, label: 'Goals', icon: Target },
            { id: 'currencies' as NavSection, label: 'Currencies', icon: Wallet },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="min-h-[40px] px-3.5 py-2 rounded-2xl bg-white border border-slate-200 hover:border-emerald-300 text-xs font-bold text-[#0B1F3A] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Icon className="w-3.5 h-3.5 text-emerald-700" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Period Selector */}
      <section className="bg-white border border-slate-200 rounded-3xl p-4 space-y-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {(
            [
              ['daily', 'Daily'],
              ['weekly', 'Weekly'],
              ['monthly', 'Monthly'],
              ['yearly', 'Yearly'],
              ['custom', 'Custom Range'],
            ] as [PeriodFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPeriod(id)}
              className={`min-h-[40px] px-4 py-1.5 rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors ${
                period === id
                  ? 'bg-[#0B1F3A] text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-[#0B1F3A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">From Date</label>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-full min-h-[42px] px-3 py-1.5 rounded-2xl border border-slate-200 text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">To Date</label>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-full min-h-[42px] px-3 py-1.5 rounded-2xl border border-slate-200 text-xs sm:text-sm"
              />
            </div>
          </div>
        )}
      </section>

      {/* Period Metrics */}
      <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#0B1F3A]">Financial Summary · {range.label}</h2>
          <p className="text-xs text-slate-500">All values converted to {dashCurr}</p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/70">
            <p className="text-xs text-emerald-900">Total Income</p>
            <p className="font-num text-base sm:text-lg font-bold text-emerald-700 mt-0.5">
              {formatMoney(periodStats.income, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-red-50/60 border border-red-200/70">
            <p className="text-xs text-red-900">Total Expenses</p>
            <p className="font-num text-base sm:text-lg font-bold text-red-600 mt-0.5">
              {formatMoney(periodStats.totalExpenses, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
            <p className="text-xs text-slate-600">EMI Payments</p>
            <p className="font-num text-base sm:text-lg font-bold text-[#0B1F3A] mt-0.5">
              {formatMoney(periodStats.emiPaid, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
            <p className="text-xs text-slate-600">Net Cash Flow</p>
            <p
              className={`font-num text-base sm:text-lg font-bold mt-0.5 ${
                periodStats.netCashFlow >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {formatMoney(periodStats.netCashFlow, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div className="col-span-2 lg:col-span-1 p-3.5 rounded-2xl bg-[#0B1F3A] text-white">
            <p className="text-xs text-slate-300">Current Net Worth</p>
            <p className="font-num text-base sm:text-lg font-bold text-emerald-300 mt-0.5">
              {formatMoney(snapshot.netWorth, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
        </div>

        {/* Position Breakdown */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="p-3 rounded-2xl bg-slate-50">
            <p className="text-slate-500">Loan Outstanding</p>
            <p className="font-num text-sm font-bold text-[#0B1F3A] mt-0.5">
              {formatMoney(snapshot.totalLoanOutstanding, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50">
            <p className="text-slate-500">Credit Card Outstanding</p>
            <p className="font-num text-sm font-bold text-red-600 mt-0.5">
              {formatMoney(snapshot.totalCreditCardOutstanding, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50">
            <p className="text-slate-500">Total Savings</p>
            <p className="font-num text-sm font-bold text-emerald-700 mt-0.5">
              {formatMoney(snapshot.totalSavingsBalance, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50">
            <p className="text-slate-500">Total Investments</p>
            <p className="font-num text-sm font-bold text-[#0B1F3A] mt-0.5">
              {formatMoney(snapshot.totalInvestmentsValue, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
        </div>
      </section>

      {/* Charts: Annual Cash Flow + Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-5">
          <h2 className="text-base font-bold text-[#0B1F3A] mb-3">{selectedYear} Income vs Expenses</h2>
          <div className="w-full min-w-0">
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={annualChart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#334155' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={52} />
                <Tooltip
                  formatter={(v) =>
                    formatMoney(Number(v) || 0, dashCurr, state.currencies, { hideDecimalsIfWhole: true })
                  }
                  contentStyle={{ borderRadius: '14px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                />
                <Bar dataKey="income" name="Income" fill="#059669" radius={[5, 5, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses & EMIs" fill="#DC2626" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-3xl p-5">
          <h2 className="text-base font-bold text-[#0B1F3A] mb-3">
            Expense Categories ({range.label})
          </h2>
          {periodStats.categories.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">
              No expense records in this period.
            </p>
          ) : (
            <div className="w-full min-w-0">
              <ResponsiveContainer
                width="100%"
                height={Math.max(220, periodStats.categories.length * 40)}
              >
                <BarChart
                  data={periodStats.categories}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                >
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={100}
                    tick={{ fontSize: 11, fill: '#0B1F3A' }}
                  />
                  <Tooltip
                    formatter={(v) => formatMoney(Number(v) || 0, dashCurr, state.currencies)}
                    contentStyle={{ borderRadius: '14px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                  />
                  <Bar dataKey="amount" radius={[0, 6, 6, 0]}>
                    {periodStats.categories.map((entry, idx) => (
                      <Cell key={entry.category} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Salary vs EMI & Net Worth History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A]">Salary vs EMI</h2>
              <p className="text-xs text-slate-500">Last 6 months in {dashCurr}</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                Salary
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0B1F3A]" />
                EMI
              </span>
            </div>
          </div>
          <div className="w-full min-w-0">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={snapshot.sixMonthSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#334155' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={52} />
                <Tooltip
                  formatter={(v) =>
                    formatMoney(Number(v) || 0, dashCurr, state.currencies, { hideDecimalsIfWhole: true })
                  }
                  contentStyle={{ borderRadius: '14px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                />
                <Bar dataKey="salary" name="Salary" fill="#059669" radius={[5, 5, 0, 0]} />
                <Bar dataKey="emiPaid" name="EMI Paid" fill="#0B1F3A" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
          <div>
            <h2 className="text-base font-bold text-[#0B1F3A]">Net Worth History</h2>
            <p className="text-xs text-slate-500">6-month trend derived from saved cash flows</p>
          </div>
          <div className="w-full min-w-0">
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={snapshot.netWorthHistory} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#334155' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={56} />
                <Tooltip
                  formatter={(v) =>
                    formatMoney(Number(v) || 0, dashCurr, state.currencies, { hideDecimalsIfWhole: true })
                  }
                  contentStyle={{ borderRadius: '14px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                />
                <Area
                  type="monotone"
                  dataKey="netWorth"
                  name="Net Worth"
                  stroke="#059669"
                  strokeWidth={2.5}
                  fill="#D1FAE5"
                  fillOpacity={0.65}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Loan Repayment Progress & Savings Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
          <div>
            <h2 className="text-base font-bold text-[#0B1F3A]">Loan Repayment Progress</h2>
            <p className="text-xs text-slate-500">Principal paid vs remaining across your loans</p>
          </div>
          {snapshot.computedLoans.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No loans tracked yet.</p>
          ) : (
            <div className="space-y-3">
              {snapshot.computedLoans.map((loan) => (
                <div key={loan.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#0B1F3A] truncate">{loan.name}</span>
                    <span className="font-num font-bold text-emerald-700 shrink-0">
                      {loan.progressPercent.toFixed(1)}% · {loan.emisRemaining} left
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{ width: `${loan.progressPercent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 font-num gap-2">
                    <span>
                      Paid: {formatDualMoney(loan.totalPrincipalPaid, loan.currency, dashCurr, state.currencies)}
                    </span>
                    <span className="text-right">
                      Left: {formatDualMoney(loan.outstandingBalance, loan.currency, dashCurr, state.currencies)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
          <div>
            <h2 className="text-base font-bold text-[#0B1F3A]">Savings Progress</h2>
            <p className="text-xs text-slate-500">Progress across your savings &amp; emergency funds</p>
          </div>
          {snapshot.computedSavings.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No savings goals created yet.</p>
          ) : (
            <div className="space-y-3">
              {snapshot.computedSavings.map((goal) => (
                <div key={goal.id} className="p-3.5 rounded-2xl bg-emerald-50/40 border border-emerald-100 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#0B1F3A] truncate">{goal.name}</span>
                    <span className="font-num font-bold text-emerald-700 shrink-0">
                      {goal.progressPercent.toFixed(0)}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-emerald-100 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{ width: `${goal.progressPercent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 font-num gap-2">
                    <span>
                      Saved: {formatDualMoney(goal.currentSaved, goal.currency, dashCurr, state.currencies)}
                    </span>
                    <span className="text-right">
                      Target: {formatDualMoney(goal.targetAmount, goal.currency, dashCurr, state.currencies)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Three-Month Financial Forecast */}
      <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
        <div>
          <h2 className="text-base font-bold text-[#0B1F3A]">Three-Month Financial Forecast</h2>
          <p className="text-xs text-slate-500">
            Projected salary, planned expenses, and scheduled EMIs in {dashCurr}
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {snapshot.monthlyForecast.map((f) => {
            const isDeficit = f.expectedRemainingBalance < 0;
            return (
              <div
                key={f.monthKey}
                className={`rounded-2xl p-4 border space-y-2 text-xs ${
                  isDeficit ? 'bg-red-50/40 border-red-200' : 'bg-slate-50 border-slate-200/80'
                }`}
              >
                <p className="text-sm font-bold text-[#0B1F3A]">{f.label}</p>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Expected Salary</span>
                  <span className="font-num font-bold text-emerald-700">
                    {formatMoney(f.expectedSalary, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Planned Expenses</span>
                  <span className="font-num font-semibold text-[#0B1F3A]">
                    {formatMoney(f.plannedExpenses, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Upcoming EMI</span>
                  <span className="font-num font-semibold text-[#0B1F3A]">
                    {formatMoney(f.upcomingEmi, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1.5 border-t border-slate-200">
                  <span className="font-bold text-[#0B1F3A]">Expected Remaining</span>
                  <span className={`font-num font-extrabold ${isDeficit ? 'text-red-600' : 'text-emerald-700'}`}>
                    {formatMoney(f.expectedRemainingBalance, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Backup & Restore */}
      <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
        <div>
          <h2 className="text-base font-bold text-[#0B1F3A]">Backup &amp; Restore</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Download a JSON backup file anytime, restore from a backup, or load sample data to explore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => downloadJsonBackup(state)}
            className="min-h-[44px] px-4 py-2 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-[#0B1F3A] inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            <span>JSON Backup</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-[#0B1F3A] inline-flex items-center gap-2"
          >
            <Upload className="w-4 h-4 text-emerald-700" />
            <span>Restore Backup</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={onRequestResetSample}
            className="min-h-[44px] px-4 py-2 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700 inline-flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Load Sample Data</span>
          </button>
          <button
            type="button"
            onClick={onRequestClearData}
            className="min-h-[44px] px-4 py-2 rounded-2xl border border-red-200 bg-white hover:bg-red-50 text-xs sm:text-sm font-bold text-red-600 inline-flex items-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear All Data</span>
          </button>
        </div>
      </section>
    </div>
  );
};
