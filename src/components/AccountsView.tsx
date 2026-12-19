import React, { useState } from 'react';
import { ArrowLeftRight, Building2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { AccountType, BankAccount, BankAccountComputed, CurrencyCode, FinanceState } from '../types/finance';
import { formatMoney } from '../utils/currency';
import { roundMoney, sumMoney } from '../utils/decimal';

interface AccountsViewProps {
  state: FinanceState;
  computedAccounts: BankAccountComputed[];
  onSaveAccount: (acc: Omit<BankAccount, 'id' | 'createdAt'>, editingId?: string) => void;
  onDeleteAccount: (acc: BankAccountComputed) => void;
  onQuickTransfer: () => void;
}

const ACCOUNT_TYPES: AccountType[] = ['Savings', 'Current', 'NRE', 'NRO', 'Cash', 'Other'];

export const AccountsView: React.FC<AccountsViewProps> = ({
  state,
  computedAccounts,
  onSaveAccount,
  onDeleteAccount,
  onQuickTransfer,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BankAccount | null>(null);
  const [bankName, setBankName] = useState('');
  const [nickname, setNickname] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('Savings');
  const [currency, setCurrency] = useState<CurrencyCode>(state.dashboardCurrency);
  const [openingBalance, setOpeningBalance] = useState('0');
  const [notes, setNotes] = useState('');

  const dashCurr = state.dashboardCurrency;
  const totalBalance = sumMoney(computedAccounts.map((a) => a.convertedBalance));

  const openAdd = () => {
    setEditing(null);
    setBankName('');
    setNickname('');
    setAccountType('Savings');
    setCurrency(state.dashboardCurrency);
    setOpeningBalance('0');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (acc: BankAccount) => {
    setEditing(acc);
    setBankName(acc.bankName);
    setNickname(acc.nickname);
    setAccountType(acc.accountType);
    setCurrency(acc.currency);
    setOpeningBalance(String(acc.openingBalance));
    setNotes(acc.notes || '');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankName.trim() || !nickname.trim()) return;
    onSaveAccount(
      {
        bankName: bankName.trim(),
        nickname: nickname.trim(),
        accountType,
        currency,
        openingBalance: roundMoney(parseFloat(openingBalance) || 0),
        notes: notes.trim() || undefined,
      },
      editing?.id
    );
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">Bank Accounts</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Track Savings, Current, NRE, NRO, and Cash balances across currencies. Never store bank passwords or PINs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onQuickTransfer}
            className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-[#0B1F3A] inline-flex items-center gap-1.5"
          >
            <ArrowLeftRight className="w-4 h-4 text-emerald-700" />
            <span>Transfer</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="min-h-[44px] px-4 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Account</span>
          </button>
        </div>
      </div>

      {/* Total Cash & Bank Balance */}
      <section className="bg-[#0B1F3A] text-white rounded-3xl p-5 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-300">Combined Bank &amp; Cash Balance ({dashCurr})</p>
          <p className="font-num text-2xl sm:text-3xl font-bold mt-1">
            {formatMoney(totalBalance, dashCurr, state.currencies)}
          </p>
        </div>
        <Building2 className="w-9 h-9 text-emerald-400 shrink-0" />
      </section>

      {/* Accounts List */}
      {computedAccounts.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-3xl p-10 text-center space-y-3">
          <Building2 className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-[#0B1F3A]">No bank accounts added yet</p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Add your UAE Salary Account, India NRE/NRO Account, or Cash Wallet so income, expenses, EMIs, and transfers update balances automatically.
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="min-h-[44px] px-5 py-2 rounded-2xl bg-emerald-600 text-white text-sm font-bold"
          >
            + Add Your First Account
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {computedAccounts.map((acc) => (
            <div key={acc.id} className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-700">{acc.accountType} · {acc.currency}</p>
                  <h2 className="text-base font-bold text-[#0B1F3A] truncate">{acc.bankName}</h2>
                  <p className="text-xs text-slate-500">{acc.nickname}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(acc)}
                    aria-label={`Edit ${acc.nickname}`}
                    className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAccount(acc)}
                    aria-label={`Delete ${acc.nickname}`}
                    className="w-9 h-9 rounded-xl hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-end justify-between gap-2">
                <div>
                  <p className="text-[11px] text-slate-500">Current Balance</p>
                  <p
                    className={`font-num text-xl font-bold ${
                      acc.currentBalance >= 0 ? 'text-[#0B1F3A]' : 'text-red-600'
                    }`}
                  >
                    {formatMoney(acc.currentBalance, acc.currency, state.currencies)}
                  </p>
                </div>
                <div className="text-right">
                  {acc.currency !== dashCurr && (
                    <p className="font-num text-xs font-semibold text-slate-600">
                      ≈ {formatMoney(acc.convertedBalance, dashCurr, state.currencies)}
                    </p>
                  )}
                  <p className="font-num text-[11px] text-slate-400">
                    Opening: {formatMoney(acc.openingBalance, acc.currency, state.currencies, { hideDecimalsIfWhole: true })}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Account Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B1F3A]">
                {editing ? 'Edit Bank Account' : 'Add Bank Account'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Bank Name</label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="e.g. Emirates NBD, HDFC Bank, Cash"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Account Nickname</label>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="e.g. Salary Account, India NRE"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Account Type</label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as AccountType)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1F3A]"
                  >
                    {ACCOUNT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1F3A]"
                  >
                    {state.currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                  Opening Balance ({currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 font-num text-base font-bold text-[#0B1F3A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Notes (optional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional note (never enter passwords or PINs)"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 min-h-[46px] rounded-2xl border border-slate-200 text-sm font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
                >
                  {editing ? 'Save Changes' : 'Add Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
