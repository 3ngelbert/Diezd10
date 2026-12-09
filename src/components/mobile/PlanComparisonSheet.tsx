import React, { useEffect } from 'react';
import {
  PLAN_COMPARISON_CATALOG,
  PlanTier,
} from '../../services/permissionsQuotaService';

interface PlanComparisonSheetProps {
  open: boolean;
  currentPlan: PlanTier;
  onSelectDemoPlan?: (tier: PlanTier) => void;
  onClose: () => void;
}

export const PlanComparisonSheet: React.FC<PlanComparisonSheetProps> = ({
  open,
  currentPlan,
  onSelectDemoPlan,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-comparison-title"
      data-no-gesture="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/75"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[460px] bg-white text-[#121214] rounded-t-[24px] border-t border-[#E4E4E7] shadow-2xl flex flex-col max-h-[88dvh]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <header className="px-4 pt-4 pb-3 border-b border-[#E4E4E7] flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2
              id="plan-comparison-title"
              className="font-headline text-[18px] font-extrabold text-[#121214]"
            >
              Planes y cuotas mensuales Diezd10
            </h2>
            <p className="font-body text-[12px] text-[#5E5E66]">
              Espacios personales independientes de las organizaciones D10 Business
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar comparación de planes"
            className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {PLAN_COMPARISON_CATALOG.map((row) => {
            const isCurrent = row.tier === currentPlan;
            return (
              <section
                key={row.tier}
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  isCurrent
                    ? 'border-[#FF4D5A] bg-[#FFF0F1]/40'
                    : 'border-[#E4E4E7] bg-[#FAFAFB]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-white border border-[#E4E4E7] font-mono text-[9.5px] font-semibold text-[#52525B]">
                        {row.phaseLabel}
                      </span>
                      {row.badgeText && (
                        <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] font-mono text-[9.5px] font-semibold">
                          {row.badgeText}
                        </span>
                      )}
                    </div>
                    <h3 className="font-headline text-[16px] font-extrabold text-[#121214] mt-1">
                      {row.name}
                    </h3>
                    <p className="font-body text-[11px] text-[#5E5E66]">
                      {row.contextScope}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-body text-[12.5px] font-bold text-[#121214] block">
                      {row.monthlyPriceLabel}
                    </span>
                    {isCurrent && (
                      <span className="inline-block mt-1 px-2 py-0.5 rounded bg-[#FF4D5A] text-white font-mono text-[10px] font-semibold">
                        Activo ahora
                      </span>
                    )}
                  </div>
                </div>

                <ul className="space-y-1.5">
                  {row.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 font-body text-[12px] text-[#27272C]"
                    >
                      <span
                        className="material-symbols-outlined text-[15px] text-[#065F46] mt-0.5 shrink-0"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                {onSelectDemoPlan && !isCurrent && (
                  <button
                    type="button"
                    onClick={() => onSelectDemoPlan(row.tier)}
                    className="w-full py-2 rounded-xl bg-[#121214] text-white font-body text-[12px] font-semibold hover:bg-[#252529]"
                  >
                    Simular {row.name} en vista previa
                  </button>
                )}
              </section>
            );
          })}

          <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] p-3 text-[11.5px] font-body text-[#5E5E66]">
            En esta demostración no existen cobros reales ni Stripe activo. Los límites de voz en off corresponden al tope máximo del 30% de originales mensuales en planes de pago; si un establecimiento te comparte su asistente privado, su consumo pertenece al espacio propietario.
          </div>
        </div>
      </div>
    </div>
  );
};
