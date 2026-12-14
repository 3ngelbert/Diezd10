import React, { useEffect } from 'react';
import { DiscoveryPlace } from '../../data/diezd10Data';
import {
  CompatibilityStatus,
  PlaceCompatibilityEvaluation,
} from '../../services/compatibilityEngine';

interface CompatibilitySheetProps {
  place: DiscoveryPlace | null;
  evaluation?: PlaceCompatibilityEvaluation | null;
  activeProfileName?: string;
  open: boolean;
  variant?: 'feed' | 'profile';
  onClose: () => void;
  onViewProfile?: (placeId: string) => void;
}

const STATUS_BADGE_STYLE: Record<
  CompatibilityStatus,
  { bg: string; text: string; icon: string }
> = {
  verified: { bg: 'bg-[#ECFDF5]', text: 'text-[#065F46]', icon: 'verified' },
  declared: { bg: 'bg-[#FFF0F1]', text: 'text-[#BE1F23]', icon: 'info' },
  insufficient: { bg: 'bg-[#FEF3C7]', text: 'text-[#92400E]', icon: 'help' },
  incompatible: { bg: 'bg-[#FEF2F2]', text: 'text-[#991B1B]', icon: 'block' },
};

export const CompatibilitySheet: React.FC<CompatibilitySheetProps> = ({
  place,
  evaluation,
  activeProfileName = 'Solo',
  open,
  variant = 'feed',
  onClose,
  onViewProfile,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !place) return null;

  const score = evaluation?.score ?? place.score;
  const status = evaluation?.status ?? (place.characteristics.accessConfirmed ? 'verified' : 'declared');
  const statusLabel = evaluation?.statusLabel ?? 'Compatibilidad declarada';
  const statusDescription =
    evaluation?.statusDescription ??
    'Afinidad estimada de demostración según tus preferencias actuales.';
  const verifiedInfoStatus =
    evaluation?.verifiedInfoStatus ??
    (place.characteristics.accessConfirmed ? 'verified' : 'pending');
  const verifiedInfoLabel =
    evaluation?.verifiedInfoLabel ??
    (place.characteristics.accessConfirmed
      ? 'Distintivo D10 · Información de acceso confirmada'
      : 'Información del sitio pendiente de verificación');
  const reasons = evaluation?.reasons ?? place.reasons;
  const unconfirmedItems = evaluation?.unconfirmedItems ?? place.unconfirmedItems;
  const gaps = evaluation?.gaps ?? [];
  const badgeStyle = STATUS_BADGE_STYLE[status];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-d10-title"
      data-no-gesture="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/65"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[460px] bg-white text-[#121214] rounded-t-3xl border-t border-[#E4E4E7] p-4 pb-6 shadow-xl flex flex-col gap-3.5 max-h-[88dvh] overflow-y-auto"
        style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="d10-ring-halo w-9 h-9 rounded-full bg-[#BE1F23] text-white font-headline text-[11px] font-bold inline-flex items-center justify-center shrink-0">
              D10
            </span>
            <div>
              <h2
                id="sheet-d10-title"
                className="font-headline text-[18px] font-bold text-[#121214] leading-tight"
              >
                {status === 'insufficient'
                  ? 'Compatibilidad pendiente de confirmar'
                  : `Compatibilidad personal · ${score}%`}
              </h2>
              <p className="font-body text-[12px] text-[#5E5E66]">
                {place.title} · Perfil activo: <strong>{activeProfileName}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle de compatibilidad"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Estado de compatibilidad personal (4 estados distintos) */}
        <div className={`rounded-xl px-3 py-2.5 space-y-1 ${badgeStyle.bg}`}>
          <div className={`flex items-center gap-1.5 font-headline text-[13px] font-bold ${badgeStyle.text}`}>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {badgeStyle.icon}
            </span>
            <span>{statusLabel}</span>
          </div>
          <p className={`font-body text-[12.5px] ${badgeStyle.text}`}>
            {statusDescription}
          </p>
        </div>

        {/* Separación explícita: Distintivo D10 de información verificada vs Compatibilidad personal */}
        <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2.5 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-headline text-[12px] font-bold text-[#121214]">
              Estado de verificación del lugar
            </span>
            <span
              className={`px-2 py-0.5 rounded font-mono text-[10.5px] font-semibold ${
                verifiedInfoStatus === 'verified'
                  ? 'bg-[#ECFDF5] text-[#065F46]'
                  : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              {verifiedInfoStatus === 'verified' ? 'Verificado' : 'Pendiente'}
            </span>
          </div>
          <p className="font-body text-[12px] text-[#52525B]">{verifiedInfoLabel}</p>
          <p className="font-body text-[11px] text-[#5E5E66]">
            Nota: tu compatibilidad personal depende de tu perfil y preferencias; no equivale al distintivo de información verificada del lugar.
          </p>
        </div>

        {gaps.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <h3 className="font-headline text-[14px] font-semibold text-[#991B1B]">
              Incompatibilidades o datos faltantes
            </h3>
            <ul className="flex flex-col gap-1.5 font-body text-[13px] text-[#121214]">
              {gaps.map((gap, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span
                    className="material-symbols-outlined text-[16px] text-[#DC2626] mt-0.5 shrink-0"
                    aria-hidden="true"
                  >
                    error_outline
                  </span>
                  <span>{gap}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <h3 className="font-headline text-[14px] font-semibold text-[#121214]">
            Por qué coincide con tu perfil
          </h3>
          <ul className="flex flex-col gap-1.5 font-body text-[13px] text-[#121214]">
            {reasons.map((reason, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span
                  className="material-symbols-outlined text-[16px] text-[#065F46] mt-0.5 shrink-0"
                  aria-hidden="true"
                >
                  check_circle
                </span>
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </div>

        {unconfirmedItems.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <h3 className="font-headline text-[14px] font-semibold text-[#121214]">
              Información por confirmar
            </h3>
            {unconfirmedItems.map((item, idx) => (
              <p key={idx} className="font-body text-[13px] text-[#5E5E66] flex items-start gap-2">
                <span
                  className="material-symbols-outlined text-[16px] text-[#92400E] mt-0.5 shrink-0"
                  aria-hidden="true"
                >
                  help
                </span>
                <span>{item}</span>
              </p>
            ))}
          </div>
        )}

        {variant === 'feed' && onViewProfile && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onViewProfile(place.id);
            }}
            className="mt-1 w-full py-2.5 rounded-xl bg-[#121214] text-white text-[13px] font-semibold hover:bg-[#252529] transition-colors"
          >
            Abrir perfil público completo
          </button>
        )}
      </div>
    </div>
  );
};
