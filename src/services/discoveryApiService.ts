import type { DiscoveryPlace } from '../data/diezd10Data';
import type { PlaceCompatibilityEvaluation } from './compatibilityEngine';
import type { DiscoveryPreferencesMap, InterfacePreferences, PreferenceLevel } from './preferencesService';
import { gatewayRequest, type GatewayError } from './gatewayClient';

export interface FeedGateInfo {
  registered: boolean;
  allowed?: boolean;
  reason?: string;
  used: number;
  remaining: number | null;
  limit?: number;
  blockedCursor?: number;
  blockedContentId?: string;
  blockedPlaceId?: string;
}

export interface FeedResponseDto {
  items: DiscoveryPlace[];
  cursor: number;
  total: number;
  hasMore?: boolean;
  nextCursor?: number | null;
  emptyReason?: string;
  gate: FeedGateInfo;
}

export interface CriterionRow {
  id: string;
  code: string;
  version: number;
  category_code: string;
  label: string;
  value_type: string;
  unit: string | null;
}

export interface CategoryRow {
  id: string;
  code: string;
  name: string;
  parent_id: string | null;
}

export interface CloudCollection {
  id: string;
  title: string;
  description: string | null;
  visibility: 'private' | 'public';
  created_at: string;
  updated_at: string;
}

export interface CloudCollectionItem {
  id: string;
  collection_id: string;
  place_id: string | null;
  content_id: string | null;
  experience_id: string | null;
  personal_note: string | null;
  sort_order: number;
  created_at: string;
  available: boolean;
}

export interface CloudCommentDto {
  id: string;
  place_id: string;
  content_id: string | null;
  parent_id: string | null;
  body: string;
  input_method: 'text' | 'voice';
  author_label: string;
  is_merchant: boolean;
  created_at: string;
  edited_at: string | null;
  published_at: string | null;
  reaction_count: number;
}

export interface MyPendingCommentDto {
  id: string;
  place_id: string;
  content_id: string | null;
  parent_id: string | null;
  body: string;
  input_method: 'text' | 'voice';
  status: string;
  revision: number;
  created_at: string;
  edited_at: string | null;
}

export interface CloudPreferencesState {
  appSettings: {
    language: string;
    autoplay: boolean;
    captions: boolean;
    audio_description: boolean;
    preferred_response: 'text' | 'audio' | 'both';
  } | null;
  experienceProfiles: Array<{ id: string; name: string; created_at: string }>;
  requirements: Array<{
    profile_id: string;
    criterion_id: string;
    importance: 'required' | 'preferred';
    comparison: 'eq' | 'gte' | 'lte';
    desired_value: unknown;
  }>;
}

export interface CloudMePayload {
  userId: string;
  email: string | null;
  emailVerified: boolean;
  whatsappVerified: boolean;
  profile: {
    id: string;
    full_name: string;
    whatsapp_e164: string | null;
    email: string | null;
    username?: string | null;
    whatsapp_verified_at?: string | null;
    avatar_path?: string | null;
  } | null;
  socialProfile: {
    id: string;
    full_name: string;
    username: string | null;
    whatsapp_verified_at: string | null;
    discover_by_phone: boolean;
    allow_whatsapp_contact: boolean;
    personal_workspace_id: string | null;
  } | null;
  personalWorkspace: {
    workspace_id: string;
    plan_code: string;
    status: string;
    period_start?: string;
    period_end?: string;
  } | null;
  organizations: Array<{
    id: string;
    name: string;
    role: string;
    status: string;
  }>;
}

// Maps frontend discovery criterion IDs to real DB seeded accessibility.criteria.code
const FRONTEND_TO_DB_CRITERION_CODE: Record<string, string> = {
  step_free_access: 'step_free_entry',
  firm_surface: 'wheelchair_space',
  rest_benches: 'door_width',
  braille_or_large_print: 'braille_menu',
  audio_guide_support: 'audio_menu',
  high_contrast_signage: 'moderate_lighting',
  subtitles_visual_support: 'captions',
  lsm_or_visual_alerts: 'sign_language',
  quiet_acoustics: 'quiet_environment',
  family_friendly_space: 'child_friendly',
  senior_comfortable_pace: 'step_free_entry',
  pet_friendly_area: 'pet_friendly',
  varied_menu_transparency: 'vegetarian_options',
  accessible_restroom: 'accessible_restroom',
};

let cachedCriteria: CriterionRow[] | null = null;

export async function fetchFeedPage(cursor = 0) {
  return gatewayRequest<FeedResponseDto>(`/api/feed?cursor=${encodeURIComponent(String(cursor))}`);
}

export async function fetchPlaceProfile(placeId: string) {
  return gatewayRequest<{ place: DiscoveryPlace; gate: FeedGateInfo }>(
    `/api/places/${encodeURIComponent(placeId)}`
  );
}

export async function searchPlacesCloud(params: {
  q?: string;
  category?: string;
  categoryId?: string;
  page?: number;
  limit?: number;
  lat?: number;
  lon?: number;
}) {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.category && params.category !== 'Todos') qs.set('category', params.category);
  if (params.categoryId) qs.set('categoryId', params.categoryId);
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.lat !== undefined && params.lon !== undefined) {
    qs.set('lat', String(params.lat));
    qs.set('lon', String(params.lon));
  }
  return gatewayRequest<{
    results: DiscoveryPlace[];
    page: number;
    limit: number;
    total: number;
    hasMore: boolean;
  }>(`/api/search?${qs.toString()}`);
}

export async function fetchCategoriesCloud() {
  return gatewayRequest<{ categories: CategoryRow[] }>('/api/categories', { skipAuth: true });
}

export async function fetchCriteriaCloud(): Promise<CriterionRow[]> {
  if (cachedCriteria) return cachedCriteria;
  const res = await gatewayRequest<{ criteria: CriterionRow[] }>('/api/criteria', { skipAuth: true });
  if (res.ok && res.data?.criteria) {
    cachedCriteria = res.data.criteria;
    return res.data.criteria;
  }
  return [];
}

export function buildSqlRequirementsPayload(
  effectivePrefs: DiscoveryPreferencesMap,
  criteriaCatalog: CriterionRow[]
): Array<{
  criterion_id: string;
  importance: 'required' | 'preferred';
  comparison: 'eq' | 'gte' | 'lte';
  desired_value: boolean | number | string;
}> {
  const byCode = new Map(criteriaCatalog.map((c) => [c.code, c]));
  const result: Array<{
    criterion_id: string;
    importance: 'required' | 'preferred';
    comparison: 'eq' | 'gte' | 'lte';
    desired_value: boolean | number | string;
  }> = [];
  const seenCriterionIds = new Set<string>();

  for (const [frontendKey, level] of Object.entries(effectivePrefs)) {
    if (level === 'indifferent') continue;
    const dbCode = FRONTEND_TO_DB_CRITERION_CODE[frontendKey];
    if (!dbCode) continue;
    const criterion = byCode.get(dbCode);
    if (!criterion || seenCriterionIds.has(criterion.id)) continue;
    seenCriterionIds.add(criterion.id);

    result.push({
      criterion_id: criterion.id,
      importance: level === 'indispensable' ? 'required' : 'preferred',
      comparison: 'eq',
      desired_value: true,
    });
  }

  return result;
}

export function mapDbRequirementsToFrontendPrefs(
  requirements: CloudPreferencesState['requirements'],
  criteriaCatalog: CriterionRow[]
): Partial<DiscoveryPreferencesMap> {
  const codeById = new Map(criteriaCatalog.map((c) => [c.id, c.code]));
  const reverseMap = new Map<string, string>();
  for (const [frontendKey, dbCode] of Object.entries(FRONTEND_TO_DB_CRITERION_CODE)) {
    if (!reverseMap.has(dbCode)) reverseMap.set(dbCode, frontendKey);
  }

  const patch: Partial<DiscoveryPreferencesMap> = {};
  for (const req of requirements) {
    const code = codeById.get(req.criterion_id);
    if (!code) continue;
    const frontendKey = reverseMap.get(code);
    if (!frontendKey) continue;
    const level: PreferenceLevel = req.importance === 'required' ? 'indispensable' : 'desirable';
    patch[frontendKey] = level;
  }
  return patch;
}

export async function evaluatePlaceCompatibilityCloud(
  place: DiscoveryPlace,
  effectivePrefs: DiscoveryPreferencesMap
): Promise<{ ok: boolean; evaluation?: PlaceCompatibilityEvaluation; error?: GatewayError }> {
  const criteria = await fetchCriteriaCloud();
  const requirements = buildSqlRequirementsPayload(effectivePrefs, criteria);

  const res = await gatewayRequest<{
    compatibility: {
      score_percent?: number | null;
      status?: string;
      explanation?: Array<{ label?: string; result?: string; detail?: string }>;
      verification_status?: string;
    };
  }>(`/api/places/${encodeURIComponent(place.id)}/compatibility`, {
    method: 'POST',
    body: { requirements },
  });

  if (!res.ok || !res.data?.compatibility) {
    return { ok: false, error: res.error };
  }

  const raw = res.data.compatibility;
  const rawStatus = String(raw.status || '').toLowerCase();
  const mappedStatus: PlaceCompatibilityEvaluation['status'] =
    rawStatus === 'incompatible'
      ? 'incompatible'
      : rawStatus === 'verified' || rawStatus === 'compatible'
        ? 'verified'
        : rawStatus === 'insufficient' || rawStatus === 'unknown'
          ? 'insufficient'
          : 'declared';

  const statusLabelMap: Record<PlaceCompatibilityEvaluation['status'], string> = {
    verified: 'Compatible',
    declared: 'Parcialmente compatible',
    insufficient: 'Información insuficiente',
    incompatible: 'Incompatibilidad documentada',
  };

  const reasons: string[] = [];
  const gaps: string[] = [];
  const unconfirmedItems: string[] = [];
  const documentedFeatures: NonNullable<PlaceCompatibilityEvaluation['documentedFeatures']> = [];

  for (const entry of raw.explanation || []) {
    const label = entry.label || 'Criterio';
    if (entry.result === 'fail' || entry.result === 'incompatible') {
      const detail = entry.detail || 'No cumple el requisito.';
      gaps.push(`${label}: ${detail}`);
      documentedFeatures.push({ label, summary: detail, state: 'incompatible' });
    } else if (entry.result === 'unknown') {
      unconfirmedItems.push(`${label}: información pendiente.`);
      documentedFeatures.push({
        label,
        summary: entry.detail || 'Información pendiente de verificación.',
        state: 'pending',
      });
    } else if (entry.result === 'match' || entry.result === 'pass') {
      const detail = entry.detail || 'Coincide con el perfil.';
      reasons.push(`${label}: ${detail}`);
      documentedFeatures.push({
        label,
        summary: detail,
        state: mappedStatus === 'verified' ? 'verified' : 'declared',
      });
    }
  }

  if (documentedFeatures.length === 0 && place.accessibilityDetails?.length) {
    for (const obs of place.accessibilityDetails) {
      const verif = String(obs.verification_status || '').toLowerCase();
      documentedFeatures.push({
        label: obs.label,
        summary:
          obs.public_summary ||
          (obs.observed_value !== undefined && obs.observed_value !== null
            ? String(obs.observed_value)
            : 'Dato registrado'),
        state:
          obs.observed_value === false
            ? 'incompatible'
            : verif === 'verified' || verif === 'evidence_reviewed'
              ? 'verified'
              : 'declared',
      });
    }
  }

  return {
    ok: true,
    evaluation: {
      score: raw.score_percent != null ? Math.round(Number(raw.score_percent)) : place.score,
      status: mappedStatus,
      statusLabel: statusLabelMap[mappedStatus],
      statusDescription:
        mappedStatus === 'verified'
          ? 'Las características documentadas del lugar coinciden con tus preferencias activas.'
          : mappedStatus === 'incompatible'
            ? 'Existen características documentadas del lugar que no cumplen con al menos un requisito indispensable de tu perfil.'
            : mappedStatus === 'insufficient'
              ? 'Aún faltan datos verificados para confirmar este criterio. La ausencia de información no implica incompatibilidad.'
              : 'Coincidencia parcial o declarada; algunas características aún requieren verificación completa en sitio.',
      verifiedInfoStatus: place.characteristics.accessConfirmed ? 'verified' : 'pending',
      verifiedInfoLabel: place.characteristics.accessConfirmed
        ? 'Distintivo D10 · Información de acceso confirmada'
        : 'Información del sitio pendiente de verificación',
      reasons: reasons.length > 0 ? reasons : place.reasons,
      unconfirmedItems: unconfirmedItems.length > 0 ? unconfirmedItems : place.unconfirmedItems,
      gaps,
      documentedFeatures,
    },
  };
}

export async function loadPersonalCloudState() {
  const [meRes, prefsRes, colsRes] = await Promise.all([
    gatewayRequest<CloudMePayload>('/api/me'),
    gatewayRequest<CloudPreferencesState>('/api/me/preferences'),
    gatewayRequest<{ collections: CloudCollection[]; items: CloudCollectionItem[] }>('/api/me/collections'),
  ]);

  return {
    me: meRes.ok ? meRes.data : null,
    preferences: prefsRes.ok ? prefsRes.data : null,
    collections: colsRes.ok ? colsRes.data : null,
  };
}

export async function savePersonalPreferencesCloud(params: {
  interfacePrefs?: InterfacePreferences;
  socialPrivacy?: { discoverByPhone: boolean; allowWhatsAppContact: boolean };
  personalizationConsent?: { granted: boolean; policyVersion?: string };
  experienceProfile?: {
    id?: string | null;
    name: string;
    effectivePrefs: DiscoveryPreferencesMap;
  };
}) {
  let experiencePayload:
    | {
        id?: string | null;
        name: string;
        requirements: ReturnType<typeof buildSqlRequirementsPayload>;
      }
    | undefined;

  if (params.experienceProfile) {
    const criteria = await fetchCriteriaCloud();
    experiencePayload = {
      id: params.experienceProfile.id || null,
      name: params.experienceProfile.name,
      requirements: buildSqlRequirementsPayload(params.experienceProfile.effectivePrefs, criteria),
    };
  }

  return gatewayRequest<{ saved: boolean }>('/api/me/preferences', {
    method: 'PUT',
    body: {
      appSettings: params.interfacePrefs
        ? {
            language: 'es-MX',
            autoplay: params.interfacePrefs.autoplay,
            captions: params.interfacePrefs.subtitles,
            audio_description: params.interfacePrefs.audioDescription,
            preferred_response: params.interfacePrefs.assistantOutputMode,
          }
        : undefined,
      socialPrivacy: params.socialPrivacy,
      personalizationConsent: params.personalizationConsent,
      experienceProfile: experiencePayload,
    },
  });
}

export async function fetchMyCollectionsCloud() {
  return gatewayRequest<{ collections: CloudCollection[]; items: CloudCollectionItem[] }>(
    '/api/me/collections'
  );
}

export async function createCollectionCloud(title: string, visibility: 'private' | 'public' = 'private') {
  return gatewayRequest<{ id: string }>('/api/me/collections', {
    method: 'POST',
    body: { title, visibility },
  });
}

export async function deleteCollectionCloud(collectionId: string) {
  return gatewayRequest<{ deleted: boolean }>(`/api/me/collections/${encodeURIComponent(collectionId)}`, {
    method: 'DELETE',
  });
}

export async function saveCollectionCardCloud(params: {
  collectionId?: string;
  placeId?: string | null;
  contentId?: string | null;
  note?: string | null;
}) {
  return gatewayRequest<{ id: string; collectionId: string }>('/api/me/collections/items', {
    method: 'POST',
    body: params,
  });
}

export async function removeCollectionItemCloud(itemId: string) {
  return gatewayRequest<{ deleted: boolean }>(
    `/api/me/collections/items/${encodeURIComponent(itemId)}`,
    { method: 'DELETE' }
  );
}

export async function fetchPlaceCommentsCloud(placeId: string, contentId?: string) {
  const qs = new URLSearchParams();
  if (placeId) qs.set('placeId', placeId);
  if (contentId) qs.set('contentId', contentId);
  return gatewayRequest<{
    comments: CloudCommentDto[];
    myComments: MyPendingCommentDto[];
    myLikedIds: string[];
  }>(`/api/comments?${qs.toString()}`);
}

export async function postPlaceCommentCloud(params: {
  placeId: string;
  contentId?: string | null;
  parentId?: string | null;
  text: string;
  inputMethod?: 'text' | 'voice';
}) {
  return gatewayRequest<{ id: string; status: string }>('/api/comments', {
    method: 'POST',
    body: {
      ...params,
      requestId: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : undefined,
    },
  });
}

export async function toggleCommentReactionCloud(commentId: string, liked: boolean) {
  return gatewayRequest<{ reactionCount: number; liked: boolean }>(
    `/api/comments/${encodeURIComponent(commentId)}/reaction`,
    {
      method: 'POST',
      body: { liked },
    }
  );
}

export async function reportCommentCloud(commentId: string, reason: string, details?: string) {
  return gatewayRequest<{ reportId: string }>(
    `/api/comments/${encodeURIComponent(commentId)}/report`,
    {
      method: 'POST',
      body: { reason, details },
    }
  );
}
