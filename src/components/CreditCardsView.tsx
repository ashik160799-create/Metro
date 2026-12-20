import React, { useState } from 'react';
import { CreditCard as CardIcon, Pencil, Plus, ShoppingBag, Trash2, Wallet, X } from 'lucide-react';
import {
  CreditCard,
  CreditCardComputed,
  CreditCardTransaction,
  CurrencyCode,
  FinanceState,
} from '../types/finance';
import { formatDualMoney } from '../utils/currency';
import { roundMoney } from '../utils/decimal';
import { getCurrentRateToAed } from '../utils/financeEngine';
import { getTodayDateString } from '../utils/loanMath';

interface CreditCardsViewProps {
  state: FinanceState;
  computedCards: CreditCardComputed[];
  onSaveCard: (card: Omit<CreditCard, 'id' | 'createdAt'>, editingId?: string) => void;
  onDeleteCard: (card: CreditCardComputed) => void;
  onSaveCardTx: (tx: Omit<CreditCardTransaction, 'id' | 'createdAt'>) => void;
  onDeleteCardTx: (tx: CreditCardTransaction) => void;
}

export const CreditCardsView: React.FC<CreditCardsViewProps> = ({
  state,
  computedCards,
  onSaveCard,
  onDeleteCard,
  onSaveCardTx,
  onDeleteCardTx,
}) => {
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null);
  const [cardName, setCardName] = useState('');
  const [bankName, setBankName] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [openingOutstanding, setOpeningOutstanding] = useState('0');
  const [billingCycleDay, setBillingCycleDay] = useState('1');
  const [statementDay, setStatementDay] = useState('18');
  const [paymentDueDay, setPaymentDueDay] = useState('5');
  const [currency, setCurrency] = useState<CurrencyCode>(state.dashboardCurrency);

  // Purchase or Bill Payment modal
  const [txModal, setTxModal] = useState<{ card: CreditCardComputed; mode: 'purchase' | 'bill_payment' } | null>(null);
  const [txTitle, setTxTitle] = useState('');
  const [txCategory, setTxCategory] = useState('Shopping');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(() => getTodayDateString());
  const [txAccountId, setTxAccountId] = useState('');
  const [txNotes, setTxNotes] = useState('');

  const openAddCard = () => {
    setEditingCard(null);
    setCardName('');
    setBankName('');
    setCreditLimit('');
    setOpeningOutstanding('0');
    setBillingCycleDay('1');
    setStatementDay('18');
    setPaymentDueDay('5');
    setCurrency(state.dashboardCurrency);
    setCardModalOpen(true);
  };

  const openEditCard = (card: CreditCard) => {
    setEditingCard(card);
    setCardName(card.cardName);
    setBankName(card.bankName);
    setCreditLimit(String(card.creditLimit));
    setOpeningOutstanding(String(card.openingOutstanding));
    setBillingCycleDay(String(card.billingCycleDay));
    setStatementDay(String(card.statementDay));
    setPaymentDueDay(String(card.paymentDueDay));
    setCurrency(card.currency);
    setCardModalOpen(true);
  };

  const openTxModal = (card: CreditCardComputed, mode: 'purchase' | 'bill_payment') => {
    setTxModal({ card, mode });
    setTxTitle(mode === 'bill_payment' ? `${card.cardName} Bill Payment` : '');
    setTxCategory(mode === 'bill_payment' ? 'Credit Card Payment' : 'Shopping');
    setTxAmount(mode === 'bill_payment' && card.outstandingBalance > 0 ? String(card.outstandingBalance) : '');
    const today = getTodayDateString();
    setTxDate(today.startsWith(state.selectedMonth) ? today : `${state.selectedMonth}-01`);
    setTxAccountId(
      state.accounts.find((a) => a.currency === card.currency)?.id || state.accounts[0]?.id || ''
    );
    setTxNotes('');
  };

  const handleSaveCard = (e: React.FormEvent) => {
    e.preventDefault();
    const limit = roundMoney(parseFloat(creditLimit) || 0);
    if (!cardName.trim() || !bankName.trim() || limit <= 0) return;
    onSaveCard(
      {
        cardName: cardName.trim(),
        bankName: bankName.trim(),
        creditLimit: limit,
        openingOutstanding: Math.max(0, roundMoney(parseFloat(openingOutstanding) || 0)),
        billingCycleDay: Math.min(31, Math.max(1, parseInt(billingCycleDay, 10) || 1)),
        statementDay: Math.min(31, Math.max(1, parseInt(statementDay, 10) || 18)),
        paymentDueDay: Math.min(31, Math.max(1, parseInt(paymentDueDay, 10) || 5)),
        currency,
      },
      editingCard?.id
    );
    setCardModalOpen(false);
  };

  const handleSaveTx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!txModal) return;
    const amt = roundMoney(parseFloat(txAmount) || 0);
    if (amt <= 0) return;
    onSaveCardTx({
      cardId: txModal.card.id,
      txType: txModal.mode,
      accountId: txModal.mode === 'bill_payment' ? txAccountId || undefined : undefined,
      title: txTitle.trim() || (txModal.mode === 'bill_payment' ? 'Card Bill Payment' : 'Card Purchase'),
      category: txModal.mode === 'bill_payment' ? 'Credit Card Payment' : txCategory,
      amount: amt,
      currency: txModal.card.currency,
      exchangeRateToBase: getCurrentRateToAed(txModal.card.currency, state.currencies),
      date: txDate,
      monthKey: txDate.slice(0, 7),
      notes: txNotes.trim() || undefined,
    });
    setTxModal(null);
  };

  const sortedCardTxs = [...state.creditCardTransactions].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  const cardMap = new Map(state.creditCards.map((c) => [c.id, `${c.bankName} ${c.cardName}`]));
  const dashCurr = state.dashboardCurrency;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">Credit Cards</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Purchases count as expenses &amp; raise card balance. Bill payments settle debt without double-counting expenses.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddCard}
          className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Add Credit Card</span>
        </button>
      </div>

      {/* Cards Grid */}
      {computedCards.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-3xl p-10 text-center space-y-3">
          <CardIcon className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-[#0B1F3A]">No credit cards added yet</p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Track credit limits, available credit, statement dates, due dates, purchases, and bill settlements. Never enter card numbers or CVVs.
          </p>
          <button
            type="button"
            onClick={openAddCard}
            className="min-h-[44px] px-5 py-2 rounded-2xl bg-emerald-600 text-white text-sm font-bold"
          >
            + Add Credit Card
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {computedCards.map((card) => (
            <div key={card.id} className="bg-white border border-slate-200 rounded-3xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-500">{card.bankName}</p>
                  <h2 className="text-lg font-bold text-[#0B1F3A]">{card.cardName}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Statement day {card.statementDay} · Payment due day {card.paymentDueDay}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditCard(card)}
                    aria-label={`Edit ${card.cardName}`}
                    className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCard(card)}
                    aria-label={`Delete ${card.cardName}`}
                    className="w-9 h-9 rounded-xl hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-2xl bg-red-50/60 border border-red-100">
                  <p className="text-[11px] text-slate-600">Outstanding</p>
                  <p className="font-num text-sm sm:text-base font-bold text-red-600 mt-0.5">
                    {formatDualMoney(card.outstandingBalance, card.currency, dashCurr, state.currencies)}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-100">
                  <p className="text-[11px] text-slate-600">Available Credit</p>
                  <p className="font-num text-sm sm:text-base font-bold text-emerald-700 mt-0.5">
                    {formatDualMoney(card.availableCredit, card.currency, dashCurr, state.currencies)}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-[11px] text-slate-600">Credit Limit</p>
                  <p className="font-num text-sm sm:text-base font-bold text-[#0B1F3A] mt-0.5">
                    {formatDualMoney(card.creditLimit, card.currency, dashCurr, state.currencies)}
                  </p>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                  <span>Credit Utilization</span>
                  <span className="font-num font-bold">{card.utilizationPct.toFixed(1)}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      card.utilizationPct >= 75 ? 'bg-red-600' : 'bg-[#0B1F3A]'
                    }`}
                    style={{ width: `${Math.min(100, card.utilizationPct)}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => openTxModal(card, 'purchase')}
                  className="min-h-[44px] px-3 py-2 rounded-2xl bg-[#0B1F3A] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Add Purchase</span>
                </button>
                <button
                  type="button"
                  onClick={() => openTxModal(card, 'bill_payment')}
                  className="min-h-[44px] px-3 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Wallet className="w-4 h-4" />
                  <span>Pay Card Bill</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Statement & Payment History */}
      {sortedCardTxs.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-[#0B1F3A]">Card Activity &amp; Bill Payments</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {sortedCardTxs.map((tx) => (
              <div
                key={tx.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#0B1F3A] break-words">{tx.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    {tx.date} · {cardMap.get(tx.cardId) || 'Card'} ·{' '}
                    {tx.txType === 'bill_payment'
                      ? 'Bill Settlement'
                      : `Purchase (${tx.category})`}
                  </p>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-2 pt-1 sm:pt-0 border-t border-slate-100/80 sm:border-t-0 shrink-0">
                  <p
                    className={`font-num text-sm font-bold whitespace-nowrap ${
                      tx.txType === 'bill_payment' ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {tx.txType === 'bill_payment' ? 'Paid ' : '+'}
                    {formatDualMoney(tx.amount, tx.currency, dashCurr, state.currencies)}
                  </p>
                  <button
                    type="button"
                    onClick={() => onDeleteCardTx(tx)}
                    aria-label="Delete transaction"
                    className="w-8 h-8 rounded-xl hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Add/Edit Card Modal */}
      {cardModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCardModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B1F3A]">
                {editingCard ? 'Edit Credit Card' : 'Add Credit Card'}
              </h2>
              <button
                type="button"
                onClick={() => setCardModalOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCard} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Bank Name</label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. Emirates NBD"
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Card Name</label>
                  <input
                    type="text"
                    value={cardName}
                    onChange={(e) => setCardName(e.target.value)}
                    placeholder="e.g. Platinum Cashback"
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1F3A]"
                  >
                    {state.currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Credit Limit</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm font-bold text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Current Due</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={openingOutstanding}
                    onChange={(e) => setOpeningOutstanding(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm text-[#0B1F3A]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Cycle Day</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={billingCycleDay}
                    onChange={(e) => setBillingCycleDay(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Statement Day</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={statementDay}
                    onChange={(e) => setStatementDay(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Due Day</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={paymentDueDay}
                    onChange={(e) => setPaymentDueDay(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-sm"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                For your security, never enter full card numbers, CVVs, or banking PINs.
              </p>
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                {editingCard ? 'Save Card' : 'Add Card'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Purchase / Bill Payment Modal */}
      {txModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTxModal(null);
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#0B1F3A]">
                  {txModal.mode === 'purchase' ? 'Add Card Purchase' : 'Record Card Bill Payment'}
                </h2>
                <p className="text-xs text-slate-500">
                  {txModal.card.bankName} · {txModal.card.cardName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTxModal(null)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTx} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Description</label>
                <input
                  type="text"
                  value={txTitle}
                  onChange={(e) => setTxTitle(e.target.value)}
                  placeholder={txModal.mode === 'purchase' ? 'e.g. Supermarket, Fuel' : 'Monthly Card Bill Payment'}
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                />
              </div>

              {txModal.mode === 'purchase' ? (
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Expense Category</label>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1F3A]"
                  >
                    {state.expenseCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Pay From Bank Account</label>
                  <select
                    value={txAccountId}
                    onChange={(e) => setTxAccountId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1F3A]"
                  >
                    <option value="">No linked account</option>
                    {state.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.bankName} · {a.nickname} ({a.currency})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                    Amount ({txModal.card.currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 font-num text-base font-bold text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Date</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    required
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Notes (optional)</label>
                <input
                  type="text"
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm text-[#0B1F3A]"
                />
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
                {txModal.mode === 'purchase'
                  ? 'This purchase counts toward your monthly expenses and increases your card balance.'
                  : 'This bill settlement reduces your bank balance and card balance without double-counting as a new expense.'}
              </div>

              <button
                type="submit"
                className="w-full min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                {txModal.mode === 'purchase' ? 'Save Card Purchase' : 'Confirm Bill Payment'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
