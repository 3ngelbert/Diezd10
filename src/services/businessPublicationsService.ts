export type SocialPlatformId = 'diezd10' | 'facebook' | 'instagram' | 'youtube' | 'tiktok';

export type SocialConnectionStatus =
  | 'connected'
  | 'not_connected'
  | 'pending_authorization'
  | 'reconnect_required'
  | 'unavailable';

export interface SocialAccountConnection {
  platform: SocialPlatformId;
  label: string;
  status: SocialConnectionStatus;
  accountHandle?: string;
  note: string;
  requiresOAuthBackend: boolean;
  updatedAt: string;
}

export type PlatformPublishStatus = 'ready_manual' | 'pending_backend' | 'manual_done' | 'failed';

export interface PlatformPublishResult {
  status: PlatformPublishStatus;
  detail: string;
  updatedAt: string;
}

export interface BusinessPublicationRecord {
  id: string;
  organizationId: string;
  spaceId: string;
  profileId: string;
  profileName: string;
  videoId: string;
  videoTitle: string;
  title: string;
  description: string;
  platforms: SocialPlatformId[];
  scheduleMode: 'immediate' | 'scheduled';
  scheduledAt?: string;
  platformResults: Partial<Record<SocialPlatformId, PlatformPublishResult>>;
  createdAt: string;
  updatedAt: string;
}

export interface SocialPlatformSpec {
  id: SocialPlatformId;
  label: string;
  shortLabel: string;
  maxTitleChars: number;
  maxDescChars: number;
  aspectHint: string;
  oauthRequirement: string;
  manualChecklist: string[];
}

export const SOCIAL_PLATFORM_SPECS: Record<SocialPlatformId, SocialPlatformSpec> = {
  diezd10: {
    id: 'diezd10',
    label: 'Diezd10',
    shortLabel: 'D10',
    maxTitleChars: 90,
    maxDescChars: 600,
    aspectHint: '9:16 vertical recomendado',
    oauthRequirement: 'Usa la sesión autenticada de tu organización en Diezd10.',
    manualChecklist: [
      'Verifica que la ficha comercial esté activa en Mis perfiles.',
      'Confirma las evidencias de accesibilidad antes de publicar al catálogo.',
    ],
  },
  facebook: {
    id: 'facebook',
    label: 'Facebook',
    shortLabel: 'FB',
    maxTitleChars: 100,
    maxDescChars: 2200,
    aspectHint: 'Reels 9:16 (máx. 90 s)',
    oauthRequirement: 'Requiere endpoint OAuth de Meta Graph API en el Gateway y página vinculada.',
    manualChecklist: [
      'Abre Meta Business Suite o la app de Facebook.',
      'Selecciona "Crear Reel", sube el video 9:16 y pega la descripción copiada.',
    ],
  },
  instagram: {
    id: 'instagram',
    label: 'Instagram',
    shortLabel: 'IG',
    maxTitleChars: 100,
    maxDescChars: 2200,
    aspectHint: 'Reels 9:16 (máx. 90 s)',
    oauthRequirement: 'Requiere Instagram Graph API OAuth en el Gateway y cuenta profesional.',
    manualChecklist: [
      'Abre Instagram con tu cuenta profesional vinculada.',
      'Sube el video como Reel y pega el texto y etiquetas de accesibilidad.',
    ],
  },
  youtube: {
    id: 'youtube',
    label: 'YouTube Shorts',
    shortLabel: 'YT',
    maxTitleChars: 100,
    maxDescChars: 5000,
    aspectHint: 'Shorts 9:16 (máx. 60 s)',
    oauthRequirement: 'Requiere YouTube Data API v3 OAuth 2.0 en el Gateway.',
    manualChecklist: [
      'Abre YouTube Studio y elige "Subir video" (formato vertical <= 60 s).',
      'Pega el título y descripción con #Shorts e incluye ubicación.',
    ],
  },
  tiktok: {
    id: 'tiktok',
    label: 'TikTok',
    shortLabel: 'TT',
    maxTitleChars: 90,
    maxDescChars: 2200,
    aspectHint: 'Vertical 9:16 (HD)',
    oauthRequirement: 'Requiere TikTok Content Posting API OAuth en el Gateway.',
    manualChecklist: [
      'Abre TikTok o TikTok Studio en tu dispositivo.',
      'Carga el video editado y pega la descripción preparada.',
    ],
  },
};

export const SOCIAL_PLATFORM_ORDER: SocialPlatformId[] = [
  'diezd10',
  'facebook',
  'instagram',
  'youtube',
  'tiktok',
];

const CONNECTIONS_KEY_PREFIX = 'd10_biz_social_connections_v1:';
const PUBLICATIONS_KEY_PREFIX = 'd10_biz_publications_v1:';

export function buildDefaultSocialConnections(params: {
  organizationName: string;
  hasActiveProfile: boolean;
}): SocialAccountConnection[] {
  const now = new Date().toISOString();
  return SOCIAL_PLATFORM_ORDER.map((platform) => {
    if (platform === 'diezd10') {
      return {
        platform: 'diezd10',
        label: SOCIAL_PLATFORM_SPECS.diezd10.label,
        status: params.hasActiveProfile ? 'connected' : 'not_connected',
        accountHandle: params.hasActiveProfile ? params.organizationName : undefined,
        note: params.hasActiveProfile
          ? 'Perfil comercial disponible dentro de tu organización; el envío automático al catálogo público espera endpoint de publicación del Gateway.'
          : 'Crea o activa un perfil comercial en Mis perfiles para asociar publicaciones.',
        requiresOAuthBackend: false,
        updatedAt: now,
      };
    }
    return {
      platform,
      label: SOCIAL_PLATFORM_SPECS[platform].label,
      status: 'unavailable',
      note: `${SOCIAL_PLATFORM_SPECS[platform].oauthRequirement} Puedes usar la guía de publicación manual sin entregar contraseñas.`,
      requiresOAuthBackend: true,
      updatedAt: now,
    };
  });
}

export function loadOrganizationSocialConnections(params: {
  organizationId: string;
  organizationName: string;
  hasActiveProfile: boolean;
}): SocialAccountConnection[] {
  const defaults = buildDefaultSocialConnections({
    organizationName: params.organizationName,
    hasActiveProfile: params.hasActiveProfile,
  });
  if (!params.organizationId) return defaults;

  try {
    const raw = localStorage.getItem(`${CONNECTIONS_KEY_PREFIX}${params.organizationId}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaults;

    return defaults.map((def) => {
      const saved = parsed.find((item) => item && item.platform === def.platform);
      if (!saved) return def;
      if (def.platform === 'diezd10') {
        return {
          ...def,
          status: params.hasActiveProfile ? 'connected' : 'not_connected',
          accountHandle: params.hasActiveProfile ? params.organizationName : undefined,
        };
      }
      // Nunca restaurar un estado falsamente conectado para plataformas OAuth externas sin backend real
      const safeStatus: SocialConnectionStatus =
        saved.status === 'pending_authorization' || saved.status === 'reconnect_required' || saved.status === 'not_connected'
          ? saved.status
          : 'unavailable';
      return {
        ...def,
        status: safeStatus,
        updatedAt: typeof saved.updatedAt === 'string' ? saved.updatedAt : def.updatedAt,
      };
    });
  } catch {
    return defaults;
  }
}

export function saveOrganizationSocialConnections(
  organizationId: string,
  connections: SocialAccountConnection[]
): void {
  if (!organizationId) return;
  try {
    const sanitized = connections.map((c) => ({
      platform: c.platform,
      status: c.status,
      updatedAt: c.updatedAt,
    }));
    localStorage.setItem(`${CONNECTIONS_KEY_PREFIX}${organizationId}`, JSON.stringify(sanitized));
  } catch {
    // ignore storage errors
  }
}

export function loadOrganizationPublications(organizationId: string): BusinessPublicationRecord[] {
  if (!organizationId) return [];
  try {
    const raw = localStorage.getItem(`${PUBLICATIONS_KEY_PREFIX}${organizationId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BusinessPublicationRecord =>
        Boolean(item && typeof item.id === 'string' && item.organizationId === organizationId)
    );
  } catch {
    return [];
  }
}

export function saveOrganizationPublications(
  organizationId: string,
  records: BusinessPublicationRecord[]
): void {
  if (!organizationId) return;
  try {
    const scoped = records.filter((r) => r.organizationId === organizationId);
    localStorage.setItem(`${PUBLICATIONS_KEY_PREFIX}${organizationId}`, JSON.stringify(scoped));
  } catch {
    // ignore storage errors
  }
}

export function buildManualPublishPackage(record: BusinessPublicationRecord): string {
  const scheduleLabel =
    record.scheduleMode === 'scheduled' && record.scheduledAt
      ? `Programada para: ${new Date(record.scheduledAt).toLocaleString('es-MX')}`
      : 'Publicación inmediata (manual)';

  const platformLines = record.platforms
    .map((platform) => {
      const spec = SOCIAL_PLATFORM_SPECS[platform];
      return `- ${spec.label} (${spec.aspectHint}): ${spec.manualChecklist.join(' ')}`;
    })
    .join('\n');

  return [
    `PERFIL: ${record.profileName}`,
    `VIDEO: ${record.videoTitle}`,
    scheduleLabel,
    '',
    `TÍTULO:`,
    record.title,
    '',
    `DESCRIPCIÓN / COPY:`,
    record.description,
    '',
    `LISTA MANUAL POR PLATAFORMA:`,
    platformLines,
  ].join('\n');
}

export function getConnectionStatusMeta(status: SocialConnectionStatus): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case 'connected':
      return {
        label: 'Conectada',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'pending_authorization':
      return {
        label: 'Pendiente de autorización',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'reconnect_required':
      return {
        label: 'Requiere reconexión',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    case 'not_connected':
      return {
        label: 'Sin conectar',
        badgeClass: 'bg-zinc-100 text-zinc-700 border-zinc-200',
      };
    case 'unavailable':
    default:
      return {
        label: 'No disponible',
        badgeClass: 'bg-zinc-100 text-zinc-600 border-zinc-200',
      };
  }
}

export function getPlatformPublishStatusMeta(status: PlatformPublishStatus): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case 'manual_done':
      return {
        label: 'Publicada manualmente',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'ready_manual':
      return {
        label: 'Lista para publicación manual',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      };
    case 'failed':
      return {
        label: 'Error / requiere revisión',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    case 'pending_backend':
    default:
      return {
        label: 'Pendiente de backend',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      };
  }
}
