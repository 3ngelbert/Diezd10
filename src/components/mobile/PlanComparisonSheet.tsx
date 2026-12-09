import React, { useEffect } from 'react';
import {
  PLAN_COMPARISON_CATALOG,
  PlanTier,
} from '../../services/permissionsQuotaService';

interface PlanComparisonSheetProps {
  open: boolean;
  currentPlan: PlanTier;
  onClose: () => void;
}

export const PlanComparisonSheet: React.FC<PlanComparisonSheetProps> = ({
  open,
  currentPlan,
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
              Comparación de planes Diezd10
            </h2>
            <p className="font-body text-[12px] text-[#5E5E66]">
              Espacios personales separados de los planes comerciales de D10 Business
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
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#5E5E66]">
                      {row.contextScope}
                    </p>
                    <h3 className="font-headline text-[16px] font-extrabold text-[#121214]">
                      {row.name}
                    </h3>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-body text-[12px] font-bold text-[#121214] block">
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
              </section>
            );
          })}

          <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] p-3 text-[11.5px] font-body text-[#5E5E66]">
            En este Bloque 01 no se procesan cobros reales ni Stripe. Si un establecimiento te comparte su asistente privado, el consumo pertenece al espacio propietario sin exigirte contratar un plan comercial.
          </div>
        </div>
      </div>
    </div>
  );
};
