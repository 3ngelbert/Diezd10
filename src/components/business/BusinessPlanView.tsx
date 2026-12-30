import React, { useState } from 'react';
import {
  BusinessOrganization,
  BusinessRoleCapabilities,
} from '../../services/businessOrganizationsService';
import {
  formatRetentionLabel,
  PermissionsResolution,
  PLAN_COMPARISON_CATALOG,
  PlanTier,
} from '../../services/permissionsQuotaService';
import { createTestCheckout } from '../../services/privateIntegrationService';

interface BusinessPlanViewProps {
  organization: BusinessOrganization | null;
  permissions: PermissionsResolution;
  roleCapabilities: BusinessRoleCapabilities;
  usePersonalPremiumSpace: boolean;
  onChangeOrganizationPlan: (tier: PlanTier) => void;
  onTogglePersonalPremiumSpace: (usePersonal: boolean) => void;
  onNotify?: (msg: string) => void;
}

export const BusinessPlanView: React.FC<BusinessPlanViewProps> = ({
  organization,
  permissions,
  roleCapabilities,
  usePersonalPremiumSpace,
  onChangeOrganizationPlan,
  onTogglePersonalPremiumSpace,
  onNotify,
}) => {
  const { limits, consumption, remaining } = permissions;
  const activeTier = permissions.plan;
  const [checkoutBusyTier, setCheckoutBusyTier] = useState<PlanTier | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [checkoutPlanLabel, setCheckoutPlanLabel] = useState<string>('');
  const [checkoutNote, setCheckoutNote] = useState<string | null>(null);

  const quotaBars = [
    {
      label: 'Videos originales / mes',
      included: limits.maxOriginalVideosPerMonth,
      consumed: consumption.originalVideosCount,
      reserved: consumption.reservedOriginalVideosCount,
      left: remaining.originalVideos,
    },
    {
      label: 'Minutos originales / mes',
      included: Math.round(limits.maxTotalOriginalSecondsPerMonth / 60),
      consumed: Number((consumption.originalSecondsUsed / 60).toFixed(1)),
      reserved: Number((consumption.reservedOriginalSeconds / 60).toFixed(1)),
      left: Number((remaining.originalSeconds / 60).toFixed(1)),
    },
    {
      label: 'Piezas procesadas / mes',
      included: limits.maxProcessedPiecesPerMonth,
      consumed: consumption.processedPiecesCount,
      reserved: consumption.reservedProcessedPiecesCount,
      left: remaining.processedPieces,
    },
    {
      label: 'Guiones en D10 Speech',
      included: limits.maxScriptsPerMonth,
      consumed: consumption.scriptsCount,
      reserved: consumption.reservedScriptsCount,
      left: remaining.scripts,
    },
    {
      label: 'Voz en off (tope 30% originales)',
      included: limits.maxVoiceoverOriginalsPerMonth,
      consumed: consumption.voiceoverOriginalsUsed,
      reserved: consumption.reservedVoiceoverOriginalsCount,
      left: remaining.voiceoverOriginals,
    },
    {
      label: 'Consultas internas de conocimiento',
      included: limits.maxInternalQueriesPerMonth,
      consumed: consumption.internalQueriesUsed,
      reserved: 0,
      left: remaining.internalQueries,
    },
  ];

  const handleSelectPlan = async (tier: PlanTier) => {
    if (!roleCapabilities.canManagePlan) {
      onNotify?.('Solo el rol Propietario puede gestionar cambios de plan.');
      return;
    }

    setCheckoutUrl(null);
    setCheckoutNote(null);

    if (tier !== 'free') {
      setCheckoutBusyTier(tier);
      try {
        const targetOrgId =
          tier === 'personal_premium'
            ? permissions.context.ownerUserId || permissions.context.spaceId
            : organization?.id || permissions.context.organizationId || permissions.context.spaceId;
        const res = await createTestCheckout({
          organizationId: targetOrgId,
          planCode: tier,
          requestId: crypto.randomUUID(),
        });
        if (res.ok && res.data?.url) {
          setCheckoutUrl(res.data.url);
          setCheckoutPlanLabel(tier);
          onNotify?.(`Sesión Stripe (modo prueba) lista para ${tier}.`);
          return;
        }
        if (res.error?.message) {
          setCheckoutNote(
            `${res.error.message} · Vista de cuotas actualizada localmente para evaluación.`
          );
        }
      } finally {
        setCheckoutBusyTier(null);
      }
    }

    if (tier === 'personal_premium') {
      onTogglePersonalPremiumSpace(true);
      onNotify?.('Espacio personal Personal Premium activado en D10 Business.');
      return;
    }
    if (usePersonalPremiumSpace) {
      onTogglePersonalPremiumSpace(false);
    }
    onChangeOrganizationPlan(tier);
    onNotify?.(`Plan actualizado a "${tier}".`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-headline text-[20px] font-bold text-[#121214]">
            Suscripción y cuotas del espacio
          </h2>
          <p className="font-body text-[13px] text-[#5E5E66]">
            Separación estricta entre cuenta personal y organización comercial. Pagos habilitados vía Stripe en modo de prueba (test mode).
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#EAF7F0] border border-[#A7F3D0] font-mono text-[11px] font-semibold text-[#065F46] w-fit">
          Stripe · Modo de prueba activo
        </span>
      </div>

      {checkoutUrl && (
        <div
          role="status"
          className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="text-[13px] text-[#065F46]">
            <strong>Checkout Stripe (test mode) preparado</strong> para el plan{' '}
            <code>{checkoutPlanLabel}</code>.
          </div>
          <a
            href={checkoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-xl bg-[#065F46] text-white text-[12.5px] font-semibold hover:opacity-90"
          >
            Continuar a Stripe (modo prueba)
          </a>
        </div>
      )}

      {checkoutNote && (
        <div
          role="status"
          className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] px-4 py-3 text-[12.5px] text-[#52525B]"
        >
          {checkoutNote}
        </div>
      )}

      {/* Plan activo + responsable de facturación */}
      <section className="bg-white rounded-2xl border border-[#E4E4E7] p-5 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full bg-[#121214] text-white font-mono text-[10.5px] font-semibold">
              {usePersonalPremiumSpace ? 'Espacio Personal Premium' : 'Espacio Organizacional'}
            </span>
            <span className="font-mono text-[11px] text-[#5E5E66]">
              ID de cuota: {permissions.context.spaceId}
            </span>
          </div>
          <h3 className="font-headline text-[22px] font-extrabold text-[#121214]">
            Plan activo: {permissions.planLabel}
          </h3>
          <p className="font-body text-[13px] text-[#5E5E66]">
            Responsable actual: <strong>{organization?.name || permissions.context.spaceLabel}</strong> · Retención de piezas finales: <strong>{formatRetentionLabel(limits)}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!roleCapabilities.canManagePlan}
            onClick={() => onTogglePersonalPremiumSpace(!usePersonalPremiumSpace)}
            className={`px-3.5 py-2 rounded-xl border text-[12.5px] font-semibold transition-colors disabled:opacity-45 ${
              usePersonalPremiumSpace
                ? 'bg-[#FFF0F1] border-[#FF4D5A] text-[#BE1F23]'
                : 'bg-[#F7F7F8] border-[#E4E4E7] text-[#121214]'
            }`}
          >
            {usePersonalPremiumSpace
              ? 'Volver al plan de la organización'
              : 'Cambiar a Personal Premium'}
          </button>
        </div>
      </section>

      {/* Consumo detallado: incluido / consumido / reservado / restante */}
      <section className="bg-white rounded-2xl border border-[#E4E4E7] p-5 shadow-sm space-y-4">
        <div>
          <h3 className="font-headline text-[16px] font-bold text-[#121214]">
            Consumo mensual en vivo ({consumption.month})
          </h3>
          <p className="font-body text-[12px] text-[#5E5E66]">
            Desglose exacto de capacidad incluida, consumida, reservada y disponible para este espacio.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {quotaBars.map((item) => {
            const pct =
              item.included > 0
                ? Math.min(100, Math.round(((item.consumed + item.reserved) / item.included) * 100))
                : 0;
            return (
              <div
                key={item.label}
                className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-body text-[12.5px] font-semibold text-[#121214]">
                    {item.label}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#121214] tabular-nums">
                    {item.left} disp.
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#E4E4E7] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      pct >= 90 ? 'bg-[#BE1F23]' : 'bg-[#FF4D5A]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 text-[10.5px] font-mono text-[#5E5E66] pt-0.5">
                  <span>Inc: {item.included}</span>
                  <span className="text-center">Usado: {item.consumed}</span>
                  <span className="text-right">Res: {item.reserved}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Catálogo comparativo + Stripe Test Checkout */}
      <section className="space-y-3">
        <div>
          <h3 className="font-headline text-[16px] font-bold text-[#121214]">
            Comparación de planes y suscripción
          </h3>
          <p className="font-body text-[12.5px] text-[#5E5E66]">
            Selecciona un plan para iniciar el flujo de Stripe en modo de prueba o ajustar la vista de cuotas (voz en off 30%, traducción EN, branding y asistente omnicanal).
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3.5">
          {PLAN_COMPARISON_CATALOG.map((row) => {
            const isActive = activeTier === row.tier;
            const isBusy = checkoutBusyTier === row.tier;
            return (
              <article
                key={row.tier}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 shadow-sm ${
                  isActive
                    ? 'bg-[#FFF0F1]/45 border-[#FF4D5A]'
                    : 'bg-white border-[#E4E4E7]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-mono text-[10px] uppercase text-[#5E5E66]">
                      {row.phaseLabel}
                    </span>
                    {row.badgeText && (
                      <span className="px-2 py-0.5 rounded bg-[#121214] text-white font-mono text-[9.5px] font-semibold">
                        {row.badgeText}
                      </span>
                    )}
                  </div>
                  <h4 className="font-headline text-[16px] font-bold text-[#121214]">
                    {row.name}
                  </h4>
                  <p className="font-headline text-[18px] font-extrabold text-[#BE1F23]">
                    {row.monthlyPriceLabel}
                  </p>
                  <p className="font-body text-[11px] text-[#5E5E66]">
                    {row.contextScope}
                  </p>
                  <ul className="space-y-1.5 pt-2 border-t border-[#E4E4E7]">
                    {row.highlights.map((h) => (
                      <li key={h} className="font-body text-[11.5px] text-[#27272C] leading-snug">
                        • {h}
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={!roleCapabilities.canManagePlan || isActive || isBusy}
                  onClick={() => {
                    void handleSelectPlan(row.tier);
                  }}
                  className={`w-full py-2 rounded-xl text-[12px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] cursor-default'
                      : 'bg-[#121214] hover:bg-[#27272C] text-white disabled:opacity-45'
                  }`}
                >
                  {isActive
                    ? 'Plan activo'
                    : isBusy
                      ? 'Preparando Stripe...'
                      : row.tier === 'free'
                        ? 'Cambiar a Free'
                        : 'Activar con Stripe (prueba)'}
                </button>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
