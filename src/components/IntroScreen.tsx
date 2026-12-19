import React, { useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  Globe2,
  Landmark,
  Wallet,
} from 'lucide-react';
import { CurrencyCode, CurrencyInfo, UserProfile } from '../types/finance';

interface IntroScreenProps {
  currencies: CurrencyInfo[];
  initialProfile: UserProfile;
  initialCurrency: CurrencyCode;
  isPreview?: boolean;
  onComplete: (options: {
    fullName: string;
    dashboardCurrency: CurrencyCode;
    mode: 'keep' | 'sample' | 'fresh';
  }) => void;
  onSkip: () => void;
}

const FEATURES = [
  {
    icon: CalendarDays,
    title: 'Each month stays separate',
    text: 'View any month to see only that month’s salary, expenses, and money left.',
  },
  {
    icon: Landmark,
    title: 'Pay EMIs in one tap',
    text: 'Automatically splits loan principal and bank interest and blocks duplicate payments.',
  },
  {
    icon: Globe2,
    title: 'All your currencies together',
    text: 'Keep AED, INR, USD, EUR, or GBP loans in their real currency with live totals.',
  },
];

export const IntroScreen: React.FC<IntroScreenProps> = ({
  currencies,
  initialProfile,
  initialCurrency,
  isPreview = false,
  onComplete,
  onSkip,
}) => {
  const [step, setStep] = useState<0 | 1>(0);
  const [fullName, setFullName] = useState(
    initialProfile.fullName === 'Finance Manager User' ? '' : initialProfile.fullName
  );
  const [dashboardCurrency, setDashboardCurrency] = useState<CurrencyCode>(initialCurrency);
  const [startMode, setStartMode] = useState<'keep' | 'sample' | 'fresh'>(
    isPreview ? 'keep' : 'sample'
  );

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    onComplete({
      fullName: fullName.trim() || initialProfile.fullName || 'Finance Manager User',
      dashboardCurrency,
      mode: startMode,
    });
  };

  return (
    <div className="min-h-screen bg-white text-[#0B1F3A] flex flex-col justify-between">
      {/* Clean Header */}
      <header className="w-full max-w-4xl mx-auto px-5 sm:px-8 pt-6 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-[#0B1F3A] text-white flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5 text-emerald-400" />
          </div>
          <span className="font-display text-base font-extrabold tracking-tight text-[#0B1F3A] whitespace-nowrap">
            My Finance Manager
          </span>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="min-h-[40px] px-3 py-2 text-sm font-semibold text-slate-600 hover:text-[#0B1F3A] transition-colors whitespace-nowrap"
        >
          {isPreview ? 'Close' : 'Skip'}
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-5 sm:px-8 py-8 flex items-center">
        {step === 0 ? (
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-5">
              <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#0B1F3A] leading-[1.1] tracking-tight text-balance">
                Your money and loans, made simple.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed">
                Track your salary, daily spending, and loan EMIs in one easy app. Everything updates
                automatically the moment you add a payment.
              </p>

              <div className="pt-2 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[52px] px-7 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={onSkip}
                  className="min-h-[52px] px-6 py-3.5 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#0B1F3A] text-sm font-bold transition-colors whitespace-nowrap"
                >
                  Open App Now
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-3">
              {FEATURES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 flex items-start gap-4"
                  >
                    <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#0B1F3A]">{item.title}</h2>
                      <p className="mt-1 text-sm text-slate-600 leading-relaxed">{item.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="w-full max-w-md mx-auto bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm">
            <button
              type="button"
              onClick={() => setStep(0)}
              className="min-h-[36px] -ml-1.5 px-1.5 text-sm font-semibold text-slate-600 hover:text-[#0B1F3A] inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back</span>
            </button>

            <h2 className="mt-3 font-display text-2xl font-extrabold text-[#0B1F3A]">
              Quick Setup
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Takes 10 seconds. You can change these anytime in Settings.
            </p>

            <form onSubmit={handleFinish} className="mt-6 space-y-5">
              <div>
                <label className="block text-sm font-bold text-[#0B1F3A] mb-1.5">
                  What should we call you?
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your name"
                  maxLength={60}
                  className="w-full min-h-[48px] px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-base text-[#0B1F3A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-[#0B1F3A] mb-1.5">
                  Your Main Currency
                </label>
                <select
                  value={dashboardCurrency}
                  onChange={(e) => setDashboardCurrency(e.target.value)}
                  className="w-full min-h-[48px] px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-base font-semibold text-[#0B1F3A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600"
                >
                  {currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>

              {!isPreview && (
                <div className="space-y-2">
                  <span className="block text-sm font-bold text-[#0B1F3A]">How do you want to start?</span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setStartMode('sample')}
                      className={`p-3.5 rounded-2xl border text-left transition-colors ${
                        startMode === 'sample'
                          ? 'border-emerald-600 bg-emerald-50/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-[#0B1F3A]">Use Sample Data</span>
                        {startMode === 'sample' && <Check className="w-4 h-4 text-emerald-700 shrink-0" />}
                      </div>
                      <p className="text-xs text-slate-600 mt-1">See how everything works first</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setStartMode('fresh')}
                      className={`p-3.5 rounded-2xl border text-left transition-colors ${
                        startMode === 'fresh'
                          ? 'border-emerald-600 bg-emerald-50/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-[#0B1F3A]">Start Empty</span>
                        {startMode === 'fresh' && <Check className="w-4 h-4 text-emerald-700 shrink-0" />}
                      </div>
                      <p className="text-xs text-slate-600 mt-1">Add your own numbers now</p>
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[52px] px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Open My App</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </form>
          </div>
        )}
      </main>

      <footer className="w-full max-w-4xl mx-auto px-5 sm:px-8 py-5 flex items-center justify-between text-xs text-slate-500">
        <span>Private &amp; saved on your device</span>
        <div className="flex items-center gap-1.5">
          <span
            className={`h-1.5 rounded-full transition-all ${
              step === 0 ? 'w-6 bg-emerald-600' : 'w-2 bg-slate-300'
            }`}
          />
          <span
            className={`h-1.5 rounded-full transition-all ${
              step === 1 ? 'w-6 bg-emerald-600' : 'w-2 bg-slate-300'
            }`}
          />
        </div>
      </footer>
    </div>
  );
};
