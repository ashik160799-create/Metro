import React from 'react';
import {
  Banknote,
  CalendarCheck,
  Landmark,
  Receipt,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { FinanceState, LoanComputed, NavSection, UpcomingSalary } from '../types/finance';
import { formatMoney } from '../utils/currency';
import { FinancialSnapshot } from '../utils/financeEngine';
import { formatMonthLabel, formatShortMonthLabel, round2 } from '../utils/loanMath';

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

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  snapshot,
  onNavigate,
  onSelectMonth,
}) => {
  const dashCurr = state.dashboardCurrency;
  const monthKey = state.selectedMonth;
  const monthLabel = formatMonthLabel(monthKey);
  const shortMonth = monthLabel.split(' ')[0] || monthLabel;

  const monthlySalary = snapshot.monthlySalary;
  const monthlyExpenses = snapshot.monthlyNonEmiExpenses;
  const monthlyEmiTotal = snapshot.totalMonthEmiCommitment;
  const saveBalance = snapshot.monthlySaveBalance;

  const paidEmiCount = snapshot.selectedMonthEmiSchedule.filter((i) => i.status === 'Paid').length;
  const pendingEmiCount = snapshot.selectedMonthEmiSchedule.filter((i) => i.status !== 'Paid').length;

  const activeLoansCount = snapshot.computedLoans.filter((l) => l.status === 'Active').length;
  const hasBankAccounts = state.accounts.length > 0;
  const selectedMonthNetCash = round2(snapshot.totalMonthIncome - snapshot.totalMonthExpenses);
  const otherCashDiff = hasBankAccounts
    ? 0
    : round2(snapshot.availableBalance - selectedMonthNetCash);
  const hasOtherCashAdjustments = !hasBankAccounts && Math.abs(otherCashDiff) >= 0.01;
  const assetsSubtitle = hasBankAccounts
    ? 'Cash, savings & investments'
    : hasOtherCashAdjustments
      ? `${
          state.savingsContributions.length > 0 || state.creditCardTransactions.length > 0
            ? 'Other months/transfers'
            : 'Incl. other months'
        }: ${otherCashDiff > 0 ? '+' : ''}${formatMoney(otherCashDiff, dashCurr, state.currencies, {
          hideDecimalsIfWhole: true,
        })}`
      : 'All-time cash left';
  const nextEmiMonthKey = snapshot.nextEmiDueDate ? snapshot.nextEmiDueDate.slice(0, 7) : null;
  const hasUpcomingEmiInOtherMonth =
    monthlyEmiTotal === 0 &&
    Boolean(nextEmiMonthKey) &&
    nextEmiMonthKey !== monthKey &&
    snapshot.nextEmiMonthTotal > 0;
  const hasNoMonthActivity =
    monthlySalary === 0 && monthlyExpenses === 0 && monthlyEmiTotal === 0;

  return (
    <div className="space-y-4">
      {/* Simple Header Summary: Selected Month Save Balance */}
      <section
        className="bg-[#0B1F3A] text-white rounded-3xl p-5 sm:p-6 shadow-sm"
        aria-label="Monthly Save Balance"
      >
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
          {monthLabel}
        </p>
        <p className="text-xs text-slate-300 mt-1.5">Monthly Save Balance</p>
        <p
          className={`font-num text-3xl sm:text-4xl font-extrabold tracking-tight mt-1 ${
            saveBalance >= 0 ? 'text-white' : 'text-red-300'
          }`}
        >
          {formatMoney(saveBalance, dashCurr, state.currencies, {
            hideDecimalsIfWhole: true,
          })}
        </p>
        <p className="text-[11px] text-slate-300 mt-2 font-num">
          {formatMoney(monthlySalary, dashCurr, state.currencies, { hideDecimalsIfWhole: true })} −{' '}
          {formatMoney(monthlyExpenses, dashCurr, state.currencies, { hideDecimalsIfWhole: true })} −{' '}
          {formatMoney(monthlyEmiTotal, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
        </p>
      </section>

      {/* Core 6 Dashboard Cards */}
      <section
        className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4"
        aria-label="Core financial figures"
      >
        {/* 1. Total Assets */}
        <button
          type="button"
          onClick={() => onNavigate('accounts')}
          className="bg-white border border-slate-200 hover:border-emerald-300 active:scale-[0.99] rounded-3xl p-3.5 sm:p-5 text-left transition-all min-w-0"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-slate-600">Total Assets</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="font-num text-[clamp(14px,3.6vw,22px)] sm:text-xl xl:text-2xl font-extrabold text-emerald-700 mt-2 tracking-tight truncate leading-tight">
            {formatMoney(snapshot.totalAssets, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 leading-snug">{assetsSubtitle}</p>
        </button>

        {/* 2. Total Liabilities */}
        <button
          type="button"
          onClick={() => onNavigate('loans')}
          className="bg-white border border-slate-200 hover:border-red-300 active:scale-[0.99] rounded-3xl p-3.5 sm:p-5 text-left transition-all min-w-0"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-slate-600">Total Liabilities</span>
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
          </div>
          <p className="font-num text-[clamp(14px,3.6vw,22px)] sm:text-xl xl:text-2xl font-extrabold text-red-600 mt-2 tracking-tight truncate leading-tight">
            {formatMoney(snapshot.totalLiabilities, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 leading-snug">
            {activeLoansCount} active {activeLoansCount === 1 ? 'loan' : 'loans'}
            {snapshot.totalCreditCardOutstanding > 0 ? ' + cards' : ''}
          </p>
        </button>

        {/* 3. Monthly Salary */}
        <button
          type="button"
          onClick={() => onNavigate('income')}
          className="bg-white border border-slate-200 hover:border-emerald-300 active:scale-[0.99] rounded-3xl p-3.5 sm:p-5 text-left transition-all min-w-0"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-slate-600">Monthly Salary</span>
            <Banknote className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="font-num text-[clamp(14px,3.6vw,22px)] sm:text-xl xl:text-2xl font-extrabold text-emerald-700 mt-2 tracking-tight truncate leading-tight">
            {formatMoney(monthlySalary, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 leading-snug">
            {monthlySalary === 0 && snapshot.dataPresence.latestIncomeMonth
              ? `${formatShortMonthLabel(snapshot.dataPresence.latestIncomeMonth)}: ${formatMoney(
                  snapshot.dataPresence.latestIncomeAmount,
                  dashCurr,
                  state.currencies,
                  { hideDecimalsIfWhole: true }
                )}`
              : `${shortMonth} salary received`}
          </p>
        </button>

        {/* 4. Monthly Total Expenses */}
        <button
          type="button"
          onClick={() => onNavigate('expenses')}
          className="bg-white border border-slate-200 hover:border-red-300 active:scale-[0.99] rounded-3xl p-3.5 sm:p-5 text-left transition-all min-w-0"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-slate-600">Monthly Total Expenses</span>
            <Receipt className="w-4 h-4 text-red-600 shrink-0" />
          </div>
          <p className="font-num text-[clamp(14px,3.6vw,22px)] sm:text-xl xl:text-2xl font-extrabold text-red-600 mt-2 tracking-tight truncate leading-tight">
            {formatMoney(monthlyExpenses, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 leading-snug">
            {monthlyExpenses === 0 && snapshot.dataPresence.latestExpenseMonth
              ? `${formatShortMonthLabel(snapshot.dataPresence.latestExpenseMonth)}: ${formatMoney(
                  snapshot.dataPresence.latestExpenseAmount,
                  dashCurr,
                  state.currencies,
                  { hideDecimalsIfWhole: true }
                )}`
              : snapshot.recurringPendingExpensesTotal > 0
                ? snapshot.actualNonEmiExpenses > 0
                  ? `Incl. ${formatMoney(
                      snapshot.recurringPendingExpensesTotal,
                      dashCurr,
                      state.currencies,
                      { hideDecimalsIfWhole: true }
                    )} recurring`
                  : `${formatMoney(
                      snapshot.recurringPendingExpensesTotal,
                      dashCurr,
                      state.currencies,
                      { hideDecimalsIfWhole: true }
                    )} auto-recurring`
                : `${shortMonth} expenses (excl. EMI)`}
          </p>
        </button>

        {/* 5. Monthly Total EMI */}
        <button
          type="button"
          onClick={() => onNavigate('loans')}
          className="bg-white border border-slate-200 hover:border-slate-300 active:scale-[0.99] rounded-3xl p-3.5 sm:p-5 text-left transition-all min-w-0"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-slate-600">Monthly Total EMI</span>
            <CalendarCheck className="w-4 h-4 text-[#0B1F3A] shrink-0" />
          </div>
          <p className="font-num text-[clamp(14px,3.6vw,22px)] sm:text-xl xl:text-2xl font-extrabold text-[#0B1F3A] mt-2 tracking-tight truncate leading-tight">
            {formatMoney(monthlyEmiTotal, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 leading-snug">
            {monthlyEmiTotal === 0 && nextEmiMonthKey && snapshot.nextEmiMonthTotal > 0
              ? `Next: ${formatMoney(snapshot.nextEmiMonthTotal, dashCurr, state.currencies, {
                  hideDecimalsIfWhole: true,
                })} in ${formatShortMonthLabel(nextEmiMonthKey)}`
              : `${paidEmiCount} paid · ${pendingEmiCount} pending`}
          </p>
        </button>

        {/* 6. Monthly Save Balance */}
        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className={`rounded-3xl p-3.5 sm:p-5 text-left border active:scale-[0.99] transition-all min-w-0 ${
            saveBalance >= 0
              ? 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-300'
              : 'bg-red-50/70 border-red-200 hover:border-red-300'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-[#0B1F3A]">Monthly Save Balance</span>
            <Wallet
              className={`w-4 h-4 shrink-0 ${
                saveBalance >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            />
          </div>
          <p
            className={`font-num text-[clamp(14px,3.6vw,22px)] sm:text-xl xl:text-2xl font-extrabold mt-2 tracking-tight truncate leading-tight ${
              saveBalance >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatMoney(saveBalance, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-600 mt-1 leading-snug">Salary − Expenses − EMI</p>
        </button>
      </section>

      {/* Jump helper when selected month has zero entries or no EMIs due while upcoming EMIs exist */}
      {onSelectMonth &&
        ((hasNoMonthActivity && snapshot.dataPresence.otherMonthsWithData.length > 0) ||
          hasUpcomingEmiInOtherMonth) && (
          <section className="rounded-3xl border border-slate-200 bg-white px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="flex items-start gap-2.5 min-w-0">
              <Landmark className="w-4 h-4 text-[#0B1F3A] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-bold text-[#0B1F3A]">
                  {hasNoMonthActivity
                    ? `No entries in ${monthLabel}`
                    : `No EMIs due in ${monthLabel}`}
                </p>
                <p className="text-slate-600 mt-0.5">
                  {hasNoMonthActivity
                    ? 'Jump to a month with your saved salary, expenses, or EMIs.'
                    : `Next scheduled EMI is ${formatMoney(
                        snapshot.nextEmiMonthTotal,
                        dashCurr,
                        state.currencies,
                        { hideDecimalsIfWhole: true }
                      )} in ${formatMonthLabel(nextEmiMonthKey!)}.`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              {(hasNoMonthActivity
                ? snapshot.dataPresence.otherMonthsWithData.slice(-3)
                : [nextEmiMonthKey!]
              ).map((mk) => (
                <button
                  key={mk}
                  type="button"
                  onClick={() => onSelectMonth(mk)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0B1F3A] text-white font-semibold hover:bg-[#133159] transition-colors"
                >
                  {formatShortMonthLabel(mk)}
                </button>
              ))}
            </div>
          </section>
        )}
    </div>
  );
};
