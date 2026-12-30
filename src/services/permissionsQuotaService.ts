export type PlanTier =
  | 'free'
  | 'essential'
  | 'business'
  | 'growth'
  | 'personal_premium';

export type WorkspaceContextType = 'personal' | 'organization' | 'authorized_profile';
export type LaunchPhase = 'block_01_local_demo' | 'block_02_commercial_preview';

export interface WorkspaceContext {
  type: WorkspaceContextType;
  spaceId: string;
  spaceLabel: string;
  organizationId?: string;
  authorizedProfileId?: string;
  ownerUserId?: string;
}

export interface QuotaLimits {
  maxOriginalVideosPerMonth: number;
  maxOriginalSeconds: number;
  maxTotalOriginalSecondsPerMonth: number;
  maxProcessedPiecesPerMonth: number;
  maxScriptsPerMonth: number;
  maxVoiceoverOriginalsPerMonth: number;
  maxVoiceoverMinutesPerMonth: number;
  maxPrivateAssistants: number;
  maxInternalQueriesPerMonth: number;
  maxContacts: number;
  maxCampaignContactsPerMonth: number;
  maxCommercialRepliesPerMonth: number;
  finalVideoRetentionMonths: number;
  finalVideoRetentionDays?: number;
}

export interface QuotaConsumption {
  schemaVersion?: number;
  month: string;
  originalVideosCount: number;
  originalSecondsUsed: number;
  processedPiecesCount: number;
  scriptsCount: number;
  voiceoverOriginalsUsed: number;
  voiceoverMinutesUsed: number;
  internalQueriesUsed: number;
  reservedOriginalVideosCount: number;
  reservedOriginalSeconds: number;
  reservedProcessedPiecesCount: number;
  reservedScriptsCount: number;
  reservedVoiceoverOriginalsCount: number;
  countedOriginalDraftIds: string[];
  countedProcessedDraftIds: string[];
  countedScriptIds: string[];
  countedVoiceoverScriptIds: string[];
  reservedIds: string[];
}

export interface RemainingQuota {
  originalVideos: number;
  originalSeconds: number;
  processedPieces: number;
  scripts: number;
  voiceoverOriginals: number;
  voiceoverMinutes: number;
  internalQueries: number;
}

export interface FeaturePermissions {
  canUseVideosStudio: boolean;
  canUseSpeechStudio: boolean;
  canViewPersonalResults: boolean;
  canViewBusinessResults: boolean;
  canUseVoiceoverGeneration: boolean;
  canAdminPrivateAssistants: boolean;
  canAdminPrivateKnowledge: boolean;
  canAdminOmnichannelBot: boolean;
  canUseAuthorizedSharedAssistants: boolean;
  voiceoverUnavailableReason?: string;
}

export type QuotaFeatureKey =
  | 'videosStudio'
  | 'speechStudio'
  | 'personalResults'
  | 'businessResults'
  | 'voiceoverGeneration'
  | 'privateAssistantsAdmin'
  | 'privateKnowledge'
  | 'omnichannelBot'
  | 'sharedAssistantsConsult';

export type QuotaActionKey =
  | 'original_video'
  | 'processed_piece'
  | 'script'
  | 'voiceover_original'
  | 'internal_query';

export interface PermissionsResolution {
  identityLabel: string;
  isRegistered: boolean;
  context: WorkspaceContext;
  plan: PlanTier;
  planLabel: string;
  launchPhase: LaunchPhase;
  voiceoverServiceEnabled: boolean;
  limits: QuotaLimits;
  consumption: QuotaConsumption;
  remaining: RemainingQuota;
  permissions: FeaturePermissions;
  isDemoPreviewMode: boolean;
}

export interface PlanComparisonRow {
  tier: PlanTier;
  name: string;
  contextScope: string;
  monthlyPriceLabel: string;
  monthlyPriceMxn: number;
  phaseLabel: string;
  badgeText?: string;
  highlights: string[];
}

const QUOTA_STORAGE_KEY = 'd10_permissions_quota_v1';
const DEMO_PREVIEW_STORAGE_KEY = 'd10_studio_demo_preview_v1';

export function getCurrentQuotaMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function computeVoiceoverOriginalsCap(originalVideosLimit: number, isFree: boolean): number {
  if (isFree) return 0;
  return Math.floor(originalVideosLimit * 0.3);
}

export function formatRetentionLabel(limits: Pick<QuotaLimits, 'finalVideoRetentionMonths' | 'finalVideoRetentionDays'>): string {
  if (typeof limits.finalVideoRetentionDays === 'number' && limits.finalVideoRetentionDays > 0 && limits.finalVideoRetentionDays < 30) {
    return `${limits.finalVideoRetentionDays} días`;
  }
  const months = Math.max(1, limits.finalVideoRetentionMonths || 6);
  return months === 1 ? '1 mes' : `${months} meses`;
}

export const PLAN_LIMITS_BY_TIER: Record<PlanTier, QuotaLimits> = {
  free: {
    maxOriginalVideosPerMonth: 2,
    maxOriginalSeconds: 60,
    maxTotalOriginalSecondsPerMonth: 120,
    maxProcessedPiecesPerMonth: 2,
    maxScriptsPerMonth: 2,
    maxVoiceoverOriginalsPerMonth: 0,
    maxVoiceoverMinutesPerMonth: 0,
    maxPrivateAssistants: 0,
    maxInternalQueriesPerMonth: 0,
    maxContacts: 0,
    maxCampaignContactsPerMonth: 0,
    maxCommercialRepliesPerMonth: 0,
    finalVideoRetentionMonths: 0,
    finalVideoRetentionDays: 7,
  },
  essential: {
    maxOriginalVideosPerMonth: 8,
    maxOriginalSeconds: 180,
    maxTotalOriginalSecondsPerMonth: 1200, // 20 min
    maxProcessedPiecesPerMonth: 16,
    maxScriptsPerMonth: 16,
    maxVoiceoverOriginalsPerMonth: computeVoiceoverOriginalsCap(8, false), // 2
    maxVoiceoverMinutesPerMonth: 6,
    maxPrivateAssistants: 0,
    maxInternalQueriesPerMonth: 0,
    maxContacts: 0,
    maxCampaignContactsPerMonth: 0,
    maxCommercialRepliesPerMonth: 0,
    finalVideoRetentionMonths: 6,
    finalVideoRetentionDays: 180,
  },
  business: {
    maxOriginalVideosPerMonth: 16,
    maxOriginalSeconds: 180,
    maxTotalOriginalSecondsPerMonth: 2700, // 45 min
    maxProcessedPiecesPerMonth: 32,
    maxScriptsPerMonth: 32,
    maxVoiceoverOriginalsPerMonth: computeVoiceoverOriginalsCap(16, false), // 4
    maxVoiceoverMinutesPerMonth: 14,
    maxPrivateAssistants: 0,
    maxInternalQueriesPerMonth: 0,
    maxContacts: 0,
    maxCampaignContactsPerMonth: 0,
    maxCommercialRepliesPerMonth: 0,
    finalVideoRetentionMonths: 6,
    finalVideoRetentionDays: 180,
  },
  growth: {
    maxOriginalVideosPerMonth: 24,
    maxOriginalSeconds: 180,
    maxTotalOriginalSecondsPerMonth: 5400, // 90 min
    maxProcessedPiecesPerMonth: 48,
    maxScriptsPerMonth: 60,
    maxVoiceoverOriginalsPerMonth: computeVoiceoverOriginalsCap(24, false), // 7
    maxVoiceoverMinutesPerMonth: 27,
    maxPrivateAssistants: 3,
    maxInternalQueriesPerMonth: 200,
    maxContacts: 2000,
    maxCampaignContactsPerMonth: 500,
    maxCommercialRepliesPerMonth: 1500,
    finalVideoRetentionMonths: 6,
    finalVideoRetentionDays: 180,
  },
  personal_premium: {
    maxOriginalVideosPerMonth: 24,
    maxOriginalSeconds: 180,
    maxTotalOriginalSecondsPerMonth: 5400, // 90 min (exacta paridad con Growth)
    maxProcessedPiecesPerMonth: 48,
    maxScriptsPerMonth: 60,
    maxVoiceoverOriginalsPerMonth: computeVoiceoverOriginalsCap(24, false), // 7
    maxVoiceoverMinutesPerMonth: 27,
    maxPrivateAssistants: 3,
    maxInternalQueriesPerMonth: 200,
    maxContacts: 2000,
    maxCampaignContactsPerMonth: 500,
    maxCommercialRepliesPerMonth: 1500,
    finalVideoRetentionMonths: 6,
    finalVideoRetentionDays: 180,
  },
};

export const PLAN_COMPARISON_CATALOG: PlanComparisonRow[] = [
  {
    tier: 'free',
    name: 'Personal Free / Business Free',
    contextScope: 'Espacio personal o entrada comercial',
    monthlyPriceLabel: '$0 MXN / mes',
    monthlyPriceMxn: 0,
    phaseLabel: 'Plan inicial',
    highlights: [
      '2 videos originales al mes (máx. 60 s c/u · 2 min totales)',
      '2 piezas procesadas (subtítulos ES quemados + copy), 2 guiones en D10 Speech y retención de 7 días',
      'Sin generación de voz en off ni traducción EN (teleprompter y SRT disponibles)',
      'Acceso a asistentes privados compartidos si el propietario te autoriza',
    ],
  },
  {
    tier: 'essential',
    name: 'Essential',
    contextScope: 'Creadores y comercios iniciales',
    monthlyPriceLabel: '$350 MXN / mes',
    monthlyPriceMxn: 350,
    phaseLabel: 'Creador / PyME',
    badgeText: 'Inicio recomendado',
    highlights: [
      '8 videos originales (20 min totales/mes), 16 piezas procesadas y 16 guiones',
      'Hasta 2 originales con voz en off/mes (tope 30%), traducción/subtítulos EN, logo PNG, portada y 6 meses de retención',
      'Resultados personales y comerciales según contexto activo',
    ],
  },
  {
    tier: 'business',
    name: 'Business',
    contextScope: 'Operación comercial audiovisual',
    monthlyPriceLabel: '$600 MXN / mes',
    monthlyPriceMxn: 600,
    phaseLabel: 'Comercial',
    highlights: [
      '16 videos originales (45 min totales/mes), 32 procesadas y 32 guiones',
      'Hasta 4 originales con voz en off/mes (tope 30%), traducción EN, branding completo y 6 meses de retención',
      'Multiperfil, delegación por roles (Propietario / Publicador / Lector) y Evidencias',
    ],
  },
  {
    tier: 'growth',
    name: 'Growth',
    contextScope: 'Organización y asistente omnicanal',
    monthlyPriceLabel: '$3,200 MXN / mes',
    monthlyPriceMxn: 3200,
    phaseLabel: 'Completo',
    badgeText: 'Completo comercial',
    highlights: [
      '24 videos originales (90 min totales/mes), 48 procesadas, 60 guiones y 7 voz en off (30%)',
      'Conocimiento privado con 200 consultas internas/mes (ampliables) y 6 meses de retención',
      'Asistente WhatsApp + Web: 2,000 contactos, 500 de campaña/mes y 1,500 respuestas/mes',
    ],
  },
  {
    tier: 'personal_premium',
    name: 'Personal Premium',
    contextScope: 'Espacio personal (paridad exacta 1:1 con Growth)',
    monthlyPriceLabel: '$3,200 MXN / mes',
    monthlyPriceMxn: 3200,
    phaseLabel: 'Personal Pro',
    highlights: [
      'Exacta paridad 1:1 de capacidades y cuotas con Growth sin requerir organización comercial',
      '24 videos originales (90 min totales/mes), 48 procesadas, 60 guiones, 7 voz en off y 6 meses de retención',
      'Administración de asistentes privados, conocimiento privado y resultados personales',
    ],
  },
];

function createEmptyConsumption(): QuotaConsumption {
  return {
    schemaVersion: 2,
    month: getCurrentQuotaMonth(),
    originalVideosCount: 0,
    originalSecondsUsed: 0,
    processedPiecesCount: 0,
    scriptsCount: 0,
    voiceoverOriginalsUsed: 0,
    voiceoverMinutesUsed: 0,
    internalQueriesUsed: 0,
    reservedOriginalVideosCount: 0,
    reservedOriginalSeconds: 0,
    reservedProcessedPiecesCount: 0,
    reservedScriptsCount: 0,
    reservedVoiceoverOriginalsCount: 0,
    countedOriginalDraftIds: [],
    countedProcessedDraftIds: [],
    countedScriptIds: [],
    countedVoiceoverScriptIds: [],
    reservedIds: [],
  };
}

export function loadSpaceConsumption(spaceId: string): QuotaConsumption {
  const month = getCurrentQuotaMonth();
  try {
    const raw = localStorage.getItem(`${QUOTA_STORAGE_KEY}:${spaceId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<QuotaConsumption>;
      if (parsed.month === month) {
        return {
          ...createEmptyConsumption(),
          ...parsed,
          schemaVersion: 2,
          month,
          countedOriginalDraftIds: Array.isArray(parsed.countedOriginalDraftIds)
            ? parsed.countedOriginalDraftIds
            : [],
          countedProcessedDraftIds: Array.isArray(parsed.countedProcessedDraftIds)
            ? parsed.countedProcessedDraftIds
            : [],
          countedScriptIds: Array.isArray(parsed.countedScriptIds)
            ? parsed.countedScriptIds
            : [],
          countedVoiceoverScriptIds: Array.isArray(parsed.countedVoiceoverScriptIds)
            ? parsed.countedVoiceoverScriptIds
            : [],
          reservedIds: Array.isArray(parsed.reservedIds) ? parsed.reservedIds : [],
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return createEmptyConsumption();
}

export function saveSpaceConsumption(spaceId: string, consumption: QuotaConsumption): void {
  try {
    localStorage.setItem(`${QUOTA_STORAGE_KEY}:${spaceId}`, JSON.stringify(consumption));
  } catch {
    // ignore storage errors
  }
}

export interface StudioDemoPreviewState {
  enabled: boolean;
  previewPlan: PlanTier;
  simulateSharedAssistants: boolean;
}

export function loadStudioDemoPreviewState(): StudioDemoPreviewState {
  try {
    const raw = localStorage.getItem(DEMO_PREVIEW_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudioDemoPreviewState>;
      const validPlan: PlanTier =
        parsed.previewPlan && parsed.previewPlan in PLAN_LIMITS_BY_TIER
          ? parsed.previewPlan
          : 'free';
      return {
        enabled: Boolean(parsed.enabled),
        previewPlan: validPlan,
        simulateSharedAssistants: Boolean(parsed.simulateSharedAssistants),
      };
    }
  } catch {
    // ignore
  }
  return {
    enabled: false,
    previewPlan: 'free',
    simulateSharedAssistants: false,
  };
}

export function saveStudioDemoPreviewState(next: StudioDemoPreviewState): void {
  try {
    localStorage.setItem(DEMO_PREVIEW_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function getRemainingQuota(limits: QuotaLimits, consumption: QuotaConsumption): RemainingQuota {
  return {
    originalVideos: Math.max(
      0,
      limits.maxOriginalVideosPerMonth -
        consumption.originalVideosCount -
        consumption.reservedOriginalVideosCount
    ),
    originalSeconds: Math.max(
      0,
      limits.maxTotalOriginalSecondsPerMonth -
        consumption.originalSecondsUsed -
        consumption.reservedOriginalSeconds
    ),
    processedPieces: Math.max(
      0,
      limits.maxProcessedPiecesPerMonth -
        consumption.processedPiecesCount -
        consumption.reservedProcessedPiecesCount
    ),
    scripts: Math.max(
      0,
      limits.maxScriptsPerMonth - consumption.scriptsCount - consumption.reservedScriptsCount
    ),
    voiceoverOriginals: Math.max(
      0,
      limits.maxVoiceoverOriginalsPerMonth -
        consumption.voiceoverOriginalsUsed -
        consumption.reservedVoiceoverOriginalsCount
    ),
    voiceoverMinutes: Math.max(
      0,
      limits.maxVoiceoverMinutesPerMonth - consumption.voiceoverMinutesUsed
    ),
    internalQueries: Math.max(
      0,
      limits.maxInternalQueriesPerMonth - consumption.internalQueriesUsed
    ),
  };
}

export function getEffectiveEntitlements(params: {
  isRegistered: boolean;
  identityLabel: string;
  context: WorkspaceContext;
  plan?: PlanTier;
  launchPhase?: LaunchPhase;
  voiceoverServiceEnabled?: boolean;
  demoPreview?: StudioDemoPreviewState;
}): PermissionsResolution {
  const demoEnabled = Boolean(params.demoPreview?.enabled);
  const rawPlan = demoEnabled ? params.demoPreview!.previewPlan : params.plan || 'free';
  const plan: PlanTier = rawPlan in PLAN_LIMITS_BY_TIER ? rawPlan : 'free';
  const launchPhase: LaunchPhase = demoEnabled
    ? 'block_02_commercial_preview'
    : params.launchPhase || 'block_02_commercial_preview';
  const voiceoverServiceEnabled = params.voiceoverServiceEnabled ?? (plan !== 'free');

  const limits = PLAN_LIMITS_BY_TIER[plan];
  const consumption = loadSpaceConsumption(params.context.spaceId);
  const remaining = getRemainingQuota(limits, consumption);

  const planLabels: Record<PlanTier, string> = {
    free: params.context.type === 'personal' ? 'Personal Free' : 'Business Free',
    essential: demoEnabled ? 'Essential (Demo)' : 'Essential',
    business: demoEnabled ? 'Business (Demo)' : 'Business',
    growth: demoEnabled ? 'Growth (Demo)' : 'Growth',
    personal_premium: demoEnabled ? 'Personal Premium (Demo)' : 'Personal Premium',
  };

  const canUseVoiceoverGeneration =
    plan !== 'free' &&
    limits.maxVoiceoverOriginalsPerMonth > 0 &&
    voiceoverServiceEnabled;

  let voiceoverUnavailableReason: string | undefined;
  if (plan === 'free') {
    voiceoverUnavailableReason = 'Disponible en planes Essential, Business, Growth o Personal Premium.';
  } else if (!voiceoverServiceEnabled) {
    voiceoverUnavailableReason =
      'Síntesis de voz desactivada en la configuración del servidor (máx. 30% de originales mensuales en este plan).';
  }

  const hasKnowledgeAndBot = plan === 'growth' || plan === 'personal_premium';

  return {
    identityLabel: params.identityLabel,
    isRegistered: params.isRegistered,
    context: params.context,
    plan,
    planLabel: planLabels[plan],
    launchPhase,
    voiceoverServiceEnabled,
    limits,
    consumption,
    remaining,
    isDemoPreviewMode: demoEnabled,
    permissions: {
      canUseVideosStudio: params.isRegistered,
      canUseSpeechStudio: params.isRegistered,
      canViewPersonalResults: plan !== 'free',
      canViewBusinessResults: plan !== 'free' || params.context.type !== 'personal',
      canUseVoiceoverGeneration,
      canAdminPrivateAssistants: hasKnowledgeAndBot,
      canAdminPrivateKnowledge: hasKnowledgeAndBot,
      canAdminOmnichannelBot: hasKnowledgeAndBot,
      canUseAuthorizedSharedAssistants: params.isRegistered,
      voiceoverUnavailableReason,
    },
  };
}

// Alias mantenido por compatibilidad con Bloque 01
export const resolvePermissionsAndQuota = getEffectiveEntitlements;

export function canAccessFeature(
  resolution: PermissionsResolution,
  feature: QuotaFeatureKey
): { allowed: boolean; reason?: string } {
  const { permissions } = resolution;
  switch (feature) {
    case 'videosStudio':
      return permissions.canUseVideosStudio
        ? { allowed: true }
        : { allowed: false, reason: 'Inicia sesión para utilizar D10 Videos Studio.' };
    case 'speechStudio':
      return permissions.canUseSpeechStudio
        ? { allowed: true }
        : { allowed: false, reason: 'Inicia sesión para utilizar D10 Speech.' };
    case 'personalResults':
      return permissions.canViewPersonalResults
        ? { allowed: true }
        : {
            allowed: false,
            reason: 'Resultados personales disponibles a partir del plan Essential.',
          };
    case 'businessResults':
      return permissions.canViewBusinessResults
        ? { allowed: true }
        : { allowed: false, reason: 'Disponible en un espacio comercial autorizado.' };
    case 'voiceoverGeneration':
      return permissions.canUseVoiceoverGeneration
        ? { allowed: true }
        : {
            allowed: false,
            reason: permissions.voiceoverUnavailableReason || 'Generación de voz no habilitada.',
          };
    case 'privateAssistantsAdmin':
      return permissions.canAdminPrivateAssistants
        ? { allowed: true }
        : {
            allowed: false,
            reason: 'La administración de asistentes privados requiere Growth o Personal Premium.',
          };
    case 'privateKnowledge':
      return permissions.canAdminPrivateKnowledge
        ? { allowed: true }
        : {
            allowed: false,
            reason: 'El conocimiento privado (200 consultas/mes) está incluido en Growth y Personal Premium.',
          };
    case 'omnichannelBot':
      return permissions.canAdminOmnichannelBot
        ? { allowed: true }
        : {
            allowed: false,
            reason: 'El asistente WhatsApp y Web requiere plan Growth o Personal Premium.',
          };
    case 'sharedAssistantsConsult':
      return permissions.canUseAuthorizedSharedAssistants
        ? { allowed: true }
        : { allowed: false, reason: 'Regístrate para consultar asistentes autorizados.' };
  }
}

export function canPerformAction(
  resolution: PermissionsResolution,
  action: QuotaActionKey,
  options?: { entityId?: string; durationSeconds?: number }
): { allowed: boolean; reason?: string } {
  const { limits, consumption, remaining } = resolution;
  const entityId = options?.entityId;
  const durationSeconds = Math.max(0, options?.durationSeconds || 0);

  if (action === 'original_video') {
    if (entityId && consumption.countedOriginalDraftIds.includes(entityId)) {
      return { allowed: true };
    }
    if (remaining.originalVideos <= 0) {
      return {
        allowed: false,
        reason: `Alcanzaste el límite de ${limits.maxOriginalVideosPerMonth} videos originales al mes en tu plan.`,
      };
    }
    if (durationSeconds > limits.maxOriginalSeconds) {
      return {
        allowed: false,
        reason: `El video dura ${Math.ceil(durationSeconds)} s y tu plan permite máximo ${limits.maxOriginalSeconds} s por original.`,
      };
    }
    if (durationSeconds > remaining.originalSeconds) {
      return {
        allowed: false,
        reason: `Este video excede los ${Math.round(limits.maxTotalOriginalSecondsPerMonth / 60)} min mensuales totales de tu plan.`,
      };
    }
    return { allowed: true };
  }

  if (action === 'processed_piece') {
    if (entityId && consumption.countedProcessedDraftIds.includes(entityId)) {
      return { allowed: true };
    }
    if (remaining.processedPieces <= 0) {
      return {
        allowed: false,
        reason: `Alcanzaste las ${limits.maxProcessedPiecesPerMonth} piezas procesadas mensuales de tu plan.`,
      };
    }
    return { allowed: true };
  }

  if (action === 'script') {
    if (entityId && consumption.countedScriptIds.includes(entityId)) {
      return { allowed: true };
    }
    if (remaining.scripts <= 0) {
      return {
        allowed: false,
        reason: `Alcanzaste los ${limits.maxScriptsPerMonth} guiones mensuales de tu plan.`,
      };
    }
    return { allowed: true };
  }

  if (action === 'voiceover_original') {
    if (entityId && consumption.countedVoiceoverScriptIds.includes(entityId)) {
      return { allowed: true };
    }
    if (limits.maxVoiceoverOriginalsPerMonth <= 0) {
      return {
        allowed: false,
        reason: 'El plan gratuito no incluye generación de voz en off.',
      };
    }
    if (remaining.voiceoverOriginals <= 0) {
      return {
        allowed: false,
        reason: `Alcanzaste el tope de ${limits.maxVoiceoverOriginalsPerMonth} originales con voz en off este mes (30% de originales).`,
      };
    }
    return { allowed: true };
  }

  if (action === 'internal_query') {
    if (remaining.internalQueries <= 0) {
      return {
        allowed: false,
        reason: `Alcanzaste las ${limits.maxInternalQueriesPerMonth} consultas internas del mes (ampliable).`,
      };
    }
    return { allowed: true };
  }

  return { allowed: true };
}

export function reserveQuota(
  spaceId: string,
  action: QuotaActionKey,
  reservationId: string,
  durationSeconds = 0
): QuotaConsumption {
  const current = loadSpaceConsumption(spaceId);
  if (current.reservedIds.includes(reservationId)) return current;
  const next = { ...current, reservedIds: [...current.reservedIds, reservationId] };
  if (action === 'original_video') {
    next.reservedOriginalVideosCount += 1;
    next.reservedOriginalSeconds += Math.round(durationSeconds);
  } else if (action === 'processed_piece') {
    next.reservedProcessedPiecesCount += 1;
  } else if (action === 'script') {
    next.reservedScriptsCount += 1;
  } else if (action === 'voiceover_original') {
    next.reservedVoiceoverOriginalsCount += 1;
  }
  saveSpaceConsumption(spaceId, next);
  return next;
}

export function releaseQuota(
  spaceId: string,
  action: QuotaActionKey,
  reservationId: string,
  durationSeconds = 0
): QuotaConsumption {
  const current = loadSpaceConsumption(spaceId);
  if (!current.reservedIds.includes(reservationId)) return current;
  const next = {
    ...current,
    reservedIds: current.reservedIds.filter((id) => id !== reservationId),
  };
  if (action === 'original_video') {
    next.reservedOriginalVideosCount = Math.max(0, next.reservedOriginalVideosCount - 1);
    next.reservedOriginalSeconds = Math.max(0, next.reservedOriginalSeconds - Math.round(durationSeconds));
  } else if (action === 'processed_piece') {
    next.reservedProcessedPiecesCount = Math.max(0, next.reservedProcessedPiecesCount - 1);
  } else if (action === 'script') {
    next.reservedScriptsCount = Math.max(0, next.reservedScriptsCount - 1);
  } else if (action === 'voiceover_original') {
    next.reservedVoiceoverOriginalsCount = Math.max(0, next.reservedVoiceoverOriginalsCount - 1);
  }
  saveSpaceConsumption(spaceId, next);
  return next;
}

export function consumeQuota(
  spaceId: string,
  action: QuotaActionKey,
  entityId: string,
  durationSeconds = 0
): QuotaConsumption {
  const current = loadSpaceConsumption(spaceId);
  const next = {
    ...current,
    reservedIds: current.reservedIds.filter((id) => id !== entityId),
  };

  if (action === 'original_video') {
    if (!next.countedOriginalDraftIds.includes(entityId)) {
      next.originalVideosCount += 1;
      next.originalSecondsUsed += Math.round(durationSeconds);
      next.countedOriginalDraftIds = [...next.countedOriginalDraftIds, entityId];
    }
  } else if (action === 'processed_piece') {
    if (!next.countedProcessedDraftIds.includes(entityId)) {
      next.processedPiecesCount += 1;
      next.countedProcessedDraftIds = [...next.countedProcessedDraftIds, entityId];
    }
  } else if (action === 'script') {
    if (!next.countedScriptIds.includes(entityId)) {
      next.scriptsCount += 1;
      next.countedScriptIds = [...next.countedScriptIds, entityId];
    }
  } else if (action === 'voiceover_original') {
    if (!next.countedVoiceoverScriptIds.includes(entityId)) {
      next.voiceoverOriginalsUsed += 1;
      next.voiceoverMinutesUsed += Number((durationSeconds / 60).toFixed(2));
      next.countedVoiceoverScriptIds = [...next.countedVoiceoverScriptIds, entityId];
    }
  } else if (action === 'internal_query') {
    next.internalQueriesUsed += 1;
  }

  saveSpaceConsumption(spaceId, next);
  return next;
}

export function checkOriginalVideoQuota(
  resolution: PermissionsResolution,
  durationSeconds: number,
  draftId?: string
): { allowed: boolean; reason?: string } {
  return canPerformAction(resolution, 'original_video', { entityId: draftId, durationSeconds });
}

export function recordOriginalVideoConsumption(
  spaceId: string,
  draftId: string,
  durationSeconds: number
): QuotaConsumption {
  return consumeQuota(spaceId, 'original_video', draftId, durationSeconds);
}

export function recordProcessedPieceConsumption(
  spaceId: string,
  draftId: string
): { allowed: boolean; consumption: QuotaConsumption; reason?: string } {
  const consumption = consumeQuota(spaceId, 'processed_piece', draftId, 0);
  return { allowed: true, consumption };
}

export function checkScriptQuota(
  resolution: PermissionsResolution,
  scriptId?: string
): { allowed: boolean; reason?: string } {
  return canPerformAction(resolution, 'script', { entityId: scriptId });
}

export function recordScriptConsumption(
  spaceId: string,
  scriptId: string
): QuotaConsumption {
  return consumeQuota(spaceId, 'script', scriptId, 0);
}
