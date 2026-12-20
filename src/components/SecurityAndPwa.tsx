import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Download,
  Lock,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { AppAlert } from '../types/finance';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { BRAND_NAME, BRAND_TAGLINE, BrandLogoMark } from './BrandLogo';

export const LOCAL_PIN_HASH_KEY = 'my_finance_local_pin_hash_v1';

export interface PinRecoveryConfig {
  question: string;
  answerHash: string;
}

export const RECOVERY_QUESTIONS = [
  'What was the name of your first school?',
  'What city were you born in?',
  "What is your mother's maiden name?",
  'What was the name of your childhood pet?',
  'What is your favorite food?',
];

export function getLocalPinKey(uid?: string | null): string {
  return uid ? `my_finance_local_pin_u_${uid}_v1` : LOCAL_PIN_HASH_KEY;
}

export function getLocalPinRecoveryKey(uid?: string | null): string {
  return uid
    ? `my_finance_local_pin_recovery_u_${uid}_v1`
    : 'my_finance_local_pin_recovery_v1';
}

export function readPinRecoveryConfig(uid?: string | null): PinRecoveryConfig | null {
  try {
    const raw = localStorage.getItem(getLocalPinRecoveryKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PinRecoveryConfig>;
    if (typeof parsed.question === 'string' && typeof parsed.answerHash === 'string' && parsed.question.trim()) {
      return { question: parsed.question.trim(), answerHash: parsed.answerHash };
    }
    return null;
  } catch {
    return null;
  }
}

export async function hashPinLocally(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`myfinance-salt-v1:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashRecoveryAnswer(answer: string): Promise<string> {
  const normalized = answer.trim().toLowerCase().replace(/\s+/g, ' ');
  const data = new TextEncoder().encode(`myfinance-recovery-v1:${normalized}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface PinLockOverlayProps {
  authUserEmail?: string | null;
  recoveryQuestion?: string | null;
  onVerify: (pin: string) => Promise<boolean>;
  onRecoverWithGoogle?: () => Promise<{ ok: boolean; error?: string }>;
  onRecoverWithQuestion?: (answer: string) => Promise<boolean>;
  onUnlocked: () => void;
}

export const PinLockOverlay: React.FC<PinLockOverlayProps> = ({
  authUserEmail,
  recoveryQuestion,
  onVerify,
  onRecoverWithGoogle,
  onRecoverWithQuestion,
  onUnlocked,
}) => {
  const [mode, setMode] = useState<'pin' | 'forgot'>('pin');
  const [pin, setPin] = useState('');
  const [recoveryAnswer, setRecoveryAnswer] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(pin)) {
      setError('Enter your 4 to 6 digit PIN.');
      return;
    }
    setChecking(true);
    setError('');
    try {
      const ok = await onVerify(pin);
      if (ok) {
        onUnlocked();
      } else {
        setError('Incorrect PIN. Please try again.');
        setPin('');
      }
    } catch {
      setError('Unable to verify PIN. Try again.');
    } finally {
      setChecking(false);
    }
  };

  const handleGoogleRecovery = async () => {
    if (!onRecoverWithGoogle) return;
    setChecking(true);
    setError('');
    try {
      const result = await onRecoverWithGoogle();
      if (result.ok) {
        onUnlocked();
      } else {
        setError(result.error || 'Could not verify your Google account. Please try again.');
      }
    } catch {
      setError('Google verification failed. Check your connection and try again.');
    } finally {
      setChecking(false);
    }
  };

  const handleQuestionRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRecoverWithQuestion) return;
    if (!recoveryAnswer.trim()) {
      setError('Enter your recovery answer.');
      return;
    }
    setChecking(true);
    setError('');
    try {
      const ok = await onRecoverWithQuestion(recoveryAnswer);
      if (ok) {
        onUnlocked();
      } else {
        setError('Incorrect answer. Please try again.');
        setRecoveryAnswer('');
      }
    } catch {
      setError('Unable to verify answer. Try again.');
    } finally {
      setChecking(false);
    }
  };

  const hasRecoveryMethod = Boolean((authUserEmail && onRecoverWithGoogle) || (recoveryQuestion && onRecoverWithQuestion));

  return (
    <div className="fixed inset-0 z-[70] bg-[#0B1F3A] flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-5 text-center">
        <div className="flex flex-col items-center gap-2">
          <BrandLogoMark size={64} className="drop-shadow-md" />
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
            <Lock className="w-3 h-3" />
            {BRAND_TAGLINE}
          </span>
        </div>

        {mode === 'pin' ? (
          <>
            <div>
              <h1 className="text-xl font-bold text-[#0B1F3A]">{BRAND_NAME} Locked</h1>
              <p className="text-xs text-slate-600 mt-1">Enter your PIN to unlock your personal finances.</p>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <input
                type="password"
                inputMode="numeric"
                pattern="\d{4,6}"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                autoFocus
                className="w-full min-h-[52px] text-center tracking-[0.5em] font-num text-2xl font-bold rounded-2xl border border-slate-200 text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
              {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
              <button
                type="submit"
                disabled={checking || pin.length < 4}
                className="w-full min-h-[48px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-sm font-bold"
              >
                {checking ? 'Checking...' : 'Unlock'}
              </button>
            </form>
            <button
              type="button"
              onClick={() => {
                setError('');
                setMode('forgot');
              }}
              className="text-xs font-semibold text-slate-600 hover:text-emerald-700 transition-colors"
            >
              Forgot PIN?
            </button>
          </>
        ) : (
          <div className="space-y-4 text-left">
            <div className="text-center">
              <h1 className="text-lg font-bold text-[#0B1F3A]">Reset Forgotten PIN</h1>
              <p className="text-xs text-slate-600 mt-1">
                Verify your identity to unlock all your existing financial records safely without deleting data.
              </p>
            </div>

            {authUserEmail && onRecoverWithGoogle && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => void handleGoogleRecovery()}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#0B1F3A] hover:bg-slate-800 disabled:bg-slate-300 text-white text-sm font-bold flex flex-col items-center justify-center"
                >
                  <span>{checking ? 'Verifying...' : 'Verify with Google'}</span>
                  <span className="text-[10px] font-medium text-emerald-300 truncate max-w-full">
                    {authUserEmail}
                  </span>
                </button>
              </div>
            )}

            {recoveryQuestion && onRecoverWithQuestion && (
              <form onSubmit={handleQuestionRecovery} className="space-y-2.5 pt-1">
                {authUserEmail && (
                  <div className="flex items-center gap-2 text-[10px] text-slate-400">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span>OR</span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>
                )}
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                  <p className="text-xs font-bold text-[#0B1F3A]">{recoveryQuestion}</p>
                  <input
                    type="text"
                    value={recoveryAnswer}
                    onChange={(e) => setRecoveryAnswer(e.target.value)}
                    placeholder="Enter your answer"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                  />
                  <button
                    type="submit"
                    disabled={checking || !recoveryAnswer.trim()}
                    className="w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold"
                  >
                    {checking ? 'Checking...' : 'Verify Answer & Reset PIN'}
                  </button>
                </div>
              </form>
            )}

            {!hasRecoveryMethod && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 space-y-1.5 leading-relaxed">
                <p className="font-bold">No recovery method is set for this Guest PIN.</p>
                <p>
                  To protect your privacy, a forgotten local PIN cannot be bypassed without verification. Your data stays untouched on this device:
                </p>
                <p>
                  1. Try any 4–6 digit PIN you may have entered.<br />
                  2. If you saved a JSON backup file, you can restore it in a fresh browser.<br />
                  3. Once unlocked, add a <strong>Recovery Question</strong> or <strong>Sign in with Google</strong> in Settings so you can always reset your PIN safely.
                </p>
              </div>
            )}

            {error && <p className="text-xs font-semibold text-red-600 text-center">{error}</p>}

            <button
              type="button"
              onClick={() => {
                setError('');
                setRecoveryAnswer('');
                setMode('pin');
              }}
              className="w-full min-h-[40px] text-xs font-bold text-slate-600 hover:text-[#0B1F3A]"
            >
              Back to PIN entry
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

interface NotificationsModalProps {
  open: boolean;
  alerts: AppAlert[];
  onDismiss: (id: string) => void;
  onClose: () => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  open,
  alerts,
  onDismiss,
  onClose,
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1F3A]/45 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl max-h-[82vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-emerald-700" />
            <h2 className="text-base font-bold text-[#0B1F3A]">Financial Alerts ({alerts.length})</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close alerts"
            className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5">
          {alerts.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="text-sm font-semibold text-[#0B1F3A]">All caught up</p>
              <p className="text-xs text-slate-500">No upcoming due dates or budget alerts right now.</p>
            </div>
          ) : (
            alerts.map((a) => (
              <div
                key={a.id}
                className={`p-3.5 rounded-2xl border flex items-start justify-between gap-3 ${
                  a.severity === 'danger'
                    ? 'bg-red-50/70 border-red-200'
                    : a.severity === 'warning'
                    ? 'bg-amber-50/70 border-amber-200'
                    : a.severity === 'success'
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {a.severity === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        a.severity === 'danger' ? 'text-red-600' : 'text-amber-600'
                      }`}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0B1F3A]">{a.title}</p>
                    <p className="text-xs text-slate-600 mt-0.5">{a.detail}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDismiss(a.id)}
                  aria-label="Dismiss alert"
                  className="text-slate-400 hover:text-slate-700 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          compact
            ? 'min-h-[36px] px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap'
            : 'w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[#0B1F3A] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap'
              : 'w-full min-h-[44px] px-4 py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1F3A] text-sm font-bold inline-flex items-center justify-center gap-2'
          }
        >
          <Download className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/50 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
          >
            <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl space-y-3">
              <h3 className="text-base font-bold text-[#0B1F3A]">Install {BRAND_NAME} on iOS</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.<br />
                3. Tap <strong>Add</strong> to use {BRAND_NAME} like a native mobile app.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[42px] rounded-2xl bg-[#0B1F3A] text-white text-sm font-bold"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (compact) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setShowIOSGuide(true)}
        className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1F3A] text-sm font-bold inline-flex items-center justify-center gap-2"
      >
        <Download className="w-4 h-4 text-emerald-700 shrink-0" />
        <span>Install on Android</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowIOSGuide(false);
          }}
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl space-y-3">
            <h3 className="text-base font-bold text-[#0B1F3A]">Install {BRAND_NAME} on Android</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>Option 1 — Direct Install (Recommended)</strong>
              <br />
              1. Open your published app link in <strong>Chrome</strong> on Android.
              <br />
              2. Tap the menu icon (<strong>⋮</strong>) at the top right.
              <br />
              3. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
            </p>
            <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-100">
              <strong>Option 2 — Generate an APK File</strong>
              <br />
              1. Copy your published HTTPS app link.
              <br />
              2. Visit <strong>pwabuilder.com</strong>, paste the link, and choose{' '}
              <strong>Package for stores → Android → Download APK</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[42px] rounded-2xl bg-[#0B1F3A] text-white text-sm font-bold"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-6 left-4 z-50 flex items-center gap-2 rounded-2xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Offline Mode — Changes saved locally &amp; will sync when online.</span>
    </div>
  );
};
