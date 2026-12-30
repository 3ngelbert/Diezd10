-- D10 private preview: atomic 30% voice allowance per original and effective billing period.
-- PROPOSAL only; not applied. No plans/entitlements/subscriptions are activated or changed.
-- Existing Speech/Publish RPC is not replaced; no route should call this until review and worker support are installed.
CREATE TABLE private.d10_voice_original_reservations (
  organization_id uuid NOT NULL,
  original_asset_id uuid NOT NULL,
  job_id uuid NOT NULL UNIQUE,
  plan_id uuid NOT NULL,
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  language_count smallint NOT NULL CHECK (language_count BETWEEN 1 AND 2),
  reserved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, original_asset_id, period_start),
  CHECK (period_start < period_end AND reserved_at >= period_start AND reserved_at < period_end)
);
CREATE INDEX d10_voice_original_reservations_org_period_idx
  ON private.d10_voice_original_reservations(organization_id,reserved_at);
ALTER TABLE private.d10_voice_original_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.d10_voice_original_reservations FROM PUBLIC, anon, authenticated, d10_preview_gateway, d10_preview_worker, service_role;
GRANT SELECT, INSERT ON TABLE private.d10_voice_original_reservations TO service_role;

CREATE FUNCTION private.d10_voice_original_limit(p_originals bigint)
RETURNS bigint LANGUAGE sql IMMUTABLE STRICT SECURITY INVOKER SET search_path='' AS $$
 SELECT CASE WHEN p_originals >= 0 THEN floor(p_originals::numeric * 0.30)::bigint ELSE NULL END
$$;
REVOKE ALL ON FUNCTION private.d10_voice_original_limit(bigint) FROM PUBLIC,anon,authenticated,d10_preview_gateway,d10_preview_worker;
GRANT EXECUTE ON FUNCTION private.d10_voice_original_limit(bigint) TO service_role;

-- Separate private-preview voice entry point: do NOT replace the existing enqueue RPC.
-- A voice job still requires a reviewed narration workflow and separate synthesis limits before provider use.
CREATE FUNCTION api.d10_preview_enqueue_voice(p_actor uuid,p_org uuid,p_content uuid,p_request uuid,p_hash text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb; new_job uuid; n integer; voice_count integer; voice_asset uuid;
 effective_plan uuid; ps timestamptz; pe timestamptz; voice_cap bigint; used bigint;
BEGIN
 IF p_actor IS NULL OR p_org IS NULL OR p_content IS NULL OR p_request IS NULL OR p_hash IS NULL
   OR p_hash !~ '^[a-f0-9]{64}$' OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
   OR jsonb_typeof(p_payload->'variants') IS DISTINCT FROM 'array' THEN
   RAISE EXCEPTION 'D10_VOICE_INVALID_INPUT';
 END IF;
 n:=jsonb_array_length(p_payload->'variants');
 SELECT count(*) INTO voice_count FROM jsonb_array_elements(p_payload->'variants') v WHERE v->'voiceover'='true'::jsonb;
 IF n NOT BETWEEN 1 AND 2 OR voice_count<1 OR EXISTS(
   SELECT 1 FROM jsonb_array_elements(p_payload->'variants') v WHERE
   jsonb_typeof(v) IS DISTINCT FROM 'object' OR coalesce(jsonb_typeof(v->'voiceover'),'')<>'boolean'
   OR coalesce(v->>'language','') NOT IN ('es','en')
   OR (v->'voiceover'='true'::jsonb AND coalesce(v->>'audioMode','') NOT IN ('replace','duck'))
   OR (v->'voiceover'='false'::jsonb AND coalesce(v->>'audioMode','')<>'original'))
   OR (SELECT count(DISTINCT v->>'language') FROM jsonb_array_elements(p_payload->'variants') v)<>n
   OR coalesce(p_payload->>'originalAssetId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   THEN RAISE EXCEPTION 'D10_VOICE_INVALID_VARIANTS'; END IF;
 voice_asset:=(p_payload->>'originalAssetId')::uuid;
 -- The existing function validates actor, scope, ownership, rights, idempotency, and
 -- atomically reserves processed_pieces. An exception below rolls back the whole call.
 result:=api.d10_preview_enqueue_metered(p_actor,p_org,p_content,'publish',p_request,p_hash,p_payload);
 new_job:=(result->>'jobId')::uuid;
 IF EXISTS(SELECT 1 FROM private.d10_voice_original_reservations r WHERE r.job_id=new_job
   AND r.organization_id=p_org AND r.original_asset_id=voice_asset AND r.language_count=voice_count) THEN
   RETURN result; -- identical replay, even after completion, no new reservation
 END IF;
 IF result->>'status' IS DISTINCT FROM 'queued' THEN RAISE EXCEPTION 'D10_VOICE_JOB_NOT_QUEUED'; END IF;
 -- New jobs already hold these locks via reserve_usage. Lock also on an existing queued job.
 PERFORM 1 FROM core.organizations WHERE id=p_org AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'D10_VOICE_ORGANIZATION_REQUIRED'; END IF;
 PERFORM 1 FROM commerce.subscriptions WHERE organization_id=p_org FOR UPDATE;
 -- Recheck after acquiring the lock to make concurrent identical requests idempotent.
 IF EXISTS(SELECT 1 FROM private.d10_voice_original_reservations r WHERE r.job_id=new_job
   AND r.organization_id=p_org AND r.original_asset_id=voice_asset AND r.language_count=voice_count) THEN RETURN result; END IF;
 SELECT u.plan_id,u.period_start,u.period_end INTO STRICT effective_plan,ps,pe
   FROM commerce.usage_records u WHERE u.organization_id=p_org AND u.request_key='preview:'||new_job::text
   AND u.resource_code='processed_pieces' AND u.amount=n AND u.status='reserved'
   AND now()>=u.period_start AND now()<u.period_end;
 SELECT private.d10_voice_original_limit(l.quantity) INTO voice_cap
   FROM commerce.plans p JOIN commerce.plan_limits l ON l.plan_id=p.id AND l.resource_code='original_videos'
   WHERE p.id=effective_plan AND p.available AND p.code NOT IN ('free','personal_free')
   AND EXISTS(SELECT 1 FROM commerce.entitlements e WHERE e.plan_id=p.id AND e.feature_code='voiceover' AND e.enabled)
   AND EXISTS(SELECT 1 FROM commerce.subscriptions s WHERE s.organization_id=p_org AND s.plan_id=p.id
     AND s.provider='stripe' AND s.status='active' AND s.period_start=ps AND s.period_end=pe);
 IF voice_cap IS NULL OR voice_cap<=0 THEN RAISE EXCEPTION 'D10_VOICE_NOT_ENTITLED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM content.media_assets a JOIN content.content_items c ON c.id=a.content_id
   WHERE a.id=voice_asset AND a.content_id=p_content AND c.organization_id=p_org AND a.asset_role='original'
   AND a.hosting_provider='r2' AND a.visibility='private' AND a.deleted_at IS NULL
   AND (a.retention_until IS NULL OR a.retention_until>now())
   AND EXISTS(SELECT 1 FROM content.processing_jobs j WHERE j.organization_id=p_org AND j.asset_id=a.id AND j.action='compress_video' AND j.status='succeeded'))
   THEN RAISE EXCEPTION 'D10_VOICE_ORIGINAL_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM private.d10_voice_original_reservations r WHERE r.organization_id=p_org
   AND r.original_asset_id=voice_asset AND r.reserved_at>=ps AND r.reserved_at<pe)
   THEN RAISE EXCEPTION 'D10_VOICE_ORIGINAL_ALREADY_RESERVED'; END IF;
 SELECT count(*) INTO used FROM private.d10_voice_original_reservations r
   WHERE r.organization_id=p_org AND r.reserved_at>=ps AND r.reserved_at<pe;
 IF used>=voice_cap THEN RAISE EXCEPTION 'D10_VOICE_QUOTA_EXHAUSTED'; END IF;
 INSERT INTO private.d10_voice_original_reservations(organization_id,original_asset_id,job_id,plan_id,period_start,period_end,language_count)
   VALUES(p_org,voice_asset,new_job,effective_plan,ps,pe,voice_count);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION api.d10_preview_enqueue_voice(uuid,uuid,uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,d10_preview_gateway,d10_preview_worker;
GRANT EXECUTE ON FUNCTION api.d10_preview_enqueue_voice(uuid,uuid,uuid,uuid,text,jsonb) TO service_role;
