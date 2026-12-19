import {
  AppAlert,
  BankAccountComputed,
  CreditCardComputed,
  CurrencyCode,
  CurrencyInfo,
  FinanceState,
  LoanComputed,
  SavingsGoalComputed,
  UnifiedTransaction,
} from '../types/finance';
import { convertCurrency } from './currency';
import { addMoney, clampZero, mulRate, percentOf, roundMoney, subMoney, sumMoney } from './decimal';
import { computeLoanState } from './loanMath';

/**
 * Convert an amount into the target dashboard currency using exact decimal math.
 * If a historical rate to AED (base) was recorded on the transaction, preserve it
 * when displaying in AED, and derive target display amount via AED -> target rate.
 */
export function convertWithHistoricalLock(
  amount: number,
  fromCurrency: CurrencyCode,
  targetCurrency: CurrencyCode,
  currencies: CurrencyInfo[],
  historicalRateToBase?: number
): number {
  if (fromCurrency === targetCurrency) return roundMoney(amount);
  if (historicalRateToBase && historicalRateToBase > 0) {
    const inBaseAed = mulRate(amount, historicalRateToBase);
    if (targetCurrency === 'AED') return inBaseAed;
    return roundMoney(convertCurrency(inBaseAed, 'AED', targetCurrency, currencies));
  }
  return roundMoney(convertCurrency(amount, fromCurrency, targetCurrency, currencies));
}

/** Rate of 1 unit of `currency` in base currency AED at current exchange rates */
export function getCurrentRateToAed(currency: CurrencyCode, currencies: CurrencyInfo[]): number {
  if (currency === 'AED') return 1;
  const converted = convertCurrency(1, currency, 'AED', currencies);
  return Math.round(converted * 1_000_000) / 1_000_000;
}

export function computeBankAccounts(state: FinanceState): BankAccountComputed[] {
  const dashCurr = state.dashboardCurrency;

  return state.accounts.map((acc) => {
    let bal = roundMoney(acc.openingBalance);

    // + Income credited to this account
    for (const inc of state.incomes) {
      if (inc.accountId === acc.id) {
        const amt =
          inc.currency === acc.currency
            ? inc.totalAmount
            : convertCurrency(inc.totalAmount, inc.currency, acc.currency, state.currencies);
        bal = addMoney(bal, amt);
      }
    }

    // - Direct bank/cash expenses (exclude credit card purchases!)
    for (const exp of state.expenses) {
      if (exp.accountId === acc.id && exp.paymentMethod !== 'Credit Card') {
        const amt =
          exp.currency === acc.currency
            ? exp.amount
            : convertCurrency(exp.amount, exp.currency, acc.currency, state.currencies);
        bal = subMoney(bal, amt);
      }
    }

    // - Loan EMI payments paid from this account
    for (const emi of state.emiPayments) {
      if (emi.accountId === acc.id) {
        const amt =
          emi.currency === acc.currency
            ? emi.totalAmount
            : convertCurrency(emi.totalAmount, emi.currency, acc.currency, state.currencies);
        bal = subMoney(bal, amt);
      }
    }

    // - Credit card bill payments settled from this account
    for (const ccTx of state.creditCardTransactions) {
      if (ccTx.txType === 'bill_payment' && ccTx.accountId === acc.id) {
        const amt =
          ccTx.currency === acc.currency
            ? ccTx.amount
            : convertCurrency(ccTx.amount, ccTx.currency, acc.currency, state.currencies);
        bal = subMoney(bal, amt);
      }
    }

    // -/+ Savings contributions and withdrawals (only if goal is NOT linked to this same account)
    const goalMap = new Map(state.savingsGoals.map((g) => [g.id, g]));
    for (const sc of state.savingsContributions) {
      const linkedSame = goalMap.get(sc.goalId)?.linkedAccountId === acc.id;
      if (sc.accountId === acc.id && !linkedSame) {
        const amt =
          sc.currency === acc.currency
            ? sc.amount
            : convertCurrency(sc.amount, sc.currency, acc.currency, state.currencies);
        bal = sc.txType === 'contribution' ? subMoney(bal, amt) : addMoney(bal, amt);
      }
    }

    // -/+ Investment buys & sells
    const invMap = new Map(state.investments.map((inv) => [inv.id, inv]));
    for (const itx of state.investmentTransactions) {
      const inv = invMap.get(itx.investmentId);
      if (inv?.accountId === acc.id) {
        const amt =
          itx.currency === acc.currency
            ? itx.amount
            : convertCurrency(itx.amount, itx.currency, acc.currency, state.currencies);
        if (itx.txType === 'buy') bal = subMoney(bal, amt);
        if (itx.txType === 'sell') bal = addMoney(bal, amt);
      }
    }

    // -/+ Account-to-account money transfers (no income/expense double-counting)
    for (const tr of state.transfers) {
      if (tr.fromAccountId === acc.id) {
        const outAmt = addMoney(tr.fromAmount, tr.transferFee);
        const amt =
          tr.fromCurrency === acc.currency
            ? outAmt
            : convertCurrency(outAmt, tr.fromCurrency, acc.currency, state.currencies);
        bal = subMoney(bal, amt);
      }
      if (tr.toAccountId === acc.id) {
        const amt =
          tr.toCurrency === acc.currency
            ? tr.toAmount
            : convertCurrency(tr.toAmount, tr.toCurrency, acc.currency, state.currencies);
        bal = addMoney(bal, amt);
      }
    }

    const convertedBalance = roundMoney(
      convertCurrency(bal, acc.currency, dashCurr, state.currencies)
    );

    return {
      ...acc,
      currentBalance: bal,
      convertedBalance,
    };
  });
}

export function computeCreditCards(state: FinanceState): CreditCardComputed[] {
  return state.creditCards.map((card) => {
    const txs = state.creditCardTransactions.filter((t) => t.cardId === card.id);
    const purchases = sumMoney(
      txs.filter((t) => t.txType === 'purchase').map((t) => t.amount)
    );
    const payments = sumMoney(
      txs.filter((t) => t.txType === 'bill_payment').map((t) => t.amount)
    );
    const outstandingBalance = clampZero(
      subMoney(addMoney(card.openingOutstanding, purchases), payments)
    );
    const availableCredit = clampZero(subMoney(card.creditLimit, outstandingBalance));
    const utilizationPct = percentOf(outstandingBalance, card.creditLimit);

    return {
      ...card,
      outstandingBalance,
      availableCredit,
      utilizationPct,
      totalPurchases: purchases,
      totalPayments: payments,
    };
  });
}

export function computeSavingsGoals(state: FinanceState): SavingsGoalComputed[] {
  return state.savingsGoals.map((goal) => {
    const txs = state.savingsContributions.filter((c) => c.goalId === goal.id);
    const contrib = sumMoney(
      txs.filter((t) => t.txType === 'contribution').map((t) => t.amount)
    );
    const withdraw = sumMoney(
      txs.filter((t) => t.txType === 'withdrawal').map((t) => t.amount)
    );
    const currentSaved = clampZero(subMoney(addMoney(goal.openingSaved, contrib), withdraw));
    const remainingAmount = clampZero(subMoney(goal.targetAmount, currentSaved));
    const progressPercent = Math.min(100, percentOf(currentSaved, goal.targetAmount));

    return {
      ...goal,
      currentSaved,
      remainingAmount,
      progressPercent,
    };
  });
}

export function buildUnifiedTransactions(state: FinanceState): UnifiedTransaction[] {
  const dashCurr = state.dashboardCurrency;
  const accountMap = new Map(state.accounts.map((a) => [a.id, `${a.bankName} · ${a.nickname}`]));
  const cardMap = new Map(state.creditCards.map((c) => [c.id, `${c.bankName} ${c.cardName}`]));
  const loanMap = new Map(state.loans.map((l) => [l.id, l.name]));
  const goalMap = new Map(state.savingsGoals.map((g) => [g.id, g.name]));
  const invMap = new Map(state.investments.map((i) => [i.id, i.name]));

  const rows: UnifiedTransaction[] = [];

  for (const inc of state.incomes) {
    rows.push({
      id: `u-inc-${inc.id}`,
      sourceId: inc.id,
      txType: 'income',
      date: inc.receivedDate,
      monthKey: inc.monthKey,
      title: inc.title,
      category: inc.category || (inc.type === 'salary' ? 'Monthly Salary' : 'Other Income'),
      amount: inc.totalAmount,
      currency: inc.currency,
      convertedAmount: convertWithHistoricalLock(
        inc.totalAmount,
        inc.currency,
        dashCurr,
        state.currencies,
        inc.exchangeRateToBase
      ),
      accountId: inc.accountId,
      accountLabel: inc.accountId ? accountMap.get(inc.accountId) : undefined,
      direction: 'in',
      notes: inc.notes,
    });
  }

  for (const exp of state.expenses) {
    rows.push({
      id: `u-exp-${exp.id}`,
      sourceId: exp.id,
      txType: 'expense',
      date: exp.date,
      monthKey: exp.monthKey,
      title: exp.description,
      category: exp.category,
      amount: exp.amount,
      currency: exp.currency,
      convertedAmount: convertWithHistoricalLock(
        exp.amount,
        exp.currency,
        dashCurr,
        state.currencies,
        exp.exchangeRateToBase
      ),
      accountId: exp.accountId,
      accountLabel: exp.accountId ? accountMap.get(exp.accountId) : exp.paymentMethod,
      direction: 'out',
      notes: exp.notes,
    });
  }

  for (const emi of state.emiPayments) {
    const loanName = loanMap.get(emi.loanId) || 'Loan';
    rows.push({
      id: `u-emi-${emi.id}`,
      sourceId: emi.id,
      txType: 'loan_payment',
      date: emi.paymentDate,
      monthKey: emi.billingMonth,
      title: `${loanName} · EMI #${emi.installmentNumber}`,
      category: 'Loan EMI',
      amount: emi.totalAmount,
      currency: emi.currency,
      convertedAmount: convertWithHistoricalLock(
        emi.totalAmount,
        emi.currency,
        dashCurr,
        state.currencies,
        emi.exchangeRateToBase
      ),
      accountId: emi.accountId,
      accountLabel: emi.accountId ? accountMap.get(emi.accountId) : undefined,
      direction: 'out',
      notes: emi.notes,
    });
  }

  for (const ccTx of state.creditCardTransactions) {
    const cardLabel = cardMap.get(ccTx.cardId) || 'Credit Card';
    rows.push({
      id: `u-cc-${ccTx.id}`,
      sourceId: ccTx.id,
      txType: ccTx.txType === 'purchase' ? 'credit_card_purchase' : 'credit_card_payment',
      date: ccTx.date,
      monthKey: ccTx.monthKey,
      title:
        ccTx.txType === 'purchase'
          ? ccTx.title
          : `${cardLabel} Bill Payment`,
      category: ccTx.txType === 'purchase' ? ccTx.category : 'Credit Card Payment',
      amount: ccTx.amount,
      currency: ccTx.currency,
      convertedAmount: convertWithHistoricalLock(
        ccTx.amount,
        ccTx.currency,
        dashCurr,
        state.currencies,
        ccTx.exchangeRateToBase
      ),
      accountId: ccTx.accountId,
      accountLabel:
        ccTx.txType === 'purchase'
          ? cardLabel
          : ccTx.accountId
          ? `${accountMap.get(ccTx.accountId) || 'Bank'} -> ${cardLabel}`
          : cardLabel,
      direction: ccTx.txType === 'purchase' ? 'out' : 'neutral',
      notes: ccTx.notes,
    });
  }

  for (const sc of state.savingsContributions) {
    const goalName = goalMap.get(sc.goalId) || 'Savings';
    rows.push({
      id: `u-sav-${sc.id}`,
      sourceId: sc.id,
      txType: sc.txType === 'contribution' ? 'savings_contribution' : 'savings_withdrawal',
      date: sc.date,
      monthKey: sc.monthKey,
      title:
        sc.txType === 'contribution'
          ? `Saved to ${goalName}`
          : `Withdrew from ${goalName}`,
      category: 'Savings',
      amount: sc.amount,
      currency: sc.currency,
      convertedAmount: convertWithHistoricalLock(
        sc.amount,
        sc.currency,
        dashCurr,
        state.currencies,
        sc.exchangeRateToBase
      ),
      accountId: sc.accountId,
      accountLabel: sc.accountId ? accountMap.get(sc.accountId) : goalName,
      direction: 'neutral',
      notes: sc.notes,
    });
  }

  for (const itx of state.investmentTransactions) {
    if (itx.txType === 'valuation_update') continue;
    const invName = invMap.get(itx.investmentId) || 'Investment';
    rows.push({
      id: `u-inv-${itx.id}`,
      sourceId: itx.id,
      txType: itx.txType === 'buy' ? 'investment_purchase' : 'investment_sale',
      date: itx.date,
      monthKey: itx.date.slice(0, 7),
      title: `${itx.txType === 'buy' ? 'Bought' : 'Sold'} ${invName}`,
      category: 'Investment',
      amount: itx.amount,
      currency: itx.currency,
      convertedAmount: convertWithHistoricalLock(
        itx.amount,
        itx.currency,
        dashCurr,
        state.currencies,
        itx.exchangeRateToBase
      ),
      direction: itx.txType === 'sell' ? 'in' : 'neutral',
      notes: itx.notes,
    });
  }

  for (const tr of state.transfers) {
    const fromName = accountMap.get(tr.fromAccountId) || 'Source';
    const toName = accountMap.get(tr.toAccountId) || 'Destination';
    rows.push({
      id: `u-tr-${tr.id}`,
      sourceId: tr.id,
      txType: 'transfer',
      date: tr.date,
      monthKey: tr.monthKey,
      title: `${tr.transferLabel}: ${fromName} → ${toName}`,
      category: 'Transfer',
      amount: tr.fromAmount,
      currency: tr.fromCurrency,
      convertedAmount: roundMoney(
        convertCurrency(tr.fromAmount, tr.fromCurrency, dashCurr, state.currencies)
      ),
      accountId: tr.fromAccountId,
      accountLabel: `${fromName} → ${toName}`,
      direction: 'neutral',
      notes: tr.notes || tr.reference,
    });
  }

  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export interface FinancialSnapshot {
  computedAccounts: BankAccountComputed[];
  computedLoans: LoanComputed[];
  computedCards: CreditCardComputed[];
  computedSavings: SavingsGoalComputed[];
  unifiedTransactions: UnifiedTransaction[];
  // Monthly overview (selectedMonth)
  monthlySalary: number;
  additionalIncome: number;
  totalMonthIncome: number;
  directExpensesMonth: number;
  ccPurchasesMonth: number;
  totalMonthExpenses: number; // Direct expenses + CC purchases + EMI paid (excludes CC bill payment!)
  totalMonthEmiPaid: number;
  totalMonthSavingsAdded: number;
  remainingMonthMoney: number;
  // All-time / position summary
  totalBankBalance: number;
  availableBalance: number;
  totalSavingsBalance: number;
  totalLoanOutstanding: number;
  totalCreditCardOutstanding: number;
  totalInvestmentsValue: number;
  totalInvestmentsCost: number;
  totalInvestmentsProfit: number;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  // Expense breakdown for selectedMonth
  expenseCategoryBreakdown: { category: string; amount: number; pct: number }[];
  // Alerts & Notifications
  alerts: AppAlert[];
}

export function computeFinancialSnapshot(state: FinanceState): FinancialSnapshot {
  const dashCurr = state.dashboardCurrency;
  const monthKey = state.selectedMonth;

  const computedAccounts = computeBankAccounts(state);
  const computedLoans = state.loans.map((l) => computeLoanState(l, state.emiPayments));
  const computedCards = computeCreditCards(state);
  const computedSavings = computeSavingsGoals(state);
  const unifiedTransactions = buildUnifiedTransactions(state);

  // Monthly Income
  const monthIncomes = state.incomes.filter((i) => i.monthKey === monthKey);
  const monthlySalary = sumMoney(
    monthIncomes
      .filter((i) => i.type === 'salary')
      .map((i) =>
        convertWithHistoricalLock(
          i.totalAmount,
          i.currency,
          dashCurr,
          state.currencies,
          i.exchangeRateToBase
        )
      )
  );
  const additionalIncome = sumMoney(
    monthIncomes
      .filter((i) => i.type === 'additional')
      .map((i) =>
        convertWithHistoricalLock(
          i.totalAmount,
          i.currency,
          dashCurr,
          state.currencies,
          i.exchangeRateToBase
        )
      )
  );
  const totalMonthIncome = addMoney(monthlySalary, additionalIncome);

  // Monthly Expenses (Direct Expenses + Credit Card Purchases; NEVER Credit Card Bill Payments!)
  const monthExpenses = state.expenses.filter((e) => e.monthKey === monthKey);
  const directExpensesMonth = sumMoney(
    monthExpenses.map((e) =>
      convertWithHistoricalLock(
        e.amount,
        e.currency,
        dashCurr,
        state.currencies,
        e.exchangeRateToBase
      )
    )
  );

  const monthCcPurchases = state.creditCardTransactions.filter(
    (t) => t.monthKey === monthKey && t.txType === 'purchase'
  );
  const ccPurchasesMonth = sumMoney(
    monthCcPurchases.map((t) =>
      convertWithHistoricalLock(
        t.amount,
        t.currency,
        dashCurr,
        state.currencies,
        t.exchangeRateToBase
      )
    )
  );

  const monthEmis = state.emiPayments.filter((p) => p.billingMonth === monthKey);
  const totalMonthEmiPaid = sumMoney(
    monthEmis.map((p) =>
      convertWithHistoricalLock(
        p.totalAmount,
        p.currency,
        dashCurr,
        state.currencies,
        p.exchangeRateToBase
      )
    )
  );

  const totalMonthExpenses = addMoney(
    addMoney(directExpensesMonth, ccPurchasesMonth),
    totalMonthEmiPaid
  );

  const monthSavingsContribs = state.savingsContributions.filter(
    (s) => s.monthKey === monthKey && s.txType === 'contribution'
  );
  const totalMonthSavingsAdded = sumMoney(
    monthSavingsContribs.map((s) =>
      convertWithHistoricalLock(
        s.amount,
        s.currency,
        dashCurr,
        state.currencies,
        s.exchangeRateToBase
      )
    )
  );

  // Monthly Cash Flow = Income - Expenses (direct + cc purchases + EMI) - Savings contributions
  const remainingMonthMoney = subMoney(
    subMoney(totalMonthIncome, totalMonthExpenses),
    totalMonthSavingsAdded
  );

  // Expense Category Breakdown (selectedMonth)
  const catMap = new Map<string, number>();
  for (const e of monthExpenses) {
    const val = convertWithHistoricalLock(
      e.amount,
      e.currency,
      dashCurr,
      state.currencies,
      e.exchangeRateToBase
    );
    catMap.set(e.category, addMoney(catMap.get(e.category) || 0, val));
  }
  for (const t of monthCcPurchases) {
    const val = convertWithHistoricalLock(
      t.amount,
      t.currency,
      dashCurr,
      state.currencies,
      t.exchangeRateToBase
    );
    const cat = t.category || 'Credit Card';
    catMap.set(cat, addMoney(catMap.get(cat) || 0, val));
  }
  if (totalMonthEmiPaid > 0) {
    catMap.set('Loan EMI', addMoney(catMap.get('Loan EMI') || 0, totalMonthEmiPaid));
  }

  const expenseCategoryBreakdown = Array.from(catMap.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      pct: percentOf(amount, totalMonthExpenses),
    }))
    .sort((a, b) => b.amount - a.amount);

  // Position Totals: Bank Accounts, Savings, Investments, Loans, Credit Cards, Net Worth
  const totalBankBalance = sumMoney(computedAccounts.map((a) => a.convertedBalance));
  // If user has bank accounts, Available Balance is total cash/bank balance; otherwise cumulative net cash flow
  let availableBalance = totalBankBalance;
  if (computedAccounts.length === 0) {
    const allInc = sumMoney(
      state.incomes.map((i) =>
        convertWithHistoricalLock(i.totalAmount, i.currency, dashCurr, state.currencies, i.exchangeRateToBase)
      )
    );
    const allExp = sumMoney(
      state.expenses.map((e) =>
        convertWithHistoricalLock(e.amount, e.currency, dashCurr, state.currencies, e.exchangeRateToBase)
      )
    );
    const allEmi = sumMoney(
      state.emiPayments.map((p) =>
        convertWithHistoricalLock(p.totalAmount, p.currency, dashCurr, state.currencies, p.exchangeRateToBase)
      )
    );
    availableBalance = subMoney(subMoney(allInc, allExp), allEmi);
  }

  const totalSavingsBalance = sumMoney(
    computedSavings.map((s) =>
      roundMoney(convertCurrency(s.currentSaved, s.currency, dashCurr, state.currencies))
    )
  );
  // Standalone savings (not already counted inside a linked bank account)
  const unlinkedSavingsBalance = sumMoney(
    computedSavings
      .filter((s) => !s.linkedAccountId)
      .map((s) =>
        roundMoney(convertCurrency(s.currentSaved, s.currency, dashCurr, state.currencies))
      )
  );

  const totalInvestmentsValue = sumMoney(
    state.investments.map((inv) =>
      roundMoney(convertCurrency(inv.currentValuation, inv.currency, dashCurr, state.currencies))
    )
  );
  const totalInvestmentsCost = sumMoney(
    state.investments.map((inv) =>
      roundMoney(convertCurrency(inv.purchaseAmount, inv.currency, dashCurr, state.currencies))
    )
  );
  const totalInvestmentsProfit = subMoney(totalInvestmentsValue, totalInvestmentsCost);

  const totalLoanOutstanding = sumMoney(
    computedLoans.map((l) =>
      roundMoney(convertCurrency(l.outstandingBalance, l.currency, dashCurr, state.currencies))
    )
  );
  const totalCreditCardOutstanding = sumMoney(
    computedCards.map((c) =>
      roundMoney(convertCurrency(c.outstandingBalance, c.currency, dashCurr, state.currencies))
    )
  );

  const totalAssets = addMoney(
    addMoney(availableBalance, unlinkedSavingsBalance),
    totalInvestmentsValue
  );
  const totalLiabilities = addMoney(totalLoanOutstanding, totalCreditCardOutstanding);
  const netWorth = subMoney(totalAssets, totalLiabilities);

  // Notifications & Alerts
  const alerts: AppAlert[] = [];
  const prefs = state.profile.notificationPrefs;
  const todayDay = new Date().getDate();

  // Upcoming / Overdue Loan EMIs
  for (const loan of computedLoans) {
    if (loan.status !== 'Active') continue;
    const paidThisMonth = state.emiPayments.some(
      (p) => p.loanId === loan.id && p.billingMonth === monthKey
    );
    if (!paidThisMonth) {
      if (prefs.overdueEmi && loan.emiDueDay < todayDay) {
        alerts.push({
          id: `emi-overdue-${loan.id}-${monthKey}`,
          type: 'emi_overdue',
          severity: 'danger',
          title: `EMI Overdue: ${loan.name}`,
          detail: `Due on day ${loan.emiDueDay} (${loan.currency} ${loan.monthlyEmi.toLocaleString()})`,
          date: `${monthKey}-${String(loan.emiDueDay).padStart(2, '0')}`,
        });
      } else if (prefs.upcomingEmi) {
        alerts.push({
          id: `emi-due-${loan.id}-${monthKey}`,
          type: 'emi_due',
          severity: 'warning',
          title: `Upcoming EMI: ${loan.name}`,
          detail: `Due on day ${loan.emiDueDay} · ${loan.currency} ${loan.monthlyEmi.toLocaleString()}`,
          date: `${monthKey}-${String(loan.emiDueDay).padStart(2, '0')}`,
        });
      }
    }
  }

  // Credit Card Payment Due
  if (prefs.creditCardDue) {
    for (const card of computedCards) {
      if (card.outstandingBalance > 0) {
        alerts.push({
          id: `cc-due-${card.id}-${monthKey}`,
          type: 'card_due',
          severity: card.utilizationPct >= 75 ? 'danger' : 'warning',
          title: `Card Due: ${card.bankName} ${card.cardName}`,
          detail: `Outstanding ${card.currency} ${card.outstandingBalance.toLocaleString()} · Due day ${card.paymentDueDay}`,
          date: `${monthKey}-${String(card.paymentDueDay).padStart(2, '0')}`,
        });
      }
    }
  }

  // Budget Limit Alerts
  if (prefs.budgetExceeded) {
    for (const b of state.budgets) {
      if (b.monthKey !== monthKey) continue;
      const spent = catMap.get(b.category) || 0;
      const limitInDash = roundMoney(
        convertCurrency(b.limitAmount, b.currency, dashCurr, state.currencies)
      );
      const pct = percentOf(spent, limitInDash);
      if (pct >= 100) {
        alerts.push({
          id: `budget-over-${b.id}`,
          type: 'budget_exceeded',
          severity: 'danger',
          title: `Budget Exceeded: ${b.category}`,
          detail: `Spent ${pct.toFixed(0)}% of your ${b.category} monthly budget`,
        });
      } else if (pct >= b.alertThresholdPct) {
        alerts.push({
          id: `budget-warn-${b.id}`,
          type: 'budget_exceeded',
          severity: 'warning',
          title: `Budget Alert: ${b.category}`,
          detail: `Reached ${pct.toFixed(0)}% of your ${b.category} monthly budget`,
        });
      }
    }
  }

  // Salary Received
  if (prefs.salaryReceived && monthlySalary > 0) {
    alerts.push({
      id: `salary-rec-${monthKey}`,
      type: 'salary',
      severity: 'success',
      title: 'Monthly Salary Recorded',
      detail: `Salary recorded for ${monthKey}`,
    });
  }

  return {
    computedAccounts,
    computedLoans,
    computedCards,
    computedSavings,
    unifiedTransactions,
    monthlySalary,
    additionalIncome,
    totalMonthIncome,
    directExpensesMonth,
    ccPurchasesMonth,
    totalMonthExpenses,
    totalMonthEmiPaid,
    totalMonthSavingsAdded,
    remainingMonthMoney,
    totalBankBalance,
    availableBalance,
    totalSavingsBalance,
    totalLoanOutstanding,
    totalCreditCardOutstanding,
    totalInvestmentsValue,
    totalInvestmentsCost,
    totalInvestmentsProfit,
    totalAssets,
    totalLiabilities,
    netWorth,
    expenseCategoryBreakdown,
    alerts: alerts.filter((a) => !state.dismissedAlertIds.includes(a.id)),
  };
}
