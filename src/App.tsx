import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  BarChart3,
  Bell,
  Building2,
  CalendarCheck,
  CheckCircle2,
  CreditCard as CreditCardIcon,
  Landmark,
  LayoutDashboard,
  ListOrdered,
  PiggyBank,
  Receipt,
  Settings,
  Target,
  TrendingUp,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { AccountsView } from './components/AccountsView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { CreditCardsView } from './components/CreditCardsView';
import { CurrenciesView } from './components/CurrenciesView';
import { DashboardView } from './components/DashboardView';
import { EmiPaymentsView } from './components/EmiPaymentsView';
import { ExpensesView } from './components/ExpensesView';
import { IncomeView } from './components/IncomeView';
import { IntroScreen } from './components/IntroScreen';
import { BRAND_NAME, BrandLogoMark } from './components/BrandLogo';
import { SplashScreen } from './components/SplashScreen';
import { InvestmentsView } from './components/InvestmentsView';
import { LoanFormModal } from './components/LoanFormModal';
import { LoansView } from './components/LoansView';
import { MonthSelector } from './components/MonthSelector';
import { PayEmiModal } from './components/PayEmiModal';
import { getAvatarBgClass, getInitials, ProfileView } from './components/ProfileView';
import { ReportsView } from './components/ReportsView';
import { SavingsView } from './components/SavingsView';
import {
  getLocalPinKey,
  getLocalPinRecoveryKey,
  hashPinLocally,
  hashRecoveryAnswer,
  NotificationsModal,
  OfflineBanner,
  PinLockOverlay,
  PWAInstallButton,
  readPinRecoveryConfig,
} from './components/SecurityAndPwa';
import { TransactionsView } from './components/TransactionsView';
import { GoalsView, TransfersView } from './components/TransfersAndGoalsView';
import {
  clearFinanceState,
  countUserRecords,
  createEmptyState,
  createInitialSeedState,
  DEFAULT_EXPENSE_CATEGORIES,
  getCurrentMonthKey,
  hasStoredFinanceState,
  loadFinanceState,
  mergeFinanceStates,
  normalizeFinanceState,
  saveFinanceState,
} from './data/seedData';
import {
  auth,
  authFetch,
  completeGoogleRedirectSignIn,
  deleteFinanceStateFromFirestore,
  getAuthErrorMessage,
  loadFinanceStateFromFirestore,
  logOut,
  reauthenticateWithGoogle,
  saveFinanceStateToFirestore,
  signInWithGoogle,
} from './lib/firebase';

const getDirtyKey = (uid: string) => `my_finance_manager_dirty_u_${uid}_v1`;
const markLocalDirty = (uid: string | null, dirty: boolean) => {
  if (!uid) return;
  try {
    if (dirty) localStorage.setItem(getDirtyKey(uid), '1');
    else localStorage.removeItem(getDirtyKey(uid));
  } catch {
    // Ignore storage quota errors
  }
};
const isLocalDirty = (uid: string): boolean => {
  try {
    return localStorage.getItem(getDirtyKey(uid)) === '1';
  } catch {
    return false;
  }
};
import {
  BankAccount,
  BankAccountComputed,
  BudgetLimit,
  CreditCard,
  CreditCardComputed,
  CreditCardTransaction,
  CurrencyCode,
  CurrencyInfo,
  EmiPayment,
  ExpenseEntry,
  FinanceState,
  FinancialGoal,
  IncomeEntry,
  InvestmentItem,
  Loan,
  LoanComputed,
  MoneyTransfer,
  NavSection,
  SavingsContribution,
  SavingsGoal,
  SavingsGoalComputed,
  UnifiedTransaction,
  UpcomingSalary,
  UserProfile,
} from './types/finance';
import { computeFinancialSnapshot, getCurrentRateToAed } from './utils/financeEngine';
import {
  calculateNextEmiSplit,
  formatMonthLabel,
  getScheduledEmiForMonth,
  getTodayDateString,
  isLoanEmiPaidForMonth,
  round2,
} from './utils/loanMath';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

interface PendingConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  variant: 'danger' | 'primary';
  action: () => void;
}

export default function App() {
  const [state, setState] = useState<FinanceState>(() => loadFinanceState());
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    const initial = loadFinanceState();
    return initial.profile.showIntroOnStartup;
  });
  const [introIsPreview, setIntroIsPreview] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const handleSplashFinish = useCallback(() => setShowSplash(false), []);

  // Cloud Auth & Sync state
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [activeStorageUid, setActiveStorageUid] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [guestRecordCount, setGuestRecordCount] = useState<number>(() =>
    hasStoredFinanceState(null) ? countUserRecords(loadFinanceState(null)) : 0
  );
  const hydratedUidRef = useRef<string | null>(null);
  const activeStorageUidRef = useRef<string | null>(null);
  const skipNextSyncRef = useRef(false);
  const skipNextLocalSaveRef = useRef(false);

  // Security PIN Lock & Notifications
  const [hasPin, setHasPin] = useState<boolean>(() => Boolean(localStorage.getItem(getLocalPinKey(null))));
  const [pinRecoveryQuestion, setPinRecoveryQuestion] = useState<string | null>(
    () => readPinRecoveryConfig(null)?.question || null
  );
  const [isLocked, setIsLocked] = useState<boolean>(() =>
    Boolean(localStorage.getItem(getLocalPinKey(null)))
  );
  const [notifOpen, setNotifOpen] = useState(false);

  // Modals & signals
  const [loanFormOpen, setLoanFormOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const [payEmiLoan, setPayEmiLoan] = useState<LoanComputed | null>(null);
  const [payEmiDefaultMonth, setPayEmiDefaultMonth] = useState<string | null>(null);
  const [editingEmiPayment, setEditingEmiPayment] = useState<EmiPayment | null>(null);
  const [openIncomeModalSignal, setOpenIncomeModalSignal] = useState(0);
  const [openExpenseModalSignal, setOpenExpenseModalSignal] = useState(0);
  const [openTransferModalSignal, setOpenTransferModalSignal] = useState(0);
  const [openSavingsModalSignal, setOpenSavingsModalSignal] = useState(0);

  // Confirm dialog & toast
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => setToast(msg), []);

  // Append audit trail entry
  const withAudit = (
    prev: FinanceState,
    action: string,
    entityType: string,
    entityId: string,
    summary: string
  ) => [
    {
      id: makeId('aud'),
      action,
      entityType,
      entityId,
      summary,
      createdAt: new Date().toISOString(),
    },
    ...(prev.auditLogs || []).slice(0, 99),
  ];

  // Persist locally immediately in the active user's isolated storage slot (offline-first)
  useEffect(() => {
    if (skipNextLocalSaveRef.current) {
      skipNextLocalSaveRef.current = false;
      return;
    }
    const uid = activeStorageUidRef.current;
    saveFinanceState(state, uid);
    if (uid) markLocalDirty(uid, true);
  }, [state, activeStorageUid]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Cloud sync helper — writes directly to Firebase Firestore (works on Vercel & AI Studio)
  const syncToCloud = useCallback(
    async (payload: FinanceState, silent = true): Promise<boolean> => {
      const user = auth.currentUser;
      if (!user) return false;
      if (!navigator.onLine) {
        markLocalDirty(user.uid, true);
        if (!silent) showToast('Saved locally; will sync automatically when back online.');
        return false;
      }
      setIsSyncing(true);
      try {
        const syncedAt = await saveFinanceStateToFirestore(
          user.uid,
          payload,
          countUserRecords(payload)
        );
        markLocalDirty(user.uid, false);
        setLastSyncedAt(syncedAt);
        // Best-effort secondary mirror to Express/PostgreSQL when hosted with backend API
        void authFetch('/api/finance/state', {
          method: 'PUT',
          body: JSON.stringify({ state: payload }),
        }).catch(() => {});
        if (!silent) showToast('Synced to Google cloud account.');
        return true;
      } catch {
        markLocalDirty(user.uid, true);
        if (!silent) showToast('Saved locally; will sync automatically when connection returns.');
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    [showToast]
  );

  // Handle redirect-based Google Sign-In results (fallback on mobile/PWA)
  useEffect(() => {
    void completeGoogleRedirectSignIn().catch((err) => {
      const msg = getAuthErrorMessage(err);
      setAuthError(msg);
      showToast(msg);
    });
  }, [showToast]);

  // Firebase Auth listener & strict per-user local + cloud hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      const prevUid = activeStorageUidRef.current;
      setAuthUser(user);

      if (!user) {
        hydratedUidRef.current = null;
        activeStorageUidRef.current = null;
        setActiveStorageUid(null);
        setLastSyncedAt(null);
        const guestHasPin = Boolean(localStorage.getItem(getLocalPinKey(null)));
        setHasPin(guestHasPin);
        setPinRecoveryQuestion(readPinRecoveryConfig(null)?.question || null);
        setIsLocked(guestHasPin);
        if (prevUid !== null) {
          skipNextLocalSaveRef.current = true;
          skipNextSyncRef.current = true;
          setState(loadFinanceState(null));
        }
        return;
      }

      if (hydratedUidRef.current === user.uid) return;
      hydratedUidRef.current = user.uid;

      // Switch strictly to this user's isolated local cache & PIN slot
      activeStorageUidRef.current = user.uid;
      setActiveStorageUid(user.uid);
      const userLocalPin = Boolean(localStorage.getItem(getLocalPinKey(user.uid)));
      setHasPin(userLocalPin);
      setPinRecoveryQuestion(readPinRecoveryConfig(user.uid)?.question || null);
      setIsLocked(userLocalPin);

      const guestHasData = hasStoredFinanceState(null);
      const guestState = guestHasData ? loadFinanceState(null) : null;
      const guestCount = guestState ? countUserRecords(guestState) : 0;
      setGuestRecordCount(guestCount);

      const userHasOwnLocal = hasStoredFinanceState(user.uid);
      const userOwnLocalState = userHasOwnLocal
        ? loadFinanceState(user.uid)
        : createEmptyState(
            getCurrentMonthKey(),
            'AED',
            {
              email: user.email || '',
              fullName: user.displayName || 'MY FINANCE User',
            },
            true
          );

      // Immediately show only this user's own state (clean empty slate if brand new)
      skipNextLocalSaveRef.current = true;
      skipNextSyncRef.current = true;
      setState(userOwnLocalState);
      setAuthError(null);

      const dirtyLocal = isLocalDirty(user.uid);
      if (!navigator.onLine) return;

      try {
        const fsData = await loadFinanceStateFromFirestore(user.uid);
        if (activeStorageUidRef.current !== user.uid) return;

        let cloudState: Partial<FinanceState> | null = fsData.exists ? fsData.state : null;
        let hasCloudData = Boolean(fsData.exists && fsData.state);
        const fsRecordCount = cloudState
          ? countUserRecords(normalizeFinanceState(cloudState))
          : 0;
        let loadedFromLegacyApi = false;

        // If Firestore is missing OR empty (0 records), check Express/PostgreSQL backend to migrate seamlessly
        if (!hasCloudData || fsRecordCount === 0) {
          try {
            const res = await authFetch('/api/finance/state');
            if (res.ok) {
              const apiData = (await res.json()) as {
                hasCloudData: boolean;
                hasPin: boolean;
                state: Partial<FinanceState> | null;
              };
              if (activeStorageUidRef.current !== user.uid) return;
              if (apiData.hasPin) setHasPin(true);
              if (apiData.hasCloudData && apiData.state) {
                const apiCount = countUserRecords(normalizeFinanceState(apiData.state));
                if (!hasCloudData || apiCount > fsRecordCount) {
                  cloudState = apiData.state;
                  hasCloudData = true;
                  loadedFromLegacyApi = true;
                }
              }
            }
          } catch {
            // Static host (e.g. Vercel) without /api backend — ignore cleanly
          }
        }

        if (hasCloudData && cloudState) {
          const freshBase = createEmptyState(
            getCurrentMonthKey(),
            cloudState.dashboardCurrency || 'AED',
            {
              email: user.email || '',
              fullName: user.displayName || 'MY FINANCE User',
            },
            true
          );
          let nextState = normalizeFinanceState({
            ...freshBase,
            ...cloudState,
            selectedMonth: userOwnLocalState.selectedMonth || getCurrentMonthKey(),
          });

          // Preserve offline edits made while disconnected by merging into cloud
          if (dirtyLocal && userHasOwnLocal) {
            nextState = mergeFinanceStates(userOwnLocalState, nextState);
            skipNextLocalSaveRef.current = true;
            skipNextSyncRef.current = true;
            saveFinanceState(nextState, user.uid);
            setState(nextState);
            const ok = await syncToCloud(nextState, true);
            if (ok) showToast('Offline changes synced to Google.');
          } else {
            skipNextLocalSaveRef.current = true;
            skipNextSyncRef.current = true;
            saveFinanceState(nextState, user.uid);
            setState(nextState);
            markLocalDirty(user.uid, false);
            setLastSyncedAt(new Date().toISOString());
            const loadedCount = countUserRecords(nextState);
            if (loadedCount > 0) {
              showToast(`Loaded ${loadedCount} saved records from your Google account.`);
            }
            // Mirror legacy PostgreSQL data to Firestore if Firestore didn't have it yet
            if (!fsData.exists || loadedFromLegacyApi) {
              void syncToCloud(nextState, true);
            }
          }
        } else {
          // Brand new cloud account: auto-sync local guest records into this Google account
          const initialToSync =
            guestState && guestCount > 0
              ? mergeFinanceStates(userOwnLocalState, guestState)
              : userOwnLocalState;
          skipNextLocalSaveRef.current = true;
          skipNextSyncRef.current = true;
          saveFinanceState(initialToSync, user.uid);
          setState(initialToSync);
          const ok = await syncToCloud(initialToSync, true);
          if (ok && guestCount > 0) {
            clearFinanceState(null);
            setGuestRecordCount(0);
            showToast(`Synced ${guestCount} local records to your Google account.`);
          }
        }
      } catch {
        // Offline or transient error — this user's isolated local state stays active
      }
    });
    return () => unsub();
  }, [syncToCloud, showToast]);

  // Debounced auto-sync to Firestore when signed in & online
  useEffect(() => {
    if (!authUser || activeStorageUid !== authUser.uid) return;
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      void syncToCloud(state, true);
    }, 1200);
    return () => clearTimeout(timer);
  }, [state, authUser, activeStorageUid, syncToCloud]);

  // Auto-sync offline local changes & guest records the moment connectivity returns
  useEffect(() => {
    const onOnline = async () => {
      const user = auth.currentUser;
      if (!user || activeStorageUidRef.current !== user.uid) return;
      const dirty = isLocalDirty(user.uid);
      const guestHasData = hasStoredFinanceState(null);
      const guestState = guestHasData ? loadFinanceState(null) : null;
      const guestCount = guestState ? countUserRecords(guestState) : 0;

      if (!dirty && guestCount === 0) return;

      let localState = loadFinanceState(user.uid);
      if (guestState && guestCount > 0) {
        localState = mergeFinanceStates(localState, guestState);
        skipNextSyncRef.current = true;
        saveFinanceState(localState, user.uid);
        setState(localState);
      }

      const ok = await syncToCloud(localState, true);
      if (ok) {
        if (guestCount > 0) {
          clearFinanceState(null);
          setGuestRecordCount(0);
        }
        showToast('Back online — synced local changes to Google.');
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [syncToCloud, showToast]);

  // Deterministic live financial snapshot across all modules
  const snapshot = useMemo(() => computeFinancialSnapshot(state), [state]);

  // Auth & PIN Handlers
  const handleSignIn = async () => {
    setAuthError(null);
    try {
      const cred = await signInWithGoogle();
      if (cred) {
        showToast('Signed in with Google.');
      }
    } catch (err) {
      const msg = getAuthErrorMessage(err);
      setAuthError(msg);
      showToast(msg);
    }
  };

  const handleSyncLocalToCloud = async () => {
    if (!authUser || !hasStoredFinanceState(null)) return;
    const guestState = loadFinanceState(null);
    const guestCount = countUserRecords(guestState);
    if (guestCount === 0) {
      setGuestRecordCount(0);
      return;
    }
    const merged = mergeFinanceStates(state, guestState);
    const addedCount = Math.max(0, countUserRecords(merged) - countUserRecords(state));
    skipNextSyncRef.current = true;
    saveFinanceState(merged, authUser.uid);
    setState(merged);
    const ok = await syncToCloud(merged, false);
    if (ok) {
      clearFinanceState(null);
      setGuestRecordCount(0);
      showToast(
        addedCount > 0
          ? `Merged & synced ${addedCount} new local records to Google.`
          : 'All local records are already synced with Google.'
      );
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setLastSyncedAt(null);
    setAuthError(null);
    showToast('Signed out.');
  };

  const handleSetPin = async (
    pin: string | null,
    recovery?: { question: string; answer: string } | null
  ) => {
    const uid = activeStorageUidRef.current;
    const pinKey = getLocalPinKey(uid);
    const recoveryKey = getLocalPinRecoveryKey(uid);
    if (pin) {
      const localHash = await hashPinLocally(pin);
      localStorage.setItem(pinKey, localHash);
      setHasPin(true);
      if (recovery && recovery.question.trim() && recovery.answer.trim()) {
        const answerHash = await hashRecoveryAnswer(recovery.answer);
        localStorage.setItem(
          recoveryKey,
          JSON.stringify({ question: recovery.question.trim(), answerHash })
        );
        setPinRecoveryQuestion(recovery.question.trim());
      } else if (recovery === null) {
        localStorage.removeItem(recoveryKey);
        setPinRecoveryQuestion(null);
      }
    } else {
      localStorage.removeItem(pinKey);
      localStorage.removeItem(recoveryKey);
      setHasPin(false);
      setPinRecoveryQuestion(null);
    }
    if (auth.currentUser && navigator.onLine) {
      try {
        await authFetch('/api/security/pin', {
          method: 'POST',
          body: JSON.stringify({ pin }),
        });
      } catch {
        // Local hash still applies offline
      }
    }
    showToast(pin ? 'App PIN lock updated.' : 'PIN lock removed.');
  };

  const handleVerifyPin = async (pin: string): Promise<boolean> => {
    if (auth.currentUser && navigator.onLine) {
      try {
        const res = await authFetch('/api/security/pin/verify', {
          method: 'POST',
          body: JSON.stringify({ pin }),
        });
        if (res.ok) {
          const data = (await res.json()) as { valid: boolean };
          return data.valid;
        }
      } catch {
        // Fallback to local SHA-256 verification when offline
      }
    }
    const stored = localStorage.getItem(getLocalPinKey(activeStorageUidRef.current));
    if (!stored) return true;
    const candidate = await hashPinLocally(pin);
    return candidate === stored;
  };

  const handleRecoverPinWithGoogle = async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      await reauthenticateWithGoogle();
      await handleSetPin(null, null);
      showToast('PIN reset safely. All your financial data is untouched.');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getAuthErrorMessage(err) };
    }
  };

  const handleRecoverPinWithQuestion = async (answer: string): Promise<boolean> => {
    const config = readPinRecoveryConfig(activeStorageUidRef.current);
    if (!config) return false;
    const candidate = await hashRecoveryAnswer(answer);
    if (candidate !== config.answerHash) return false;
    await handleSetPin(null, null);
    showToast('PIN reset safely. All your financial data is untouched.');
    return true;
  };

  const handleDeleteCloudAccount = () => {
    setPendingConfirm({
      title: 'Delete All Cloud Account Data?',
      message:
        'This permanently deletes your profile and all synced financial records from the cloud database and clears this device. Download a backup first if needed.',
      confirmLabel: 'Delete Account Data',
      variant: 'danger',
      action: async () => {
        try {
          const uidToClear = auth.currentUser?.uid ?? activeStorageUidRef.current;
          if (auth.currentUser) {
            await deleteFinanceStateFromFirestore(auth.currentUser.uid).catch(() => {});
            await authFetch('/api/account', { method: 'DELETE' }).catch(() => {});
            await logOut();
          }
          clearFinanceState(uidToClear);
          markLocalDirty(uidToClear, false);
          localStorage.removeItem(getLocalPinKey(uidToClear));
          hydratedUidRef.current = null;
          activeStorageUidRef.current = null;
          setActiveStorageUid(null);
          setHasPin(false);
          setIsLocked(false);
          setLastSyncedAt(null);
          setState(createEmptyState());
          setPendingConfirm(null);
          showToast('Account data deleted.');
        } catch {
          setPendingConfirm(null);
          showToast('Unable to delete cloud data right now.');
        }
      },
    });
  };

  // Intro screen handlers
  const handleIntroComplete = ({
    fullName,
    dashboardCurrency,
    mode,
  }: {
    fullName: string;
    dashboardCurrency: CurrencyCode;
    mode: 'keep' | 'sample' | 'fresh';
  }) => {
    if (mode === 'fresh') {
      setState((prev) =>
        createEmptyState(
          prev.selectedMonth,
          dashboardCurrency,
          { ...prev.profile, fullName, defaultExpenseCurrency: dashboardCurrency },
          true
        )
      );
    } else if (mode === 'sample') {
      setState((prev) =>
        createInitialSeedState({
          hasSeenIntro: true,
          dashboardCurrency,
          profile: { ...prev.profile, fullName, defaultExpenseCurrency: dashboardCurrency },
        })
      );
    } else {
      setState((prev) => ({
        ...prev,
        hasSeenIntro: true,
        dashboardCurrency,
        profile: { ...prev.profile, fullName, defaultExpenseCurrency: dashboardCurrency },
      }));
    }
    setShowIntro(false);
    setIntroIsPreview(false);
    showToast(`Welcome to ${BRAND_NAME}, ${fullName}!`);
  };

  // CRUD Handlers
  const handleSaveProfile = (profile: UserProfile, dashboardCurrency: CurrencyCode) => {
    setState((prev) => ({
      ...prev,
      profile,
      dashboardCurrency,
      auditLogs: withAudit(prev, 'update', 'profile', 'profile', 'Updated profile & preferences'),
    }));
    showToast('Profile settings saved.');
  };

  const handleSaveAccount = (accData: Omit<BankAccount, 'id' | 'createdAt'>, editingId?: string) => {
    const id = editingId || makeId('acc');
    setState((prev) => ({
      ...prev,
      accounts: editingId
        ? prev.accounts.map((a) => (a.id === editingId ? { ...a, ...accData } : a))
        : [{ ...accData, id, createdAt: new Date().toISOString() }, ...prev.accounts],
      auditLogs: withAudit(
        prev,
        editingId ? 'update' : 'create',
        'account',
        id,
        `${editingId ? 'Updated' : 'Added'} account ${accData.bankName} · ${accData.nickname}`
      ),
    }));
    showToast(editingId ? 'Account updated.' : 'Bank account added.');
  };

  const handleDeleteAccount = (acc: BankAccountComputed) => {
    setPendingConfirm({
      title: `Delete "${acc.bankName} · ${acc.nickname}"?`,
      message: 'This removes the account from your list. Existing transactions remain in history.',
      confirmLabel: 'Delete Account',
      variant: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          accounts: prev.accounts.filter((a) => a.id !== acc.id),
          auditLogs: withAudit(prev, 'delete', 'account', acc.id, `Deleted account ${acc.nickname}`),
        }));
        setPendingConfirm(null);
        showToast('Bank account removed.');
      },
    });
  };

  const handleSaveCard = (cardData: Omit<CreditCard, 'id' | 'createdAt'>, editingId?: string) => {
    const id = editingId || makeId('cc');
    setState((prev) => ({
      ...prev,
      creditCards: editingId
        ? prev.creditCards.map((c) => (c.id === editingId ? { ...c, ...cardData } : c))
        : [{ ...cardData, id, createdAt: new Date().toISOString() }, ...prev.creditCards],
      auditLogs: withAudit(
        prev,
        editingId ? 'update' : 'create',
        'credit_card',
        id,
        `${editingId ? 'Updated' : 'Added'} card ${cardData.bankName} ${cardData.cardName}`
      ),
    }));
    showToast(editingId ? 'Credit card updated.' : 'Credit card added.');
  };

  const handleDeleteCard = (card: CreditCardComputed) => {
    setPendingConfirm({
      title: `Delete "${card.bankName} ${card.cardName}"?`,
      message: 'This removes the card and all its recorded card purchases and bill payments.',
      confirmLabel: 'Delete Card',
      variant: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          creditCards: prev.creditCards.filter((c) => c.id !== card.id),
          creditCardTransactions: prev.creditCardTransactions.filter((t) => t.cardId !== card.id),
          auditLogs: withAudit(prev, 'delete', 'credit_card', card.id, `Deleted card ${card.cardName}`),
        }));
        setPendingConfirm(null);
        showToast('Credit card deleted.');
      },
    });
  };

  const handleSaveCardTx = (txData: Omit<CreditCardTransaction, 'id' | 'createdAt'>) => {
    const id = makeId('cctx');
    setState((prev) => ({
      ...prev,
      creditCardTransactions: [
        { ...txData, id, createdAt: new Date().toISOString() },
        ...prev.creditCardTransactions,
      ],
      auditLogs: withAudit(
        prev,
        'create',
        txData.txType === 'bill_payment' ? 'credit_card_payment' : 'credit_card_purchase',
        id,
        `${txData.txType === 'bill_payment' ? 'Paid card bill' : 'Card purchase'}: ${txData.title} (${txData.currency} ${txData.amount})`
      ),
    }));
    showToast(
      txData.txType === 'bill_payment'
        ? 'Card bill payment recorded (not double-counted as expense).'
        : 'Card purchase recorded.'
    );
  };

  const handleDeleteCardTx = (tx: CreditCardTransaction) => {
    setPendingConfirm({
      title: `Delete "${tx.title}"?`,
      message: 'Your credit card balance and bank balance will recalculate immediately.',
      confirmLabel: 'Delete',
      variant: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          creditCardTransactions: prev.creditCardTransactions.filter((t) => t.id !== tx.id),
          auditLogs: withAudit(prev, 'delete', 'credit_card_tx', tx.id, `Deleted ${tx.title}`),
        }));
        setPendingConfirm(null);
        showToast('Card transaction deleted.');
      },
    });
  };

  const handleSaveLoan = (loanData: Omit<Loan, 'id' | 'createdAt'>, editingId?: string) => {
    const id = editingId || makeId('loan');
    setState((prev) => ({
      ...prev,
      loans: editingId
        ? prev.loans.map((l) => (l.id === editingId ? { ...l, ...loanData } : l))
        : [{ ...loanData, id, createdAt: new Date().toISOString() }, ...prev.loans],
      auditLogs: withAudit(
        prev,
        editingId ? 'update' : 'create',
        'loan',
        id,
        `${editingId ? 'Updated' : 'Added'} loan ${loanData.name}`
      ),
    }));
    setLoanFormOpen(false);
    setEditingLoan(null);
    showToast(editingId ? 'Loan updated.' : 'Loan added.');
  };

  const handleRequestDeleteLoan = (loan: LoanComputed) => {
    setPendingConfirm({
      title: `Delete "${loan.name}"?`,
      message: 'This permanently deletes the loan and all its recorded EMI payments.',
      confirmLabel: 'Delete Loan',
      variant: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          loans: prev.loans.filter((l) => l.id !== loan.id),
          emiPayments: prev.emiPayments.filter((p) => p.loanId !== loan.id),
          auditLogs: withAudit(prev, 'delete', 'loan', loan.id, `Deleted loan ${loan.name}`),
        }));
        setPendingConfirm(null);
        showToast(`Deleted loan "${loan.name}".`);
      },
    });
  };

  const handleSaveEmiPayment = (
    paymentData: Omit<EmiPayment, 'id' | 'createdAt'>,
    editingId?: string
  ) => {
    const id = editingId || makeId('emi');
    let blockedDuplicate = false;
    setState((prev) => {
      if (!editingId && (paymentData.paymentType || 'emi') === 'emi') {
        const exists = isLoanEmiPaidForMonth(
          paymentData.loanId,
          paymentData.billingMonth,
          prev.emiPayments
        );
        if (exists) {
          blockedDuplicate = true;
          return prev;
        }
      }
      return {
        ...prev,
        emiPayments: editingId
          ? prev.emiPayments.map((p) => (p.id === editingId ? { ...p, ...paymentData } : p))
          : [{ ...paymentData, id, createdAt: new Date().toISOString() }, ...prev.emiPayments],
        auditLogs: withAudit(
          prev,
          editingId ? 'update' : 'create',
          'loan_payment',
          id,
          `Recorded EMI #${paymentData.installmentNumber} (${paymentData.currency} ${paymentData.totalAmount})`
        ),
      };
    });
    if (blockedDuplicate) {
      showToast(`EMI for ${formatMonthLabel(paymentData.billingMonth)} is already marked Paid.`);
      return;
    }
    setPayEmiLoan(null);
    setEditingEmiPayment(null);
    showToast(
      editingId
        ? `Updated EMI #${paymentData.installmentNumber}.`
        : `Recorded EMI #${paymentData.installmentNumber} and updated balances.`
    );
  };

  const handleMarkEmiAsPaid = (loan: LoanComputed, targetBillingMonth?: string) => {
    const billingMonth = targetBillingMonth || state.selectedMonth;
    const alreadyPaid = isLoanEmiPaidForMonth(loan.id, billingMonth, state.emiPayments);
    if (alreadyPaid) {
      showToast(`${loan.name} EMI for ${formatMonthLabel(billingMonth)} is already Paid.`);
      return;
    }
    if (loan.status === 'Closed' || loan.outstandingBalance <= 0.01) {
      showToast(`${loan.name} is already paid off.`);
      return;
    }

    const id = makeId('emi');
    const today = getTodayDateString();
    let blockedDuplicate = false;
    let recordedTotal = 0;
    let recordedPrincipal = 0;

    setState((prev) => {
      if (isLoanEmiPaidForMonth(loan.id, billingMonth, prev.emiPayments)) {
        blockedDuplicate = true;
        return prev;
      }
      const rawLoan = prev.loans.find((l) => l.id === loan.id);
      if (!rawLoan) return prev;

      const schedRow = getScheduledEmiForMonth(rawLoan, prev.emiPayments, billingMonth);
      const split =
        schedRow && schedRow.status === 'Upcoming'
          ? {
              totalAmount: schedRow.emi,
              principalComponent: schedRow.principal,
              interestComponent: schedRow.interest,
            }
          : calculateNextEmiSplit(loan.outstandingBalance, rawLoan.interestRate, rawLoan.monthlyEmi);

      const principalComponent = round2(
        Math.max(0, Math.min(loan.outstandingBalance, split.principalComponent))
      );
      const interestComponent = round2(Math.max(0, split.interestComponent));
      const totalAmount = round2(principalComponent + interestComponent);
      recordedTotal = totalAmount;
      recordedPrincipal = principalComponent;

      const defaultAccId =
        prev.accounts.find((a) => a.currency === rawLoan.currency)?.id || prev.accounts[0]?.id;

      const newPayment: EmiPayment = {
        id,
        loanId: rawLoan.id,
        accountId: defaultAccId || undefined,
        billingMonth,
        paymentDate: today,
        installmentNumber: schedRow?.installment ?? loan.nextInstallmentNumber,
        paymentType: 'emi',
        totalAmount,
        principalComponent,
        interestComponent,
        currency: rawLoan.currency,
        exchangeRateToBase: getCurrentRateToAed(rawLoan.currency, prev.currencies),
        isManualSplit: false,
        notes: `Marked as Paid for ${formatMonthLabel(billingMonth)}`,
        createdAt: new Date().toISOString(),
      };

      return {
        ...prev,
        emiPayments: [newPayment, ...prev.emiPayments],
        auditLogs: withAudit(
          prev,
          'create',
          'loan_payment',
          id,
          `Marked ${rawLoan.name} EMI (${billingMonth}) as Paid: ${rawLoan.currency} ${totalAmount} (Principal ${principalComponent})`
        ),
      };
    });

    if (blockedDuplicate) {
      showToast(`${loan.name} EMI for ${formatMonthLabel(billingMonth)} is already Paid.`);
      return;
    }
    showToast(
      `Marked Paid (${loan.currency} ${recordedTotal.toLocaleString()}). Loan balance reduced by ${loan.currency} ${recordedPrincipal.toLocaleString()}.`
    );
  };

  const handleRequestDeleteEmiPayment = (payment: EmiPayment) => {
    setPendingConfirm({
      title: `Delete EMI #${payment.installmentNumber}?`,
      message: 'Principal will be restored to the loan balance and account balance will recalculate.',
      confirmLabel: 'Delete Payment',
      variant: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          emiPayments: prev.emiPayments.filter((p) => p.id !== payment.id),
          auditLogs: withAudit(
            prev,
            'delete',
            'loan_payment',
            payment.id,
            `Deleted EMI #${payment.installmentNumber}`
          ),
        }));
        setPendingConfirm(null);
        showToast('EMI payment deleted.');
      },
    });
  };

  const handleSaveIncome = (entryData: Omit<IncomeEntry, 'id' | 'createdAt'>, editingId?: string) => {
    const id = editingId || makeId('inc');
    setState((prev) => ({
      ...prev,
      incomes: editingId
        ? prev.incomes.map((i) => (i.id === editingId ? { ...i, ...entryData } : i))
        : [{ ...entryData, id, createdAt: new Date().toISOString() }, ...prev.incomes],
      auditLogs: withAudit(
        prev,
        editingId ? 'update' : 'create',
        'income',
        id,
        `${editingId ? 'Updated' : 'Recorded'} income ${entryData.title} (${entryData.currency} ${entryData.totalAmount})`
      ),
    }));
    showToast(editingId ? 'Income updated.' : 'Income recorded.');
  };

  const handleRequestDeleteIncome = (entry: IncomeEntry) => {
    setPendingConfirm({
      title: `Delete "${entry.title}"?`,
      message: 'This income entry will be removed and all balances will recalculate.',
      confirmLabel: 'Delete Income',
      variant: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          incomes: prev.incomes.filter((i) => i.id !== entry.id),
          upcomingSalaries: (prev.upcomingSalaries || []).map((us) =>
            us.receivedIncomeId === entry.id
              ? { ...us, status: 'pending' as const, receivedIncomeId: undefined }
              : us
          ),
          auditLogs: withAudit(prev, 'delete', 'income', entry.id, `Deleted income ${entry.title}`),
        }));
        setPendingConfirm(null);
        showToast('Income deleted.');
      },
    });
  };

  const handleSaveUpcomingSalary = (
    entryData: Omit<UpcomingSalary, 'id' | 'createdAt'>,
    editingId?: string
  ) => {
    const id = editingId || makeId('upsal');
    setState((prev) => {
      const existing = editingId ? (prev.upcomingSalaries || []).find((us) => us.id === editingId) : undefined;
      const syncedIncomes =
        existing?.status === 'received' && existing.receivedIncomeId
          ? prev.incomes.map((inc) =>
              inc.id === existing.receivedIncomeId
                ? {
                    ...inc,
                    monthKey: entryData.monthKey,
                    receivedDate: entryData.expectedDate,
                    title: entryData.title,
                    currency: entryData.currency,
                    exchangeRateToBase: getCurrentRateToAed(entryData.currency, prev.currencies),
                    basicSalary: entryData.amount,
                    allowances: 0,
                    totalAmount: entryData.amount,
                    accountId: entryData.accountId,
                    notes: entryData.notes || inc.notes,
                  }
                : inc
            )
          : prev.incomes;
      return {
        ...prev,
        incomes: syncedIncomes,
        upcomingSalaries: editingId
          ? (prev.upcomingSalaries || []).map((us) => (us.id === editingId ? { ...us, ...entryData } : us))
          : [{ ...entryData, id, createdAt: new Date().toISOString() }, ...(prev.upcomingSalaries || [])],
        auditLogs: withAudit(
          prev,
          editingId ? 'update' : 'create',
          'upcoming_salary',
          id,
          `${editingId ? 'Updated' : 'Scheduled'} expected salary ${entryData.title} (${entryData.currency} ${entryData.amount})`
        ),
      };
    });
    showToast(editingId ? 'Expected salary updated.' : 'Expected salary scheduled (Pending).');
  };

  const handleDeleteUpcomingSalary = (entry: UpcomingSalary) => {
    setPendingConfirm({
      title: `Delete expected salary "${entry.title}"?`,
      message:
        entry.status === 'received'
          ? 'This removes the scheduled entry. Its recorded income transaction stays in Income history.'
          : 'This removes the pending expected salary schedule.',
      confirmLabel: 'Delete',
      variant: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          upcomingSalaries: (prev.upcomingSalaries || []).filter((us) => us.id !== entry.id),
          auditLogs: withAudit(
            prev,
            'delete',
            'upcoming_salary',
            entry.id,
            `Deleted expected salary ${entry.title}`
          ),
        }));
        setPendingConfirm(null);
        showToast('Expected salary removed.');
      },
    });
  };

  const commitMarkSalaryReceived = (entry: UpcomingSalary) => {
    const incomeId = makeId('inc');
    const now = new Date().toISOString();
    const today = getTodayDateString();
    setState((prev) => ({
      ...prev,
      incomes: [
        {
          id: incomeId,
          type: 'salary',
          category: 'Monthly Salary',
          monthKey: entry.monthKey,
          receivedDate: entry.expectedDate <= today ? entry.expectedDate : today,
          title: entry.title,
          currency: entry.currency,
          exchangeRateToBase: getCurrentRateToAed(entry.currency, prev.currencies),
          basicSalary: entry.amount,
          allowances: 0,
          totalAmount: entry.amount,
          accountId: entry.accountId,
          isRecurring: true,
          notes: entry.notes || 'Received from scheduled expected salary',
          createdAt: now,
        },
        ...prev.incomes,
      ],
      upcomingSalaries: (prev.upcomingSalaries || []).map((us) =>
        us.id === entry.id ? { ...us, status: 'received' as const, receivedIncomeId: incomeId } : us
      ),
      auditLogs: withAudit(
        prev,
        'update',
        'upcoming_salary',
        entry.id,
        `Marked salary received: ${entry.title} (${entry.currency} ${entry.amount})`
      ),
    }));
    showToast('Salary marked Received and added to your cash balance.');
  };

  const handleMarkSalaryReceived = (entry: UpcomingSalary) => {
    if (entry.status === 'received') return;
    const duplicate = state.incomes.find(
      (i) => i.type === 'salary' && i.monthKey === entry.monthKey
    );
    if (duplicate) {
      setPendingConfirm({
        title: `Salary already recorded for ${formatMonthLabel(entry.monthKey)}`,
        message: `"${duplicate.title}" (${duplicate.currency} ${duplicate.totalAmount}) is already assigned to this budget month. Are you sure you want to record this salary too?`,
        confirmLabel: 'Mark Received Anyway',
        variant: 'primary',
        action: () => {
          setPendingConfirm(null);
          commitMarkSalaryReceived(entry);
        },
      });
      return;
    }
    commitMarkSalaryReceived(entry);
  };

  const handleRevertSalaryPending = (entry: UpcomingSalary) => {
    setPendingConfirm({
      title: `Revert "${entry.title}" to Pending?`,
      message:
        'This removes the linked salary income record and deducts it back from your cash balance.',
      confirmLabel: 'Revert to Pending',
      variant: 'primary',
      action: () => {
        setState((prev) => ({
          ...prev,
          incomes: entry.receivedIncomeId
            ? prev.incomes.filter((i) => i.id !== entry.receivedIncomeId)
            : prev.incomes,
          upcomingSalaries: (prev.upcomingSalaries || []).map((us) =>
            us.id === entry.id ? { ...us, status: 'pending' as const, receivedIncomeId: undefined } : us
          ),
          auditLogs: withAudit(
            prev,
            'update',
            'upcoming_salary',
            entry.id,
            `Reverted salary to pending: ${entry.title}`
          ),
        }));
        setPendingConfirm(null);
        showToast('Salary reverted to Pending.');
      },
    });
  };

  const handleSaveExpense = (entryData: Omit<ExpenseEntry, 'id' | 'createdAt'>, editingId?: string) => {
    const id = editingId || makeId('exp');
    setState((prev) => ({
      ...prev,
      expenses: editingId
        ? prev.expenses.map((e) => (e.id === editingId ? { ...e, ...entryData } : e))
        : [{ ...entryData, id, createdAt: new Date().toISOString() }, ...prev.expenses],
      auditLogs: withAudit(
        prev,
        editingId ? 'update' : 'create',
        'expense',
        id,
        `${editingId ? 'Updated' : 'Added'} expense ${entryData.description} (${entryData.currency} ${entryData.amount})`
      ),
    }));
    showToast(editingId ? 'Expense updated.' : 'Expense added.');
  };

  const handleAddPendingRecurring = (template: ExpenseEntry) => {
    const key = `${template.category.toLowerCase()}::${template.description.toLowerCase().trim()}`;
    setState((prev) => {
      const exists = prev.expenses.some(
        (e) =>
          e.monthKey === template.monthKey &&
          `${e.category.toLowerCase()}::${e.description.toLowerCase().trim()}` === key
      );
      if (exists) return prev;
      const newId = makeId('exp');
      const newEntry: ExpenseEntry = {
        ...template,
        id: newId,
        isRecurring: true,
        exchangeRateToBase: getCurrentRateToAed(template.currency, prev.currencies),
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        expenses: [newEntry, ...prev.expenses],
        auditLogs: withAudit(
          prev,
          'create',
          'expense',
          newId,
          `Recorded recurring expense ${template.description} (${template.currency} ${template.amount}) for ${template.monthKey}`
        ),
      };
    });
    showToast(`Added "${template.description}" to ${template.monthKey}.`);
  };

  const handleAddAllPendingRecurring = (templates: ExpenseEntry[]) => {
    if (templates.length === 0) return;
    setState((prev) => {
      const existingKeys = new Set(
        prev.expenses
          .filter((e) => e.monthKey === prev.selectedMonth)
          .map((e) => `${e.category.toLowerCase()}::${e.description.toLowerCase().trim()}`)
      );
      const additions: ExpenseEntry[] = [];
      for (const template of templates) {
        const key = `${template.category.toLowerCase()}::${template.description.toLowerCase().trim()}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        additions.push({
          ...template,
          id: makeId('exp'),
          isRecurring: true,
          exchangeRateToBase: getCurrentRateToAed(template.currency, prev.currencies),
          createdAt: new Date().toISOString(),
        });
      }
      if (additions.length === 0) return prev;
      return {
        ...prev,
        expenses: [...additions, ...prev.expenses],
        auditLogs: withAudit(
          prev,
          'create',
          'expense',
          additions[0].id,
          `Recorded ${additions.length} recurring expenses for ${prev.selectedMonth}`
        ),
      };
    });
    showToast(`Added ${templates.length} recurring expenses.`);
  };

  const handleStopRecurringExpense = (template: ExpenseEntry) => {
    const key = `${template.category.toLowerCase()}::${template.description.toLowerCase().trim()}`;
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) =>
        e.monthKey < template.monthKey &&
        `${e.category.toLowerCase()}::${e.description.toLowerCase().trim()}` === key
          ? { ...e, isRecurring: false }
          : e
      ),
      auditLogs: withAudit(
        prev,
        'update',
        'expense',
        template.id,
        `Stopped recurring expense ${template.description}`
      ),
    }));
    showToast(`Stopped repeating "${template.description}" for future months.`);
  };

  const handleRequestDeleteExpense = (entry: ExpenseEntry) => {
    setPendingConfirm({
      title: `Delete "${entry.description}"?`,
      message: 'This expense will be removed and your balances will recalculate.',
      confirmLabel: 'Delete Expense',
      variant: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          expenses: prev.expenses.filter((e) => e.id !== entry.id),
          auditLogs: withAudit(prev, 'delete', 'expense', entry.id, `Deleted expense ${entry.description}`),
        }));
        setPendingConfirm(null);
        showToast('Expense deleted.');
      },
    });
  };

  const handleSaveBudget = (b: Omit<BudgetLimit, 'id'>) => {
    setState((prev) => {
      const existing = prev.budgets.find(
        (x) => x.category === b.category && x.monthKey === b.monthKey
      );
      if (existing) {
        return {
          ...prev,
          budgets: prev.budgets.map((x) => (x.id === existing.id ? { ...x, ...b } : x)),
        };
      }
      return { ...prev, budgets: [{ ...b, id: makeId('bud') }, ...prev.budgets] };
    });
    showToast(`Budget saved for ${b.category}.`);
  };

  const handleSaveSavingsGoal = (g: Omit<SavingsGoal, 'id' | 'createdAt'>, editingId?: string) => {
    const id = editingId || makeId('sav');
    setState((prev) => ({
      ...prev,
      savingsGoals: editingId
        ? prev.savingsGoals.map((x) => (x.id === editingId ? { ...x, ...g } : x))
        : [{ ...g, id, createdAt: new Date().toISOString() }, ...prev.savingsGoals],
      auditLogs: withAudit(prev, editingId ? 'update' : 'create', 'savings_goal', id, `Saved fund ${g.name}`),
    }));
    showToast(editingId ? 'Savings fund updated.' : 'Savings fund created.');
  };

  const handleDeleteSavingsGoal = (g: SavingsGoalComputed) => {
    setPendingConfirm({
      title: `Delete "${g.name}"?`,
      message: 'This removes the savings fund and its recorded deposits/withdrawals.',
      confirmLabel: 'Delete Fund',
      variant: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          savingsGoals: prev.savingsGoals.filter((x) => x.id !== g.id),
          savingsContributions: prev.savingsContributions.filter((c) => c.goalId !== g.id),
          auditLogs: withAudit(prev, 'delete', 'savings_goal', g.id, `Deleted savings fund ${g.name}`),
        }));
        setPendingConfirm(null);
        showToast('Savings fund deleted.');
      },
    });
  };

  const handleSaveSavingsContribution = (c: Omit<SavingsContribution, 'id' | 'createdAt'>) => {
    const id = makeId('sc');
    setState((prev) => ({
      ...prev,
      savingsContributions: [{ ...c, id, createdAt: new Date().toISOString() }, ...prev.savingsContributions],
      auditLogs: withAudit(
        prev,
        'create',
        c.txType === 'contribution' ? 'savings_contribution' : 'savings_withdrawal',
        id,
        `${c.txType === 'contribution' ? 'Saved' : 'Withdrew'} ${c.currency} ${c.amount}`
      ),
    }));
    showToast(c.txType === 'contribution' ? 'Added to savings.' : 'Withdrawal recorded.');
  };

  const handleSaveInvestment = (
    inv: Omit<InvestmentItem, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => {
    const id = editingId || makeId('inv');
    const now = new Date().toISOString();
    setState((prev) => {
      const nextInvs = editingId
        ? prev.investments.map((i) => (i.id === editingId ? { ...i, ...inv, updatedAt: now } : i))
        : [{ ...inv, id, createdAt: now, updatedAt: now }, ...prev.investments];
      const nextItx = editingId
        ? prev.investmentTransactions
        : [
            {
              id: makeId('itx'),
              investmentId: id,
              txType: 'buy' as const,
              amount: inv.purchaseAmount,
              units: inv.units,
              currency: inv.currency,
              exchangeRateToBase: getCurrentRateToAed(inv.currency, prev.currencies),
              date: inv.purchaseDate,
              createdAt: now,
            },
            ...prev.investmentTransactions,
          ];
      return {
        ...prev,
        investments: nextInvs,
        investmentTransactions: nextItx,
        auditLogs: withAudit(
          prev,
          editingId ? 'update' : 'create',
          'investment',
          id,
          `${editingId ? 'Updated' : 'Added'} investment ${inv.name}`
        ),
      };
    });
    showToast(editingId ? 'Investment updated.' : 'Investment added.');
  };

  const handleUpdateInvestmentValuation = (investmentId: string, newVal: number) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      investments: prev.investments.map((i) =>
        i.id === investmentId ? { ...i, currentValuation: newVal, updatedAt: now } : i
      ),
      auditLogs: withAudit(prev, 'update', 'investment', investmentId, `Updated valuation to ${newVal}`),
    }));
    showToast('Investment valuation updated.');
  };

  const handleDeleteInvestment = (inv: InvestmentItem) => {
    setPendingConfirm({
      title: `Delete "${inv.name}"?`,
      message: 'This removes the holding and recalculates your portfolio and net worth.',
      confirmLabel: 'Delete Investment',
      variant: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          investments: prev.investments.filter((i) => i.id !== inv.id),
          investmentTransactions: prev.investmentTransactions.filter((t) => t.investmentId !== inv.id),
          auditLogs: withAudit(prev, 'delete', 'investment', inv.id, `Deleted investment ${inv.name}`),
        }));
        setPendingConfirm(null);
        showToast('Investment removed.');
      },
    });
  };

  const handleSaveTransfer = (tr: Omit<MoneyTransfer, 'id' | 'createdAt'>) => {
    const id = makeId('tr');
    setState((prev) => ({
      ...prev,
      transfers: [{ ...tr, id, createdAt: new Date().toISOString() }, ...prev.transfers],
      auditLogs: withAudit(
        prev,
        'create',
        'transfer',
        id,
        `Transfer ${tr.transferLabel}: ${tr.fromCurrency} ${tr.fromAmount} → ${tr.toCurrency} ${tr.toAmount}`
      ),
    }));
    showToast('Transfer recorded.');
  };

  const handleDeleteTransfer = (tr: MoneyTransfer) => {
    setPendingConfirm({
      title: 'Delete this transfer?',
      message: 'Source and destination account balances will recalculate automatically.',
      confirmLabel: 'Delete Transfer',
      variant: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          transfers: prev.transfers.filter((t) => t.id !== tr.id),
          auditLogs: withAudit(prev, 'delete', 'transfer', tr.id, `Deleted transfer ${tr.transferLabel}`),
        }));
        setPendingConfirm(null);
        showToast('Transfer deleted.');
      },
    });
  };

  const handleSaveFinancialGoal = (g: Omit<FinancialGoal, 'id' | 'createdAt'>, editingId?: string) => {
    const id = editingId || makeId('fg');
    setState((prev) => ({
      ...prev,
      financialGoals: editingId
        ? prev.financialGoals.map((x) => (x.id === editingId ? { ...x, ...g } : x))
        : [{ ...g, id, createdAt: new Date().toISOString() }, ...prev.financialGoals],
    }));
    showToast(editingId ? 'Goal updated.' : 'Financial goal created.');
  };

  const handleDeleteFinancialGoal = (g: FinancialGoal) => {
    setPendingConfirm({
      title: `Delete "${g.name}"?`,
      message: 'This removes the personal financial goal.',
      confirmLabel: 'Delete Goal',
      variant: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          financialGoals: prev.financialGoals.filter((x) => x.id !== g.id),
        }));
        setPendingConfirm(null);
        showToast('Goal deleted.');
      },
    });
  };

  const handleDeleteUnified = (tx: UnifiedTransaction) => {
    if (tx.txType === 'income') {
      const found = state.incomes.find((i) => i.id === tx.sourceId);
      if (found) handleRequestDeleteIncome(found);
    } else if (tx.txType === 'expense') {
      const found = state.expenses.find((e) => e.id === tx.sourceId);
      if (found) handleRequestDeleteExpense(found);
    } else if (tx.txType === 'loan_payment') {
      const found = state.emiPayments.find((p) => p.id === tx.sourceId);
      if (found) handleRequestDeleteEmiPayment(found);
    } else if (tx.txType === 'credit_card_purchase' || tx.txType === 'credit_card_payment') {
      const found = state.creditCardTransactions.find((c) => c.id === tx.sourceId);
      if (found) handleDeleteCardTx(found);
    } else if (tx.txType === 'savings_contribution' || tx.txType === 'savings_withdrawal') {
      const found = state.savingsContributions.find((c) => c.id === tx.sourceId);
      if (found) {
        setPendingConfirm({
          title: `Delete "${tx.title}"?`,
          message: 'Your savings balance and account balance will recalculate.',
          confirmLabel: 'Delete',
          variant: 'danger',
          action: () => {
            setState((prev) => ({
              ...prev,
              savingsContributions: prev.savingsContributions.filter((c) => c.id !== found.id),
            }));
            setPendingConfirm(null);
            showToast('Savings transaction deleted.');
          },
        });
      }
    } else if (tx.txType === 'transfer') {
      const found = state.transfers.find((t) => t.id === tx.sourceId);
      if (found) handleDeleteTransfer(found);
    } else if (tx.txType === 'investment_purchase' || tx.txType === 'investment_sale') {
      setPendingConfirm({
        title: `Delete "${tx.title}"?`,
        message: 'Removes this investment transaction record.',
        confirmLabel: 'Delete',
        variant: 'danger',
        action: () => {
          setState((prev) => ({
            ...prev,
            investmentTransactions: prev.investmentTransactions.filter((t) => t.id !== tx.sourceId),
          }));
          setPendingConfirm(null);
          showToast('Investment transaction deleted.');
        },
      });
    }
  };

  const handleRestoreBackup = (jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<FinanceState>;
      if (!parsed || typeof parsed !== 'object') {
        showToast('Invalid backup file format.');
        return;
      }
      setPendingConfirm({
        title: 'Restore Backup Data?',
        message: 'This replaces your current records with the data in this backup file.',
        confirmLabel: 'Restore Backup',
        variant: 'primary',
        action: () => {
          setState(normalizeFinanceState({ ...parsed, hasSeenIntro: true }));
          setPendingConfirm(null);
          showToast('Backup restored successfully.');
        },
      });
    } catch {
      showToast('Unable to read backup file.');
    }
  };

  const handleRequestClearData = () => {
    setPendingConfirm({
      title: 'Clear All Financial Data?',
      message:
        'This deletes all loans, accounts, cards, incomes, expenses, savings, and investments so you can start completely fresh.',
      confirmLabel: 'Clear Everything',
      variant: 'danger',
      action: () => {
        setState((prev) =>
          createEmptyState(prev.selectedMonth, prev.dashboardCurrency, prev.profile, true)
        );
        setPendingConfirm(null);
        showToast('All data cleared.');
      },
    });
  };

  const handleRequestResetSample = () => {
    setPendingConfirm({
      title: 'Load Sample Demo Data?',
      message:
        'Replaces current records with realistic sample UAE & India accounts, loans, cards, savings, and investments so you can test every feature.',
      confirmLabel: 'Load Sample Data',
      variant: 'primary',
      action: () => {
        setState((prev) =>
          createInitialSeedState({
            hasSeenIntro: true,
            profile: prev.profile,
            dashboardCurrency: prev.dashboardCurrency,
          })
        );
        setPendingConfirm(null);
        showToast('Sample data loaded.');
      },
    });
  };

  if (isLocked && hasPin) {
    return (
      <>
        <PinLockOverlay
          authUserEmail={authUser?.email || null}
          recoveryQuestion={pinRecoveryQuestion}
          onVerify={handleVerifyPin}
          onRecoverWithGoogle={authUser ? handleRecoverPinWithGoogle : undefined}
          onRecoverWithQuestion={pinRecoveryQuestion ? handleRecoverPinWithQuestion : undefined}
          onUnlocked={() => setIsLocked(false)}
        />
        {showSplash && <SplashScreen onFinish={handleSplashFinish} />}
      </>
    );
  }

  if (showIntro) {
    return (
      <>
        <IntroScreen
          currencies={state.currencies}
          initialProfile={state.profile}
          initialCurrency={state.dashboardCurrency}
          isPreview={introIsPreview}
          onComplete={handleIntroComplete}
          onSkip={() => {
            setState((prev) => ({ ...prev, hasSeenIntro: true }));
            setShowIntro(false);
            setIntroIsPreview(false);
          }}
        />
        {showSplash && <SplashScreen onFinish={handleSplashFinish} />}
      </>
    );
  }

  const sidebarItems: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Home Dashboard', icon: LayoutDashboard },
    { id: 'transactions', label: 'Transactions', icon: ListOrdered },
    { id: 'income', label: 'Salary & Income', icon: Banknote },
    { id: 'expenses', label: 'Expenses & Budgets', icon: Receipt },
    { id: 'loans', label: 'Loans & EMIs', icon: Landmark },
    { id: 'emi-payments', label: 'EMI Schedule', icon: CalendarCheck },
    { id: 'cards', label: 'Credit Cards', icon: CreditCardIcon },
    { id: 'accounts', label: 'Bank Accounts', icon: Building2 },
    { id: 'savings', label: 'Savings & Funds', icon: PiggyBank },
    { id: 'investments', label: 'Investments', icon: TrendingUp },
    { id: 'transfers', label: 'Money Transfers', icon: ArrowLeftRight },
    { id: 'goals', label: 'Financial Goals', icon: Target },
    { id: 'currencies', label: 'Currencies', icon: Wallet },
    { id: 'reports', label: 'Reports & Export', icon: BarChart3 },
    { id: 'profile', label: 'Profile & Settings', icon: Settings },
  ];

  // Exact 5 Bottom Navigation Items from Section 4
  const mobileTabs: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
    { id: 'transactions', label: 'Transactions', icon: ListOrdered },
    { id: 'loans', label: 'Loans', icon: Landmark },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const unreadAlertsCount = snapshot.alerts.length;

  return (
    <div className="min-h-screen bg-slate-50 text-[#0B1F3A] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100">
          <button
            type="button"
            onClick={() => setActiveNav('dashboard')}
            className="flex items-center gap-2.5 text-left"
          >
            <BrandLogoMark size={36} className="shrink-0" />
            <span className="font-display text-base font-extrabold tracking-tight text-[#0B1F3A] whitespace-nowrap">
              Finance <span className="text-emerald-600">Buddy</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label="Open notifications"
            className="relative w-9 h-9 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-600"
          >
            <Bell className="w-4 h-4" />
            {unreadAlertsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
              </span>
            )}
          </button>
        </div>

        <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto" aria-label="Main navigation">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`w-full min-h-[40px] px-3 py-2 rounded-2xl flex items-center gap-3 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-[#0B1F3A]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-700' : 'text-slate-500'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setActiveNav('profile')}
            className={`w-full p-2.5 rounded-2xl flex items-center gap-3 text-left transition-colors ${
              activeNav === 'profile' ? 'bg-emerald-50' : 'hover:bg-slate-50'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center font-display text-xs font-bold shrink-0 ${getAvatarBgClass(
                state.profile.avatarColor
              )}`}
            >
              {getInitials(state.profile.fullName)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#0B1F3A] truncate">{state.profile.fullName}</p>
              <p className="text-[11px] text-slate-600 truncate">
                {authUser ? authUser.email : state.dashboardCurrency}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Compact Mobile Sticky Header (52px) */}
        <header className="lg:hidden sticky top-0 z-30 h-[52px] bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveNav('dashboard')}
            className="flex items-center gap-2 min-w-0 min-h-[44px]"
          >
            <BrandLogoMark size={30} className="shrink-0" />
            <span className="font-display text-sm font-extrabold tracking-tight text-[#0B1F3A] truncate whitespace-nowrap">
              Finance <span className="text-emerald-600">Buddy</span>
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Open notifications"
              className="relative w-9 h-9 rounded-xl hover:bg-slate-100 flex items-center justify-center text-[#0B1F3A]"
            >
              <Bell className="w-4 h-4" />
              {unreadAlertsCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] font-bold flex items-center justify-center">
                  {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('profile')}
              aria-label="Profile"
              className={`w-8 h-8 rounded-xl flex items-center justify-center font-display text-xs font-bold ${getAvatarBgClass(
                state.profile.avatarColor
              )}`}
            >
              {getInitials(state.profile.fullName)}
            </button>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10 space-y-5">
          {activeNav !== 'currencies' && activeNav !== 'profile' && (
            <MonthSelector
              selectedMonth={state.selectedMonth}
              onChangeMonth={(m) => setState((prev) => ({ ...prev, selectedMonth: m }))}
              dashboardCurrency={state.dashboardCurrency}
              currencies={state.currencies}
              onChangeCurrency={(c: CurrencyCode) =>
                setState((prev) => ({ ...prev, dashboardCurrency: c }))
              }
            />
          )}

          {activeNav === 'dashboard' && (
            <DashboardView
              state={state}
              snapshot={snapshot}
              onNavigate={setActiveNav}
              onSelectMonth={(mk) => setState((prev) => ({ ...prev, selectedMonth: mk }))}
              onPayEmi={(loan, targetBillingMonth) => {
                setEditingEmiPayment(null);
                setPayEmiDefaultMonth(targetBillingMonth || state.selectedMonth);
                setPayEmiLoan(loan);
              }}
              onMarkSalaryReceived={handleMarkSalaryReceived}
              onQuickAddIncome={() => {
                setActiveNav('income');
                setOpenIncomeModalSignal((s) => s + 1);
              }}
              onQuickAddExpense={() => {
                setActiveNav('expenses');
                setOpenExpenseModalSignal((s) => s + 1);
              }}
              onQuickAddLoan={() => {
                setEditingLoan(null);
                setLoanFormOpen(true);
              }}
              onQuickAddTransfer={() => {
                setActiveNav('transfers');
                setOpenTransferModalSignal((s) => s + 1);
              }}
              onQuickAddSavings={() => {
                setActiveNav('savings');
                setOpenSavingsModalSignal((s) => s + 1);
              }}
            />
          )}

          {activeNav === 'transactions' && (
            <TransactionsView
              state={state}
              transactions={snapshot.unifiedTransactions}
              onNavigate={setActiveNav}
              onQuickAddIncome={() => {
                setActiveNav('income');
                setOpenIncomeModalSignal((s) => s + 1);
              }}
              onQuickAddExpense={() => {
                setActiveNav('expenses');
                setOpenExpenseModalSignal((s) => s + 1);
              }}
              onQuickAddTransfer={() => {
                setActiveNav('transfers');
                setOpenTransferModalSignal((s) => s + 1);
              }}
              onDeleteUnified={handleDeleteUnified}
            />
          )}

          {activeNav === 'loans' && (
            <LoansView
              state={state}
              computedLoans={snapshot.computedLoans}
              onAddLoan={() => {
                setEditingLoan(null);
                setLoanFormOpen(true);
              }}
              onEditLoan={(loan) => {
                setEditingLoan(loan);
                setLoanFormOpen(true);
              }}
              onDeleteLoan={handleRequestDeleteLoan}
              onPayEmi={(loan) => {
                setEditingEmiPayment(null);
                setPayEmiDefaultMonth(state.selectedMonth);
                setPayEmiLoan(loan);
              }}
              onMarkAsPaid={handleMarkEmiAsPaid}
              onOpenEmiHistory={() => setActiveNav('emi-payments')}
            />
          )}

          {activeNav === 'emi-payments' && (
            <EmiPaymentsView
              state={state}
              snapshot={snapshot}
              computedLoans={snapshot.computedLoans}
              onPayEmi={(loan, targetBillingMonth) => {
                setEditingEmiPayment(null);
                setPayEmiDefaultMonth(targetBillingMonth || state.selectedMonth);
                setPayEmiLoan(loan);
              }}
              onMarkAsPaid={handleMarkEmiAsPaid}
              onEditEmiPayment={(payment, loan) => {
                setEditingEmiPayment(payment);
                setPayEmiDefaultMonth(payment.billingMonth);
                setPayEmiLoan(loan);
              }}
              onDeleteEmiPayment={handleRequestDeleteEmiPayment}
              onOpenLoans={() => setActiveNav('loans')}
            />
          )}

          {activeNav === 'income' && (
            <IncomeView
              state={state}
              openModalSignal={openIncomeModalSignal}
              onSaveIncome={handleSaveIncome}
              onDeleteIncome={handleRequestDeleteIncome}
              onSaveUpcomingSalary={handleSaveUpcomingSalary}
              onDeleteUpcomingSalary={handleDeleteUpcomingSalary}
              onMarkSalaryReceived={handleMarkSalaryReceived}
              onRevertSalaryPending={handleRevertSalaryPending}
              onSelectMonth={(m) => setState((prev) => ({ ...prev, selectedMonth: m }))}
            />
          )}

          {activeNav === 'expenses' && (
            <ExpensesView
              state={state}
              openModalSignal={openExpenseModalSignal}
              onSaveExpense={handleSaveExpense}
              onSaveCreditCardPurchase={handleSaveCardTx}
              onDeleteExpense={handleRequestDeleteExpense}
              onAddPendingRecurring={handleAddPendingRecurring}
              onAddAllPendingRecurring={handleAddAllPendingRecurring}
              onStopRecurring={handleStopRecurringExpense}
              onAddCategory={(cat) => {
                setState((prev) =>
                  prev.expenseCategories.some((c) => c.toLowerCase() === cat.toLowerCase())
                    ? prev
                    : { ...prev, expenseCategories: [...prev.expenseCategories, cat] }
                );
                showToast(`Added category "${cat}".`);
              }}
              onDeleteCategory={(cat) => {
                if (DEFAULT_EXPENSE_CATEGORIES.includes(cat)) return;
                setState((prev) => ({
                  ...prev,
                  expenseCategories: prev.expenseCategories.filter((c) => c !== cat),
                }));
                showToast(`Removed category "${cat}".`);
              }}
              onSaveBudget={handleSaveBudget}
              onDeleteBudget={(id) => {
                setState((prev) => ({
                  ...prev,
                  budgets: prev.budgets.filter((b) => b.id !== id),
                }));
                showToast('Budget removed.');
              }}
              onNavigateToEmi={() => setActiveNav('emi-payments')}
            />
          )}

          {activeNav === 'cards' && (
            <CreditCardsView
              state={state}
              computedCards={snapshot.computedCards}
              onSaveCard={handleSaveCard}
              onDeleteCard={handleDeleteCard}
              onSaveCardTx={handleSaveCardTx}
              onDeleteCardTx={handleDeleteCardTx}
            />
          )}

          {activeNav === 'accounts' && (
            <AccountsView
              state={state}
              computedAccounts={snapshot.computedAccounts}
              onSaveAccount={handleSaveAccount}
              onDeleteAccount={handleDeleteAccount}
              onQuickTransfer={() => {
                setActiveNav('transfers');
                setOpenTransferModalSignal((s) => s + 1);
              }}
            />
          )}

          {activeNav === 'savings' && (
            <SavingsView
              state={state}
              computedSavings={snapshot.computedSavings}
              openModalSignal={openSavingsModalSignal}
              onSaveGoal={handleSaveSavingsGoal}
              onDeleteGoal={handleDeleteSavingsGoal}
              onSaveContribution={handleSaveSavingsContribution}
              onDeleteContribution={(c) => {
                setPendingConfirm({
                  title: 'Delete savings record?',
                  message: 'Your savings progress and account balance will recalculate.',
                  confirmLabel: 'Delete',
                  variant: 'danger',
                  action: () => {
                    setState((prev) => ({
                      ...prev,
                      savingsContributions: prev.savingsContributions.filter((x) => x.id !== c.id),
                    }));
                    setPendingConfirm(null);
                    showToast('Savings record deleted.');
                  },
                });
              }}
            />
          )}

          {activeNav === 'investments' && (
            <InvestmentsView
              state={state}
              onSaveInvestment={handleSaveInvestment}
              onUpdateValuation={handleUpdateInvestmentValuation}
              onDeleteInvestment={handleDeleteInvestment}
            />
          )}

          {activeNav === 'transfers' && (
            <TransfersView
              state={state}
              openModalSignal={openTransferModalSignal}
              onSaveTransfer={handleSaveTransfer}
              onDeleteTransfer={handleDeleteTransfer}
              onNavigateToAccounts={() => setActiveNav('accounts')}
            />
          )}

          {activeNav === 'goals' && (
            <GoalsView
              state={state}
              onSaveGoal={handleSaveFinancialGoal}
              onDeleteGoal={handleDeleteFinancialGoal}
            />
          )}

          {activeNav === 'currencies' && (
            <CurrenciesView
              state={state}
              onChangeDashboardCurrency={(code) => {
                setState((prev) => ({ ...prev, dashboardCurrency: code }));
                showToast(`Main currency changed to ${code}.`);
              }}
              onUpdateCurrencies={(currencies: CurrencyInfo[], updatedAt: string) => {
                setState((prev) => ({ ...prev, currencies, ratesLastUpdated: updatedAt }));
              }}
              onAddCustomCurrency={(currency: CurrencyInfo) => {
                setState((prev) => ({
                  ...prev,
                  currencies: [...prev.currencies, currency],
                }));
                showToast(`Added ${currency.code} currency.`);
              }}
            />
          )}

          {activeNav === 'reports' && (
            <ReportsView
              state={state}
              snapshot={snapshot}
              onNavigate={setActiveNav}
              onRestoreBackup={handleRestoreBackup}
              onRequestClearData={handleRequestClearData}
              onRequestResetSample={handleRequestResetSample}
              onNotify={showToast}
            />
          )}

          {activeNav === 'profile' && (
            <ProfileView
              state={state}
              authUser={authUser}
              hasPin={hasPin}
              pinRecoveryQuestion={pinRecoveryQuestion}
              isSyncing={isSyncing}
              lastSyncedAt={lastSyncedAt}
              authError={authError}
              guestRecordCount={guestRecordCount}
              onSignIn={() => void handleSignIn()}
              onSignOut={() => void handleSignOut()}
              onManualSync={() => void syncToCloud(state, false)}
              onSyncLocalToCloud={() => void handleSyncLocalToCloud()}
              onSetPin={handleSetPin}
              onLockNow={() => setIsLocked(true)}
              onDeleteAccount={handleDeleteCloudAccount}
              onSaveProfile={handleSaveProfile}
              onAddCategory={(cat) => {
                setState((prev) =>
                  prev.expenseCategories.some((c) => c.toLowerCase() === cat.toLowerCase())
                    ? prev
                    : { ...prev, expenseCategories: [...prev.expenseCategories, cat] }
                );
                showToast(`Added category "${cat}".`);
              }}
              onDeleteCategory={(cat) => {
                if (DEFAULT_EXPENSE_CATEGORIES.includes(cat)) return;
                setState((prev) => ({
                  ...prev,
                  expenseCategories: prev.expenseCategories.filter((c) => c !== cat),
                }));
                showToast(`Removed category "${cat}".`);
              }}
              onRestoreBackup={handleRestoreBackup}
              onRequestResetSample={handleRequestResetSample}
              onRequestClearData={handleRequestClearData}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed 5-Item Bottom Navigation Bar (Home, Transactions, Loans, Reports, Profile) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 h-[58px] items-stretch">
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            const active =
              activeNav === tab.id ||
              (tab.id === 'transactions' &&
                (activeNav === 'income' ||
                  activeNav === 'expenses' ||
                  activeNav === 'transfers' ||
                  activeNav === 'cards' ||
                  activeNav === 'accounts')) ||
              (tab.id === 'loans' && activeNav === 'emi-payments') ||
              (tab.id === 'reports' &&
                (activeNav === 'currencies' ||
                  activeNav === 'savings' ||
                  activeNav === 'investments' ||
                  activeNav === 'goals'));
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveNav(tab.id)}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-emerald-700' : 'text-slate-500 hover:text-[#0B1F3A]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] rounded-b-full bg-emerald-600"
                  />
                )}
                <Icon className="w-5 h-5" />
                <span className={`text-[10px] tracking-tight ${active ? 'font-bold' : 'font-semibold'}`}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <LoanFormModal
        open={loanFormOpen}
        editingLoan={editingLoan}
        currencies={state.currencies}
        defaultCurrency={state.dashboardCurrency}
        onClose={() => {
          setLoanFormOpen(false);
          setEditingLoan(null);
        }}
        onSave={handleSaveLoan}
      />

      <PayEmiModal
        open={Boolean(payEmiLoan)}
        loan={payEmiLoan}
        defaultMonth={payEmiDefaultMonth || state.selectedMonth}
        allPayments={state.emiPayments}
        accounts={state.accounts}
        currencies={state.currencies}
        dashboardCurrency={state.dashboardCurrency}
        editingPayment={editingEmiPayment}
        onClose={() => {
          setPayEmiLoan(null);
          setPayEmiDefaultMonth(null);
          setEditingEmiPayment(null);
        }}
        onSubmit={handleSaveEmiPayment}
      />

      <NotificationsModal
        open={notifOpen}
        alerts={snapshot.alerts}
        onDismiss={(id) =>
          setState((prev) => ({
            ...prev,
            dismissedAlertIds: [...prev.dismissedAlertIds, id],
          }))
        }
        onClose={() => setNotifOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        message={pendingConfirm?.message || ''}
        confirmLabel={pendingConfirm?.confirmLabel}
        variant={pendingConfirm?.variant}
        onConfirm={() => pendingConfirm?.action()}
        onCancel={() => setPendingConfirm(null)}
      />

      <OfflineBanner />

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:max-w-sm z-50 bg-[#0B1F3A] text-white px-4 py-3 rounded-2xl shadow-lg flex items-center gap-2.5 text-sm font-medium"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {showSplash && <SplashScreen onFinish={handleSplashFinish} />}
    </div>
  );
}
