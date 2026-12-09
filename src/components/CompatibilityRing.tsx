import React from 'react';
import { CompatibilityStatus } from '../services/compatibilityEngine';

interface CompatibilityRingProps {
  score: number;
  status?: CompatibilityStatus;
  size?: 'sm' | 'md' | 'lg';
  theme?: 'dark' | 'light';
  onClick?: () => void;
  ariaLabel?: string;
  ariaExpanded?: boolean;
}

const STATUS_STROKE: Record<CompatibilityStatus, string> = {
  verified: '#FF4D5A',
  declared: '#FF4D5A',
  insufficient: '#D97706',
  incompatible: '#71717A',
};

const STATUS_SHORT_TEXT: Record<CompatibilityStatus, string> = {
  verified: 'Verif.',
  declared: 'Decl.',
  insufficient: 'Insuf.',
  incompatible: 'Incomp.',
};

export const CompatibilityRing: React.FC<CompatibilityRingProps> = ({
  score,
  status = 'declared',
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
  const ringStroke = STATUS_STROKE[status];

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
          stroke={ringStroke}
          strokeWidth="3"
          strokeDasharray={status === 'insufficient' ? '4 2.5' : circumference}
          strokeDashoffset={status === 'insufficient' ? 0 : offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span
          className={`font-headline ${size === 'sm' ? 'text-[10px]' : 'text-[10.5px]'} font-extrabold ${textColor} tracking-tight`}
        >
          D10
        </span>
        <span
          className={`font-mono ${size === 'sm' ? 'text-[10px]' : size === 'lg' ? 'text-[11.5px]' : 'text-[10px]'} font-semibold ${textColor} tabular-nums`}
        >
          {clamped}%
        </span>
        {size === 'lg' && (
          <span className="font-body text-[7.5px] font-semibold text-[#52525B] leading-none mt-0.5">
            {STATUS_SHORT_TEXT[status]}
          </span>
        )}
      </span>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || `${clamped}% de compatibilidad D10 (${STATUS_SHORT_TEXT[status]})`}
        aria-expanded={ariaExpanded}
        className={`${theme === 'dark' ? 'd10-ring-halo bg-[#121214]/80' : 'd10-ring-halo bg-white'} relative rounded-full flex items-center justify-center active:scale-95 transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className="d10-ring-halo rounded-full relative flex items-center justify-center"
      aria-label={ariaLabel || `${clamped}% de compatibilidad personal D10`}
    >
      {content}
    </div>
  );
};
