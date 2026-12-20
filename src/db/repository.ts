import crypto from 'crypto';
import { and, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  accounts,
  auditLogs,
  budgets,
  creditCards,
  creditCardTransactions,
  currencies,
  expenseCategories,
  financialGoals,
  incomeCategories,
  investments,
  investmentTransactions,
  loanPayments,
  loans,
  profiles,
  reminders,
  savingsContributions,
  savingsGoals,
  transactions,
  transfers,
} from './schema.ts';
import type { FinanceState, UserProfile } from '../types/finance.ts';

function toNum(v: string | number | null | undefined, fallback = 0): number {
  if (v === null || v === undefined) return fallback;
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}

function toDec(v: number | undefined, decimals = 2): string {
  const n = Number.isFinite(v) ? Number(v) : 0;
  return n.toFixed(decimals);
}

function toDbId(userId: number, clientId: string): string {
  const prefix = `${userId}::`;
  return clientId.startsWith(prefix) ? clientId : `${prefix}${clientId}`;
}

function toDbIdOpt(userId: number, clientId?: string | null): string | null {
  if (!clientId) return null;
  return toDbId(userId, clientId);
}

function fromDbId(userId: number, dbId: string): string {
  const prefix = `${userId}::`;
  return dbId.startsWith(prefix) ? dbId.slice(prefix.length) : dbId;
}

function fromDbIdOpt(userId: number, dbId?: string | null): string | undefined {
  if (!dbId) return undefined;
  return fromDbId(userId, dbId);
}

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPinHash(pin: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(pin, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export async function getOrCreateProfile(uid: string, email: string, displayName?: string) {
  try {
    const result = await db
      .insert(profiles)
      .values({
        uid,
        email: email || '',
        fullName: displayName?.trim() || 'MY FINANCE User',
      })
      .onConflictDoUpdate({
        target: profiles.uid,
        set: {
          email: email || '',
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database profile upsert failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function setProfilePin(uid: string, email: string, pin: string | null) {
  try {
    const prof = await getOrCreateProfile(uid, email);
    const pinHash = pin ? hashPin(pin) : null;
    await db
      .update(profiles)
      .set({ pinHash, updatedAt: new Date() })
      .where(eq(profiles.id, prof.id));
    return { hasPin: Boolean(pinHash) };
  } catch (error) {
    console.error('Database PIN update failed:', error);
    throw new Error('Unable to update PIN right now.', { cause: error });
  }
}

export async function checkProfilePin(uid: string, pin: string): Promise<{ hasPin: boolean; valid: boolean }> {
  try {
    const rows = await db
      .select({ pinHash: profiles.pinHash })
      .from(profiles)
      .where(eq(profiles.uid, uid))
      .limit(1);
    const stored = rows[0]?.pinHash;
    if (!stored) return { hasPin: false, valid: true };
    return { hasPin: true, valid: verifyPinHash(pin, stored) };
  } catch (error) {
    console.error('Database PIN verification failed:', error);
    throw new Error('Unable to verify PIN right now.', { cause: error });
  }
}

export async function deleteUserAccount(uid: string): Promise<void> {
  try {
    await db.delete(profiles).where(eq(profiles.uid, uid));
  } catch (error) {
    console.error('Database account deletion failed:', error);
    throw new Error('Unable to delete account data right now.', { cause: error });
  }
}

export async function loadUserFinanceState(
  uid: string,
  email: string,
  displayName?: string
): Promise<{ hasCloudData: boolean; hasPin: boolean; state: Partial<FinanceState> | null }> {
  try {
    const prof = await getOrCreateProfile(uid, email, displayName);
    const userId = prof.id;

    const [
      currRows,
      accRows,
      loanRows,
      emiRows,
      ccRows,
      ccTxRows,
      txRows,
      budgetRows,
      savGoalRows,
      savContribRows,
      invRows,
      invTxRows,
      transferRows,
      finGoalRows,
      incCatRows,
      expCatRows,
      auditRows,
      reminderRows,
    ] = await Promise.all([
      db.select().from(currencies).where(eq(currencies.userId, userId)),
      db.select().from(accounts).where(eq(accounts.userId, userId)),
      db.select().from(loans).where(eq(loans.userId, userId)),
      db.select().from(loanPayments).where(eq(loanPayments.userId, userId)),
      db.select().from(creditCards).where(eq(creditCards.userId, userId)),
      db.select().from(creditCardTransactions).where(eq(creditCardTransactions.userId, userId)),
      db.select().from(transactions).where(eq(transactions.userId, userId)),
      db.select().from(budgets).where(eq(budgets.userId, userId)),
      db.select().from(savingsGoals).where(eq(savingsGoals.userId, userId)),
      db.select().from(savingsContributions).where(eq(savingsContributions.userId, userId)),
      db.select().from(investments).where(eq(investments.userId, userId)),
      db.select().from(investmentTransactions).where(eq(investmentTransactions.userId, userId)),
      db.select().from(transfers).where(eq(transfers.userId, userId)),
      db.select().from(financialGoals).where(eq(financialGoals.userId, userId)),
      db.select().from(incomeCategories).where(eq(incomeCategories.userId, userId)),
      db.select().from(expenseCategories).where(eq(expenseCategories.userId, userId)),
      db.select().from(auditLogs).where(eq(auditLogs.userId, userId)),
      db.select().from(reminders).where(and(eq(reminders.userId, userId), eq(reminders.reminderType, 'expected_salary'))),
    ]);

    let parsedNotifRaw: Record<string, unknown> = {};
    try {
      parsedNotifRaw = JSON.parse(prof.notificationPrefs || '{}');
    } catch {
      parsedNotifRaw = {};
    }
    const salaryCfg = (parsedNotifRaw._salaryConfig || {}) as {
      expectedMonthlySalary?: number;
      salaryCurrency?: string;
      salaryAccountId?: string;
      allocateSalaryToNextMonth?: boolean;
    };
    const { _salaryConfig: _ignoredSalaryCfg, ...notifOnly } = parsedNotifRaw;
    void _ignoredSalaryCfg;

    const hasCloudData =
      currRows.length > 0 ||
      accRows.length > 0 ||
      loanRows.length > 0 ||
      txRows.length > 0 ||
      ccRows.length > 0 ||
      savGoalRows.length > 0 ||
      invRows.length > 0 ||
      finGoalRows.length > 0 ||
      reminderRows.length > 0 ||
      toNum(salaryCfg.expectedMonthlySalary, 0) > 0;

    if (!hasCloudData) {
      return { hasCloudData: false, hasPin: Boolean(prof.pinHash), state: null };
    }
    const parsedNotif = {
      upcomingEmi: false,
      overdueEmi: false,
      creditCardDue: false,
      budgetExceeded: false,
      salaryReceived: false,
      savingsProgress: false,
      ...notifOnly,
    };

    const profileObj: UserProfile = {
      fullName: prof.fullName,
      email: prof.email,
      occupation: prof.occupation,
      avatarColor: (prof.avatarColor as UserProfile['avatarColor']) || 'navy',
      salaryPayDay: prof.salaryPayDay,
      monthlySavingsGoal: toNum(prof.monthlySavingsGoal, 1500),
      defaultExpenseCurrency: prof.defaultExpenseCurrency,
      showIntroOnStartup: prof.showIntroOnStartup,
      expectedMonthlySalary: toNum(salaryCfg.expectedMonthlySalary, 0),
      salaryCurrency: salaryCfg.salaryCurrency || prof.dashboardCurrency || 'AED',
      salaryAccountId: salaryCfg.salaryAccountId || undefined,
      allocateSalaryToNextMonth:
        typeof salaryCfg.allocateSalaryToNextMonth === 'boolean'
          ? salaryCfg.allocateSalaryToNextMonth
          : false,
      notificationPrefs: parsedNotif,
    };

    const incomes = txRows
      .filter((t) => t.txType === 'income')
      .map((t) => ({
        id: fromDbId(userId, t.id),
        type: (t.incomeSubType === 'additional' ? 'additional' : 'salary') as 'salary' | 'additional',
        category: t.category,
        monthKey: t.monthKey,
        receivedDate: t.date,
        title: t.title,
        currency: t.currency,
        exchangeRateToBase: toNum(t.exchangeRateToBase, 1),
        basicSalary: toNum(t.basicSalary, 0),
        allowances: toNum(t.allowances, 0),
        totalAmount: toNum(t.amount, 0),
        accountId: fromDbIdOpt(userId, t.accountId),
        isRecurring: t.isRecurring,
        notes: t.notes || undefined,
        createdAt: t.createdAt.toISOString(),
      }));

    const expenses = txRows
      .filter((t) => t.txType === 'expense')
      .map((t) => ({
        id: fromDbId(userId, t.id),
        monthKey: t.monthKey,
        date: t.date,
        category: t.category,
        description: t.title,
        amount: toNum(t.amount, 0),
        currency: t.currency,
        exchangeRateToBase: toNum(t.exchangeRateToBase, 1),
        paymentMethod: (t.paymentMethod as FinanceState['expenses'][0]['paymentMethod']) || 'Bank Transfer',
        accountId: fromDbIdOpt(userId, t.accountId),
        creditCardId: fromDbIdOpt(userId, t.creditCardId),
        isRecurring: t.isRecurring,
        notes: t.notes || undefined,
        createdAt: t.createdAt.toISOString(),
      }));

    return {
      hasCloudData: true,
      hasPin: Boolean(prof.pinHash),
      state: {
        profile: profileObj,
        dashboardCurrency: prof.dashboardCurrency,
        currencies: currRows.map((c) => ({
          code: c.code,
          name: c.name,
          symbol: c.symbol,
          locale: c.locale,
          decimals: c.decimals,
          rateFromUSD: toNum(c.rateFromUsd, 1),
          isCustom: c.isCustom,
        })),
        accounts: accRows.map((a) => ({
          id: fromDbId(userId, a.id),
          bankName: a.bankName,
          nickname: a.nickname,
          accountType: a.accountType as FinanceState['accounts'][0]['accountType'],
          currency: a.currency,
          openingBalance: toNum(a.openingBalance, 0),
          notes: a.notes || undefined,
          createdAt: a.createdAt.toISOString(),
        })),
        loans: loanRows.map((l) => ({
          id: fromDbId(userId, l.id),
          name: l.name,
          lender: l.lender,
          loanType: l.loanType as FinanceState['loans'][0]['loanType'],
          originalAmount: toNum(l.originalAmount, 0),
          currency: l.currency,
          interestRate: toNum(l.interestRate, 0),
          monthlyEmi: toNum(l.monthlyEmi, 0),
          totalTenure: l.totalTenure,
          emiStartDate: l.emiStartDate,
          emiDueDay: l.emiDueDay,
          initialEmisPaid: l.initialEmisPaid,
          initialPrincipalPaid: toNum(l.initialPrincipalPaid, 0),
          initialTotalPaid: toNum(l.initialTotalPaid, 0),
          notes: l.notes || undefined,
          createdAt: l.createdAt.toISOString(),
        })),
        emiPayments: emiRows.map((p) => ({
          id: fromDbId(userId, p.id),
          loanId: fromDbId(userId, p.loanId),
          accountId: fromDbIdOpt(userId, p.accountId),
          billingMonth: p.billingMonth,
          paymentDate: p.paymentDate,
          installmentNumber: p.installmentNumber,
          paymentType: p.paymentType as FinanceState['emiPayments'][0]['paymentType'],
          totalAmount: toNum(p.totalAmount, 0),
          principalComponent: toNum(p.principalComponent, 0),
          interestComponent: toNum(p.interestComponent, 0),
          currency: p.currency,
          exchangeRateToBase: toNum(p.exchangeRateToBase, 1),
          isManualSplit: p.isManualSplit,
          notes: p.notes || undefined,
          createdAt: p.createdAt.toISOString(),
        })),
        creditCards: ccRows.map((c) => ({
          id: fromDbId(userId, c.id),
          cardName: c.cardName,
          bankName: c.bankName,
          creditLimit: toNum(c.creditLimit, 0),
          openingOutstanding: toNum(c.openingOutstanding, 0),
          billingCycleDay: c.billingCycleDay,
          statementDay: c.statementDay,
          paymentDueDay: c.paymentDueDay,
          currency: c.currency,
          notes: c.notes || undefined,
          createdAt: c.createdAt.toISOString(),
        })),
        creditCardTransactions: ccTxRows.map((t) => ({
          id: fromDbId(userId, t.id),
          cardId: fromDbId(userId, t.cardId),
          txType: (t.txType === 'bill_payment' ? 'bill_payment' : 'purchase') as 'purchase' | 'bill_payment',
          accountId: fromDbIdOpt(userId, t.accountId),
          title: t.title,
          category: t.category,
          amount: toNum(t.amount, 0),
          currency: t.currency,
          exchangeRateToBase: toNum(t.exchangeRateToBase, 1),
          date: t.date,
          monthKey: t.monthKey,
          notes: t.notes || undefined,
          createdAt: t.createdAt.toISOString(),
        })),
        incomes,
        upcomingSalaries: reminderRows.map((r) => {
          let meta: {
            title?: string;
            monthKey?: string;
            accountId?: string;
            receivedIncomeId?: string;
            notes?: string;
          } = {};
          try {
            meta = JSON.parse(r.title || '{}');
          } catch {
            meta = { title: r.title };
          }
          return {
            id: fromDbId(userId, r.id),
            title: meta.title || 'Monthly Salary',
            monthKey: meta.monthKey || (r.dueDate ? r.dueDate.slice(0, 7) : ''),
            expectedDate: r.dueDate,
            amount: toNum(r.amount, 0),
            currency: r.currency,
            status: (r.isRead ? 'received' : 'pending') as 'pending' | 'received',
            accountId: meta.accountId || undefined,
            receivedIncomeId: meta.receivedIncomeId || undefined,
            notes: meta.notes || undefined,
            createdAt: r.createdAt.toISOString(),
          };
        }),
        expenses,
        budgets: budgetRows.map((b) => ({
          id: fromDbId(userId, b.id),
          category: b.category,
          monthKey: b.monthKey,
          limitAmount: toNum(b.limitAmount, 0),
          currency: b.currency,
          alertThresholdPct: b.alertThresholdPct,
        })),
        savingsGoals: savGoalRows.map((g) => ({
          id: fromDbId(userId, g.id),
          name: g.name,
          goalType: (g.goalType === 'Emergency Fund' ? 'Emergency Fund' : 'Savings Goal') as
            | 'Savings Goal'
            | 'Emergency Fund',
          targetAmount: toNum(g.targetAmount, 0),
          openingSaved: toNum(g.openingSaved, 0),
          currency: g.currency,
          targetDate: g.targetDate,
          linkedAccountId: fromDbIdOpt(userId, g.linkedAccountId),
          notes: g.notes || undefined,
          createdAt: g.createdAt.toISOString(),
        })),
        savingsContributions: savContribRows.map((c) => ({
          id: fromDbId(userId, c.id),
          goalId: fromDbId(userId, c.goalId),
          accountId: fromDbIdOpt(userId, c.accountId),
          txType: (c.txType === 'withdrawal' ? 'withdrawal' : 'contribution') as 'contribution' | 'withdrawal',
          amount: toNum(c.amount, 0),
          currency: c.currency,
          exchangeRateToBase: toNum(c.exchangeRateToBase, 1),
          date: c.date,
          monthKey: c.monthKey,
          notes: c.notes || undefined,
          createdAt: c.createdAt.toISOString(),
        })),
        investments: invRows.map((inv) => ({
          id: fromDbId(userId, inv.id),
          name: inv.name,
          category: inv.category as FinanceState['investments'][0]['category'],
          purchaseDate: inv.purchaseDate,
          purchaseAmount: toNum(inv.purchaseAmount, 0),
          currency: inv.currency,
          units: toNum(inv.units, 1),
          currentValuation: toNum(inv.currentValuation, 0),
          accountId: fromDbIdOpt(userId, inv.accountId),
          notes: inv.notes || undefined,
          createdAt: inv.createdAt.toISOString(),
          updatedAt: inv.updatedAt.toISOString(),
        })),
        investmentTransactions: invTxRows.map((itx) => ({
          id: fromDbId(userId, itx.id),
          investmentId: fromDbId(userId, itx.investmentId),
          txType: itx.txType as FinanceState['investmentTransactions'][0]['txType'],
          amount: toNum(itx.amount, 0),
          units: toNum(itx.units, 0),
          currency: itx.currency,
          exchangeRateToBase: toNum(itx.exchangeRateToBase, 1),
          date: itx.date,
          notes: itx.notes || undefined,
          createdAt: itx.createdAt.toISOString(),
        })),
        transfers: transferRows.map((tr) => ({
          id: fromDbId(userId, tr.id),
          fromAccountId: fromDbId(userId, tr.fromAccountId),
          toAccountId: fromDbId(userId, tr.toAccountId),
          transferLabel: tr.transferLabel as FinanceState['transfers'][0]['transferLabel'],
          fromAmount: toNum(tr.fromAmount, 0),
          fromCurrency: tr.fromCurrency,
          toAmount: toNum(tr.toAmount, 0),
          toCurrency: tr.toCurrency,
          exchangeRate: toNum(tr.exchangeRate, 1),
          transferFee: toNum(tr.transferFee, 0),
          date: tr.date,
          monthKey: tr.monthKey,
          reference: tr.reference || undefined,
          notes: tr.notes || undefined,
          createdAt: tr.createdAt.toISOString(),
        })),
        financialGoals: finGoalRows.map((fg) => ({
          id: fromDbId(userId, fg.id),
          name: fg.name,
          category: fg.category as FinanceState['financialGoals'][0]['category'],
          targetAmount: toNum(fg.targetAmount, 0),
          currentAmount: toNum(fg.currentAmount, 0),
          currency: fg.currency,
          targetDate: fg.targetDate,
          notes: fg.notes || undefined,
          createdAt: fg.createdAt.toISOString(),
        })),
        incomeCategories: incCatRows.map((c) => c.name),
        expenseCategories: expCatRows.map((c) => c.name),
        auditLogs: auditRows.slice(0, 100).map((a) => ({
          id: fromDbId(userId, a.id),
          action: a.action,
          entityType: a.entityType,
          entityId: fromDbId(userId, a.entityId),
          summary: a.summary,
          createdAt: a.createdAt.toISOString(),
        })),
      },
    };
  } catch (error) {
    console.error('Database loadUserFinanceState failed:', error);
    throw new Error('Failed to load your financial records.', { cause: error });
  }
}

export async function saveUserFinanceState(uid: string, email: string, state: FinanceState): Promise<void> {
  try {
    const prof = await getOrCreateProfile(uid, email, state.profile?.fullName);
    const userId = prof.id;

    await db.transaction(async (tx) => {
      // Update profile metadata
      await tx
        .update(profiles)
        .set({
          fullName: state.profile.fullName || 'MY FINANCE User',
          email: state.profile.email || email || '',
          occupation: state.profile.occupation || 'Personal Finance',
          avatarColor: state.profile.avatarColor || 'navy',
          dashboardCurrency: state.dashboardCurrency || 'AED',
          defaultExpenseCurrency: state.profile.defaultExpenseCurrency || 'AED',
          salaryPayDay: Math.min(31, Math.max(1, Number(state.profile.salaryPayDay) || 1)),
          monthlySavingsGoal: toDec(state.profile.monthlySavingsGoal),
          showIntroOnStartup: Boolean(state.profile.showIntroOnStartup),
          notificationPrefs: JSON.stringify({
            ...(state.profile.notificationPrefs || {}),
            _salaryConfig: {
              expectedMonthlySalary: toNum(state.profile.expectedMonthlySalary, 0),
              salaryCurrency: state.profile.salaryCurrency || state.dashboardCurrency || 'AED',
              salaryAccountId: state.profile.salaryAccountId || undefined,
              allocateSalaryToNextMonth:
                typeof state.profile.allocateSalaryToNextMonth === 'boolean'
                  ? state.profile.allocateSalaryToNextMonth
                  : false,
            },
          }),
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, userId));

      // Clear child rows for this user only (strict user-ownership isolation)
      await tx.delete(loanPayments).where(eq(loanPayments.userId, userId));
      await tx.delete(loans).where(eq(loans.userId, userId));
      await tx.delete(creditCardTransactions).where(eq(creditCardTransactions.userId, userId));
      await tx.delete(creditCards).where(eq(creditCards.userId, userId));
      await tx.delete(savingsContributions).where(eq(savingsContributions.userId, userId));
      await tx.delete(savingsGoals).where(eq(savingsGoals.userId, userId));
      await tx.delete(investmentTransactions).where(eq(investmentTransactions.userId, userId));
      await tx.delete(investments).where(eq(investments.userId, userId));
      await tx.delete(transfers).where(eq(transfers.userId, userId));
      await tx.delete(financialGoals).where(eq(financialGoals.userId, userId));
      await tx.delete(budgets).where(eq(budgets.userId, userId));
      await tx.delete(transactions).where(eq(transactions.userId, userId));
      await tx.delete(accounts).where(eq(accounts.userId, userId));
      await tx.delete(currencies).where(eq(currencies.userId, userId));
      await tx.delete(incomeCategories).where(eq(incomeCategories.userId, userId));
      await tx.delete(expenseCategories).where(eq(expenseCategories.userId, userId));
      await tx.delete(auditLogs).where(eq(auditLogs.userId, userId));
      await tx
        .delete(reminders)
        .where(and(eq(reminders.userId, userId), eq(reminders.reminderType, 'expected_salary')));

      if (state.currencies?.length) {
        await tx.insert(currencies).values(
          state.currencies.map((c) => ({
            userId,
            code: c.code,
            name: c.name,
            symbol: c.symbol,
            locale: c.locale || 'en-US',
            decimals: c.decimals ?? 2,
            rateFromUsd: toDec(c.rateFromUSD, 6),
            isCustom: Boolean(c.isCustom),
          }))
        );
      }

      if (state.accounts?.length) {
        await tx.insert(accounts).values(
          state.accounts.map((a) => ({
            id: toDbId(userId, a.id),
            userId,
            bankName: a.bankName,
            nickname: a.nickname,
            accountType: a.accountType,
            currency: a.currency,
            openingBalance: toDec(a.openingBalance),
            notes: a.notes || null,
          }))
        );
      }

      if (state.loans?.length) {
        await tx.insert(loans).values(
          state.loans.map((l) => ({
            id: toDbId(userId, l.id),
            userId,
            name: l.name,
            lender: l.lender,
            loanType: l.loanType || 'Personal Loan',
            originalAmount: toDec(l.originalAmount),
            currency: l.currency,
            interestRate: toDec(l.interestRate, 4),
            monthlyEmi: toDec(l.monthlyEmi),
            totalTenure: l.totalTenure,
            emiStartDate: l.emiStartDate,
            emiDueDay: l.emiDueDay,
            initialEmisPaid: l.initialEmisPaid,
            initialPrincipalPaid: toDec(l.initialPrincipalPaid),
            initialTotalPaid: toDec(l.initialTotalPaid),
            notes: l.notes || null,
          }))
        );
      }

      if (state.emiPayments?.length) {
        const validLoanIds = new Set((state.loans || []).map((l) => l.id));
        const validPayments = state.emiPayments.filter((p) => validLoanIds.has(p.loanId));
        if (validPayments.length) {
          await tx.insert(loanPayments).values(
            validPayments.map((p) => ({
              id: toDbId(userId, p.id),
              userId,
              loanId: toDbId(userId, p.loanId),
              accountId: toDbIdOpt(userId, p.accountId),
              billingMonth: p.billingMonth,
              paymentDate: p.paymentDate,
              installmentNumber: p.installmentNumber,
              paymentType: p.paymentType || 'emi',
              totalAmount: toDec(p.totalAmount),
              principalComponent: toDec(p.principalComponent),
              interestComponent: toDec(p.interestComponent),
              currency: p.currency,
              exchangeRateToBase: toDec(p.exchangeRateToBase ?? 1, 6),
              isManualSplit: Boolean(p.isManualSplit),
              notes: p.notes || null,
            }))
          );
        }
      }

      if (state.creditCards?.length) {
        await tx.insert(creditCards).values(
          state.creditCards.map((c) => ({
            id: toDbId(userId, c.id),
            userId,
            cardName: c.cardName,
            bankName: c.bankName,
            creditLimit: toDec(c.creditLimit),
            openingOutstanding: toDec(c.openingOutstanding),
            billingCycleDay: c.billingCycleDay,
            statementDay: c.statementDay,
            paymentDueDay: c.paymentDueDay,
            currency: c.currency,
            notes: c.notes || null,
          }))
        );
      }

      if (state.creditCardTransactions?.length) {
        const validCardIds = new Set((state.creditCards || []).map((c) => c.id));
        const validCcTx = state.creditCardTransactions.filter((t) => validCardIds.has(t.cardId));
        if (validCcTx.length) {
          await tx.insert(creditCardTransactions).values(
            validCcTx.map((t) => ({
              id: toDbId(userId, t.id),
              userId,
              cardId: toDbId(userId, t.cardId),
              txType: t.txType,
              accountId: toDbIdOpt(userId, t.accountId),
              title: t.title,
              category: t.category,
              amount: toDec(t.amount),
              currency: t.currency,
              exchangeRateToBase: toDec(t.exchangeRateToBase ?? 1, 6),
              date: t.date,
              monthKey: t.monthKey,
              notes: t.notes || null,
            }))
          );
        }
      }

      const unifiedIncomeExpense = [
        ...(state.incomes || []).map((i) => ({
          id: toDbId(userId, i.id),
          userId,
          txType: 'income',
          incomeSubType: i.type,
          monthKey: i.monthKey,
          date: i.receivedDate,
          title: i.title,
          category: i.category || (i.type === 'salary' ? 'Monthly Salary' : 'Other Income'),
          amount: toDec(i.totalAmount),
          basicSalary: toDec(i.basicSalary),
          allowances: toDec(i.allowances),
          currency: i.currency,
          exchangeRateToBase: toDec(i.exchangeRateToBase ?? 1, 6),
          paymentMethod: 'Bank Transfer',
          accountId: toDbIdOpt(userId, i.accountId),
          creditCardId: null,
          isRecurring: Boolean(i.isRecurring),
          notes: i.notes || null,
        })),
        ...(state.expenses || []).map((e) => ({
          id: toDbId(userId, e.id),
          userId,
          txType: 'expense',
          incomeSubType: null,
          monthKey: e.monthKey,
          date: e.date,
          title: e.description,
          category: e.category,
          amount: toDec(e.amount),
          basicSalary: '0.00',
          allowances: '0.00',
          currency: e.currency,
          exchangeRateToBase: toDec(e.exchangeRateToBase ?? 1, 6),
          paymentMethod: e.paymentMethod || 'Bank Transfer',
          accountId: toDbIdOpt(userId, e.accountId),
          creditCardId: toDbIdOpt(userId, e.creditCardId),
          isRecurring: Boolean(e.isRecurring),
          notes: e.notes || null,
        })),
      ];
      if (unifiedIncomeExpense.length) {
        await tx.insert(transactions).values(unifiedIncomeExpense);
      }

      if (state.budgets?.length) {
        await tx.insert(budgets).values(
          state.budgets.map((b) => ({
            id: toDbId(userId, b.id),
            userId,
            category: b.category,
            monthKey: b.monthKey,
            limitAmount: toDec(b.limitAmount),
            currency: b.currency,
            alertThresholdPct: b.alertThresholdPct ?? 80,
          }))
        );
      }

      if (state.savingsGoals?.length) {
        await tx.insert(savingsGoals).values(
          state.savingsGoals.map((g) => ({
            id: toDbId(userId, g.id),
            userId,
            name: g.name,
            goalType: g.goalType,
            targetAmount: toDec(g.targetAmount),
            openingSaved: toDec(g.openingSaved),
            currency: g.currency,
            targetDate: g.targetDate,
            linkedAccountId: toDbIdOpt(userId, g.linkedAccountId),
            notes: g.notes || null,
          }))
        );
      }

      if (state.savingsContributions?.length) {
        const validGoalIds = new Set((state.savingsGoals || []).map((g) => g.id));
        const validContribs = state.savingsContributions.filter((c) => validGoalIds.has(c.goalId));
        if (validContribs.length) {
          await tx.insert(savingsContributions).values(
            validContribs.map((c) => ({
              id: toDbId(userId, c.id),
              userId,
              goalId: toDbId(userId, c.goalId),
              accountId: toDbIdOpt(userId, c.accountId),
              txType: c.txType,
              amount: toDec(c.amount),
              currency: c.currency,
              exchangeRateToBase: toDec(c.exchangeRateToBase ?? 1, 6),
              date: c.date,
              monthKey: c.monthKey,
              notes: c.notes || null,
            }))
          );
        }
      }

      if (state.investments?.length) {
        await tx.insert(investments).values(
          state.investments.map((inv) => ({
            id: toDbId(userId, inv.id),
            userId,
            name: inv.name,
            category: inv.category,
            purchaseDate: inv.purchaseDate,
            purchaseAmount: toDec(inv.purchaseAmount),
            currency: inv.currency,
            units: toDec(inv.units, 6),
            currentValuation: toDec(inv.currentValuation),
            accountId: toDbIdOpt(userId, inv.accountId),
            notes: inv.notes || null,
          }))
        );
      }

      if (state.investmentTransactions?.length) {
        const validInvIds = new Set((state.investments || []).map((i) => i.id));
        const validItx = state.investmentTransactions.filter((t) => validInvIds.has(t.investmentId));
        if (validItx.length) {
          await tx.insert(investmentTransactions).values(
            validItx.map((t) => ({
              id: toDbId(userId, t.id),
              userId,
              investmentId: toDbId(userId, t.investmentId),
              txType: t.txType,
              amount: toDec(t.amount),
              units: toDec(t.units, 6),
              currency: t.currency,
              exchangeRateToBase: toDec(t.exchangeRateToBase ?? 1, 6),
              date: t.date,
              notes: t.notes || null,
            }))
          );
        }
      }

      if (state.transfers?.length) {
        await tx.insert(transfers).values(
          state.transfers.map((tr) => ({
            id: toDbId(userId, tr.id),
            userId,
            fromAccountId: toDbId(userId, tr.fromAccountId),
            toAccountId: toDbId(userId, tr.toAccountId),
            transferLabel: tr.transferLabel,
            fromAmount: toDec(tr.fromAmount),
            fromCurrency: tr.fromCurrency,
            toAmount: toDec(tr.toAmount),
            toCurrency: tr.toCurrency,
            exchangeRate: toDec(tr.exchangeRate, 6),
            transferFee: toDec(tr.transferFee),
            date: tr.date,
            monthKey: tr.monthKey,
            reference: tr.reference || null,
            notes: tr.notes || null,
          }))
        );
      }

      if (state.financialGoals?.length) {
        await tx.insert(financialGoals).values(
          state.financialGoals.map((fg) => ({
            id: toDbId(userId, fg.id),
            userId,
            name: fg.name,
            category: fg.category,
            targetAmount: toDec(fg.targetAmount),
            currentAmount: toDec(fg.currentAmount),
            currency: fg.currency,
            targetDate: fg.targetDate,
            notes: fg.notes || null,
          }))
        );
      }

      if (state.incomeCategories?.length) {
        await tx.insert(incomeCategories).values(
          state.incomeCategories.map((name) => ({ userId, name, isDefault: false }))
        );
      }

      if (state.expenseCategories?.length) {
        await tx.insert(expenseCategories).values(
          state.expenseCategories.map((name) => ({ userId, name, isDefault: false }))
        );
      }

      if (state.auditLogs?.length) {
        await tx.insert(auditLogs).values(
          state.auditLogs.slice(0, 100).map((a) => ({
            id: toDbId(userId, a.id),
            userId,
            action: a.action,
            entityType: a.entityType,
            entityId: toDbId(userId, a.entityId),
            summary: a.summary,
          }))
        );
      }

      if (state.upcomingSalaries?.length) {
        await tx.insert(reminders).values(
          state.upcomingSalaries.map((us) => ({
            id: toDbId(userId, us.id),
            userId,
            title: JSON.stringify({
              title: us.title,
              monthKey: us.monthKey,
              accountId: us.accountId,
              receivedIncomeId: us.receivedIncomeId,
              notes: us.notes,
            }),
            reminderType: 'expected_salary',
            dueDate: us.expectedDate,
            amount: toDec(us.amount),
            currency: us.currency,
            isRead: us.status === 'received',
            isEnabled: true,
          }))
        );
      }
    });
  } catch (error) {
    console.error('Database saveUserFinanceState failed:', error);
    throw new Error('Failed to sync your financial records.', { cause: error });
  }
}
