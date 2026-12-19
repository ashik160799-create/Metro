import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  CreditCard as CreditCardIcon,
  Landmark,
  PiggyBank,
  Plus,
  Receipt,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmiStatus, FinanceState, LoanComputed, NavSection, UpcomingSalary } from '../types/finance';
import { formatMoney } from '../utils/currency';
import { addMoney, percentOf } from '../utils/decimal';
import { FinancialSnapshot } from '../utils/financeEngine';
import { formatMonthLabel, formatShortMonthLabel } from '../utils/loanMath';

interface DashboardViewProps {
  state: FinanceState;
  snapshot: FinancialSnapshot;
  onNavigate: (nav: NavSection) => void;
  onSelectMonth?: (monthKey: string) => void;
  onPayEmi: (loan: LoanComputed, targetBillingMonth?: string) => void;
  onMarkSalaryReceived?: (entry: UpcomingSalary) => void;
  onQuickAddIncome: () => void;
  onQuickAddExpense: () => void;
  onQuickAddLoan: () => void;
  onQuickAddTransfer: () => void;
  onQuickAddSavings: () => void;
}

const EMI_STATUS_STYLE: Record<EmiStatus, string> = {
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Upcoming: 'bg-slate-100 text-slate-700 border-slate-200',
  'Due Today': 'bg-amber-50 text-amber-800 border-amber-200',
  Overdue: 'bg-red-50 text-red-700 border-red-200',
};

const CHART_COLORS = ['#059669', '#0B1F3A', '#DC2626', '#0D9488', '#334155', '#64748B', '#10B981', '#475569'];

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  snapshot,
  onNavigate,
  onSelectMonth,
  onPayEmi,
  onMarkSalaryReceived,
  onQuickAddIncome,
  onQuickAddExpense,
  onQuickAddLoan,
  onQuickAddTransfer,
  onQuickAddSavings,
}) => {
  const dashCurr = state.dashboardCurrency;
  const monthKey = state.selectedMonth;
  const monthLabel = formatMonthLabel(monthKey);
  const shortMonth = monthLabel.split(' ')[0] || monthLabel;
  const loanMap = useMemo(
    () => new Map(snapshot.computedLoans.map((l) => [l.id, l])),
    [snapshot.computedLoans]
  );

  // Combine overdue past-month EMIs + selected month unpaid EMIs (deduplicated by loan + billingMonth)
  const upcomingAndOverdueEmis = useMemo(() => {
    const seen = new Set<string>();
    const combined = [
      ...snapshot.overdueEmiItems,
      ...snapshot.selectedMonthEmiSchedule.filter((i) => i.status !== 'Paid'),
    ];
    return combined.filter((item) => {
      const k = `${item.loanId}::${item.billingMonth}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [snapshot.overdueEmiItems, snapshot.selectedMonthEmiSchedule]);

  const firstPayableItem = upcomingAndOverdueEmis[0];
  const firstPayableLoan = firstPayableItem
    ? loanMap.get(firstPayableItem.loanId)
    : snapshot.computedLoans.find((l) => l.status === 'Active');

  const salaryComp = snapshot.salaryComparison;
  const salaryChartData = useMemo(
    () => [
      {
        label: 'Income',
        amount: addMoney(salaryComp.expectedSalary, salaryComp.additionalIncome),
        fill: '#059669',
      },
      {
        label: 'Expenses',
        amount: salaryComp.plannedExpenses,
        fill: '#DC2626',
      },
      {
        label: 'EMI',
        amount: salaryComp.totalEmi,
        fill: '#0B1F3A',
      },
      {
        label: salaryComp.remainingSalary >= 0 ? 'Remaining' : 'Deficit',
        amount: Math.abs(salaryComp.remainingSalary),
        fill: salaryComp.remainingSalary >= 0 ? '#0D9488' : '#B91C1C',
      },
    ],
    [salaryComp]
  );

  const upcomingCards = useMemo(
    () =>
      snapshot.computedCards
        .filter((c) => c.outstandingBalance > 0)
        .sort((a, b) => a.paymentDueDay - b.paymentDueDay),
    [snapshot.computedCards]
  );

  // 6-Month Income vs Expense chart data from central single-source-of-truth engine
  const sixMonthData = snapshot.sixMonthSeries;
  const mb = snapshot.monthlyBudget;
  const nextSal = snapshot.expectedNextSalary;

  const recentTransactions = snapshot.unifiedTransactions.slice(0, 6);

  return (
    <div className="space-y-5">
      {/* HERO: Net Worth & Quick Actions */}
      <section className="bg-[#0B1F3A] text-white rounded-3xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              MY FINANCE DASHBOARD · {monthLabel}
            </p>
            <p className="text-xs text-slate-300 mt-1">Net Worth (Assets minus Liabilities)</p>
            <p
              className={`font-num text-3xl sm:text-4xl font-bold tracking-tight mt-1 ${
                snapshot.netWorth >= 0 ? 'text-white' : 'text-red-300'
              }`}
            >
              {formatMoney(snapshot.netWorth, dashCurr, state.currencies, {
                hideDecimalsIfWhole: true,
              })}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:min-w-[260px]">
            <div className="rounded-2xl bg-white/10 px-3.5 py-2.5">
              <p className="text-[11px] text-slate-300">Total Assets</p>
              <p className="font-num text-sm sm:text-base font-bold text-emerald-300 mt-0.5">
                {formatMoney(snapshot.totalAssets, dashCurr, state.currencies, {
                  hideDecimalsIfWhole: true,
                })}
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 px-3.5 py-2.5">
              <p className="text-[11px] text-slate-300">Total Liabilities</p>
              <p className="font-num text-sm sm:text-base font-bold text-red-300 mt-0.5">
                {formatMoney(snapshot.totalLiabilities, dashCurr, state.currencies, {
                  hideDecimalsIfWhole: true,
                })}
              </p>
            </div>
          </div>
        </div>

        {/* 6 Quick Action Buttons */}
        <div className="mt-5 grid grid-cols-3 sm:grid-cols-6 gap-2">
          <button
            type="button"
            onClick={onQuickAddIncome}
            className="min-h-[46px] px-2.5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 active:scale-[0.98] text-white text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add Income</span>
          </button>
          <button
            type="button"
            onClick={onQuickAddExpense}
            className="min-h-[46px] px-2.5 py-2.5 rounded-2xl bg-white text-[#0B1F3A] hover:bg-slate-100 active:scale-[0.98] text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all"
          >
            <Receipt className="w-4 h-4 text-red-600 shrink-0" />
            <span>Add Expense</span>
          </button>
          <button
            type="button"
            onClick={onQuickAddLoan}
            className="min-h-[46px] px-2.5 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 active:scale-[0.98] text-white text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all"
          >
            <Landmark className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>Add Loan</span>
          </button>
          <button
            type="button"
            onClick={() =>
              firstPayableLoan
                ? onPayEmi(firstPayableLoan, firstPayableItem?.billingMonth)
                : onNavigate('loans')
            }
            className="min-h-[46px] px-2.5 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 active:scale-[0.98] text-white text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all"
          >
            <CalendarCheck className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>Pay EMI</span>
          </button>
          <button
            type="button"
            onClick={onQuickAddTransfer}
            className="min-h-[46px] px-2.5 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 active:scale-[0.98] text-white text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all"
          >
            <ArrowLeftRight className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>Transfer</span>
          </button>
          <button
            type="button"
            onClick={onQuickAddSavings}
            className="min-h-[46px] px-2.5 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 active:scale-[0.98] text-white text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all"
          >
            <PiggyBank className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>Add Savings</span>
          </button>
        </div>
      </section>

      {/* 8 Core Financial Summary Cards (A through H) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" aria-label="Financial summary cards">
        {/* A. Total Income */}
        <button
          type="button"
          onClick={() => onNavigate('income')}
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-3xl p-4 text-left transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Total Income</span>
            <Banknote className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="font-num text-lg sm:text-xl font-bold text-emerald-700 mt-1.5 truncate">
            {formatMoney(snapshot.totalMonthIncome, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            {snapshot.totalMonthIncome === 0 && snapshot.dataPresence.latestIncomeMonth
              ? `${formatShortMonthLabel(snapshot.dataPresence.latestIncomeMonth)}: ${formatMoney(
                  snapshot.dataPresence.latestIncomeAmount,
                  dashCurr,
                  state.currencies,
                  { hideDecimalsIfWhole: true }
                )}`
              : `${shortMonth} salary & extra`}
          </p>
        </button>

        {/* B. Total Expenses */}
        <button
          type="button"
          onClick={() => onNavigate('expenses')}
          className="bg-white border border-slate-200 hover:border-red-300 rounded-3xl p-4 text-left transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Total Expenses</span>
            <Receipt className="w-4 h-4 text-red-600 shrink-0" />
          </div>
          <p className="font-num text-lg sm:text-xl font-bold text-red-600 mt-1.5 truncate">
            {formatMoney(snapshot.totalMonthExpenses, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            {snapshot.totalMonthExpenses === 0 && snapshot.dataPresence.latestExpenseMonth
              ? `${formatShortMonthLabel(snapshot.dataPresence.latestExpenseMonth)}: ${formatMoney(
                  snapshot.dataPresence.latestExpenseAmount,
                  dashCurr,
                  state.currencies,
                  { hideDecimalsIfWhole: true }
                )}`
              : 'Incl. card spends & EMIs'}
          </p>
        </button>

        {/* C. Total Savings */}
        <button
          type="button"
          onClick={() => onNavigate('savings')}
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-3xl p-4 text-left transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Total Savings</span>
            <PiggyBank className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="font-num text-lg sm:text-xl font-bold text-emerald-700 mt-1.5 truncate">
            {formatMoney(snapshot.totalSavingsBalance, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {snapshot.computedSavings.length} goal{snapshot.computedSavings.length === 1 ? '' : 's'}
          </p>
        </button>

        {/* D. Available Cash Balance */}
        <button
          type="button"
          onClick={() => onNavigate('accounts')}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-3xl p-4 text-left transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Available Cash Balance</span>
            <Wallet className="w-4 h-4 text-[#0B1F3A] shrink-0" />
          </div>
          <p
            className={`font-num text-lg sm:text-xl font-bold mt-1.5 truncate ${
              snapshot.availableBalance >= 0 ? 'text-[#0B1F3A]' : 'text-red-600'
            }`}
          >
            {formatMoney(snapshot.availableBalance, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {snapshot.computedAccounts.length > 0
              ? `${snapshot.computedAccounts.length} bank & cash accounts`
              : 'All-time cash balance'}
          </p>
        </button>

        {/* E. Total Loan Outstanding */}
        <button
          type="button"
          onClick={() => onNavigate('loans')}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-3xl p-4 text-left transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Loan Outstanding</span>
            <Landmark className="w-4 h-4 text-[#0B1F3A] shrink-0" />
          </div>
          <p className="font-num text-lg sm:text-xl font-bold text-[#0B1F3A] mt-1.5 truncate">
            {formatMoney(snapshot.totalLoanOutstanding, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {snapshot.computedLoans.filter((l) => l.status === 'Active').length} active loan
            {snapshot.computedLoans.filter((l) => l.status === 'Active').length === 1 ? '' : 's'}
          </p>
        </button>

        {/* F. Credit Card Outstanding */}
        <button
          type="button"
          onClick={() => onNavigate('cards')}
          className="bg-white border border-slate-200 hover:border-red-300 rounded-3xl p-4 text-left transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Credit Cards Due</span>
            <CreditCardIcon className="w-4 h-4 text-red-600 shrink-0" />
          </div>
          <p
            className={`font-num text-lg sm:text-xl font-bold mt-1.5 truncate ${
              snapshot.totalCreditCardOutstanding > 0 ? 'text-red-600' : 'text-[#0B1F3A]'
            }`}
          >
            {formatMoney(snapshot.totalCreditCardOutstanding, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {snapshot.computedCards.length} card{snapshot.computedCards.length === 1 ? '' : 's'} tracked
          </p>
        </button>

        {/* G. Total Investments */}
        <button
          type="button"
          onClick={() => onNavigate('investments')}
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-3xl p-4 text-left transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Total Investments</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="font-num text-lg sm:text-xl font-bold text-[#0B1F3A] mt-1.5 truncate">
            {formatMoney(snapshot.totalInvestmentsValue, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p
            className={`font-num text-[11px] font-semibold mt-0.5 ${
              snapshot.totalInvestmentsProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {snapshot.totalInvestmentsProfit >= 0 ? '+' : ''}
            {formatMoney(snapshot.totalInvestmentsProfit, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}{' '}
            P/L
          </p>
        </button>

        {/* H. Net Worth Card */}
        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="bg-slate-100 border border-slate-200 hover:border-slate-300 rounded-3xl p-4 text-left transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#0B1F3A]">Net Worth</span>
            <Target className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <p
            className={`font-num text-lg sm:text-xl font-bold mt-1.5 truncate ${
              snapshot.netWorth >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatMoney(snapshot.netWorth, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5">Assets minus debt</p>
        </button>
      </section>

      {/* Financial Overview: Budget, EMI & Next Salary */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" aria-label="Monthly budget and salary overview">
        <button
          type="button"
          onClick={() => onNavigate('expenses')}
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-3xl p-4 text-left transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Current Month Budget</span>
            <Wallet className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="font-num text-lg sm:text-xl font-bold text-[#0B1F3A] mt-1.5 truncate">
            {formatMoney(mb.budgetAvailable, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            {mb.carryForward > 0
              ? `Incl. ${formatMoney(mb.carryForward, dashCurr, state.currencies, {
                  hideDecimalsIfWhole: true,
                })} carry fwd`
              : `${shortMonth} allocated salary`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('emi-payments')}
          className={`bg-white border rounded-3xl p-4 text-left transition-colors ${
            snapshot.overdueEmiCount > 0
              ? 'border-red-300 hover:border-red-400'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Upcoming EMI</span>
            <CalendarCheck
              className={`w-4 h-4 shrink-0 ${
                snapshot.overdueEmiCount > 0 ? 'text-red-600' : 'text-[#0B1F3A]'
              }`}
            />
          </div>
          <p className="font-num text-lg sm:text-xl font-bold text-[#0B1F3A] mt-1.5 truncate">
            {formatMoney(
              snapshot.overdueEmiCount > 0 ? snapshot.totalUnpaidEmiAmount : snapshot.upcomingEmiThisMonth,
              dashCurr,
              state.currencies,
              {
                hideDecimalsIfWhole: true,
              }
            )}
          </p>
          <p
            className={`text-[11px] mt-0.5 truncate ${
              snapshot.overdueEmiCount > 0 ? 'text-red-600 font-semibold' : 'text-slate-500'
            }`}
          >
            {snapshot.overdueEmiCount > 0
              ? `${snapshot.overdueEmiCount} overdue · ${snapshot.nextEmiDueDate ? `Next ${snapshot.nextEmiDueDate}` : `${snapshot.totalRemainingInstallments} left`}`
              : snapshot.upcomingEmiThisMonth === 0 && snapshot.nextEmiDueDate && snapshot.nextEmiMonthTotal > 0
              ? `${formatMoney(snapshot.nextEmiMonthTotal, dashCurr, state.currencies, {
                  hideDecimalsIfWhole: true,
                })} on ${snapshot.nextEmiDueDate}`
              : snapshot.nextEmiDueDate
              ? `Next due ${snapshot.nextEmiDueDate}`
              : 'All settled'}
          </p>
        </button>

        <div className="bg-white border border-slate-200 rounded-3xl p-4 text-left flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">Expected Next Salary</span>
              <Clock
                className={`w-4 h-4 shrink-0 ${
                  nextSal.status === 'received'
                    ? 'text-emerald-600'
                    : nextSal.status === 'pending'
                    ? 'text-amber-600'
                    : 'text-slate-400'
                }`}
              />
            </div>
            <p className="font-num text-lg sm:text-xl font-bold text-[#0B1F3A] mt-1.5 truncate">
              {formatMoney(nextSal.amount, dashCurr, state.currencies, {
                hideDecimalsIfWhole: true,
              })}
            </p>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span
              className={`text-[11px] font-semibold truncate ${
                nextSal.status === 'received'
                  ? 'text-emerald-700'
                  : nextSal.status === 'pending'
                  ? 'text-amber-700'
                  : 'text-slate-500'
              }`}
            >
              {nextSal.status === 'pending' && nextSal.expectedDate
                ? `${nextSal.expectedDate}${nextSal.budgetMonth ? ` → ${formatShortMonthLabel(nextSal.budgetMonth)}` : ''}${
                    nextSal.source === 'recurring' || nextSal.source === 'latest' ? ' (Est.)' : ''
                  }`
                : nextSal.status === 'received'
                ? 'Received'
                : 'Set in Profile'}
            </span>
            {nextSal.status === 'pending' && nextSal.record && onMarkSalaryReceived ? (
              <button
                type="button"
                onClick={() => onMarkSalaryReceived(nextSal.record!)}
                className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 shrink-0"
              >
                Mark Received
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate(nextSal.source === 'none' ? 'profile' : 'income')}
                className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 shrink-0"
              >
                {nextSal.source === 'none' ? 'Set' : 'View'}
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('expenses')}
          className={`rounded-3xl p-4 text-left border transition-colors ${
            mb.exceedsBudget
              ? 'bg-red-50/70 border-red-300 hover:border-red-400'
              : 'bg-emerald-50/50 border-emerald-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#0B1F3A]">Remaining Monthly Budget</span>
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${
                mb.exceedsBudget ? 'text-red-600' : 'text-emerald-700'
              }`}
            />
          </div>
          <p
            className={`font-num text-lg sm:text-xl font-bold mt-1.5 truncate ${
              mb.exceedsBudget ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {formatMoney(mb.remainingBudget, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5 truncate">
            Salary + Carry Fwd − Plan − EMI
          </p>
        </button>
      </section>

      {snapshot.totalMonthIncome === 0 &&
        snapshot.totalMonthExpenses === 0 &&
        snapshot.upcomingEmiThisMonth === 0 &&
        snapshot.dataPresence.otherMonthsWithData.length > 0 && (
          <section className="rounded-3xl border border-slate-200 bg-white px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="min-w-0">
              <p className="font-bold text-[#0B1F3A]">
                No entries dated in {monthLabel}
              </p>
              <p className="text-slate-600 mt-0.5">
                Your saved salary, expenses, or upcoming EMIs are recorded in another month.
              </p>
            </div>
            {onSelectMonth && (
              <div className="flex flex-wrap gap-2 shrink-0">
                {snapshot.dataPresence.otherMonthsWithData.slice(-3).map((mk) => (
                  <button
                    key={mk}
                    type="button"
                    onClick={() => onSelectMonth(mk)}
                    className="px-3 py-1.5 rounded-xl bg-[#0B1F3A] text-white font-semibold hover:bg-[#133159] transition-colors"
                  >
                    View {formatShortMonthLabel(mk)}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

      {(mb.exceedsBudget || mb.exceedsAvailableCash) && (
        <section
          className={`rounded-3xl border px-4 py-3.5 flex items-start gap-3 text-xs ${
            mb.exceedsBudget
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-bold">
              {mb.exceedsBudget
                ? `Planned expenses & EMI exceed ${shortMonth} available budget`
                : 'Upcoming planned payments exceed current cash balance'}
            </p>
            <p className="mt-0.5">
              {mb.exceedsBudget ? (
                <>
                  Short by{' '}
                  <span className="font-num font-bold">
                    {formatMoney(mb.budgetDeficit, dashCurr, state.currencies, {
                      hideDecimalsIfWhole: true,
                    })}
                  </span>{' '}
                  (Allocated Salary + Carry Forward − Planned Expenses − Planned EMI).
                </>
              ) : (
                <>
                  Current cash balance is{' '}
                  <span className="font-num font-bold">
                    {formatMoney(mb.cashShortfall, dashCurr, state.currencies, {
                      hideDecimalsIfWhole: true,
                    })}
                  </span>{' '}
                  below remaining planned spending plus upcoming EMI (pending salary is excluded until received).
                </>
              )}
            </p>
          </div>
        </section>
      )}

      {/* Monthly Overview Strip */}
      <section className="bg-white border border-slate-200 rounded-3xl p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-[#0B1F3A]">Monthly Overview · {monthLabel}</h2>
            <p className="text-xs text-slate-500">Live figures from your saved records</p>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <p className="text-[11px] text-slate-600">Salary Received</p>
            <p className="font-num text-sm font-bold text-emerald-700 mt-0.5">
              {formatMoney(snapshot.monthlySalary, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <p className="text-[11px] text-slate-600">Additional Income</p>
            <p className="font-num text-sm font-bold text-emerald-700 mt-0.5">
              {formatMoney(snapshot.additionalIncome, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <p className="text-[11px] text-slate-600">Total Expenses</p>
            <p className="font-num text-sm font-bold text-red-600 mt-0.5">
              {formatMoney(snapshot.totalMonthExpenses, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <p className="text-[11px] text-slate-600">Total EMI Paid</p>
            <p className="font-num text-sm font-bold text-[#0B1F3A] mt-0.5">
              {formatMoney(snapshot.totalMonthEmiPaid, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <p className="text-[11px] text-slate-600">Savings Added</p>
            <p className="font-num text-sm font-bold text-emerald-700 mt-0.5">
              {formatMoney(snapshot.totalMonthSavingsAdded, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/70">
            <p className="text-[11px] font-medium text-emerald-900">Remaining Money</p>
            <p
              className={`font-num text-sm font-bold mt-0.5 ${
                snapshot.remainingMonthMoney >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {formatMoney(snapshot.remainingMonthMoney, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
        </div>
      </section>

      {/* Monthly Salary vs Expenses vs EMI Comparison */}
      <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#0B1F3A]">
              Monthly Salary vs Expenses vs EMI
            </h2>
            <p className="text-xs text-slate-500">
              Planned comparison for {monthLabel} · Pending salary is excluded from cash balance
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('income')}
            className="text-xs font-bold text-emerald-700 hover:text-emerald-800 text-left sm:text-right"
          >
            Manage Expected Salary
          </button>
        </div>

        {salaryComp.isExceedingSalary && (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5 text-xs text-red-700">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Expenses &amp; EMI Exceed Expected Salary</p>
              <p className="mt-0.5">
                Planned spending and EMIs are{' '}
                <span className="font-num font-bold">
                  {formatMoney(salaryComp.deficitAmount, dashCurr, state.currencies, {
                    hideDecimalsIfWhole: true,
                  })}
                </span>{' '}
                higher than your expected salary plus additional income for {shortMonth}.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Detailed Breakdown Grid */}
          <div className="lg:col-span-7 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <p className="text-slate-600">Expected Salary</p>
                <p className="font-num text-sm font-bold text-[#0B1F3A] mt-0.5">
                  {formatMoney(salaryComp.expectedSalary, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                </p>
                <p
                  className={`text-[10px] font-semibold mt-0.5 ${
                    salaryComp.expectedSalaryStatus === 'received'
                      ? 'text-emerald-700'
                      : salaryComp.expectedSalaryStatus === 'pending'
                      ? 'text-amber-700'
                      : 'text-slate-400'
                  }`}
                >
                  {salaryComp.expectedSalaryStatus === 'received'
                    ? 'Received'
                    : salaryComp.expectedSalaryStatus === 'pending'
                    ? 'Pending'
                    : 'Not set'}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <p className="text-slate-600">Salary Received</p>
                <p className="font-num text-sm font-bold text-emerald-700 mt-0.5">
                  {formatMoney(salaryComp.salaryReceived, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <p className="text-slate-600">Additional Income</p>
                <p className="font-num text-sm font-bold text-emerald-700 mt-0.5">
                  {formatMoney(salaryComp.additionalIncome, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <p className="text-slate-600">Family Transfers</p>
                <p className="font-num text-sm font-bold text-[#0B1F3A] mt-0.5">
                  {formatMoney(salaryComp.familyTransfers, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <p className="text-slate-600">Room Expenses</p>
                <p className="font-num text-sm font-bold text-[#0B1F3A] mt-0.5">
                  {formatMoney(salaryComp.roomExpenses, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <p className="text-slate-600">Food Expenses</p>
                <p className="font-num text-sm font-bold text-[#0B1F3A] mt-0.5">
                  {formatMoney(salaryComp.foodExpenses, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <p className="text-slate-600">Other Expenses</p>
                <p className="font-num text-sm font-bold text-[#0B1F3A] mt-0.5">
                  {formatMoney(salaryComp.otherExpenses, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-red-50/60 border border-red-100">
                <p className="text-red-800">Total Monthly Expenses</p>
                <p className="font-num text-sm font-bold text-red-600 mt-0.5">
                  {formatMoney(salaryComp.totalMonthlyExpenses, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                </p>
                {salaryComp.plannedExpenses > salaryComp.totalMonthlyExpenses && (
                  <p className="text-[10px] text-red-700 mt-0.5 font-num">
                    Planned: {formatMoney(salaryComp.plannedExpenses, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                  </p>
                )}
              </div>
              <div className="p-3 rounded-2xl bg-slate-100 border border-slate-200">
                <p className="text-[#0B1F3A]">Total EMI</p>
                <p className="font-num text-sm font-bold text-[#0B1F3A] mt-0.5">
                  {formatMoney(salaryComp.totalEmi, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                </p>
                <p className="text-[10px] text-slate-600 mt-0.5 font-num">
                  Paid {formatMoney(salaryComp.paidEmi, dashCurr, state.currencies, { hideDecimalsIfWhole: true })} · Due{' '}
                  {formatMoney(salaryComp.upcomingEmi, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
                </p>
              </div>
            </div>

            <div
              className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                salaryComp.isExceedingSalary
                  ? 'bg-red-50 border-red-200'
                  : 'bg-emerald-50/70 border-emerald-200'
              }`}
            >
              <div>
                <p
                  className={`text-xs font-bold ${
                    salaryComp.isExceedingSalary ? 'text-red-800' : 'text-emerald-900'
                  }`}
                >
                  Remaining Salary After All Planned Expenses
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Expected Salary + Additional Income − Planned Expenses − EMI
                </p>
              </div>
              <p
                className={`font-num text-xl sm:text-2xl font-extrabold shrink-0 ${
                  salaryComp.isExceedingSalary ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {formatMoney(salaryComp.remainingSalary, dashCurr, state.currencies, {
                  hideDecimalsIfWhole: true,
                })}
              </p>
            </div>
          </div>

          {/* Visual Comparison Chart */}
          <div className="lg:col-span-5 bg-slate-50 border border-slate-100 rounded-2xl p-4">
            <p className="text-xs font-bold text-[#0B1F3A] mb-2">
              {shortMonth} Cash Allocation ({dashCurr})
            </p>
            <div className="w-full min-w-0">
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={salaryChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#334155' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={50} />
                  <Tooltip
                    formatter={(v) =>
                      formatMoney(Number(v) || 0, dashCurr, state.currencies, {
                        hideDecimalsIfWhole: true,
                      })
                    }
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                    {salaryChartData.map((entry) => (
                      <Cell key={entry.label} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* Charts Row: Income vs Expense + Monthly Expense Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A]">Income vs Expenses</h2>
              <p className="text-xs text-slate-500">6-month cash flow in {dashCurr}</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                Income
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-red-500" />
                Expenses
              </span>
            </div>
          </div>
          <div className="w-full min-w-0">
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={sixMonthData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#334155' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={52} />
                <Tooltip
                  formatter={(v) =>
                    formatMoney(Number(v) || 0, dashCurr, state.currencies, { hideDecimalsIfWhole: true })
                  }
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '14px',
                    border: '1px solid #E2E8F0',
                    color: '#0B1F3A',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="income" name="Income" fill="#059669" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#DC2626" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-3xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A]">Spending by Category</h2>
              <p className="text-xs text-slate-500">{monthLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-800"
            >
              Manage
            </button>
          </div>
          {snapshot.expenseCategoryBreakdown.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm text-slate-500">No expenses logged for {shortMonth} yet.</p>
              <button
                type="button"
                onClick={onQuickAddExpense}
                className="mt-3 min-h-[40px] px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0B1F3A]"
              >
                + Add First Expense
              </button>
            </div>
          ) : (
            <div className="space-y-3 flex-1">
              <div className="w-full min-w-0">
                <ResponsiveContainer width="100%" height={150}>
                  <BarChart
                    data={snapshot.expenseCategoryBreakdown.slice(0, 5)}
                    layout="vertical"
                    margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
                  >
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="category"
                      width={96}
                      tick={{ fontSize: 11, fill: '#0B1F3A' }}
                    />
                    <Tooltip
                      formatter={(v) =>
                        formatMoney(Number(v) || 0, dashCurr, state.currencies, {
                          hideDecimalsIfWhole: true,
                        })
                      }
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="amount" radius={[0, 6, 6, 0]}>
                      {snapshot.expenseCategoryBreakdown.slice(0, 5).map((entry, idx) => (
                        <Cell key={entry.category} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 pt-1 border-t border-slate-100">
                {snapshot.expenseCategoryBreakdown.slice(0, 4).map((c) => (
                  <div key={c.category} className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#0B1F3A] truncate">{c.category}</span>
                    <span className="font-num font-bold text-slate-700 shrink-0">
                      {formatMoney(c.amount, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}{' '}
                      <span className="text-slate-400 font-normal">({c.pct.toFixed(0)}%)</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Next 3 Months Forecast */}
      <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#0B1F3A]">3-Month Financial Forecast</h2>
            <p className="text-xs text-slate-500">
              Projected salary, planned expenses, and scheduled loan EMIs for the next 3 months
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500">Amounts in {dashCurr}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {snapshot.monthlyForecast.map((f) => {
            const isDeficit = f.expectedRemainingBalance < 0;
            return (
              <div
                key={f.monthKey}
                className={`rounded-2xl p-4 border space-y-2.5 ${
                  isDeficit
                    ? 'bg-red-50/40 border-red-200'
                    : 'bg-slate-50 border-slate-200/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#0B1F3A]">{f.label}</p>
                  <span className="text-[10px] font-semibold text-slate-500 capitalize">
                    {f.salarySource === 'scheduled'
                      ? 'Scheduled salary'
                      : f.salarySource === 'recurring'
                      ? 'Recurring est.'
                      : f.salarySource === 'latest'
                      ? 'Latest salary est.'
                      : 'No salary set'}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Expected Salary</span>
                    <span className="font-num font-bold text-emerald-700">
                      {formatMoney(f.expectedSalary, dashCurr, state.currencies, {
                        hideDecimalsIfWhole: true,
                      })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">
                      Planned Expenses
                      {f.expenseSource === 'budget' ? ' (budget)' : f.expenseSource === 'recurring' ? ' (recurring)' : ''}
                    </span>
                    <span className="font-num font-semibold text-[#0B1F3A]">
                      {formatMoney(f.plannedExpenses, dashCurr, state.currencies, {
                        hideDecimalsIfWhole: true,
                      })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Upcoming EMI</span>
                    <span className="font-num font-semibold text-[#0B1F3A]">
                      {formatMoney(f.upcomingEmi, dashCurr, state.currencies, {
                        hideDecimalsIfWhole: true,
                      })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/80">
                    <span className="font-semibold text-slate-700">Total Payments</span>
                    <span className="font-num font-bold text-red-600">
                      {formatMoney(f.totalPayments, dashCurr, state.currencies, {
                        hideDecimalsIfWhole: true,
                      })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-bold text-[#0B1F3A]">Expected Remaining</span>
                    <span
                      className={`font-num font-extrabold text-sm ${
                        isDeficit ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {formatMoney(f.expectedRemainingBalance, dashCurr, state.currencies, {
                        hideDecimalsIfWhole: true,
                      })}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Upcoming EMIs & Upcoming Credit Card Due Dates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A]">Upcoming EMI Payments</h2>
              <p className="text-xs text-slate-500">
                {snapshot.overdueEmiCount > 0
                  ? `${snapshot.overdueEmiCount} overdue · Unpaid installments for ${shortMonth}`
                  : `Unpaid installments for ${shortMonth}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('emi-payments')}
              className="text-xs font-bold text-emerald-700"
            >
              EMI Schedule
            </button>
          </div>
          {upcomingAndOverdueEmis.length === 0 ? (
            <p className="py-5 text-center text-xs text-slate-500">
              {snapshot.computedLoans.length === 0
                ? 'No loans added yet.'
                : `All active EMIs for ${shortMonth} are settled.`}
            </p>
          ) : (
            <div className="space-y-2.5">
              {upcomingAndOverdueEmis.map((item) => {
                const loan = loanMap.get(item.loanId);
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                      item.status === 'Overdue'
                        ? 'bg-red-50/40 border-red-200'
                        : item.status === 'Due Today'
                        ? 'bg-amber-50/40 border-amber-200'
                        : 'bg-slate-50 border-slate-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-[#0B1F3A] truncate">{item.loanName}</p>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            EMI_STATUS_STYLE[item.status]
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {item.lender} · {formatShortMonthLabel(item.billingMonth)} · Due {item.dueDate}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-num text-sm font-bold text-[#0B1F3A]">
                        {formatMoney(item.amount, item.currency, state.currencies, {
                          hideDecimalsIfWhole: true,
                        })}
                      </span>
                      {loan && (
                        <button
                          type="button"
                          onClick={() => onPayEmi(loan, item.billingMonth)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          PAY EMI
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A]">Credit Card Due Dates</h2>
              <p className="text-xs text-slate-500">Balances &amp; monthly due days</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cards')}
              className="text-xs font-bold text-emerald-700"
            >
              Manage Cards
            </button>
          </div>
          {upcomingCards.length === 0 ? (
            <p className="py-5 text-center text-xs text-slate-500">
              {snapshot.computedCards.length === 0
                ? 'No credit cards added yet.'
                : 'Zero credit card balances due.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {upcomingCards.map((card) => (
                <div
                  key={card.id}
                  className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0B1F3A] truncate">
                      {card.bankName} · {card.cardName}
                    </p>
                    <p className="text-xs text-slate-500">
                      Due day {card.paymentDueDay} · {card.utilizationPct.toFixed(0)}% of limit used
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-num text-sm font-bold text-red-600">
                      {formatMoney(card.outstandingBalance, card.currency, state.currencies, {
                        hideDecimalsIfWhole: true,
                      })}
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('cards')}
                      className="text-[11px] font-bold text-emerald-700 mt-0.5"
                    >
                      Pay Bill
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Transactions & Financial Goals Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A]">Recent Transactions</h2>
              <p className="text-xs text-slate-500">Latest activity across all accounts</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-bold text-emerald-700"
            >
              See All
            </button>
          </div>
          {recentTransactions.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No transactions recorded yet. Use the quick buttons above to add your first entry.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentTransactions.map((tx) => (
                <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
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
                      <p className="text-sm font-semibold text-[#0B1F3A] truncate">{tx.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {tx.date} · {tx.category}
                        {tx.accountLabel ? ` · ${tx.accountLabel}` : ''}
                      </p>
                    </div>
                  </div>
                  <p
                    className={`font-num text-sm font-bold shrink-0 ${
                      tx.direction === 'in'
                        ? 'text-emerald-700'
                        : tx.direction === 'out'
                        ? 'text-red-600'
                        : 'text-[#0B1F3A]'
                    }`}
                  >
                    {tx.direction === 'in' ? '+' : tx.direction === 'out' ? '-' : ''}
                    {formatMoney(tx.amount, tx.currency, state.currencies, {
                      hideDecimalsIfWhole: true,
                    })}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A]">Financial Goals</h2>
              <p className="text-xs text-slate-500">Milestones &amp; savings progress</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('goals')}
              className="text-xs font-bold text-emerald-700"
            >
              Manage
            </button>
          </div>
          {state.financialGoals.length === 0 && snapshot.computedSavings.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No financial goals created yet.
            </p>
          ) : (
            <div className="space-y-3">
              {state.financialGoals.slice(0, 3).map((g) => {
                const pct = Math.min(100, percentOf(g.currentAmount, g.targetAmount));
                return (
                  <div key={g.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#0B1F3A] truncate">{g.name}</span>
                      <span className="font-num font-bold text-emerald-700">{pct.toFixed(0)}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-num">
                      <span>
                        {formatMoney(g.currentAmount, g.currency, state.currencies, { hideDecimalsIfWhole: true })}
                      </span>
                      <span>
                        Target:{' '}
                        {formatMoney(g.targetAmount, g.currency, state.currencies, { hideDecimalsIfWhole: true })}
                      </span>
                    </div>
                  </div>
                );
              })}
              {snapshot.computedSavings.slice(0, 2).map((s) => (
                <div key={s.id} className="p-3 rounded-2xl bg-emerald-50/50 border border-emerald-100 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0B1F3A] truncate">{s.name}</span>
                    <span className="font-num font-bold text-emerald-700">{s.progressPercent.toFixed(0)}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-emerald-100 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{ width: `${s.progressPercent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 font-num">
                    <span>
                      {formatMoney(s.currentSaved, s.currency, state.currencies, { hideDecimalsIfWhole: true })}
                    </span>
                    <span>
                      Goal:{' '}
                      {formatMoney(s.targetAmount, s.currency, state.currencies, { hideDecimalsIfWhole: true })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* All Finance Modules Grid (Direct 1-Tap Access) */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#0B1F3A]">Finance Modules</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { id: 'accounts' as NavSection, label: 'Bank Accounts', sub: `${snapshot.computedAccounts.length} accounts`, icon: Building2 },
            { id: 'cards' as NavSection, label: 'Credit Cards', sub: `${snapshot.computedCards.length} cards`, icon: CreditCardIcon },
            { id: 'savings' as NavSection, label: 'Savings & Funds', sub: `${snapshot.computedSavings.length} funds`, icon: PiggyBank },
            { id: 'investments' as NavSection, label: 'Investments', sub: `${state.investments.length} holdings`, icon: TrendingUp },
            { id: 'transfers' as NavSection, label: 'Money Transfers', sub: `${state.transfers.length} transfers`, icon: ArrowLeftRight },
            { id: 'goals' as NavSection, label: 'Financial Goals', sub: `${state.financialGoals.length} goals`, icon: Target },
            { id: 'emi-payments' as NavSection, label: 'EMI Schedule', sub: `${state.emiPayments.length} recorded`, icon: CalendarCheck },
            { id: 'currencies' as NavSection, label: 'Currencies', sub: `Base: ${dashCurr}`, icon: Banknote },
          ].map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onNavigate(mod.id)}
                className="min-h-[76px] p-4 rounded-3xl bg-white border border-slate-200 hover:border-emerald-300 text-left flex items-center gap-3 transition-colors"
              >
                <div className="w-10 h-10 rounded-2xl bg-slate-100 text-[#0B1F3A] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-emerald-700" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-[#0B1F3A] truncate">{mod.label}</p>
                  <p className="text-[11px] text-slate-500 truncate">{mod.sub}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
