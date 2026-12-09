export type PlanTier = 'free' | 'personal_premium' | 'growth';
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
  maxVoiceoverMinutesPerMonth: number;
  maxPrivateAssistants: number;
}

export interface QuotaConsumption {
  month: string;
  originalVideosCount: number;
  originalSecondsUsed: number;
  processedPiecesCount: number;
  scriptsCount: number;
  voiceoverMinutesUsed: number;
  countedOriginalDraftIds: string[];
  countedProcessedDraftIds: string[];
  countedScriptIds: string[];
}

export interface FeaturePermissions {
  canUseVideosStudio: boolean;
  canUseSpeechStudio: boolean;
  canViewPersonalResults: boolean;
  canUseVoiceoverGeneration: boolean;
  canAdminPrivateAssistants: boolean;
  canUseAuthorizedSharedAssistants: boolean;
  voiceoverUnavailableReason?: string;
}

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
  permissions: FeaturePermissions;
  isDemoPreviewMode: boolean;
}

export interface PlanComparisonRow {
  tier: PlanTier;
  name: string;
  contextScope: string;
  monthlyPriceLabel: string;
  highlights: string[];
}

const QUOTA_STORAGE_KEY = 'd10_permissions_quota_v1';
const DEMO_PREVIEW_STORAGE_KEY = 'd10_studio_demo_preview_v1';

export function getCurrentQuotaMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export const PLAN_LIMITS_BY_TIER: Record<PlanTier, QuotaLimits> = {
  free: {
    maxOriginalVideosPerMonth: 2,
    maxOriginalSeconds: 60,
    maxTotalOriginalSecondsPerMonth: 120,
    maxProcessedPiecesPerMonth: 2,
    maxScriptsPerMonth: 2,
    maxVoiceoverMinutesPerMonth: 0,
    maxPrivateAssistants: 0,
  },
  personal_premium: {
    maxOriginalVideosPerMonth: 12,
    maxOriginalSeconds: 180,
    maxTotalOriginalSecondsPerMonth: 1200,
    maxProcessedPiecesPerMonth: 12,
    maxScriptsPerMonth: 25,
    maxVoiceoverMinutesPerMonth: 15,
    maxPrivateAssistants: 3,
  },
  growth: {
    maxOriginalVideosPerMonth: 20,
    maxOriginalSeconds: 180,
    maxTotalOriginalSecondsPerMonth: 1800,
    maxProcessedPiecesPerMonth: 20,
    maxScriptsPerMonth: 40,
    maxVoiceoverMinutesPerMonth: 25,
    maxPrivateAssistants: 3,
  },
};

export const PLAN_COMPARISON_CATALOG: PlanComparisonRow[] = [
  {
    tier: 'free',
    name: 'Personal Free',
    contextScope: 'Espacio personal',
    monthlyPriceLabel: '$0 MXN / mes',
    highlights: [
      '2 videos originales al mes (máx. 1 min cada uno, 2 min totales)',
      '2 piezas procesadas y 2 guiones en D10 Speech al mes',
      'Teleprompter de lectura y subtítulos SRT manuales/importados',
      'Acceso a asistentes privados compartidos cuando el propietario lo autorice',
    ],
  },
  {
    tier: 'personal_premium',
    name: 'Personal Premium',
    contextScope: 'Espacio personal (paridad con Growth)',
    monthlyPriceLabel: 'Por definir en Bloque 02',
    highlights: [
      'Hasta 12 videos originales (máx. 3 min c/u) y 25 guiones al mes',
      'Resultados personales habilitados y administración de asistentes personales',
      'Generación de voz en off al activar el servicio en producción',
    ],
  },
  {
    tier: 'growth',
    name: 'Growth (Organización)',
    contextScope: 'Espacio comercial D10 Business',
    monthlyPriceLabel: 'Por definir en Bloque 02',
    highlights: [
      'Hasta 20 piezas y 40 guiones mensuales para perfiles comerciales',
      'Administración de asistentes privados, documentos y colaboradores',
      'No se mezcla con tu suscripción ni consumo personal',
    ],
  },
];

function createEmptyConsumption(): QuotaConsumption {
  return {
    month: getCurrentQuotaMonth(),
    originalVideosCount: 0,
    originalSecondsUsed: 0,
    processedPiecesCount: 0,
    scriptsCount: 0,
    voiceoverMinutesUsed: 0,
    countedOriginalDraftIds: [],
    countedProcessedDraftIds: [],
    countedScriptIds: [],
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
      return {
        enabled: Boolean(parsed.enabled),
        previewPlan: parsed.previewPlan || 'free',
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

export function resolvePermissionsAndQuota(params: {
  isRegistered: boolean;
  identityLabel: string;
  context: WorkspaceContext;
  plan?: PlanTier;
  launchPhase?: LaunchPhase;
  voiceoverServiceEnabled?: boolean;
  demoPreview?: StudioDemoPreviewState;
}): PermissionsResolution {
  const demoEnabled = Boolean(params.demoPreview?.enabled);
  const plan: PlanTier = demoEnabled
    ? params.demoPreview!.previewPlan
    : params.plan || 'free';
  const launchPhase: LaunchPhase = demoEnabled
    ? 'block_02_commercial_preview'
    : params.launchPhase || 'block_01_local_demo';
  const voiceoverServiceEnabled = params.voiceoverServiceEnabled ?? false;

  const limits = PLAN_LIMITS_BY_TIER[plan];
  const consumption = loadSpaceConsumption(params.context.spaceId);

  const planLabels: Record<PlanTier, string> = {
    free: 'Personal Free',
    personal_premium: 'Personal Premium (Preview)',
    growth: 'Growth Comercial (Preview)',
  };

  const canUseVoiceoverGeneration =
    plan !== 'free' &&
    launchPhase === 'block_02_commercial_preview' &&
    voiceoverServiceEnabled;

  let voiceoverUnavailableReason: string | undefined;
  if (plan === 'free') {
    voiceoverUnavailableReason = 'Disponible únicamente en planes de pago compatibles.';
  } else if (launchPhase !== 'block_02_commercial_preview') {
    voiceoverUnavailableReason = 'Habilitación prevista en la fase de producción.';
  } else if (!voiceoverServiceEnabled) {
    voiceoverUnavailableReason =
      'Servicio de síntesis remota aún no conectado en esta demostración.';
  }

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
    isDemoPreviewMode: demoEnabled,
    permissions: {
      canUseVideosStudio: params.isRegistered,
      canUseSpeechStudio: params.isRegistered,
      canViewPersonalResults: plan !== 'free',
      canUseVoiceoverGeneration,
      canAdminPrivateAssistants: plan !== 'free',
      canUseAuthorizedSharedAssistants: params.isRegistered,
      voiceoverUnavailableReason,
    },
  };
}

export function checkOriginalVideoQuota(
  resolution: PermissionsResolution,
  durationSeconds: number,
  draftId?: string
): { allowed: boolean; reason?: string } {
  const { limits, consumption } = resolution;
  if (draftId && consumption.countedOriginalDraftIds.includes(draftId)) {
    return { allowed: true };
  }
  if (consumption.originalVideosCount >= limits.maxOriginalVideosPerMonth) {
    return {
      allowed: false,
      reason: `Alcanzaste el límite de ${limits.maxOriginalVideosPerMonth} videos originales este mes.`,
    };
  }
  if (durationSeconds > limits.maxOriginalSeconds) {
    return {
      allowed: false,
      reason: `El video dura ${Math.ceil(durationSeconds)} s y tu plan permite máximo ${limits.maxOriginalSeconds} s por original.`,
    };
  }
  if (consumption.originalSecondsUsed + durationSeconds > limits.maxTotalOriginalSecondsPerMonth) {
    return {
      allowed: false,
      reason: `Este video excede los ${limits.maxTotalOriginalSecondsPerMonth} s mensuales totales de tu plan.`,
    };
  }
  return { allowed: true };
}

export function recordOriginalVideoConsumption(
  spaceId: string,
  draftId: string,
  durationSeconds: number
): QuotaConsumption {
  const current = loadSpaceConsumption(spaceId);
  if (current.countedOriginalDraftIds.includes(draftId)) {
    return current;
  }
  const next: QuotaConsumption = {
    ...current,
    originalVideosCount: current.originalVideosCount + 1,
    originalSecondsUsed: current.originalSecondsUsed + Math.round(durationSeconds),
    countedOriginalDraftIds: [...current.countedOriginalDraftIds, draftId],
  };
  saveSpaceConsumption(spaceId, next);
  return next;
}

export function recordProcessedPieceConsumption(
  spaceId: string,
  draftId: string
): { allowed: boolean; consumption: QuotaConsumption; reason?: string } {
  const current = loadSpaceConsumption(spaceId);
  if (current.countedProcessedDraftIds.includes(draftId)) {
    return { allowed: true, consumption: current };
  }
  const next: QuotaConsumption = {
    ...current,
    processedPiecesCount: current.processedPiecesCount + 1,
    countedProcessedDraftIds: [...current.countedProcessedDraftIds, draftId],
  };
  saveSpaceConsumption(spaceId, next);
  return { allowed: true, consumption: next };
}

export function checkScriptQuota(
  resolution: PermissionsResolution,
  scriptId?: string
): { allowed: boolean; reason?: string } {
  const { limits, consumption } = resolution;
  if (scriptId && consumption.countedScriptIds.includes(scriptId)) {
    return { allowed: true };
  }
  if (consumption.scriptsCount >= limits.maxScriptsPerMonth) {
    return {
      allowed: false,
      reason: `Alcanzaste el límite de ${limits.maxScriptsPerMonth} guiones mensuales en tu plan actual.`,
    };
  }
  return { allowed: true };
}

export function recordScriptConsumption(
  spaceId: string,
  scriptId: string
): QuotaConsumption {
  const current = loadSpaceConsumption(spaceId);
  if (current.countedScriptIds.includes(scriptId)) {
    return current;
  }
  const next: QuotaConsumption = {
    ...current,
    scriptsCount: current.scriptsCount + 1,
    countedScriptIds: [...current.countedScriptIds, scriptId],
  };
  saveSpaceConsumption(spaceId, next);
  return next;
}
