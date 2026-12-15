import React from 'react';
import { CompatibilityStatus } from '../services/compatibilityEngine';

interface CompatibilityRingProps {
  score?: number;
  status?: CompatibilityStatus;
  size?: 'sm' | 'md' | 'lg';
  theme?: 'dark' | 'light';
  onClick?: () => void;
  ariaLabel?: string;
  ariaExpanded?: boolean;
  showStatusText?: boolean;
}

export const D10_STATUS_META: Record<
  CompatibilityStatus,
  {
    haloClass: string;
    ringColorClass: string;
    label: string;
    shortLabel: string;
    icon: string;
    badgeTextClass: string;
    pillClass: string;
  }
> = {
  verified: {
    haloClass: 'd10-halo-verified',
    ringColorClass: 'ring-[#10B981]/50',
    label: 'Compatible',
    shortLabel: 'Compatible',
    icon: 'check',
    badgeTextClass: 'text-[#047857]',
    pillClass: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  },
  declared: {
    haloClass: 'd10-halo-declared',
    ringColorClass: 'ring-[#F59E0B]/55',
    label: 'Parcialmente compatible',
    shortLabel: 'Parcial',
    icon: 'contrast',
    badgeTextClass: 'text-[#92400E]',
    pillClass: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  },
  incompatible: {
    haloClass: 'd10-halo-incompatible',
    ringColorClass: 'ring-[#EF4444]/55',
    label: 'Incompatibilidad documentada',
    shortLabel: 'Incompatible',
    icon: 'close',
    badgeTextClass: 'text-[#991B1B]',
    pillClass: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  },
  insufficient: {
    haloClass: 'd10-halo-insufficient',
    ringColorClass: 'ring-[#A1A1AA]/55',
    label: 'Información insuficiente',
    shortLabel: 'Sin datos',
    icon: 'question_mark',
    badgeTextClass: 'text-[#3F3F46]',
    pillClass: 'bg-[#F4F4F5] text-[#3F3F46] border-[#D4D4D8]',
  },
};

export const CompatibilityRing: React.FC<CompatibilityRingProps> = ({
  status = 'insufficient',
  size = 'md',
  theme = 'light',
  onClick,
  ariaLabel,
  ariaExpanded,
  showStatusText = false,
}) => {
  const meta = D10_STATUS_META[status];

  const dims =
    size === 'sm'
      ? 'w-10 h-10'
      : size === 'lg'
        ? 'w-14 h-14'
        : 'w-12 h-12';

  const d10Font =
    size === 'sm'
      ? 'text-[12px]'
      : size === 'lg'
        ? 'text-[16px]'
        : 'text-[14px]';

  const cueSize =
    size === 'sm'
      ? 'w-4 h-4 text-[10px]'
      : size === 'lg'
        ? 'w-5 h-5 text-[12px]'
        : 'w-[18px] h-[18px] text-[11px]';

  const d10TextColor = status === 'declared' ? 'text-[#1F1604]' : 'text-white';
  const defaultAria = `Distintivo D10: ${meta.label}. ${
    onClick ? 'Toca para ver las características documentadas de compatibilidad.' : ''
  }`.trim();

  const badgeCircle = (
    <span className={`relative ${dims} rounded-full inline-flex items-center justify-center shrink-0`}>
      <span
        aria-hidden="true"
        className={`w-full h-full rounded-full ${meta.haloClass} ring-2 ${meta.ringColorClass} flex items-center justify-center`}
      >
        <span className={`font-headline ${d10Font} font-extrabold tracking-tight ${d10TextColor}`}>
          D10
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`absolute -bottom-0.5 -right-0.5 ${cueSize} rounded-full bg-white border border-black/10 shadow-sm flex items-center justify-center`}
      >
        <span className={`material-symbols-outlined font-bold ${meta.badgeTextClass}`} style={{ fontSize: 'inherit' }}>
          {meta.icon}
        </span>
      </span>
    </span>
  );

  if (onClick) {
    if (showStatusText) {
      return (
        <button
          type="button"
          onClick={onClick}
          aria-label={ariaLabel || defaultAria}
          aria-expanded={ariaExpanded}
          className={`inline-flex items-center gap-2 pr-3 pl-1 py-1 rounded-full border transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] ${
            theme === 'dark'
              ? 'bg-[#121214]/90 border-white/15 text-white'
              : 'bg-white border-[#E4E4E7] text-[#121214] shadow-sm'
          }`}
        >
          {badgeCircle}
          <span className="flex flex-col text-left leading-tight">
            <span className="font-headline text-[11.5px] font-bold">
              {meta.label}
            </span>
            <span
              className={`font-body text-[10px] ${
                theme === 'dark' ? 'text-white/75' : 'text-[#5E5E66]'
              }`}
            >
              Ver detalle D10
            </span>
          </span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || defaultAria}
        aria-expanded={ariaExpanded}
        className="relative rounded-full inline-flex items-center justify-center active:scale-95 transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
      >
        {badgeCircle}
      </button>
    );
  }

  return (
    <div
      className="relative rounded-full inline-flex items-center gap-2"
      role="img"
      aria-label={ariaLabel || defaultAria}
    >
      {badgeCircle}
      {showStatusText && (
        <span className={`px-2 py-0.5 rounded-full border font-body text-[11px] font-semibold ${meta.pillClass}`}>
          {meta.label}
        </span>
      )}
    </div>
  );
};
