import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Cloud,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import { DEFAULT_EXPENSE_CATEGORIES } from '../data/seedData';
import { CurrencyCode, FinanceState, NotificationPrefs, UserProfile } from '../types/finance';
import { formatMoney } from '../utils/currency';
import { downloadJsonBackup, exportToExcel, exportToPdf } from '../utils/exportTools';
import { formatMonthLabel, getBudgetMonthForSalaryDate } from '../utils/loanMath';
import { BrandLogo } from './BrandLogo';
import { RECOVERY_QUESTIONS } from './SecurityAndPwa';

interface ProfileViewProps {
  state: FinanceState;
  authUser: FirebaseUser | null;
  hasPin: boolean;
  pinRecoveryQuestion?: string | null;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  authError?: string | null;
  guestRecordCount?: number;
  onSignIn: () => void;
  onSignOut: () => void;
  onManualSync: () => void;
  onSyncLocalToCloud?: () => void;
  onSetPin: (
    pin: string | null,
    recovery?: { question: string; answer: string } | null
  ) => Promise<void>;
  onLockNow: () => void;
  onDeleteAccount: () => void;
  onSaveProfile: (profile: UserProfile, dashboardCurrency: CurrencyCode) => void;
  onAddCategory?: (category: string) => void;
  onDeleteCategory?: (category: string) => void;
  onRestoreBackup: (jsonText: string) => void;
  onRequestResetSample: () => void;
  onRequestClearData: () => void;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getAvatarBgClass(color: UserProfile['avatarColor']): string {
  switch (color) {
    case 'emerald':
      return 'bg-emerald-600 text-white';
    case 'teal':
      return 'bg-teal-700 text-white';
    case 'slate':
      return 'bg-slate-700 text-white';
    case 'navy':
    default:
      return 'bg-[#0B1F3A] text-white';
  }
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  state,
  authUser,
  hasPin,
  pinRecoveryQuestion,
  isSyncing,
  lastSyncedAt,
  authError,
  guestRecordCount,
  onSignIn,
  onSignOut,
  onManualSync,
  onSyncLocalToCloud,
  onSetPin,
  onLockNow,
  onDeleteAccount,
  onSaveProfile,
  onAddCategory,
  onDeleteCategory,
  onRestoreBackup,
  onRequestResetSample,
  onRequestClearData,
}) => {
  const [fullName, setFullName] = useState(state.profile.fullName);
  const [email, setEmail] = useState(state.profile.email);
  const [occupation, setOccupation] = useState(state.profile.occupation);
  const [avatarColor, setAvatarColor] = useState<UserProfile['avatarColor']>(state.profile.avatarColor);
  const [dashboardCurrency, setDashboardCurrency] = useState<CurrencyCode>(state.dashboardCurrency);
  const [defaultExpenseCurrency, setDefaultExpenseCurrency] = useState<CurrencyCode>(
    state.profile.defaultExpenseCurrency || state.dashboardCurrency
  );
  const [salaryPayDay, setSalaryPayDay] = useState(String(state.profile.salaryPayDay || 26));
  const [expectedMonthlySalary, setExpectedMonthlySalary] = useState(
    String(state.profile.expectedMonthlySalary || '')
  );
  const [salaryCurrency, setSalaryCurrency] = useState<CurrencyCode>(
    state.profile.salaryCurrency || state.dashboardCurrency
  );
  const [salaryAccountId, setSalaryAccountId] = useState(state.profile.salaryAccountId || '');
  const [allocateSalaryToNextMonth, setAllocateSalaryToNextMonth] = useState(
    state.profile.allocateSalaryToNextMonth === true
  );
  const [newCategoryName, setNewCategoryName] = useState('');
  const [monthlySavingsGoal, setMonthlySavingsGoal] = useState(
    String(state.profile.monthlySavingsGoal || 0)
  );
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(state.profile.notificationPrefs);
  const [savedIndicator, setSavedIndicator] = useState(false);

  // PIN form
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinFormError, setPinFormError] = useState('');
  const [recoveryQuestion, setRecoveryQuestion] = useState(
    pinRecoveryQuestion || RECOVERY_QUESTIONS[0]
  );
  const [recoveryAnswer, setRecoveryAnswer] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFullName(state.profile.fullName);
    setEmail(state.profile.email);
    setOccupation(state.profile.occupation);
    setAvatarColor(state.profile.avatarColor);
    setDashboardCurrency(state.dashboardCurrency);
    setDefaultExpenseCurrency(state.profile.defaultExpenseCurrency || state.dashboardCurrency);
    setSalaryPayDay(String(state.profile.salaryPayDay || 26));
    setExpectedMonthlySalary(
      state.profile.expectedMonthlySalary ? String(state.profile.expectedMonthlySalary) : ''
    );
    setSalaryCurrency(state.profile.salaryCurrency || state.dashboardCurrency);
    setSalaryAccountId(state.profile.salaryAccountId || '');
    setAllocateSalaryToNextMonth(state.profile.allocateSalaryToNextMonth === true);
    setMonthlySavingsGoal(String(state.profile.monthlySavingsGoal || 0));
    setNotifPrefs(state.profile.notificationPrefs);
  }, [state.profile, state.dashboardCurrency]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payDayNum = Math.min(31, Math.max(1, parseInt(salaryPayDay, 10) || 26));
    const goalNum = Math.max(0, parseFloat(monthlySavingsGoal) || 0);
    const expectedSalNum = Math.max(0, parseFloat(expectedMonthlySalary) || 0);

    onSaveProfile(
      {
        fullName: fullName.trim() || 'MY FINANCE User',
        email: email.trim(),
        occupation: occupation.trim() || 'Personal Finance',
        avatarColor,
        salaryPayDay: payDayNum,
        monthlySavingsGoal: goalNum,
        defaultExpenseCurrency,
        showIntroOnStartup: false,
        expectedMonthlySalary: expectedSalNum,
        salaryCurrency,
        salaryAccountId: salaryAccountId || undefined,
        allocateSalaryToNextMonth,
        notificationPrefs: notifPrefs,
      },
      dashboardCurrency
    );
    setSavedIndicator(true);
    setTimeout(() => setSavedIndicator(false), 2200);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onRestoreBackup(reader.result);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const colorOptions: { id: UserProfile['avatarColor']; label: string; swatch: string }[] = [
    { id: 'navy', label: 'Navy', swatch: 'bg-[#0B1F3A]' },
    { id: 'emerald', label: 'Emerald', swatch: 'bg-emerald-600' },
    { id: 'teal', label: 'Teal', swatch: 'bg-teal-700' },
    { id: 'slate', label: 'Slate', swatch: 'bg-slate-700' },
  ];

  return (
    <div className="space-y-5">
      <h1 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">Profile &amp; Settings</h1>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Personal Details & Notification Preferences */}
        <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-5">
          <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-4 pb-5 border-b border-slate-100">
              <div
                className={`w-16 h-16 rounded-2xl flex items-center justify-center font-display text-xl font-bold shrink-0 ${getAvatarBgClass(
                  avatarColor
                )}`}
              >
                {getInitials(fullName)}
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#0B1F3A] truncate">
                  {fullName.trim() || 'MY FINANCE User'}
                </h2>
                <p className="text-xs text-slate-600 truncate">
                  {occupation.trim() || 'Personal Finance'}
                  {email.trim() ? ` · ${email.trim()}` : ''}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  {colorOptions.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setAvatarColor(c.id)}
                      aria-label={`Choose ${c.label} color`}
                      className={`w-7 h-7 rounded-full ${c.swatch} flex items-center justify-center transition-transform ${
                        avatarColor === c.id ? 'ring-2 ring-offset-2 ring-emerald-600 scale-105' : ''
                      }`}
                    >
                      {avatarColor === c.id && <Check className="w-3.5 h-3.5 text-white" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Your Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Occupation</label>
                <input
                  type="text"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                  Salary Payment Day (1–31)
                </label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={salaryPayDay}
                  onChange={(e) => setSalaryPayDay(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl border border-slate-200 font-num text-sm"
                />
              </div>
            </div>

            {/* Automatic Monthly Salary Settings */}
            <div className="rounded-2xl bg-emerald-50/60 border border-emerald-200 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A]">Monthly Salary Settings</h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Powers expected salary, automatic budget allocation, and 3-month forecasts.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                    Monthly Salary
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={expectedMonthlySalary}
                    onChange={(e) => setExpectedMonthlySalary(e.target.value)}
                    placeholder="e.g. 5500"
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-emerald-200 bg-white font-num text-sm font-bold text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                    Salary Currency
                  </label>
                  <select
                    value={salaryCurrency}
                    onChange={(e) => setSalaryCurrency(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-emerald-200 bg-white text-sm font-semibold"
                  >
                    {state.currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                    Salary Bank Account
                  </label>
                  <select
                    value={salaryAccountId}
                    onChange={(e) => setSalaryAccountId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-emerald-200 bg-white text-xs sm:text-sm font-semibold"
                  >
                    <option value="">Auto-select</option>
                    {state.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.bankName} · {a.nickname}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allocateSalaryToNextMonth}
                  onChange={(e) => setAllocateSalaryToNextMonth(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded mt-0.5 shrink-0"
                />
                <span className="text-xs text-[#0B1F3A]">
                  <strong className="block">Automatically assign received salary to next month&apos;s budget</strong>
                  <span className="text-[11px] text-slate-600">
                    Example: Salary received on{' '}
                    {`2026-12-${String(Math.min(31, Math.max(1, parseInt(salaryPayDay, 10) || 26))).padStart(2, '0')}`}{' '}
                    →{' '}
                    <strong>
                      {formatMonthLabel(
                        getBudgetMonthForSalaryDate(
                          `2026-12-${String(Math.min(31, Math.max(1, parseInt(salaryPayDay, 10) || 26))).padStart(2, '0')}`,
                          allocateSalaryToNextMonth,
                          parseInt(salaryPayDay, 10) || 26
                        )
                      )}{' '}
                      budget
                    </strong>
                  </span>
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                  Main Dashboard Currency
                </label>
                <select
                  value={dashboardCurrency}
                  onChange={(e) => setDashboardCurrency(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold"
                >
                  {state.currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                  Default Expense Currency
                </label>
                <select
                  value={defaultExpenseCurrency}
                  onChange={(e) => setDefaultExpenseCurrency(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl border border-slate-200 bg-white text-sm font-semibold"
                >
                  {state.currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                Monthly Savings Goal ({dashboardCurrency})
              </label>
              <input
                type="number"
                min="0"
                step="10"
                value={monthlySavingsGoal}
                onChange={(e) => setMonthlySavingsGoal(e.target.value)}
                className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl border border-slate-200 font-num text-sm"
              />
              <p className="text-xs text-slate-500 mt-1">
                Target:{' '}
                <span className="font-num font-bold text-emerald-700">
                  {formatMoney(parseFloat(monthlySavingsGoal) || 0, dashboardCurrency, state.currencies, {
                    hideDecimalsIfWhole: true,
                  })}
                </span>
              </p>
            </div>

            {/* Notification Preferences */}
            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <h3 className="text-sm font-bold text-[#0B1F3A] flex items-center gap-2">
                <Bell className="w-4 h-4 text-emerald-700" />
                Notification Preferences
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    ['upcomingEmi', 'Upcoming loan EMI'],
                    ['overdueEmi', 'Overdue loan EMI'],
                    ['creditCardDue', 'Credit card payment due'],
                    ['budgetExceeded', 'Monthly budget exceeded'],
                    ['salaryReceived', 'Monthly salary recorded'],
                    ['savingsProgress', 'Savings goal progress'],
                  ] as [keyof NotificationPrefs, string][]
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2.5 text-xs font-medium text-[#0B1F3A] cursor-pointer py-1">
                    <input
                      type="checkbox"
                      checked={notifPrefs[key]}
                      onChange={(e) =>
                        setNotifPrefs((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-600 rounded"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="submit"
                className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                {savedIndicator ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                <span>{savedIndicator ? 'Saved!' : 'Save Settings'}</span>
              </button>
            </div>
          </section>

          {/* Expense Categories Manager */}
          {onAddCategory && (
            <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-emerald-700" />
                <h2 className="text-base font-bold text-[#0B1F3A]">Expense Categories</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {state.expenseCategories.map((cat) => {
                  const isDefault = DEFAULT_EXPENSE_CATEGORIES.includes(cat);
                  return (
                    <span
                      key={cat}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-semibold text-[#0B1F3A]"
                    >
                      <span>{cat}</span>
                      {!isDefault && onDeleteCategory && (
                        <button
                          type="button"
                          onClick={() => onDeleteCategory(cat)}
                          aria-label={`Remove ${cat}`}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const trimmed = newCategoryName.trim();
                      if (!trimmed) return;
                      onAddCategory(trimmed);
                      setNewCategoryName('');
                    }
                  }}
                  placeholder="Add custom category..."
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = newCategoryName.trim();
                    if (!trimmed) return;
                    onAddCategory(trimmed);
                    setNewCategoryName('');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#0B1F3A] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
              </div>
            </section>
          )}
        </form>

        {/* Right Column: Cloud Sync, PIN Security, PWA Install, Backups */}
        <div className="lg:col-span-5 space-y-5">
          {/* Cloud Account & Sync */}
          <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-emerald-700" />
              <h2 className="text-base font-bold text-[#0B1F3A]">Cloud Account &amp; Sync</h2>
            </div>

            {authUser ? (
              <>
                <p className="text-xs text-slate-600">
                  Signed in as <strong className="text-[#0B1F3A]">{authUser.email}</strong>. Your records automatically save locally and sync privately to your cloud account.
                </p>
                {lastSyncedAt && (
                  <p className="text-[11px] text-slate-500">
                    Last synced: {new Date(lastSyncedAt).toLocaleTimeString()}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onManualSync}
                    disabled={isSyncing}
                    className="min-h-[44px] px-3 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 hover:bg-slate-50 text-[#0B1F3A] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
                {authError && (
                  <div className="rounded-2xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 space-y-2">
                    <p>{authError}</p>
                    {typeof window !== 'undefined' &&
                      authError.includes('Authorized domains') && (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(window.location.hostname);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-white border border-red-200 text-red-700 font-bold text-[11px] hover:bg-red-100"
                        >
                          Copy domain ({window.location.hostname})
                        </button>
                      )}
                  </div>
                )}
                {guestRecordCount && guestRecordCount > 0 && onSyncLocalToCloud && (
                  <button
                    type="button"
                    onClick={onSyncLocalToCloud}
                    disabled={isSyncing}
                    className="w-full min-h-[42px] px-3 py-2 rounded-2xl bg-[#0B1F3A] hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Sync {guestRecordCount} Local Records to Google</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="py-3 flex flex-col items-center">
                  <BrandLogo size={64} layout="stacked" showTagline />
                </div>
                <p className="text-xs text-slate-600 text-center">
                  Sign in with Google to enable private cloud backup and cross-device sync for all your financial records.
                </p>
                {authError && (
                  <div className="rounded-2xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 space-y-2">
                    <p>{authError}</p>
                    {typeof window !== 'undefined' &&
                      authError.includes('Authorized domains') && (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(window.location.hostname);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-white border border-red-200 text-red-700 font-bold text-[11px] hover:bg-red-100"
                        >
                          Copy domain ({window.location.hostname})
                        </button>
                      )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={onSignIn}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#0B1F3A] hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
                >
                  <LogIn className="w-4 h-4 text-emerald-400" />
                  <span>Sign in with Google</span>
                </button>
              </>
            )}
          </section>

          {/* PIN Lock Security */}
          <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-700" />
                <h2 className="text-base font-bold text-[#0B1F3A]">App PIN Lock</h2>
              </div>
              {hasPin && (
                <button
                  type="button"
                  onClick={onLockNow}
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-800"
                >
                  Lock Now
                </button>
              )}
            </div>
            <p className="text-xs text-slate-600">
              {hasPin
                ? 'PIN lock is active on this device. Enter a new 4–6 digit PIN to change it, or remove it.'
                : 'Protect your private financial data on this device with a 4–6 digit PIN.'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => {
                  setPinFormError('');
                  setNewPin(e.target.value.replace(/\D/g, ''));
                }}
                placeholder="New PIN (4–6)"
                className="min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 font-num text-sm"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmPin}
                onChange={(e) => {
                  setPinFormError('');
                  setConfirmPin(e.target.value.replace(/\D/g, ''));
                }}
                placeholder="Confirm PIN"
                className="min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 font-num text-sm"
              />
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#0B1F3A]">
                  Recovery Question (Optional)
                </span>
                {pinRecoveryQuestion && (
                  <span className="text-[10px] font-semibold text-emerald-700">Saved</span>
                )}
              </div>
              <select
                value={recoveryQuestion}
                onChange={(e) => setRecoveryQuestion(e.target.value)}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-[#0B1F3A]"
              >
                {RECOVERY_QUESTIONS.map((q) => (
                  <option key={q} value={q}>
                    {q}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={recoveryAnswer}
                onChange={(e) => {
                  setPinFormError('');
                  setRecoveryAnswer(e.target.value);
                }}
                placeholder={
                  pinRecoveryQuestion
                    ? 'Enter new answer to update recovery'
                    : 'Your secret answer (to reset forgotten PIN)'
                }
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-[#0B1F3A]"
              />
              <p className="text-[10px] text-slate-500">
                {authUser
                  ? 'Resets a forgotten PIN without deleting data. Google account verification is also enabled.'
                  : 'Lets you reset a forgotten PIN on this device without deleting your saved data.'}
              </p>
            </div>

            {pinFormError && (
              <p className="text-xs font-semibold text-red-600">{pinFormError}</p>
            )}

            <button
              type="button"
              disabled={pinBusy || newPin.length < 4}
              onClick={async () => {
                if (newPin !== confirmPin) {
                  setPinFormError('PIN and Confirm PIN do not match.');
                  return;
                }
                setPinBusy(true);
                setPinFormError('');
                try {
                  const recoveryPayload = recoveryAnswer.trim()
                    ? { question: recoveryQuestion, answer: recoveryAnswer.trim() }
                    : undefined;
                  await onSetPin(newPin, recoveryPayload);
                  setNewPin('');
                  setConfirmPin('');
                  setRecoveryAnswer('');
                } finally {
                  setPinBusy(false);
                }
              }}
              className="w-full min-h-[44px] px-4 py-2 rounded-2xl bg-[#0B1F3A] disabled:bg-slate-300 text-white text-xs font-bold"
            >
              {hasPin ? 'Update PIN' : 'Set PIN'}
            </button>

            {hasPin && (
              <button
                type="button"
                disabled={pinBusy}
                onClick={async () => {
                  setPinBusy(true);
                  try {
                    await onSetPin(null, null);
                    setRecoveryAnswer('');
                  } finally {
                    setPinBusy(false);
                  }
                }}
                className="text-xs font-semibold text-red-600 hover:underline"
              >
                Remove PIN Lock
              </button>
            )}
          </section>

          {/* Exports, Backups & Account Deletion */}
          <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
            <h2 className="text-base font-bold text-[#0B1F3A]">Exports, Backup &amp; Data</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => exportToExcel(state)}
                className="min-h-[44px] px-3 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => exportToPdf(state)}
                className="min-h-[44px] px-3 py-2 rounded-2xl bg-[#0B1F3A] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <FileText className="w-4 h-4" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={() => downloadJsonBackup(state)}
                className="min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 hover:bg-slate-50 text-[#0B1F3A] text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4 text-emerald-700" />
                <span>Save Backup</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 hover:bg-slate-50 text-[#0B1F3A] text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Upload className="w-4 h-4 text-emerald-700" />
                <span>Restore</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            <div className="pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onRequestResetSample}
                className="min-h-[42px] px-3 py-2 rounded-2xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Sample Data</span>
              </button>
              <button
                type="button"
                onClick={onRequestClearData}
                className="min-h-[42px] px-3 py-2 rounded-2xl border border-red-200 hover:bg-red-50 text-red-600 text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Local</span>
              </button>
            </div>

            {authUser && (
              <button
                type="button"
                onClick={onDeleteAccount}
                className="w-full min-h-[42px] px-3 py-2 rounded-2xl border border-red-200 bg-red-50/50 hover:bg-red-50 text-red-700 text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Delete Cloud Account Data</span>
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
