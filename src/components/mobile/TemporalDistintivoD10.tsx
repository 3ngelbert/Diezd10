import React, { useEffect, useState } from 'react';
import { CompatibilityStatus } from '../../services/compatibilityEngine';
import { D10_STATUS_META } from '../CompatibilityRing';

interface TemporalDistintivoD10Props {
  triggerKey: string;
  score?: number;
  compatibilityStatusLabel?: string;
  compatibilityStatus?: CompatibilityStatus;
  verifiedInfoStatus?: 'verified' | 'pending';
  subtitle?: string;
  onOpenDetails: () => void;
}

export const TemporalDistintivoD10: React.FC<TemporalDistintivoD10Props> = ({
  triggerKey,
  compatibilityStatusLabel,
  compatibilityStatus = 'insufficient',
  verifiedInfoStatus = 'pending',
  subtitle,
  onOpenDetails,
}) => {
  const [rendered, setRendered] = useState(true);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    setRendered(true);
    setFadingOut(false);

    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, 2000);

    const hideTimer = window.setTimeout(() => {
      setRendered(false);
    }, 2280);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [triggerKey]);

  if (!rendered) return null;

  const meta = D10_STATUS_META[compatibilityStatus];
  const resolvedLabel = compatibilityStatusLabel || meta.label;
  const verifiedText =
    verifiedInfoStatus === 'verified'
      ? 'Información verificada'
      : 'Info pendiente de verificar';

  return (
    <button
      type="button"
      onClick={onOpenDetails}
      aria-haspopup="dialog"
      aria-label={`Distintivo D10: ${resolvedLabel}. ${verifiedText}. Toca para ver las características documentadas.`}
      className={`inline-flex items-center gap-2 h-11 px-2 pr-3 rounded-full border shadow-md bg-white/95 backdrop-blur-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] ${
        fadingOut
          ? 'opacity-0 scale-95 pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
    >
      <span
        aria-hidden="true"
        className={`relative w-7 h-7 rounded-full ${meta.haloClass} inline-flex items-center justify-center shrink-0`}
      >
        <span
          className={`font-headline text-[9.5px] font-extrabold ${
            compatibilityStatus === 'declared' ? 'text-[#1F1604]' : 'text-white'
          }`}
        >
          D10
        </span>
      </span>
      <span className="flex flex-col text-left leading-none gap-0.5 min-w-0">
        <span className="font-body text-[11px] font-bold text-[#202024] whitespace-nowrap inline-flex items-center gap-1">
          <span className={`material-symbols-outlined text-[12px] ${meta.badgeTextClass}`} aria-hidden="true">
            {meta.icon}
          </span>
          <span>{resolvedLabel}</span>
        </span>
        <span className="font-body text-[10px] font-medium text-[#5E5E66] truncate max-w-[190px]">
          {subtitle ? `${verifiedText} · ${subtitle}` : verifiedText}
        </span>
      </span>
    </button>
  );
};
