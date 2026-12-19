import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarCheck, CheckCircle2, Edit3, Trash2 } from 'lucide-react';
import { EmiPayment, EmiStatus, FinanceState, LoanComputed } from '../types/finance';
import { convertCurrency, formatMoney } from '../utils/currency';
import { FinancialSnapshot } from '../utils/financeEngine';
import { formatMonthLabel, formatShortMonthLabel } from '../utils/loanMath';

interface EmiPaymentsViewProps {
  state: FinanceState;
  snapshot: FinancialSnapshot;
  computedLoans: LoanComputed[];
  onPayEmi: (loan: LoanComputed, targetBillingMonth?: string) => void;
  onMarkAsPaid?: (loan: LoanComputed, targetBillingMonth?: string) => void;
  onEditEmiPayment: (payment: EmiPayment, loan: LoanComputed) => void;
  onDeleteEmiPayment: (payment: EmiPayment) => void;
  onOpenLoans?: () => void;
}

const STATUS_BADGE_CLASSES: Record<EmiStatus, string> = {
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Upcoming: 'bg-amber-50 text-amber-800 border-amber-200',
  'Due Today': 'bg-amber-50 text-amber-800 border-amber-200',
  Overdue: 'bg-red-50 text-red-700 border-red-200',
};

export const EmiPaymentsView: React.FC<EmiPaymentsViewProps> = ({
  state,
  snapshot,
  computedLoans,
  onPayEmi,
  onMarkAsPaid,
  onEditEmiPayment,
  onDeleteEmiPayment,
  onOpenLoans,
}) => {
  const [selectedLoanId, setSelectedLoanId] = useState<string>('all');
  const [monthScope, setMonthScope] = useState<'all' | 'selected'>('all');

  const dashCurr = state.dashboardCurrency;
  const loanMap = useMemo(() => new Map(computedLoans.map((l) => [l.id, l])), [computedLoans]);
  const activeLoans = useMemo(() => computedLoans.filter((l) => l.status === 'Active'), [computedLoans]);

  const combinedSchedule = useMemo(() => {
    const seen = new Set<string>();
    const rows = [...snapshot.overdueEmiItems, ...snapshot.selectedMonthEmiSchedule];
    return rows.filter((item) => {
      const key = `${item.loanId}::${item.billingMonth}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [snapshot.overdueEmiItems, snapshot.selectedMonthEmiSchedule]);

  const filteredPayments = useMemo(() => {
    return [...state.emiPayments]
      .filter((p) => {
        if (selectedLoanId !== 'all' && p.loanId !== selectedLoanId) return false;
        if (monthScope === 'selected' && p.billingMonth !== state.selectedMonth) return false;
        return true;
      })
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate) || b.installmentNumber - a.installmentNumber);
  }, [state.emiPayments, selectedLoanId, monthScope, state.selectedMonth]);

  const historyTotals = useMemo(() => {
    let total = 0;
    let principal = 0;
    let interest = 0;
    filteredPayments.forEach((p) => {
      total += convertCurrency(p.totalAmount, p.currency, dashCurr, state.currencies);
      principal += convertCurrency(p.principalComponent, p.currency, dashCurr, state.currencies);
      interest += convertCurrency(p.interestComponent, p.currency, dashCurr, state.currencies);
    });
    return { total, principal, interest };
  }, [filteredPayments, dashCurr, state.currencies]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0B1F3A]">EMI Schedule &amp; History</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Track upcoming, due today, overdue, and paid EMIs with exact principal and interest splits.
        </p>
      </div>

      {onOpenLoans && (
        <div className="inline-flex p-1 bg-slate-200/70 rounded-2xl">
          <button
            type="button"
            onClick={onOpenLoans}
            className="min-h-[38px] px-4 py-1.5 text-xs font-bold rounded-xl text-slate-600 hover:text-[#0B1F3A] inline-flex items-center"
          >
            My Loans ({computedLoans.length})
          </button>
          <span className="min-h-[38px] px-4 py-1.5 text-xs font-bold rounded-xl bg-white text-[#0B1F3A] shadow-xs inline-flex items-center">
            EMI History ({state.emiPayments.length})
          </span>
        </div>
      )}

      {/* Automated EMI KPI Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3" aria-label="EMI summary">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-[11px] font-medium text-slate-600">Upcoming This Month</p>
          <p className="font-num text-base sm:text-lg font-extrabold text-[#0B1F3A] mt-0.5 truncate">
            {formatMoney(snapshot.upcomingEmiThisMonth, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {snapshot.upcomingEmiCountThisMonth} unpaid
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-[11px] font-medium text-slate-600">Paid This Month</p>
          <p className="font-num text-base sm:text-lg font-extrabold text-emerald-700 mt-0.5 truncate">
            {formatMoney(snapshot.totalMonthEmiPaid, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {formatShortMonthLabel(state.selectedMonth)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-[11px] font-medium text-slate-600">Next Due Date</p>
          <p className="font-num text-base sm:text-lg font-extrabold text-[#0B1F3A] mt-0.5 truncate">
            {snapshot.nextEmiDueDate || 'None'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            {snapshot.nextEmiLoanName || 'All loans closed'}
          </p>
        </div>

        <div
          className={`border rounded-2xl p-4 ${
            snapshot.overdueEmiCount > 0
              ? 'bg-red-50/70 border-red-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <p
            className={`text-[11px] font-medium ${
              snapshot.overdueEmiCount > 0 ? 'text-red-700' : 'text-slate-600'
            }`}
          >
            Overdue EMI
          </p>
          <p
            className={`font-num text-base sm:text-lg font-extrabold mt-0.5 truncate ${
              snapshot.overdueEmiCount > 0 ? 'text-red-600' : 'text-[#0B1F3A]'
            }`}
          >
            {formatMoney(snapshot.overdueEmiTotal, dashCurr, state.currencies, {
              hideDecimalsIfWhole: true,
            })}
          </p>
          <p
            className={`text-[11px] mt-0.5 ${
              snapshot.overdueEmiCount > 0 ? 'text-red-700 font-semibold' : 'text-slate-500'
            }`}
          >
            {snapshot.overdueEmiCount} overdue
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-[11px] font-medium text-slate-600">Remaining Installments</p>
          <p className="font-num text-base sm:text-lg font-extrabold text-[#0B1F3A] mt-0.5">
            {snapshot.totalRemainingInstallments}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Across {activeLoans.length} active {activeLoans.length === 1 ? 'loan' : 'loans'}
          </p>
        </div>
      </section>

      {snapshot.overdueEmiCount > 0 && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5 text-xs text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            You have <span className="font-bold">{snapshot.overdueEmiCount}</span> overdue EMI
            installment{snapshot.overdueEmiCount === 1 ? '' : 's'}. Paying them updates your loan
            balance and cash balance immediately without double-counting in monthly expenses.
          </p>
        </div>
      )}

      {/* Upcoming EMI Section */}
      <section className="bg-white border border-slate-200 rounded-3xl p-5">
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-base font-extrabold text-[#0B1F3A]">
            Upcoming EMI · {formatMonthLabel(state.selectedMonth)}
          </h2>
          <span className="text-xs font-medium text-slate-600">
            {combinedSchedule.length} scheduled
          </span>
        </div>

        {combinedSchedule.length === 0 ? (
          <p className="text-sm text-slate-600 py-4 text-center">No active EMIs scheduled right now.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {combinedSchedule.map((item) => {
              const loan = loanMap.get(item.loanId);
              const isPaid = item.status === 'Paid';

              return (
                <div
                  key={item.id}
                  className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-[#0B1F3A]">
                        {item.loanName}{' '}
                        <span className="font-normal text-slate-600">· {item.lender}</span>
                      </p>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          STATUS_BADGE_CLASSES[item.status]
                        }`}
                      >
                        {item.status === 'Paid'
                          ? 'Paid'
                          : item.status === 'Overdue'
                          ? 'Pending · Overdue'
                          : item.status === 'Due Today'
                          ? 'Pending · Due Today'
                          : 'Pending'}
                      </span>
                    </div>
                    {isPaid && item.paidPayment ? (
                      <p className="text-xs text-emerald-700 mt-0.5">
                        Paid on <span className="font-num font-semibold">{item.paidPayment.paymentDate}</span> ·
                        Reduced loan by{' '}
                        <span className="font-num font-semibold">
                          {formatMoney(item.paidPayment.principalComponent, item.paidPayment.currency, state.currencies)}
                        </span>
                      </p>
                    ) : (
                      <p className="text-xs text-slate-600 mt-0.5">
                        {formatShortMonthLabel(item.billingMonth)} · Due{' '}
                        <span className="font-num font-semibold">{item.dueDate}</span> · Payment #
                        {item.installmentNumber}
                        {loan ? ` of ${loan.totalTenure}` : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="text-left sm:text-right">
                      <p className="font-num text-base font-bold text-[#0B1F3A]">
                        {formatMoney(item.amount, item.currency, state.currencies, {
                          hideDecimalsIfWhole: true,
                        })}
                        {item.currency !== dashCurr && (
                          <span className="ml-1 text-xs font-semibold text-slate-500">
                            (
                            {formatMoney(item.convertedAmount, dashCurr, state.currencies, {
                              hideDecimalsIfWhole: true,
                            })}
                            )
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500">
                        Principal{' '}
                        <span className="font-num font-semibold text-emerald-700">
                          {formatMoney(item.principalComponent, item.currency, state.currencies, {
                            hideDecimalsIfWhole: true,
                          })}
                        </span>
                      </p>
                    </div>

                    {isPaid ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 px-3 py-2">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Paid</span>
                      </span>
                    ) : loan ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onMarkAsPaid
                              ? onMarkAsPaid(loan, item.billingMonth)
                              : onPayEmi(loan, item.billingMonth)
                          }
                          className="min-h-[42px] px-4 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Mark as Paid</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPayEmi(loan, item.billingMonth)}
                          className="min-h-[42px] px-3 py-2 rounded-2xl border border-slate-200 text-[#0B1F3A] hover:bg-slate-50 text-xs font-bold transition-colors whitespace-nowrap"
                        >
                          Custom
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* EMI History Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-[#0B1F3A]">Past EMI Payments</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 bg-slate-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => setMonthScope('all')}
                className={`min-h-[34px] px-3 py-1 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                  monthScope === 'all' ? 'bg-white text-[#0B1F3A] shadow-xs' : 'text-slate-600'
                }`}
              >
                All Months
              </button>
              <button
                type="button"
                onClick={() => setMonthScope('selected')}
                className={`min-h-[34px] px-3 py-1 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                  monthScope === 'selected' ? 'bg-white text-[#0B1F3A] shadow-xs' : 'text-slate-600'
                }`}
              >
                {formatMonthLabel(state.selectedMonth).split(' ')[0]} Only
              </button>
            </div>

            <select
              value={selectedLoanId}
              onChange={(e) => setSelectedLoanId(e.target.value)}
              aria-label="Filter by loan"
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#0B1F3A]"
            >
              <option value="all">All Loans</option>
              {computedLoans.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.currency})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Summary Bar */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-3 gap-3 text-center sm:text-left">
          <div>
            <p className="text-xs text-slate-600">Total Paid ({dashCurr})</p>
            <p className="font-num text-sm sm:text-base font-extrabold text-[#0B1F3A] mt-0.5">
              {formatMoney(historyTotals.total, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-600">Loan Reduced</p>
            <p className="font-num text-sm sm:text-base font-extrabold text-emerald-700 mt-0.5">
              {formatMoney(historyTotals.principal, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-600">Bank Interest</p>
            <p className="font-num text-sm sm:text-base font-extrabold text-slate-700 mt-0.5">
              {formatMoney(historyTotals.interest, dashCurr, state.currencies, { hideDecimalsIfWhole: true })}
            </p>
          </div>
        </div>

        {filteredPayments.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center">
            <CalendarCheck className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="mt-2.5 text-sm font-bold text-[#0B1F3A]">No EMI payments recorded yet</p>
            <p className="text-xs text-slate-600 mt-1">
              Tap Mark as Paid on any active loan above to record your payment.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-3xl divide-y divide-slate-100 overflow-hidden">
            {filteredPayments.map((payment) => {
              const loan = loanMap.get(payment.loanId);
              return (
                <div
                  key={payment.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-slate-600">
                      <span className="font-num font-bold text-[#0B1F3A]">
                        EMI #{payment.installmentNumber}
                      </span>{' '}
                      · {formatMonthLabel(payment.billingMonth)} · Paid{' '}
                      <span className="font-num">{payment.paymentDate}</span>
                    </p>
                    <p className="text-sm font-bold text-[#0B1F3A] mt-0.5 truncate">
                      {loan ? `${loan.name} — ${loan.lender}` : 'Deleted Loan'}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Principal:{' '}
                      <span className="font-num font-bold text-emerald-700">
                        {formatMoney(payment.principalComponent, payment.currency, state.currencies)}
                      </span>{' '}
                      · Interest:{' '}
                      <span className="font-num font-semibold text-[#0B1F3A]">
                        {formatMoney(payment.interestComponent, payment.currency, state.currencies)}
                      </span>
                    </p>
                    {payment.notes && (
                      <p className="text-xs text-slate-500 mt-0.5 truncate">{payment.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-left sm:text-right">
                      <p className="font-num text-base font-extrabold text-[#0B1F3A]">
                        {formatMoney(payment.totalAmount, payment.currency, state.currencies, {
                          hideDecimalsIfWhole: true,
                        })}
                        {payment.currency !== dashCurr && (
                          <span className="ml-1 text-xs font-semibold text-slate-500">
                            (
                            {formatMoney(
                              convertCurrency(
                                payment.totalAmount,
                                payment.currency,
                                dashCurr,
                                state.currencies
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

                    <div className="flex items-center gap-1.5">
                      {loan && (
                        <button
                          type="button"
                          onClick={() => onEditEmiPayment(payment, loan)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:text-[#0B1F3A] hover:bg-slate-50"
                          aria-label="Edit payment"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteEmiPayment(payment)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50"
                        aria-label="Delete payment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
