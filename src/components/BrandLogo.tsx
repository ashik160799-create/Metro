import React from 'react';

export const BRAND_NAME = 'Finance Buddy';
export const BRAND_TAGLINE = 'Plan • Track • Save • Grow.';
export const OPENING_TAGLINE = 'Your Money. Your Control.';

interface BrandLogoMarkProps {
  size?: number;
  className?: string;
  animated?: boolean;
  /** Render just the geometric wallet/chart/arrow mark without the outer navy square */
  bare?: boolean;
}

export const BrandLogoMark: React.FC<BrandLogoMarkProps> = ({
  size = 40,
  className = '',
  animated = false,
  bare = false,
}) => {
  const idSuffix = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bgId = `fb-bg-${idSuffix}`;
  const walletId = `fb-wallet-${idSuffix}`;
  const greenId = `fb-green-${idSuffix}`;
  const arrowId = `fb-arrow-${idSuffix}`;
  const glowId = `fb-glow-${idSuffix}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label={BRAND_NAME}
    >
      <defs>
        <linearGradient id={bgId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#112C50" />
          <stop offset="55%" stopColor="#0B1F3A" />
          <stop offset="100%" stopColor="#071528" />
        </linearGradient>
        <linearGradient id={walletId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#173864" />
          <stop offset="100%" stopColor="#0F2647" />
        </linearGradient>
        <linearGradient id={greenId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="55%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#34D399" />
        </linearGradient>
        <linearGradient id={arrowId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#6EE7B7" />
        </linearGradient>
        <radialGradient id={glowId} cx="72%" cy="28%" r="48%">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
        </radialGradient>
      </defs>

      {!bare && (
        <>
          <rect x="0" y="0" width="512" height="512" rx="116" fill={`url(#${bgId})`} />
          <rect x="0" y="0" width="512" height="512" rx="116" fill={`url(#${glowId})`} />
        </>
      )}

      {/* Wallet top flap */}
      <path
        d="M126 196V162C126 142.118 142.118 126 162 126H316C335.882 126 352 142.118 352 162V178"
        fill="none"
        stroke="#10B981"
        strokeWidth="18"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.78"
        className={animated ? 'fb-anim-flap' : undefined}
      />

      {/* Wallet body */}
      <rect
        x="92"
        y="182"
        width="328"
        height="226"
        rx="44"
        fill={`url(#${walletId})`}
        stroke={`url(#${greenId})`}
        strokeWidth="18"
        className={animated ? 'fb-anim-wallet' : undefined}
      />

      {/* Financial chart bars inside wallet */}
      <rect
        x="148"
        y="316"
        width="34"
        height="54"
        rx="10"
        fill="#059669"
        className={animated ? 'fb-anim-bar fb-anim-bar-1' : undefined}
      />
      <rect
        x="198"
        y="282"
        width="34"
        height="88"
        rx="10"
        fill="#10B981"
        className={animated ? 'fb-anim-bar fb-anim-bar-2' : undefined}
      />
      <rect
        x="248"
        y="246"
        width="34"
        height="124"
        rx="10"
        fill="#34D399"
        className={animated ? 'fb-anim-bar fb-anim-bar-3' : undefined}
      />

      {/* Wallet clasp */}
      <g className={animated ? 'fb-anim-clasp' : undefined}>
        <rect
          x="322"
          y="264"
          width="106"
          height="68"
          rx="22"
          fill="#059669"
          stroke={bare ? 'none' : '#0B1F3A'}
          strokeWidth={bare ? 0 : 10}
        />
        <circle cx="358" cy="298" r="12" fill="#ECFDF5" />
      </g>

      {/* Upward growth arrow */}
      <g className={animated ? 'fb-anim-arrow-group' : undefined}>
        {!bare && (
          <path
            d="M150 286L218 228L268 250L390 128"
            fill="none"
            stroke="#0B1F3A"
            strokeWidth="34"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        <path
          d="M150 286L218 228L268 250L390 128"
          fill="none"
          stroke={`url(#${arrowId})`}
          strokeWidth="20"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={animated ? 'fb-anim-arrow-path' : undefined}
        />
        {!bare && (
          <path
            d="M332 128H390V186"
            fill="none"
            stroke="#0B1F3A"
            strokeWidth="34"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        <path
          d="M332 128H390V186"
          fill="none"
          stroke="#6EE7B7"
          strokeWidth="20"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={animated ? 'fb-anim-arrow-head' : undefined}
        />
      </g>
    </svg>
  );
};

interface BrandLogoProps {
  size?: number;
  layout?: 'horizontal' | 'stacked';
  theme?: 'light' | 'dark';
  showTagline?: boolean;
  animated?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 40,
  layout = 'horizontal',
  theme = 'light',
  showTagline = false,
  animated = false,
  className = '',
}) => {
  const isDark = theme === 'dark';

  if (layout === 'stacked') {
    return (
      <div className={`flex flex-col items-center text-center gap-3 ${className}`}>
        <BrandLogoMark size={size} animated={animated} className="shrink-0 drop-shadow-lg" />
        <div className="space-y-1">
          <div
            className={`font-display font-extrabold tracking-tight leading-none ${
              size >= 80 ? 'text-3xl sm:text-4xl' : 'text-xl'
            } ${isDark ? 'text-white' : 'text-[#0B1F3A]'}`}
          >
            Finance <span className={isDark ? 'text-emerald-400' : 'text-emerald-600'}>Buddy</span>
          </div>
          {showTagline && (
            <p
              className={`text-xs sm:text-sm font-medium tracking-wide ${
                isDark ? 'text-emerald-200/85' : 'text-slate-600'
              }`}
            >
              {BRAND_TAGLINE}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2.5 min-w-0 ${className}`}>
      <BrandLogoMark size={size} animated={animated} className="shrink-0" />
      <div className="min-w-0">
        <div
          className={`font-display font-extrabold tracking-tight leading-tight whitespace-nowrap truncate ${
            size <= 30 ? 'text-sm' : size <= 38 ? 'text-[15px]' : 'text-base'
          } ${isDark ? 'text-white' : 'text-[#0B1F3A]'}`}
        >
          Finance <span className={isDark ? 'text-emerald-400' : 'text-emerald-600'}>Buddy</span>
        </div>
        {showTagline && (
          <p
            className={`text-[11px] font-medium leading-tight whitespace-nowrap truncate ${
              isDark ? 'text-emerald-200/80' : 'text-slate-500'
            }`}
          >
            {BRAND_TAGLINE}
          </p>
        )}
      </div>
    </div>
  );
};
