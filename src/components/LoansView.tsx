import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Landmark,
  Plus,
  Table2,
  Trash2,
} from 'lucide-react';
import { FinanceState, Loan, LoanComputed } from '../types/finance';
import { convertCurrency, formatMoney } from '../utils/currency';
import {
  buildAmortizationSchedule,
  formatShortMonthLabel,
  isLoanEmiPaidForMonth,
  round2,
} from '../utils/loanMath';

interface LoansViewProps {
  state: FinanceState;
  computedLoans: LoanComputed[];
  onAddLoan: () => void;
  onEditLoan: (loan: Loan) => void;
  onDeleteLoan: (loan: LoanComputed) => void;
  onPayEmi: (loan: LoanComputed) => void;
  onMarkAsPaid?: (loan: LoanComputed, targetBillingMonth?: string) => void;
  onOpenEmiHistory?: () => void;
}

export const LoansView: React.FC<LoansViewProps> = ({
  state,
  computedLoans,
  onAddLoan,
  onEditLoan,
  onDeleteLoan,
  onPayEmi,
  onMarkAsPaid,
  onOpenEmiHistory,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Closed'>('all');
  const [currencyFilter, setCurrencyFilter] = useState<string>('all');
  const [expandedScheduleId, setExpandedScheduleId] = useState<string | null>(null);

  const dashCurr = state.dashboardCurrency;

  const usedCurrencies = useMemo(
    () => Array.from(new Set(computedLoans.map((l) => l.currency))),
    [computedLoans]
  );

  const filteredLoans = useMemo(() => {
    return computedLoans.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (currencyFilter !== 'all' && l.currency !== currencyFilter) return false;
      return true;
    });
  }, [computedLoans, statusFilter, currencyFilter]);

  const totals = useMemo(() => {
    const outstanding = round2(
      computedLoans.reduce(
        (s, l) => s + round2(convertCurrency(l.outstandingBalance, l.currency, dashCurr, state.currencies)),
        0
      )
    );
    const totalPaid = round2(
      computedLoans.reduce(
        (s, l) => s + round2(convertCurrency(l.totalPaid, l.currency, dashCurr, state.currencies)),
        0
      )
    );
    const monthlyEmiCommitment = round2(
      computedLoans
        .filter((l) => l.status === 'Active')
        .reduce(
          (s, l) => s + round2(convertCurrency(l.monthlyEmi, l.currency, dashCurr, state.currencies)),
          0
        )
    );
    return { outstanding, totalPaid, monthlyEmiCommitment };
  }, [computedLoans, dashCurr, state.currencies]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0B1F3A]">My Loans</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Track every loan balance and pay monthly EMIs in one tap.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddLoan}
          className="min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Loan</span>
        </button>
      </div>

      {onOpenEmiHistory && (
        <div className="inline-flex p-1 bg-slate-200/70 rounded-2xl">
          <span className="min-h-[38px] px-4 py-1.5 text-xs font-bold rounded-xl bg-white text-[#0B1F3A] shadow-xs inline-flex items-center">
            My Loans ({computedLoans.length})
          </span>
          <button
            type="button"
            onClick={onOpenEmiHistory}
            className="min-h-[38px] px-4 py-1.5 text-xs font-bold rounded-xl text-slate-600 hover:text-[#0B1F3A] inline-flex items-center"
          >
            EMI History ({state.emiPayments.length})
          </button>
        </div>
      )}

      {/* Clear 3-Stat Summary */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
        <div>
          <p className="text-xs font-medium text-slate-600">Total Loan Left ({dashCurr})</p>
          <p className="mt-1 font-num text-2xl font-extrabold text-[#0B1F3A]">
            {formatMoney(totals.outstanding, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
          </p>
        </div>
        <div className="pt-3 sm:pt-0 sm:pl-5">
          <p className="text-xs font-medium text-slate-600">Monthly EMI Total ({dashCurr})</p>
          <p className="mt-1 font-num text-2xl font-extrabold text-[#0B1F3A]">
            {formatMoney(totals.monthlyEmiCommitment, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
        </div>
        <div className="pt-3 sm:pt-0 sm:pl-5">
          <p className="text-xs font-medium text-slate-600">Total Paid So Far ({dashCurr})</p>
          <p className="mt-1 font-num text-2xl font-extrabold text-emerald-700">
            {formatMoney(totals.totalPaid, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
          </p>
        </div>
      </div>

      {/* Simple Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-200/70 rounded-xl">
          {(['all', 'Active', 'Closed'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`min-h-[38px] px-4 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === status
                  ? 'bg-white text-[#0B1F3A] shadow-xs'
                  : 'text-slate-600 hover:text-[#0B1F3A]'
              }`}
            >
              {status === 'all' ? 'All Loans' : status === 'Active' ? 'Active' : 'Paid Off'}
            </button>
          ))}
        </div>

        {usedCurrencies.length > 1 && (
          <select
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value)}
            aria-label="Filter loans by currency"
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#0B1F3A]"
          >
            <option value="all">All Currencies</option>
            {usedCurrencies.map((code) => (
              <option key={code} value={code}>
                {code} Loans
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Loan Cards */}
      {filteredLoans.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center">
          <Landmark className="w-9 h-9 text-slate-400 mx-auto" />
          <p className="mt-3 text-base font-bold text-[#0B1F3A]">No loans found</p>
          <p className="mt-1 text-sm text-slate-600">
            Add your personal, car, or home loan to start tracking EMIs.
          </p>
          <button
            type="button"
            onClick={onAddLoan}
            className="mt-4 min-h-[46px] px-6 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
          >
            Add First Loan
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredLoans.map((loan) => {
            const isExpanded = expandedScheduleId === loan.id;
            const schedule = isExpanded ? buildAmortizationSchedule(loan, state.emiPayments) : [];
            const paidThisMonth = isLoanEmiPaidForMonth(
              loan.id,
              state.selectedMonth,
              state.emiPayments
            );
            const loanHistory = isExpanded
              ? state.emiPayments
                  .filter((p) => p.loanId === loan.id)
                  .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate) || b.installmentNumber - a.installmentNumber)
              : [];
            const convertedBal = convertCurrency(
              loan.outstandingBalance,
              loan.currency,
              dashCurr,
              state.currencies
            );

            return (
              <article
                key={loan.id}
                className="bg-white border border-slate-200 rounded-3xl overflow-hidden"
              >
                <div className="p-5 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-slate-600 flex flex-wrap items-center gap-1.5">
                        <span>
                          {loan.lender} · {loan.currency} · {loan.interestRate}% yearly ·{' '}
                          <span
                            className={
                              loan.status === 'Active'
                                ? 'font-bold text-emerald-700'
                                : 'font-bold text-slate-600'
                            }
                          >
                            {loan.status === 'Active' ? 'Active' : 'Paid Off'}
                          </span>
                        </span>
                        {loan.status === 'Active' && loan.selectedMonthEmiStatus !== 'Closed' && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              paidThisMonth
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : loan.selectedMonthEmiStatus === 'Overdue'
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {paidThisMonth
                              ? 'Paid'
                              : loan.selectedMonthEmiStatus === 'Overdue'
                              ? 'Pending · Overdue'
                              : 'Pending'}
                          </span>
                        )}
                      </p>
                      <h2 className="mt-1 text-xl font-extrabold text-[#0B1F3A]">{loan.name}</h2>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {loan.status === 'Active' &&
                        (paidThisMonth ? (
                          <span className="min-h-[44px] px-4 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Paid ({formatShortMonthLabel(state.selectedMonth)})</span>
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onMarkAsPaid
                                  ? onMarkAsPaid(loan, state.selectedMonth)
                                  : onPayEmi(loan)
                              }
                              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-sm font-bold transition-all inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>Mark as Paid</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onPayEmi(loan)}
                              className="min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-[#0B1F3A] hover:bg-slate-50 text-xs font-bold transition-colors whitespace-nowrap"
                            >
                              Custom
                            </button>
                          </>
                        ))}
                      <button
                        type="button"
                        onClick={() => onEditLoan(loan)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl border border-slate-200 text-slate-600 hover:text-[#0B1F3A] hover:bg-slate-50"
                        aria-label={`Edit ${loan.name}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLoan(loan)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50"
                        aria-label={`Delete ${loan.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Primary Balance */}
                  <div className="mt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-600">Still Left to Pay</p>
                      <p className="font-num text-3xl font-extrabold text-[#0B1F3A] mt-0.5">
                        {formatMoney(loan.outstandingBalance, loan.currency, state.currencies, {
                          hideDecimalsIfWhole: true,
                        })}
                      </p>
                      {loan.currency !== dashCurr && (
                        <p className="text-xs text-slate-600 font-num mt-0.5">
                          ≈{' '}
                          {formatMoney(convertedBal, dashCurr, state.currencies, {
                            hideDecimalsIfWhole: true,
                          })}{' '}
                          in {dashCurr}
                        </p>
                      )}
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-xs text-slate-600">Original Loan</p>
                      <p className="font-num text-base font-bold text-[#0B1F3A] mt-0.5">
                        {formatMoney(loan.originalAmount, loan.currency, state.currencies, {
                          hideDecimalsIfWhole: true,
                        })}
                        {loan.currency !== dashCurr && (
                          <span className="block sm:inline sm:ml-1 text-xs font-semibold text-slate-500">
                            (
                            {formatMoney(
                              round2(
                                convertCurrency(
                                  loan.originalAmount,
                                  loan.currency,
                                  dashCurr,
                                  state.currencies
                                )
                              ),
                              dashCurr,
                              state.currencies,
                              { hideDecimalsIfWhole: true }
                            )}
                            )
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-4">
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                        style={{ width: `${loan.progressPercent}%` }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-num font-bold text-emerald-700">
                        {loan.progressPercent.toFixed(1)}% paid off (
                        {formatMoney(loan.totalPrincipalPaid, loan.currency, state.currencies, {
                          hideDecimalsIfWhole: true,
                        })}
                        )
                      </span>
                      <span className="font-num text-slate-600">
                        Total paid:{' '}
                        {formatMoney(loan.totalPaid, loan.currency, state.currencies, {
                          hideDecimalsIfWhole: true,
                        })}{' '}
                        (Interest:{' '}
                        {formatMoney(loan.totalInterestPaid, loan.currency, state.currencies, {
                          hideDecimalsIfWhole: true,
                        })}
                        )
                      </span>
                    </div>
                  </div>

                  {/* Clean Info Row */}
                  <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-6 gap-3.5 text-xs">
                    <div>
                      <p className="text-slate-600">Monthly EMI</p>
                      <p className="font-num font-bold text-[#0B1F3A] mt-0.5">
                        {formatMoney(loan.monthlyEmi, loan.currency, state.currencies, {
                          hideDecimalsIfWhole: true,
                        })}
                        {loan.currency !== dashCurr && (
                          <span className="block text-[11px] font-semibold text-slate-500">
                            (
                            {formatMoney(
                              round2(
                                convertCurrency(
                                  loan.monthlyEmi,
                                  loan.currency,
                                  dashCurr,
                                  state.currencies
                                )
                              ),
                              dashCurr,
                              state.currencies,
                              { hideDecimalsIfWhole: true }
                            )}
                            )
                          </span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-600">Next Due Date</p>
                      <p className="font-num font-bold text-[#0B1F3A] mt-0.5">
                        {loan.nextEmiDueDate || (loan.status === 'Closed' ? 'Closed' : `Day ${loan.emiDueDay}`)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-600">Total Months</p>
                      <p className="font-num font-bold text-[#0B1F3A] mt-0.5">
                        {loan.totalTenure} mo
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-600">Start Date</p>
                      <p className="font-num font-bold text-[#0B1F3A] mt-0.5">{loan.emiStartDate}</p>
                    </div>
                    <div>
                      <p className="text-slate-600">EMIs Paid</p>
                      <p className="font-num font-bold text-emerald-700 mt-0.5">{loan.emisPaid}</p>
                    </div>
                    <div>
                      <p className="text-slate-600">EMIs Left</p>
                      <p className="font-num font-bold text-[#0B1F3A] mt-0.5">
                        {loan.emisRemaining}
                      </p>
                    </div>
                  </div>

                  {/* Payment Plan Button */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setExpandedScheduleId(isExpanded ? null : loan.id)}
                      className="min-h-[40px] inline-flex items-center gap-2 text-xs font-bold text-[#0B1F3A] hover:text-emerald-700"
                    >
                      <Table2 className="w-4 h-4 text-emerald-700" />
                      <span>
                        {isExpanded ? 'Hide Payment History & Plan' : 'Payment History & Plan'}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                    {loan.notes && (
                      <span className="text-xs text-slate-500 truncate max-w-[180px] sm:max-w-xs">
                        {loan.notes}
                      </span>
                    )}
                  </div>
                </div>

                {/* Payment History & Plan Table */}
                {isExpanded && (
                  <div className="border-t border-slate-200 bg-slate-50 px-5 py-4 space-y-4">
                    <div>
                      <h3 className="text-xs font-bold text-[#0B1F3A] mb-2">
                        Payment History ({loanHistory.length})
                      </h3>
                      {loanHistory.length === 0 ? (
                        <p className="text-xs text-slate-500 bg-white border border-slate-200 rounded-2xl px-4 py-3">
                          No EMI payments recorded yet. Tap &ldquo;Mark as Paid&rdquo; when you pay an installment.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white overflow-hidden">
                          {loanHistory.map((p) => (
                            <div
                              key={p.id}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-bold text-[#0B1F3A]">
                                  {formatShortMonthLabel(p.billingMonth)} · EMI #{p.installmentNumber}
                                </p>
                                <p className="text-[11px] text-slate-500 font-num">
                                  Paid {p.paymentDate} · Principal{' '}
                                  <span className="text-emerald-700 font-semibold">
                                    {formatMoney(p.principalComponent, p.currency, state.currencies)}
                                  </span>{' '}
                                  · Interest {formatMoney(p.interestComponent, p.currency, state.currencies)}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-num font-bold text-[#0B1F3A]">
                                  {formatMoney(p.totalAmount, p.currency, state.currencies, {
                                    hideDecimalsIfWhole: true,
                                  })}
                                  {p.currency !== dashCurr && (
                                    <span className="block text-[11px] font-semibold text-slate-500">
                                      (
                                      {formatMoney(
                                        round2(
                                          convertCurrency(
                                            p.totalAmount,
                                            p.currency,
                                            dashCurr,
                                            state.currencies
                                          )
                                        ),
                                        dashCurr,
                                        state.currencies,
                                        { hideDecimalsIfWhole: true }
                                      )}
                                      )
                                    </span>
                                  )}
                                </p>
                                <p className="text-[10px] font-bold text-emerald-700">Paid</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-xs font-bold text-[#0B1F3A]">
                          Month-by-Month Payment Plan ({schedule.length} EMIs)
                        </h3>
                        <span className="text-xs text-slate-600">In {loan.currency}</span>
                      </div>
                    <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="py-2.5 px-3 font-bold">#</th>
                            <th className="py-2.5 px-3 font-bold">Month</th>
                            <th className="py-2.5 px-3 font-bold text-right">EMI</th>
                            <th className="py-2.5 px-3 font-bold text-right">Principal</th>
                            <th className="py-2.5 px-3 font-bold text-right">Interest</th>
                            <th className="py-2.5 px-3 font-bold text-right">Balance Left</th>
                            <th className="py-2.5 px-3 font-bold text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {schedule.map((row) => (
                            <tr
                              key={`${row.installment}-${row.monthKey}`}
                              className={
                                row.status === 'Recorded'
                                  ? 'bg-emerald-50/40'
                                  : row.status === 'Paid'
                                  ? 'bg-slate-50/50 text-slate-500'
                                  : 'hover:bg-slate-50/60'
                              }
                            >
                              <td className="py-2 px-3 font-num">{row.installment}</td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {formatShortMonthLabel(row.monthKey)}
                              </td>
                              <td className="py-2 px-3 text-right font-num font-medium">
                                {formatMoney(row.emi, loan.currency, state.currencies)}
                              </td>
                              <td className="py-2 px-3 text-right font-num text-emerald-700 font-semibold">
                                {formatMoney(row.principal, loan.currency, state.currencies)}
                              </td>
                              <td className="py-2 px-3 text-right font-num text-slate-600">
                                {formatMoney(row.interest, loan.currency, state.currencies)}
                              </td>
                              <td className="py-2 px-3 text-right font-num font-bold text-[#0B1F3A]">
                                {formatMoney(row.closingBalance, loan.currency, state.currencies)}
                              </td>
                              <td className="py-2 px-3 text-right whitespace-nowrap">
                                <span
                                  className={
                                    row.status === 'Recorded' || row.status === 'Paid'
                                      ? 'font-bold text-emerald-700'
                                      : 'text-slate-500'
                                  }
                                >
                                  {row.status === 'Recorded' ? 'Paid' : row.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
