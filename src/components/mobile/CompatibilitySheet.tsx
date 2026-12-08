import React, { useEffect } from 'react';
import { DiscoveryPlace } from '../../data/diezd10Data';

interface CompatibilitySheetProps {
  place: DiscoveryPlace | null;
  open: boolean;
  variant?: 'feed' | 'profile';
  onClose: () => void;
  onViewProfile?: (placeId: string) => void;
}

export const CompatibilitySheet: React.FC<CompatibilitySheetProps> = ({
  place,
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-d10-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/60"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[390px] bg-white text-[#121214] rounded-t-3xl border-t border-[#E4E4E7] p-4 pb-6 shadow-xl flex flex-col gap-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-7 h-7 rounded-full ${
                variant === 'profile' ? 'bg-[#C81E2B]' : 'bg-[#BE1F23]'
              } text-white font-headline text-[10px] font-bold inline-flex items-center justify-center shrink-0`}
            >
              D10
            </span>
            <div>
              <h2 id="sheet-d10-title" className="font-headline text-[18px] font-bold text-[#121214] leading-tight">
                Compatibilidad D10 · {place.score}%
              </h2>
              <p className="font-body text-[12px] text-[#5E5E66]">
                {place.isDemoMetrics
                  ? `${place.title} · Métrica ilustrativa de demostración`
                  : variant === 'profile'
                  ? 'Recomendación personalizada para ti'
                  : place.title}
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

        <p className="font-body text-[14px] text-[#5E5E66] bg-[#FFF0F1] border border-[#FF4D5A]/20 rounded-xl px-3 py-2">
          {variant === 'profile'
            ? 'Este distintivo es ilustrativo de demostración y refleja afinidad estimada; no es una certificación oficial ni una calificación pública.'
            : place.reasons[0]}
        </p>

        {variant === 'profile' ? (
          <>
            <div className="flex flex-col gap-2">
              <h3 className="font-headline text-[14px] font-semibold text-[#121214]">
                Por qué coincide contigo
              </h3>
              <ul className="flex flex-col gap-1.5 font-body text-[14px] text-[#121214]">
                {place.reasons.map((reason, idx) => (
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

            {place.unconfirmedItems.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <h3 className="font-headline text-[14px] font-semibold text-[#121214]">
                  Por confirmar
                </h3>
                {place.unconfirmedItems.map((item, idx) => (
                  <p key={idx} className="font-body text-[14px] text-[#5E5E66] flex items-start gap-2">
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
          </>
        ) : (
          <ul className="flex flex-col gap-1.5 font-body text-[14px] text-[#121214]">
            <li className="flex items-start gap-2">
              <span className="px-2 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] font-mono text-[11px] font-semibold shrink-0">
                Confirmado
              </span>
              <span>{place.reasons[1] || place.characteristics.accessInfo}</span>
            </li>
            {place.unconfirmedItems[0] && (
              <li className="flex items-start gap-2">
                <span className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] font-mono text-[11px] font-semibold shrink-0">
                  Por confirmar
                </span>
                <span>{place.unconfirmedItems[0]}</span>
              </li>
            )}
          </ul>
        )}

        {onViewProfile && (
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
