import { gatewayRequest, type GatewayResult } from './gatewayClient';

export interface AdminSessionPayload {
  isSuperAdmin: boolean;
  role: 'superadmin';
  userId: string;
  email: string | null;
  whatsappVerified: boolean;
}

export interface AdminOverviewPayload {
  counts: {
    users: number;
    businesses: number;
    places: number;
    contentTotal: number;
    contentPublished: number;
    contentInReview: number;
    contentDraft: number;
    jobsQueued: number;
    jobsRunning: number;
    jobsFailed: number;
    jobsSucceeded: number;
    knowledgeSources: number;
    knowledgeChunks: number;
    activePlans: number;
  };
  readiness: {
    integrationPreview: boolean;
    rag: boolean;
    adminImport: boolean;
    knowledge: boolean;
    speechQueue: boolean;
    publishQueue: boolean;
    pub02Upload: boolean;
    stripeTest: boolean;
  };
}

export interface AdminUserRow {
  id: string;
  full_name: string | null;
  username: string | null;
  email: string | null;
  whatsapp_e164_masked?: string | null;
  whatsapp_verified_at: string | null;
  created_at: string;
}

export interface AdminBusinessRow {
  id: string;
  name: string;
  tenant_kind: string;
  status: string;
  plan_code?: string | null;
  subscription_status?: string | null;
  created_at: string;
}

export interface AdminPlaceRow {
  id: string;
  name: string;
  city: string | null;
  category: string | null;
  status: string;
  created_at: string;
}

export interface AdminContentRow {
  id: string;
  organization_id: string;
  place_id: string | null;
  kind: string;
  title: string;
  status: string;
  visibility: string;
  rights_status: string;
  language: string;
  created_at: string;
}

export interface AdminKnowledgeSourceRow {
  id: string;
  title: string;
  source_kind: string;
  status: string;
  chunk_count?: number;
  created_at: string;
}

export interface AdminPlanRow {
  code: string;
  name: string;
  tenant_kind: string;
  amount_minor: number;
  currency: string;
  max_original_videos_per_month?: number;
  max_processed_pieces_per_month?: number;
  max_scripts_per_month?: number;
  max_voiceover_originals_per_month?: number;
  retention_days?: number;
}

export interface AdminJobRow {
  id: string;
  organization_id: string;
  action: string;
  status: string;
  last_error: string | null;
  created_at: string;
  finished_at: string | null;
}

export const getAdminSession = (): Promise<GatewayResult<AdminSessionPayload>> =>
  gatewayRequest<AdminSessionPayload>('/api/admin/session');

export const getAdminOverview = (): Promise<GatewayResult<AdminOverviewPayload>> =>
  gatewayRequest<AdminOverviewPayload>('/api/admin/overview');

export const getAdminUsers = (query = ''): Promise<GatewayResult<{ users: AdminUserRow[] }>> =>
  gatewayRequest<{ users: AdminUserRow[] }>(
    query.trim() ? `/api/admin/users?q=${encodeURIComponent(query.trim())}` : '/api/admin/users'
  );

export const getAdminBusinesses = (): Promise<GatewayResult<{ businesses: AdminBusinessRow[] }>> =>
  gatewayRequest<{ businesses: AdminBusinessRow[] }>('/api/admin/businesses');

export const getAdminPlaces = (query = ''): Promise<GatewayResult<{ places: AdminPlaceRow[] }>> =>
  gatewayRequest<{ places: AdminPlaceRow[] }>(
    query.trim() ? `/api/admin/places?q=${encodeURIComponent(query.trim())}` : '/api/admin/places'
  );

export const getAdminContent = (): Promise<GatewayResult<{ content: AdminContentRow[] }>> =>
  gatewayRequest<{ content: AdminContentRow[] }>('/api/admin/content');

export const reviewAdminContent = (
  contentId: string,
  decision: 'approve' | 'publish' | 'reject' | 'draft',
  notes?: string
): Promise<GatewayResult<{ contentId: string; status: string; visibility: string }>> =>
  gatewayRequest<{ contentId: string; status: string; visibility: string }>(
    `/api/admin/content/${encodeURIComponent(contentId)}/review`,
    {
      method: 'POST',
      body: { decision, notes },
    }
  );

export const createAdminImport = (body: {
  youtubeUrl: string;
  city: string;
  requestId?: string;
}): Promise<GatewayResult<{ jobId: string; status: string }>> =>
  gatewayRequest<{ jobId: string; status: string }>('/api/admin/imports', {
    method: 'POST',
    body,
  });

export const getAdminKnowledge = (): Promise<
  GatewayResult<{ sources: AdminKnowledgeSourceRow[]; chunksCount: number }>
> =>
  gatewayRequest<{ sources: AdminKnowledgeSourceRow[]; chunksCount: number }>(
    '/api/admin/knowledge'
  );

export const ingestAdminKnowledge = (body: {
  sourceId: string;
  title: string;
  chunks: string[];
  activate?: boolean;
}): Promise<GatewayResult<{ sourceId: string; chunksStored: number; status: string }>> =>
  gatewayRequest<{ sourceId: string; chunksStored: number; status: string }>(
    '/api/admin/knowledge/ingest',
    {
      method: 'POST',
      body,
    }
  );

export const getAdminPlans = (): Promise<GatewayResult<{ plans: AdminPlanRow[] }>> =>
  gatewayRequest<{ plans: AdminPlanRow[] }>('/api/admin/plans');

export const getAdminJobs = (): Promise<GatewayResult<{ jobs: AdminJobRow[] }>> =>
  gatewayRequest<{ jobs: AdminJobRow[] }>('/api/admin/jobs');
