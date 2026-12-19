import React, { useMemo, useState } from 'react';
import { CalendarCheck, CheckCircle2, Edit3, Trash2 } from 'lucide-react';
import { EmiPayment, FinanceState, LoanComputed } from '../types/finance';
import { convertCurrency, formatMoney } from '../utils/currency';
import { formatMonthLabel, isLoanEmiPaidForMonth } from '../utils/loanMath';

interface EmiPaymentsViewProps {
  state: FinanceState;
  computedLoans: LoanComputed[];
  onPayEmi: (loan: LoanComputed) => void;
  onEditEmiPayment: (payment: EmiPayment, loan: LoanComputed) => void;
  onDeleteEmiPayment: (payment: EmiPayment) => void;
}

export const EmiPaymentsView: React.FC<EmiPaymentsViewProps> = ({
  state,
  computedLoans,
  onPayEmi,
  onEditEmiPayment,
  onDeleteEmiPayment,
}) => {
  const [selectedLoanId, setSelectedLoanId] = useState<string>('all');
  const [monthScope, setMonthScope] = useState<'all' | 'selected'>('all');

  const dashCurr = state.dashboardCurrency;
  const loanMap = useMemo(() => new Map(computedLoans.map((l) => [l.id, l])), [computedLoans]);
  const activeLoans = useMemo(() => computedLoans.filter((l) => l.status === 'Active'), [computedLoans]);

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
        <h1 className="text-2xl font-extrabold text-[#0B1F3A]">EMI Payments</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Pay due EMIs and see every past loan payment with principal and interest split.
        </p>
      </div>

      {/* Due Checklist */}
      <section className="bg-white border border-slate-200 rounded-3xl p-5">
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-base font-extrabold text-[#0B1F3A]">
            {formatMonthLabel(state.selectedMonth)} Checklist
          </h2>
          <span className="text-xs font-medium text-slate-600">
            {activeLoans.length} active {activeLoans.length === 1 ? 'loan' : 'loans'}
          </span>
        </div>

        {activeLoans.length === 0 ? (
          <p className="text-sm text-slate-600 py-4 text-center">No active loans to pay right now.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {activeLoans.map((loan) => {
              const paidRecord = isLoanEmiPaidForMonth(
                loan.id,
                state.selectedMonth,
                state.emiPayments
              );

              return (
                <div
                  key={loan.id}
                  className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-[#0B1F3A]">
                      {loan.name} <span className="font-normal text-slate-600">· {loan.lender}</span>
                    </p>
                    {paidRecord ? (
                      <p className="text-xs text-emerald-700 mt-0.5">
                        Paid on <span className="font-num font-semibold">{paidRecord.paymentDate}</span> ·
                        Reduced loan by{' '}
                        <span className="font-num font-semibold">
                          {formatMoney(paidRecord.principalComponent, paidRecord.currency, state.currencies)}
                        </span>
                      </p>
                    ) : (
                      <p className="text-xs text-slate-600 mt-0.5">
                        Due on day {loan.emiDueDay} · Payment #{loan.nextInstallmentNumber} of {loan.totalTenure}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="text-left sm:text-right">
                      <p className="font-num text-base font-bold text-[#0B1F3A]">
                        {formatMoney(
                          paidRecord ? paidRecord.totalAmount : loan.monthlyEmi,
                          loan.currency,
                          state.currencies,
                          { hideDecimalsIfWhole: true }
                        )}
                      </p>
                      <p className="text-xs text-slate-500">
                        {paidRecord ? 'Paid' : 'Monthly EMI'}
                      </p>
                    </div>

                    {paidRecord ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 px-3 py-2">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Paid</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onPayEmi(loan)}
                        className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors whitespace-nowrap"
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

      {/* Past Payments */}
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
              Tap PAY EMI on any active loan above to record your payment.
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
                        {formatMoney(payment.totalAmount, payment.currency, state.currencies)}
                      </p>
                      {payment.currency !== dashCurr && (
                        <p className="font-num text-xs text-slate-600">
                          ≈{' '}
                          {formatMoney(
                            convertCurrency(payment.totalAmount, payment.currency, dashCurr, state.currencies),
                            dashCurr,
                            state.currencies
                          )}
                        </p>
                      )}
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
