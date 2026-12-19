import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { CurrencyCode, CurrencyInfo, Loan, LoanType } from '../types/finance';
import { calculateMonthlyEmi, round2 } from '../utils/loanMath';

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
  const [interestRate, setInterestRate] = useState('9.5');
  const [totalTenure, setTotalTenure] = useState('60');
  const [monthlyEmi, setMonthlyEmi] = useState('');
  const [emiEditedManually, setEmiEditedManually] = useState(false);
  const [emiStartDate, setEmiStartDate] = useState('2026-01-05');
  const [showPriorPayments, setShowPriorPayments] = useState(false);
  const [initialEmisPaid, setInitialEmisPaid] = useState('0');
  const [initialPrincipalPaid, setInitialPrincipalPaid] = useState('0');
  const [initialTotalPaid, setInitialTotalPaid] = useState('0');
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
      setEmiEditedManually(true);
      setEmiStartDate(editingLoan.emiStartDate);
      setInitialEmisPaid(String(editingLoan.initialEmisPaid));
      setInitialPrincipalPaid(String(editingLoan.initialPrincipalPaid));
      setInitialTotalPaid(String(editingLoan.initialTotalPaid));
      setShowPriorPayments(editingLoan.initialEmisPaid > 0 || editingLoan.initialPrincipalPaid > 0);
      setNotes(editingLoan.notes || '');
    } else {
      setName('');
      setLender('');
      setLoanType('Personal Loan');
      setOriginalAmount('');
      setCurrency(defaultCurrency);
      setInterestRate('9.5');
      setTotalTenure('60');
      setMonthlyEmi('');
      setEmiEditedManually(false);
      setEmiStartDate(new Date().toISOString().slice(0, 10));
      setInitialEmisPaid('0');
      setInitialPrincipalPaid('0');
      setInitialTotalPaid('0');
      setShowPriorPayments(false);
      setNotes('');
    }
  }, [open, editingLoan, defaultCurrency]);

  useEffect(() => {
    if (!open || emiEditedManually) return;
    const principal = parseFloat(originalAmount) || 0;
    const rate = parseFloat(interestRate) || 0;
    const months = parseInt(totalTenure, 10) || 0;
    if (principal > 0 && months > 0) {
      setMonthlyEmi(String(calculateMonthlyEmi(principal, rate, months)));
    } else {
      setMonthlyEmi('');
    }
  }, [open, originalAmount, interestRate, totalTenure, emiEditedManually]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const principal = round2(parseFloat(originalAmount) || 0);
    const rate = Math.max(0, round2(parseFloat(interestRate) || 0));
    const tenure = Math.max(1, parseInt(totalTenure, 10) || 1);
    const emi = round2(parseFloat(monthlyEmi) || calculateMonthlyEmi(principal, rate, tenure));
    const initCount = Math.max(0, Math.min(tenure, parseInt(initialEmisPaid, 10) || 0));
    const initPrincipal = Math.min(principal, Math.max(0, round2(parseFloat(initialPrincipalPaid) || 0)));
    const initTotal = Math.max(initPrincipal, round2(parseFloat(initialTotalPaid) || initCount * emi));
    const dueDay = Math.min(31, Math.max(1, parseInt(emiStartDate.split('-')[2] || '5', 10)));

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
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl max-h-[92vh] overflow-y-auto">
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
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Interest %/yr</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="60"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                required
                className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm text-[#0B1F3A]"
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
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Monthly EMI</label>
              <input
                type="number"
                step="0.01"
                min="1"
                value={monthlyEmi}
                onChange={(e) => {
                  setEmiEditedManually(true);
                  setMonthlyEmi(e.target.value);
                }}
                required
                className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold text-emerald-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">First EMI Date</label>
            <input
              type="date"
              value={emiStartDate}
              onChange={(e) => setEmiStartDate(e.target.value)}
              required
              className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
            />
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
              <div className="px-4 pb-4 pt-1 grid grid-cols-3 gap-2.5 border-t border-slate-200/70">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">EMIs Paid</label>
                  <input
                    type="number"
                    min="0"
                    value={initialEmisPaid}
                    onChange={(e) => setInitialEmisPaid(e.target.value)}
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
                    onChange={(e) => setInitialPrincipalPaid(e.target.value)}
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
                    onChange={(e) => setInitialTotalPaid(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-num text-xs text-[#0B1F3A]"
                  />
                </div>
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
