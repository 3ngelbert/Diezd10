import React, { useEffect, useState } from 'react';
import { D10_IMAGES } from '../../data/diezd10Data';
import { CompatibilityStatus } from '../../services/compatibilityEngine';

interface TemporalDistintivoD10Props {
  triggerKey: string;
  score: number;
  compatibilityStatusLabel?: string;
  compatibilityStatus?: CompatibilityStatus;
  verifiedInfoStatus?: 'verified' | 'pending';
  subtitle?: string;
  onOpenDetails: () => void;
}

export const TemporalDistintivoD10: React.FC<TemporalDistintivoD10Props> = ({
  triggerKey,
  score,
  compatibilityStatusLabel = 'Compatibilidad declarada',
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

  const verifiedText =
    verifiedInfoStatus === 'verified'
      ? 'Información verificada'
      : 'Info pendiente de verificar';

  return (
    <button
      type="button"
      onClick={onOpenDetails}
      aria-haspopup="dialog"
      aria-label={`Compatibilidad ${score}% (${compatibilityStatusLabel}). ${verifiedText}. Toca para abrir detalles.`}
      className={`d10-capsule inline-flex items-center gap-2 h-11 px-2.5 pr-3 rounded-full border border-[#FFADB5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] ${
        fadingOut
          ? 'opacity-0 scale-95 pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
    >
      <span className="d10-circle w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0">
        <img
          src={D10_IMAGES.logoD10}
          alt="D10"
          referrerPolicy="no-referrer"
          className="w-[16px] h-auto object-contain brightness-0 invert"
        />
      </span>
      <span className="flex flex-col text-left leading-none gap-0.5 min-w-0">
        <span className="font-body text-[11px] font-bold text-[#202024] whitespace-nowrap">
          {compatibilityStatusLabel} · {score}%
        </span>
        <span className="font-body text-[10px] font-medium text-[#95545C] truncate max-w-[190px]">
          {subtitle ? `${verifiedText} · ${subtitle}` : verifiedText}
        </span>
      </span>
    </button>
  );
};
