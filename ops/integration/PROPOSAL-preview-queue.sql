-- Review before installing on Rag 10. This is a manual proposal, not an applied migration.
-- Reuse commerce.reserve_usage and content.processing_jobs for commercial work.
BEGIN;
CREATE TABLE private.d10_preview_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id uuid NOT NULL REFERENCES auth.users(id),
 organization_id uuid REFERENCES core.organizations(id),
 content_id uuid REFERENCES content.content_items(id),
 action text NOT NULL CHECK(action IN ('admin_import','speech','publish')),
 request_id uuid NOT NULL,
 request_hash text NOT NULL CHECK(request_hash ~ '^[a-f0-9]{64}$'),
 payload jsonb NOT NULL,
 status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','review_required','failed','uncertain')),
 result jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(actor_id,request_id),
 CHECK((action='admin_import' AND organization_id IS NULL AND content_id IS NULL) OR
       (action IN ('speech','publish') AND organization_id IS NOT NULL AND content_id IS NOT NULL))
);
ALTER TABLE private.d10_preview_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.d10_preview_jobs FROM PUBLIC,anon,authenticated;
-- Provision the dedicated worker role and narrowly scoped grants/RLS policies separately.
-- Do not expose this table via PostgREST. No automatic retry after a provider call.
CREATE TABLE private.d10_stage_journal (
 key text PRIMARY KEY,
 job_id uuid NOT NULL REFERENCES private.d10_preview_jobs(id),
 lease uuid NOT NULL,
 status text NOT NULL CHECK(status IN ('claimed','completed','uncertain')),
 result jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.d10_stage_journal ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.d10_stage_journal FROM PUBLIC,anon,authenticated;
COMMIT;
