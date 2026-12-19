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
        className="grid grid-cols-2 gap-3 sm:gap-4"
        aria-label="Core financial figures"
      >
        {/* 1. Total Assets */}
        <button
          type="button"
          onClick={() => onNavigate('accounts')}
          className="bg-white border border-slate-200 hover:border-emerald-300 active:scale-[0.99] rounded-3xl p-4 sm:p-5 text-left transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Total Assets</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="font-num text-xl sm:text-2xl font-extrabold text-emerald-700 mt-2 truncate">
            {formatMoney(snapshot.totalAssets, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">Cash, savings &amp; investments</p>
        </button>

        {/* 2. Total Liabilities */}
        <button
          type="button"
          onClick={() => onNavigate('loans')}
          className="bg-white border border-slate-200 hover:border-red-300 active:scale-[0.99] rounded-3xl p-4 sm:p-5 text-left transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Total Liabilities</span>
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
          </div>
          <p className="font-num text-xl sm:text-2xl font-extrabold text-red-600 mt-2 truncate">
            {formatMoney(snapshot.totalLiabilities, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
            {activeLoansCount} active {activeLoansCount === 1 ? 'loan' : 'loans'}
            {snapshot.totalCreditCardOutstanding > 0 ? ' + cards' : ''}
          </p>
        </button>

        {/* 3. Monthly Salary */}
        <button
          type="button"
          onClick={() => onNavigate('income')}
          className="bg-white border border-slate-200 hover:border-emerald-300 active:scale-[0.99] rounded-3xl p-4 sm:p-5 text-left transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Monthly Salary</span>
            <Banknote className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="font-num text-xl sm:text-2xl font-extrabold text-emerald-700 mt-2 truncate">
            {formatMoney(monthlySalary, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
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
          className="bg-white border border-slate-200 hover:border-red-300 active:scale-[0.99] rounded-3xl p-4 sm:p-5 text-left transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Monthly Total Expenses</span>
            <Receipt className="w-4 h-4 text-red-600 shrink-0" />
          </div>
          <p className="font-num text-xl sm:text-2xl font-extrabold text-red-600 mt-2 truncate">
            {formatMoney(monthlyExpenses, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
            {monthlyExpenses === 0 && snapshot.dataPresence.latestExpenseMonth
              ? `${formatShortMonthLabel(snapshot.dataPresence.latestExpenseMonth)}: ${formatMoney(
                  snapshot.dataPresence.latestExpenseAmount,
                  dashCurr,
                  state.currencies,
                  { hideDecimalsIfWhole: true }
                )}`
              : `${shortMonth} expenses (excl. EMI)`}
          </p>
        </button>

        {/* 5. Monthly Total EMI */}
        <button
          type="button"
          onClick={() => onNavigate('loans')}
          className="bg-white border border-slate-200 hover:border-slate-300 active:scale-[0.99] rounded-3xl p-4 sm:p-5 text-left transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Monthly Total EMI</span>
            <CalendarCheck className="w-4 h-4 text-[#0B1F3A] shrink-0" />
          </div>
          <p className="font-num text-xl sm:text-2xl font-extrabold text-[#0B1F3A] mt-2 truncate">
            {formatMoney(monthlyEmiTotal, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
            {monthlyEmiTotal === 0 && snapshot.nextEmiDueDate && snapshot.nextEmiMonthTotal > 0
              ? `Next: ${formatMoney(snapshot.nextEmiMonthTotal, dashCurr, state.currencies, {
                  hideDecimalsIfWhole: true,
                })} (${formatShortMonthLabel(snapshot.nextEmiDueDate.slice(0, 7))})`
              : `${paidEmiCount} paid · ${pendingEmiCount} pending`}
          </p>
        </button>

        {/* 6. Monthly Save Balance */}
        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className={`rounded-3xl p-4 sm:p-5 text-left border active:scale-[0.99] transition-all ${
            saveBalance >= 0
              ? 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-300'
              : 'bg-red-50/70 border-red-200 hover:border-red-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#0B1F3A]">Monthly Save Balance</span>
            <Wallet
              className={`w-4 h-4 shrink-0 ${
                saveBalance >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            />
          </div>
          <p
            className={`font-num text-xl sm:text-2xl font-extrabold mt-2 truncate ${
              saveBalance >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatMoney(saveBalance, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-600 mt-1 truncate">Salary − Expenses − EMI</p>
        </button>
      </section>

      {/* Jump helper when selected month has zero entries while saved records exist in other months */}
      {hasNoMonthActivity && snapshot.dataPresence.otherMonthsWithData.length > 0 && onSelectMonth && (
        <section className="rounded-3xl border border-slate-200 bg-white px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="flex items-start gap-2.5 min-w-0">
            <Landmark className="w-4 h-4 text-[#0B1F3A] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-bold text-[#0B1F3A]">No entries in {monthLabel}</p>
              <p className="text-slate-600 mt-0.5">
                Jump to a month with your saved salary, expenses, or EMIs.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {snapshot.dataPresence.otherMonthsWithData.slice(-3).map((mk) => (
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
