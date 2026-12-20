import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { CurrencyCode, CurrencyInfo, Loan, LoanType } from '../types/finance';
import {
  calculateAnnualInterestRate,
  calculateMonthlyEmi,
  getTodayDateString,
  round2,
  simulatePriorPayments,
} from '../utils/loanMath';

interface LoanFormModalProps {
  open: boolean;
  editingLoan: Loan | null;
  currencies: CurrencyInfo[];
  defaultCurrency: CurrencyCode;
  onClose: () => void;
  onSave: (loanData: Omit<Loan, 'id' | 'createdAt'>, editingId?: string) => void;
}

const LOAN_TYPES: LoanType[] = [
  'Personal Loan',
  'Bank Loan',
  'Family Loan',
  'Vehicle Loan',
  'Credit Loan',
  'Other',
];

export const LoanFormModal: React.FC<LoanFormModalProps> = ({
  open,
  editingLoan,
  currencies,
  defaultCurrency,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [lender, setLender] = useState('');
  const [loanType, setLoanType] = useState<LoanType>('Personal Loan');
  const [originalAmount, setOriginalAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [interestRate, setInterestRate] = useState('');
  const [totalTenure, setTotalTenure] = useState('60');
  const [monthlyEmi, setMonthlyEmi] = useState('');
  const [calcMode, setCalcMode] = useState<'emi' | 'interest' | 'manual'>('interest');
  const [emiStartDate, setEmiStartDate] = useState('2026-01-05');
  const [emiDueDay, setEmiDueDay] = useState('5');
  const [dueDayEditedManually, setDueDayEditedManually] = useState(false);
  const [showPriorPayments, setShowPriorPayments] = useState(false);
  const [initialEmisPaid, setInitialEmisPaid] = useState('0');
  const [initialPrincipalPaid, setInitialPrincipalPaid] = useState('0');
  const [initialTotalPaid, setInitialTotalPaid] = useState('0');
  const [priorEditedManually, setPriorEditedManually] = useState(false);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingLoan) {
      setName(editingLoan.name);
      setLender(editingLoan.lender);
      setLoanType(editingLoan.loanType || 'Personal Loan');
      setOriginalAmount(String(editingLoan.originalAmount));
      setCurrency(editingLoan.currency);
      setInterestRate(String(editingLoan.interestRate));
      setTotalTenure(String(editingLoan.totalTenure));
      setMonthlyEmi(String(editingLoan.monthlyEmi));
      setCalcMode('manual');
      setEmiStartDate(editingLoan.emiStartDate);
      setEmiDueDay(String(editingLoan.emiDueDay || 5));
      setDueDayEditedManually(true);
      setInitialEmisPaid(String(editingLoan.initialEmisPaid));
      setInitialPrincipalPaid(String(editingLoan.initialPrincipalPaid));
      setInitialTotalPaid(String(editingLoan.initialTotalPaid));
      setPriorEditedManually(true);
      setShowPriorPayments(editingLoan.initialEmisPaid > 0 || editingLoan.initialPrincipalPaid > 0);
      setNotes(editingLoan.notes || '');
    } else {
      const today = getTodayDateString();
      setName('');
      setLender('');
      setLoanType('Personal Loan');
      setOriginalAmount('');
      setCurrency(defaultCurrency);
      setInterestRate('');
      setTotalTenure('60');
      setMonthlyEmi('');
      setCalcMode('interest');
      setEmiStartDate(today);
      setEmiDueDay(String(parseInt(today.split('-')[2] || '5', 10)));
      setDueDayEditedManually(false);
      setInitialEmisPaid('0');
      setInitialPrincipalPaid('0');
      setInitialTotalPaid('0');
      setPriorEditedManually(false);
      setShowPriorPayments(false);
      setNotes('');
    }
  }, [open, editingLoan, defaultCurrency]);

  useEffect(() => {
    if (!open || calcMode !== 'emi') return;
    const principal = parseFloat(originalAmount) || 0;
    const rate = parseFloat(interestRate);
    const months = parseInt(totalTenure, 10) || 0;
    if (principal > 0 && months > 0 && interestRate.trim() !== '' && !Number.isNaN(rate) && rate >= 0) {
      setMonthlyEmi(String(calculateMonthlyEmi(principal, rate, months)));
    } else {
      setMonthlyEmi('');
    }
  }, [open, originalAmount, interestRate, totalTenure, calcMode]);

  useEffect(() => {
    if (!open || calcMode !== 'interest') return;
    const principal = parseFloat(originalAmount) || 0;
    const emi = parseFloat(monthlyEmi) || 0;
    const months = parseInt(totalTenure, 10) || 0;
    if (principal > 0 && emi > 0 && months > 0) {
      setInterestRate(String(calculateAnnualInterestRate(principal, emi, months)));
    } else {
      setInterestRate('');
    }
  }, [open, originalAmount, monthlyEmi, totalTenure, calcMode]);

  useEffect(() => {
    if (!open || priorEditedManually) return;
    const principal = parseFloat(originalAmount) || 0;
    const rate = parseFloat(interestRate) || 0;
    const emi = parseFloat(monthlyEmi) || 0;
    const count = Math.max(0, parseInt(initialEmisPaid, 10) || 0);
    if (principal > 0 && emi > 0 && count > 0) {
      const sim = simulatePriorPayments(principal, rate, emi, count);
      setInitialPrincipalPaid(String(sim.initialPrincipalPaid));
      setInitialTotalPaid(String(sim.initialTotalPaid));
    } else if (count === 0) {
      setInitialPrincipalPaid('0');
      setInitialTotalPaid('0');
    }
  }, [open, originalAmount, interestRate, monthlyEmi, initialEmisPaid, priorEditedManually]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const principal = round2(parseFloat(originalAmount) || 0);
    const tenure = Math.max(1, parseInt(totalTenure, 10) || 1);
    const parsedRate = parseFloat(interestRate);
    const parsedEmi = parseFloat(monthlyEmi);
    const emi =
      parsedEmi > 0
        ? round2(parsedEmi)
        : calculateMonthlyEmi(principal, Math.max(0, parsedRate || 0), tenure);
    const rate =
      calcMode === 'interest' && principal > 0 && emi > 0
        ? calculateAnnualInterestRate(principal, emi, tenure)
        : Math.max(0, round2(Number.isNaN(parsedRate) ? 0 : parsedRate));
    const initCount = Math.max(0, Math.min(tenure, parseInt(initialEmisPaid, 10) || 0));
    let initPrincipal = Math.min(principal, Math.max(0, round2(parseFloat(initialPrincipalPaid) || 0)));
    let initTotal = Math.max(initPrincipal, round2(parseFloat(initialTotalPaid) || 0));
    if (initCount > 0 && initPrincipal === 0 && initTotal === 0) {
      const sim = simulatePriorPayments(principal, rate, emi, initCount);
      initPrincipal = sim.initialPrincipalPaid;
      initTotal = sim.initialTotalPaid;
    } else if (initTotal < initPrincipal) {
      initTotal = initPrincipal;
    }
    const dueDay = Math.min(
      31,
      Math.max(1, parseInt(emiDueDay || emiStartDate.split('-')[2] || '5', 10))
    );

    if (!name.trim() || principal <= 0 || emi <= 0) return;

    onSave(
      {
        name: name.trim(),
        lender: lender.trim() || 'Bank / Lender',
        loanType,
        originalAmount: principal,
        currency,
        interestRate: rate,
        monthlyEmi: emi,
        totalTenure: tenure,
        emiStartDate,
        emiDueDay: dueDay,
        initialEmisPaid: initCount,
        initialPrincipalPaid: initPrincipal,
        initialTotalPaid: initTotal,
        notes: notes.trim() || undefined,
      },
      editingLoan?.id
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="loan-form-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl max-h-[92dvh] pb-safe overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 sticky top-0 bg-white z-10">
          <div>
            <h2 id="loan-form-title" className="text-lg font-bold text-[#0B1F3A]">
              {editingLoan ? 'Edit Loan' : 'Add a Loan'}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Keep your loan in its original currency with exact amortization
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Loan Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Personal Loan, Car Loan"
                required
                className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Bank / Lender</label>
              <input
                type="text"
                value={lender}
                onChange={(e) => setLender(e.target.value)}
                placeholder="e.g. HDFC Bank, Emirates NBD"
                required
                className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Loan Type</label>
              <select
                value={loanType}
                onChange={(e) => setLoanType(e.target.value as LoanType)}
                className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-[#0B1F3A]"
              >
                {LOAN_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Loan Amount</label>
              <input
                type="number"
                step="0.01"
                min="1"
                value={originalAmount}
                onChange={(e) => setOriginalAmount(e.target.value)}
                placeholder="100000"
                required
                className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold text-[#0B1F3A]"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1F3A]"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="flex items-center justify-between text-xs font-semibold text-[#0B1F3A] mb-1.5">
                <span>Monthly EMI</span>
                {calcMode === 'emi' && (
                  <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Auto</span>
                )}
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                value={monthlyEmi}
                onChange={(e) => {
                  setCalcMode('interest');
                  setMonthlyEmi(e.target.value);
                }}
                placeholder={calcMode === 'emi' ? 'Auto' : 'e.g. 2500'}
                required
                className={`w-full min-h-[44px] px-3 py-2 rounded-2xl border font-num text-sm font-bold text-emerald-700 ${
                  calcMode === 'emi' ? 'border-emerald-300 bg-emerald-50/50' : 'border-slate-200'
                }`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Months</label>
              <input
                type="number"
                min="1"
                max="480"
                value={totalTenure}
                onChange={(e) => setTotalTenure(e.target.value)}
                required
                className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm text-[#0B1F3A]"
              />
            </div>
            <div>
              <label className="flex items-center justify-between text-xs font-semibold text-[#0B1F3A] mb-1.5">
                <span>Interest %/yr</span>
                {calcMode === 'interest' && (
                  <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Auto</span>
                )}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="1200"
                value={interestRate}
                onChange={(e) => {
                  setCalcMode('emi');
                  setInterestRate(e.target.value);
                }}
                placeholder={calcMode === 'interest' ? 'Auto' : 'e.g. 9.5'}
                required
                className={`w-full min-h-[44px] px-3 py-2 rounded-2xl border font-num text-sm ${
                  calcMode === 'interest'
                    ? 'border-emerald-300 bg-emerald-50/50 font-bold text-emerald-700'
                    : 'border-slate-200 text-[#0B1F3A]'
                }`}
              />
            </div>
          </div>

          {(() => {
            const p = parseFloat(originalAmount) || 0;
            const e = parseFloat(monthlyEmi) || 0;
            const n = parseInt(totalTenure, 10) || 0;
            const r = parseFloat(interestRate) || 0;
            const currSym = currencies.find((c) => c.code === currency)?.symbol || currency;
            const fmt = (v: number) =>
              `${currSym}${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

            if (p <= 0 || e <= 0 || n <= 0) {
              return (
                <p className="text-[11px] text-slate-500 -mt-1.5">
                  Enter Loan Amount, Monthly EMI &amp; Months to auto-calculate Interest %/yr (or enter Interest %/yr to calculate EMI).
                </p>
              );
            }

            const totalPayable = round2(e * n);
            const totalInterest = round2(totalPayable - p);
            const isShortfall = totalPayable < p - 0.01;

            return isShortfall ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                Total EMI × Months (<span className="font-num font-bold">{fmt(totalPayable)}</span>) is less than the loan amount (<span className="font-num font-bold">{fmt(p)}</span>). Please check your Monthly EMI or Months.
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Interest Rate</p>
                  <p className="font-num text-sm font-bold text-[#0B1F3A]">{r.toFixed(2)}% / yr</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Total Interest</p>
                  <p className="font-num text-sm font-bold text-amber-700">{fmt(Math.max(0, totalInterest))}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Total Payable</p>
                  <p className="font-num text-sm font-bold text-[#0B1F3A]">{fmt(totalPayable)}</p>
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">First EMI Date</label>
              <input
                type="date"
                value={emiStartDate}
                onChange={(e) => {
                  setEmiStartDate(e.target.value);
                  if (!dueDayEditedManually && e.target.value.length >= 10) {
                    const dayPart = parseInt(e.target.value.split('-')[2] || '5', 10);
                    if (dayPart >= 1 && dayPart <= 31) setEmiDueDay(String(dayPart));
                  }
                }}
                required
                className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">EMI Due Day (1–31)</label>
              <input
                type="number"
                min="1"
                max="31"
                value={emiDueDay}
                onChange={(e) => {
                  setDueDayEditedManually(true);
                  setEmiDueDay(e.target.value);
                }}
                required
                className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold text-[#0B1F3A]"
              />
            </div>
          </div>

          {/* Collapsible already paid EMIs */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPriorPayments((v) => !v)}
              className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between text-left text-xs font-semibold text-[#0B1F3A]"
            >
              <span>Already paid some EMIs before using this app?</span>
              {showPriorPayments ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showPriorPayments && (
              <div className="px-4 pb-4 pt-2 border-t border-slate-200/70 space-y-2">
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">EMIs Paid</label>
                    <input
                      type="number"
                      min="0"
                      value={initialEmisPaid}
                      onChange={(e) => {
                        setPriorEditedManually(false);
                        setInitialEmisPaid(e.target.value);
                      }}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-num text-xs text-[#0B1F3A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Principal Paid</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={initialPrincipalPaid}
                      onChange={(e) => {
                        setPriorEditedManually(true);
                        setInitialPrincipalPaid(e.target.value);
                      }}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-num text-xs text-[#0B1F3A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Total Paid</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={initialTotalPaid}
                      onChange={(e) => {
                        setPriorEditedManually(true);
                        setInitialTotalPaid(e.target.value);
                      }}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-num text-xs text-[#0B1F3A]"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  Principal &amp; total paid are auto-calculated from your interest schedule when you enter EMIs paid.
                </p>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Notes (optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Account or reference notes"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
            >
              {editingLoan ? 'Save Loan' : 'Add Loan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
