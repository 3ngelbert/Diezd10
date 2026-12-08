import React from 'react';

interface CompatibilityRingProps {
  score: number;
  size?: 'sm' | 'md' | 'lg';
  theme?: 'dark' | 'light';
  onClick?: () => void;
  ariaLabel?: string;
  ariaExpanded?: boolean;
}

export const CompatibilityRing: React.FC<CompatibilityRingProps> = ({
  score,
  size = 'md',
  theme = 'light',
  onClick,
  ariaLabel,
  ariaExpanded,
}) => {
  const circumference = 94.25;
  const clamped = Math.max(0, Math.min(100, score));
  const offset = +(circumference * (1 - clamped / 100)).toFixed(2);

  const dims =
    size === 'sm'
      ? 'w-12 h-12'
      : size === 'lg'
        ? 'w-14 h-14'
        : 'w-[52px] h-[52px]';

  const trackColor = theme === 'dark' ? 'rgba(255,255,255,0.2)' : '#E4E4E7';
  const textColor = theme === 'dark' ? 'text-white' : 'text-[#121214]';

  const content = (
    <div className={`relative ${dims} flex items-center justify-center`}>
      <svg viewBox="0 0 36 36" className={`${dims} -rotate-90`} aria-hidden="true">
        <circle
          cx="18"
          cy="18"
          r="15"
          fill="none"
          stroke={trackColor}
          strokeWidth="3"
        />
        <circle
          cx="18"
          cy="18"
          r="15"
          fill="none"
          stroke="#FF4D5A"
          strokeWidth="3"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span
          className={`font-headline ${size === 'sm' ? 'text-[10.5px]' : 'text-[11px]'} font-extrabold ${textColor} tracking-tight`}
        >
          D10
        </span>
        <span
          className={`font-mono ${size === 'sm' ? 'text-[10.5px]' : size === 'lg' ? 'text-[12px]' : 'text-[10.5px]'} font-semibold ${textColor} tabular-nums`}
        >
          {clamped}%
        </span>
      </span>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || `${clamped}% de compatibilidad D10`}
        aria-expanded={ariaExpanded}
        className={`${theme === 'dark' ? 'd10-ring-halo bg-[#121214]/80' : 'shadow-sm bg-white'} relative rounded-full flex items-center justify-center active:scale-95 transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className="relative flex items-center justify-center"
      aria-label={ariaLabel || `${clamped}% de compatibilidad personal D10`}
    >
      {content}
    </div>
  );
};
