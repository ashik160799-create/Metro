import React, { useEffect, useState } from 'react';
import {
  BRAND_NAME,
  BRAND_TAGLINE,
  BrandLogoMark,
  OPENING_TAGLINE,
} from './BrandLogo';

interface SplashScreenProps {
  onFinish: () => void;
  /** Duration in ms before transitioning cleanly out to the dashboard (defaults to 2200ms) */
  durationMs?: number;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onFinish,
  durationMs = 2200,
}) => {
  const [phase, setPhase] = useState<'enter' | 'exit'>('enter');

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const effectiveHold = prefersReduced ? 420 : durationMs;
    const effectiveExit = prefersReduced ? 180 : 420;

    const exitTimer = window.setTimeout(() => {
      setPhase('exit');
    }, effectiveHold);

    const doneTimer = window.setTimeout(() => {
      onFinish();
    }, effectiveHold + effectiveExit);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [durationMs, onFinish]);

  const handleSkip = () => {
    if (phase === 'exit') return;
    setPhase('exit');
    window.setTimeout(() => {
      onFinish();
    }, 220);
  };

  return (
    <div
      role="status"
      aria-label={`Opening ${BRAND_NAME}`}
      onClick={handleSkip}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center px-safe pt-safe pb-safe select-none cursor-pointer bg-[#0B1F3A] transition-all duration-400 ease-out ${
        phase === 'exit'
          ? 'opacity-0 scale-[1.03] pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
    >
      {/* Ambient emerald glow behind the brand mark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px] h-[360px] sm:w-[460px] sm:h-[460px] rounded-full opacity-25"
          style={{
            background:
              'radial-gradient(circle, rgba(16,185,129,0.55) 0%, rgba(16,185,129,0.12) 45%, rgba(11,31,58,0) 72%)',
          }}
        />
      </div>

      {/* Centered Logo + Wordmark + Taglines */}
      <div className="relative flex flex-col items-center text-center max-w-sm">
        <div className="fb-splash-mark rounded-[28px] p-1 bg-white/5 ring-1 ring-emerald-400/20 shadow-2xl shadow-black/40">
          <BrandLogoMark size={108} animated />
        </div>

        <h1 className="fb-splash-title mt-6 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
          Finance <span className="text-emerald-400">Buddy</span>
        </h1>

        <p className="fb-splash-sub mt-2 text-xs sm:text-sm font-medium tracking-[0.06em] text-emerald-200/85">
          {BRAND_TAGLINE}
        </p>

        <div className="fb-splash-divider mt-6 h-px w-16 bg-emerald-400/45" aria-hidden="true" />

        <p className="fb-splash-tagline mt-4 font-display text-base sm:text-lg font-semibold tracking-wide text-white/95">
          {OPENING_TAGLINE}
        </p>

        {/* Minimal sleek loading track */}
        <div
          aria-hidden="true"
          className="mt-8 h-1 w-40 rounded-full bg-white/12 overflow-hidden"
        >
          <div
            className="fb-splash-progress h-full w-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 origin-left"
            style={{ animationDuration: `${durationMs}ms` }}
          />
        </div>
      </div>

      <span className="absolute bottom-8 text-[11px] font-medium tracking-wide text-slate-400/80">
        Tap anywhere to continue
      </span>
    </div>
  );
};
