import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import {
  BankAccount,
  CurrencyInfo,
  EmiPayment,
  EmiPaymentType,
  LoanComputed,
} from '../types/finance';
import { formatDualMoney } from '../utils/currency';
import { getCurrentRateToAed } from '../utils/financeEngine';
import {
  calculateNextEmiSplit,
  formatMonthLabel,
  getDefaultPaymentDateForMonth,
  round2,
} from '../utils/loanMath';

interface PayEmiModalProps {
  open: boolean;
  loan: LoanComputed | null;
  defaultMonth: string;
  allPayments: EmiPayment[];
  accounts: BankAccount[];
  currencies: CurrencyInfo[];
  dashboardCurrency?: string;
  editingPayment?: EmiPayment | null;
  onClose: () => void;
  onSubmit: (payment: Omit<EmiPayment, 'id' | 'createdAt'>, editingId?: string) => void;
}

function getNextUnpaidMonth(startMonth: string, loanId: string, allPayments: EmiPayment[]): string {
  const paidMonths = new Set(
    allPayments
      .filter((p) => p.loanId === loanId && (p.paymentType || 'emi') === 'emi')
      .map((p) => p.billingMonth)
  );
  if (!paidMonths.has(startMonth)) return startMonth;
  const [y, m] = startMonth.split('-').map(Number);
  const base = new Date(y || 2026, (m || 1) - 1, 1);
  for (let offset = 1; offset <= 24; offset++) {
    const d = new Date(base.getFullYear(), base.getMonth() + offset, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!paidMonths.has(key)) return key;
  }
  return startMonth;
}

export const PayEmiModal: React.FC<PayEmiModalProps> = ({
  open,
  loan,
  defaultMonth,
  allPayments,
  accounts,
  currencies,
  dashboardCurrency,
  editingPayment,
  onClose,
  onSubmit,
}) => {
  const [paymentType, setPaymentType] = useState<EmiPaymentType>('emi');
  const [billingMonth, setBillingMonth] = useState(defaultMonth);
  const [paymentDate, setPaymentDate] = useState('');
  const [accountId, setAccountId] = useState('');
  const [isManualSplit, setIsManualSplit] = useState(false);
  const [totalAmount, setTotalAmount] = useState('');
  const [principalInput, setPrincipalInput] = useState('');
  const [interestInput, setInterestInput] = useState('');
  const [notes, setNotes] = useState('');

  const effectiveBalance = useMemo(() => {
    if (!loan) return 0;
    return editingPayment
      ? round2(loan.outstandingBalance + editingPayment.principalComponent)
      : loan.outstandingBalance;
  }, [loan, editingPayment]);

  const suggestedSplit = useMemo(() => {
    if (!loan) return { totalAmount: 0, principalComponent: 0, interestComponent: 0 };
    return calculateNextEmiSplit(effectiveBalance, loan.interestRate, loan.monthlyEmi);
  }, [loan, effectiveBalance]);

  const initKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open || !loan) {
      initKeyRef.current = null;
      return;
    }
    const initKey = `${loan.id}::${editingPayment?.id || 'new'}::${defaultMonth}`;
    if (initKeyRef.current === initKey) return;
    initKeyRef.current = initKey;

    const defaultAcc =
      accounts.find((a) => a.currency === loan.currency)?.id || accounts[0]?.id || '';

    if (editingPayment) {
      setPaymentType(editingPayment.paymentType || 'emi');
      setBillingMonth(editingPayment.billingMonth);
      setPaymentDate(editingPayment.paymentDate);
      setAccountId(editingPayment.accountId || '');
      setIsManualSplit(editingPayment.isManualSplit);
      setTotalAmount(String(editingPayment.totalAmount));
      setPrincipalInput(String(editingPayment.principalComponent));
      setInterestInput(String(editingPayment.interestComponent));
      setNotes(editingPayment.notes || '');
    } else {
      const targetMonth = getNextUnpaidMonth(defaultMonth, loan.id, allPayments);
      setPaymentType('emi');
      setBillingMonth(targetMonth);
      setPaymentDate(getDefaultPaymentDateForMonth(targetMonth, loan.emiDueDay));
      setAccountId(defaultAcc);
      setIsManualSplit(false);
      setTotalAmount(String(suggestedSplit.totalAmount));
      setPrincipalInput(String(suggestedSplit.principalComponent));
      setInterestInput(String(suggestedSplit.interestComponent));
      setNotes('');
    }
  }, [open, loan, defaultMonth, allPayments, accounts, editingPayment, suggestedSplit]);

  const handlePaymentTypeChange = (nextType: EmiPaymentType) => {
    setPaymentType(nextType);
    if (!loan) return;
    if (nextType === 'emi') {
      setIsManualSplit(false);
      setTotalAmount(String(suggestedSplit.totalAmount));
      setPrincipalInput(String(suggestedSplit.principalComponent));
      setInterestInput(String(suggestedSplit.interestComponent));
    } else if (nextType === 'extra_principal') {
      setIsManualSplit(true);
      const amt = Math.min(effectiveBalance, loan.monthlyEmi);
      setTotalAmount(String(amt));
      setPrincipalInput(String(amt));
      setInterestInput('0');
    } else if (nextType === 'early_settlement') {
      setIsManualSplit(true);
      const interest = round2((effectiveBalance * loan.interestRate) / 100 / 12);
      const total = round2(effectiveBalance + interest);
      setTotalAmount(String(total));
      setPrincipalInput(String(effectiveBalance));
      setInterestInput(String(interest));
    } else if (nextType === 'partial') {
      setIsManualSplit(true);
      const half = round2(suggestedSplit.totalAmount / 2);
      const interest = Math.min(half, suggestedSplit.interestComponent);
      const principal = round2(Math.max(0, half - interest));
      setTotalAmount(String(half));
      setPrincipalInput(String(principal));
      setInterestInput(String(interest));
    }
  };

  if (!open || !loan) return null;

  // Duplicate prevention applies to regular monthly EMIs (extra principal / early settlement allowed anytime)
  const duplicatePayment =
    paymentType === 'emi'
      ? allPayments.find(
          (p) =>
            p.loanId === loan.id &&
            p.billingMonth === billingMonth &&
            (p.paymentType || 'emi') === 'emi' &&
            p.id !== editingPayment?.id
        )
      : undefined;

  const parsedPrincipal = Math.max(0, round2(parseFloat(principalInput) || 0));
  const parsedInterest = Math.max(0, round2(parseFloat(interestInput) || 0));
  const parsedTotal = isManualSplit
    ? round2(parsedPrincipal + parsedInterest)
    : Math.max(0, round2(parseFloat(totalAmount) || 0));

  const autoInterest = Math.min(parsedTotal, suggestedSplit.interestComponent);
  const autoPrincipal = Math.min(effectiveBalance, round2(Math.max(0, parsedTotal - autoInterest)));

  const finalPrincipal = isManualSplit ? Math.min(effectiveBalance, parsedPrincipal) : autoPrincipal;
  const finalInterest = isManualSplit ? parsedInterest : round2(Math.max(0, parsedTotal - autoPrincipal));
  const finalTotal = round2(finalPrincipal + finalInterest);

  const projectedBalance = Math.max(0, round2(effectiveBalance - finalPrincipal));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (duplicatePayment || finalTotal <= 0) return;

    onSubmit(
      {
        loanId: loan.id,
        accountId: accountId || undefined,
        billingMonth,
        paymentDate,
        installmentNumber: editingPayment ? editingPayment.installmentNumber : loan.nextInstallmentNumber,
        paymentType,
        totalAmount: finalTotal,
        principalComponent: finalPrincipal,
        interestComponent: finalInterest,
        currency: loan.currency,
        exchangeRateToBase: getCurrentRateToAed(loan.currency, currencies),
        isManualSplit,
        notes: notes.trim() || undefined,
      },
      editingPayment?.id
    );
  };

  const paymentTypeOptions: { id: EmiPaymentType; label: string }[] = [
    { id: 'emi', label: 'Regular EMI' },
    { id: 'partial', label: 'Partial' },
    { id: 'extra_principal', label: 'Extra Principal' },
    { id: 'early_settlement', label: 'Early Settle' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-emi-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl max-h-[92dvh] pb-safe overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 sticky top-0 bg-white z-10">
          <div>
            <h2 id="pay-emi-title" className="text-lg font-bold text-[#0B1F3A]">
              {editingPayment ? 'Edit Loan Payment' : 'Pay Loan EMI'}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {loan.name} · {loan.lender}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Payment Type Selector */}
          <div>
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Payment Type</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {paymentTypeOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handlePaymentTypeChange(opt.id)}
                  className={`min-h-[38px] px-2 py-1.5 rounded-xl text-[11px] font-bold transition-colors ${
                    paymentType === opt.id
                      ? 'bg-[#0B1F3A] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {duplicatePayment && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5 text-xs text-red-700">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Already Paid for {formatMonthLabel(billingMonth)}</p>
                <p className="mt-0.5">
                  EMI #{duplicatePayment.installmentNumber} was already recorded on{' '}
                  {duplicatePayment.paymentDate}. Pick another month or choose Extra Principal.
                </p>
              </div>
            </div>
          )}

          {/* Month & Date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">For Month</label>
              <input
                type="month"
                value={billingMonth}
                onChange={(e) => {
                  const next = e.target.value;
                  setBillingMonth(next);
                  if (!editingPayment && next) {
                    setPaymentDate(getDefaultPaymentDateForMonth(next, loan.emiDueDay));
                  }
                }}
                required
                className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Date Paid</label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                required
                className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
              />
            </div>
          </div>

          {/* Paying Bank Account */}
          <div>
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
              Pay From Bank Account
            </label>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1F3A]"
            >
              <option value="">No linked account (track loan only)</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.bankName} · {acc.nickname} ({acc.currency})
                </option>
              ))}
            </select>
          </div>

          {/* Split Mode */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200">
            <div>
              <p className="text-xs font-bold text-[#0B1F3A]">Principal &amp; Interest Split</p>
              <p className="text-[11px] text-slate-600">
                {isManualSplit ? 'Manual allocation' : 'Auto reducing-balance calculation'}
              </p>
            </div>
            <div className="flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setIsManualSplit(false);
                  setTotalAmount(String(suggestedSplit.totalAmount));
                }}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  !isManualSplit ? 'bg-[#0B1F3A] text-white' : 'text-slate-600'
                }`}
              >
                Auto
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsManualSplit(true);
                  setPrincipalInput(String(finalPrincipal));
                  setInterestInput(String(finalInterest));
                }}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  isManualSplit ? 'bg-[#0B1F3A] text-white' : 'text-slate-600'
                }`}
              >
                Manual
              </button>
            </div>
          </div>

          {!isManualSplit ? (
            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                EMI Amount ({loan.currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                required
                className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl border border-slate-200 font-num text-lg font-bold text-[#0B1F3A]"
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                  Principal ({loan.currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max={effectiveBalance}
                  value={principalInput}
                  onChange={(e) => setPrincipalInput(e.target.value)}
                  required
                  className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold text-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                  Interest ({loan.currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={interestInput}
                  onChange={(e) => setInterestInput(e.target.value)}
                  required
                  className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold text-[#0B1F3A]"
                />
              </div>
            </div>
          )}

          {/* Live Summary */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-700">Principal Repaid</span>
              <span className="font-num font-bold text-emerald-800 text-right">
                {formatDualMoney(finalPrincipal, loan.currency, dashboardCurrency || loan.currency, currencies)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-700">Interest Component</span>
              <span className="font-num font-semibold text-slate-700 text-right">
                {formatDualMoney(finalInterest, loan.currency, dashboardCurrency || loan.currency, currencies)}
              </span>
            </div>
            <div className="flex justify-between gap-2 pt-2 border-t border-emerald-200/80">
              <span className="font-bold text-[#0B1F3A]">Total Payment</span>
              <span className="font-num font-bold text-sm text-[#0B1F3A] text-right">
                {formatDualMoney(finalTotal, loan.currency, dashboardCurrency || loan.currency, currencies)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-700">New Loan Balance</span>
              <span className="font-num font-bold text-[#0B1F3A] text-right">
                {formatDualMoney(projectedBalance, loan.currency, dashboardCurrency || loan.currency, currencies)}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Notes (optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Auto-debit or bank transfer reference"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(duplicatePayment) || finalTotal <= 0}
              className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{editingPayment ? 'Save Changes' : 'Confirm Payment'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
