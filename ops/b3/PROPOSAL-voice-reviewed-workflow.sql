-- REVIEW ONLY. Extends the isolated voice quota; no existing RPC or plan is replaced.
BEGIN;
CREATE TABLE private.d10_voice_language_reservations (
 job_id uuid NOT NULL REFERENCES private.d10_voice_original_reservations(job_id),
 organization_id uuid NOT NULL,
 language text NOT NULL CHECK (language IN ('es','en')),
 narration_sha256 text NOT NULL CHECK (narration_sha256 ~ '^[a-f0-9]{64}$'),
 voice_id text NOT NULL CHECK (voice_id ~ '^[a-zA-Z0-9_-]{1,80}$'),
 characters integer NOT NULL CHECK (characters BETWEEN 1 AND 2400),
 period_end timestamptz NOT NULL,
 PRIMARY KEY(job_id,language)
);
ALTER TABLE private.d10_voice_language_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.d10_voice_language_reservations FROM PUBLIC,anon,authenticated,d10_preview_gateway,d10_preview_worker,service_role;
GRANT SELECT,INSERT ON private.d10_voice_language_reservations TO service_role;
GRANT SELECT(job_id,organization_id,language,narration_sha256,voice_id,characters,period_end) ON private.d10_voice_language_reservations TO d10_preview_worker;
CREATE POLICY d10_voice_language_running_read ON private.d10_voice_language_reservations FOR SELECT TO d10_preview_worker USING (
 period_end>now() AND EXISTS(SELECT 1 FROM private.d10_preview_jobs j JOIN private.d10_preview_scope s
 ON s.actor_id=j.actor_id AND s.organization_id=j.organization_id AND s.enabled AND s.video_storage_limit_bytes>0
 WHERE j.id=d10_voice_language_reservations.job_id AND j.organization_id=d10_voice_language_reservations.organization_id AND j.action='publish' AND j.status='running')
);

CREATE FUNCTION private.d10_preview_voice_scope(p_actor uuid,p_org uuid,p_content uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE authorized uuid;
BEGIN
 SELECT c.id INTO STRICT authorized FROM private.d10_preview_scope s
 JOIN core.organizations o ON o.id=s.organization_id AND o.tenant_kind='personal' AND o.status='active'
 JOIN core.organization_members m ON m.organization_id=o.id AND m.user_id=s.actor_id AND m.role='owner' AND m.status='active'
 JOIN core.profiles pr ON pr.id=s.actor_id AND pr.whatsapp_verified_at IS NOT NULL
 JOIN content.content_items c ON c.id=p_content AND c.organization_id=o.id AND c.status='draft' AND c.visibility='private' AND c.rights_status='authorized'
 JOIN commerce.subscriptions sub ON sub.organization_id=o.id AND sub.provider='stripe' AND sub.status='active' AND now()>=sub.period_start AND now()<sub.period_end
 JOIN commerce.plans p ON p.id=sub.plan_id AND p.available AND p.code NOT IN ('free','personal_free')
 JOIN commerce.entitlements e ON e.plan_id=p.id AND e.feature_code='voiceover' AND e.enabled
 JOIN commerce.entitlements v ON v.plan_id=p.id AND v.feature_code='video_processing' AND v.enabled
 WHERE s.actor_id=p_actor AND s.organization_id=p_org AND s.enabled AND s.video_storage_limit_bytes>0
 AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='processing' ORDER BY recorded_at DESC,id DESC LIMIT 1),false);
END $$;

CREATE FUNCTION api.d10_preview_enqueue_reviewed_voice(p_actor uuid,p_org uuid,p_content uuid,p_request uuid,p_hash text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v jsonb; narration jsonb; card jsonb; lang text; langs text[]:='{}'; voice_count integer:=0; cards_count integer:=0; has_logo boolean; has_brand boolean:=false;
 asset uuid; logo uuid; logo_sha text; video_seconds numeric; chars integer; n integer; response jsonb; v_job_id uuid; pe timestamptz;
BEGIN
 PERFORM private.d10_preview_voice_scope(p_actor,p_org,p_content);
 IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR jsonb_typeof(p_payload->'variants') IS DISTINCT FROM 'array'
 OR jsonb_typeof(p_payload->'narrations') IS DISTINCT FROM 'object' OR p_payload->'narrationConfirmed' IS DISTINCT FROM 'true'::jsonb
 OR p_payload->>'voiceSource' IS DISTINCT FROM 'custom' THEN RAISE EXCEPTION 'D10_VOICE_REVIEW_REQUIRED'; END IF;
 n:=jsonb_array_length(p_payload->'variants');
 IF n NOT BETWEEN 1 AND 2 THEN RAISE EXCEPTION 'D10_VOICE_VARIANTS'; END IF;
 asset:=(p_payload->>'originalAssetId')::uuid;
 SELECT a.duration_seconds INTO STRICT video_seconds FROM content.media_assets a WHERE a.id=asset AND a.content_id=p_content
 AND a.asset_role='original' AND a.hosting_provider='r2' AND a.visibility='private' AND a.deleted_at IS NULL AND (a.retention_until IS NULL OR a.retention_until>now());
 IF video_seconds IS NULL OR video_seconds<=0 OR video_seconds>120 THEN RAISE EXCEPTION 'D10_VOICE_DURATION'; END IF;
 has_logo:=(p_payload ? 'logoAssetId') OR (p_payload ? 'logoSha256');
 IF has_logo THEN
  has_brand:=true;logo:=(p_payload->>'logoAssetId')::uuid;logo_sha:=p_payload->>'logoSha256';
  IF logo IS NULL OR logo_sha IS NULL OR logo_sha !~ '^[a-f0-9]{64}$' OR NOT EXISTS(SELECT 1 FROM content.media_assets a WHERE a.id=logo AND a.content_id=p_content
   AND a.asset_role='temporary' AND a.hosting_provider='r2' AND a.visibility='private' AND a.mime_type='image/png' AND a.processing_status='ready'
   AND a.storage_path='d10-media-originals/branding/'||p_org::text||'/'||p_content::text||'/'||logo::text||'-'||logo_sha||'.png'
   AND a.deleted_at IS NULL AND a.retention_until>now()) THEN RAISE EXCEPTION 'D10_BRAND_NOT_READY'; END IF;
 END IF;
 FOR v IN SELECT value FROM jsonb_array_elements(p_payload->'variants') LOOP
  lang:=v->>'language';
  IF lang IS NULL OR lang NOT IN ('es','en') OR lang=ANY(langs) OR jsonb_typeof(v->'voiceover') IS DISTINCT FROM 'boolean'
   OR v->'subtitles' IS DISTINCT FROM 'true'::jsonb OR v->'burnIn' IS DISTINCT FROM 'true'::jsonb
   OR v->'logo' IS DISTINCT FROM to_jsonb(has_logo) OR jsonb_typeof(v->'cover') IS DISTINCT FROM 'boolean' OR jsonb_typeof(v->'endScreen') IS DISTINCT FROM 'boolean'
   OR (v->'voiceover'='true'::jsonb AND coalesce(v->>'audioMode','') NOT IN ('replace','duck'))
   OR (v->'voiceover'='false'::jsonb AND v->>'audioMode' IS DISTINCT FROM 'original') THEN RAISE EXCEPTION 'D10_VOICE_VARIANTS'; END IF;
  langs:=array_append(langs,lang);
  IF v->'voiceover'='true'::jsonb THEN
   voice_count:=voice_count+1;narration:=p_payload->'narrations'->lang;
   IF jsonb_typeof(narration) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(narration))<>9
    OR narration->>'id' IS DISTINCT FROM p_request::text OR narration->'version' IS DISTINCT FROM '1'::jsonb OR narration->>'status' IS DISTINCT FROM 'approved'
    OR narration->>'organizationId' IS DISTINCT FROM p_org::text OR narration->>'language' IS DISTINCT FROM lang
    OR jsonb_typeof(narration->'text') IS DISTINCT FROM 'string' OR jsonb_typeof(narration->'characters') IS DISTINCT FROM 'number'
    OR coalesce(narration->>'voiceId','') !~ '^[a-zA-Z0-9_-]{1,80}$' OR coalesce(narration->>'sha256','') !~ '^[a-f0-9]{64}$'
    OR (narration->>'text') ~ '[[:cntrl:]<>]' OR length(btrim(narration->>'text'))=0
    OR narration->>'sha256' IS DISTINCT FROM encode(sha256(convert_to(narration->>'text','UTF8')),'hex')
   THEN RAISE EXCEPTION 'D10_VOICE_REVIEW_INTEGRITY'; END IF;
   chars:=length(narration->>'text');
   IF chars NOT BETWEEN 1 AND least(2400,floor(round(video_seconds*1000)/50))
   OR narration->'characters' IS DISTINCT FROM to_jsonb(chars) THEN RAISE EXCEPTION 'D10_VOICE_CHARACTER_BUDGET'; END IF;
  END IF;
  IF v->'cover'='true'::jsonb OR v->'endScreen'='true'::jsonb THEN
   has_brand:=true;cards_count:=cards_count+1;card:=p_payload->'brandCards'->lang;
   IF p_payload->'brandTextConfirmed' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(card) IS DISTINCT FROM 'object'
    OR jsonb_typeof(card->'title') IS DISTINCT FROM 'string' OR jsonb_typeof(card->'cta') IS DISTINCT FROM 'string'
    OR (SELECT count(*) FROM jsonb_object_keys(card))<>2 OR length(btrim(card->>'title')) NOT BETWEEN 1 AND 56 OR length(card->>'cta')>90
    OR (card->>'title') ~ '[[:cntrl:]]' OR (card->>'cta') ~ '[[:cntrl:]]'
    OR (v->'endScreen'='true'::jsonb AND (length(btrim(card->>'cta'))=0 OR video_seconds<3))
    OR (v->'endScreen'='false'::jsonb AND card->>'cta'<>'') THEN RAISE EXCEPTION 'D10_BRAND_CARDS_INVALID'; END IF;
  END IF;
 END LOOP;
 IF voice_count<1 OR voice_count<>(SELECT count(*) FROM jsonb_object_keys(p_payload->'narrations')) THEN RAISE EXCEPTION 'D10_VOICE_VARIANTS'; END IF;
 IF (cards_count=0 AND ((p_payload ? 'brandCards') OR (p_payload ? 'brandTextConfirmed')))
 OR (cards_count>0 AND (jsonb_typeof(p_payload->'brandCards') IS DISTINCT FROM 'object' OR cards_count<>(SELECT count(*) FROM jsonb_object_keys(p_payload->'brandCards')))) THEN RAISE EXCEPTION 'D10_BRAND_CARDS_INVALID'; END IF;
 IF has_brand THEN PERFORM private.d10_preview_brand_capacity(p_actor,p_org,p_content); END IF;
 -- Existing function reserves processed pieces and one original under the organization lock.
 response:=api.d10_preview_enqueue_voice(p_actor,p_org,p_content,p_request,p_hash,p_payload);
 v_job_id:=(response->>'jobId')::uuid;
 SELECT r.period_end INTO STRICT pe FROM private.d10_voice_original_reservations r WHERE r.job_id=v_job_id AND r.organization_id=p_org AND r.language_count=voice_count;
 FOR v IN SELECT value FROM jsonb_array_elements(p_payload->'variants') WHERE value->'voiceover'='true'::jsonb LOOP
  lang:=v->>'language';narration:=p_payload->'narrations'->lang;
  INSERT INTO private.d10_voice_language_reservations(job_id,organization_id,language,narration_sha256,voice_id,characters,period_end)
   VALUES(v_job_id,p_org,lang,narration->>'sha256',narration->>'voiceId',(narration->>'characters')::integer,pe) ON CONFLICT ON CONSTRAINT d10_voice_language_reservations_pkey DO NOTHING;
  IF NOT EXISTS(SELECT 1 FROM private.d10_voice_language_reservations r WHERE r.job_id=v_job_id AND r.organization_id=p_org AND r.language=lang
   AND r.narration_sha256=narration->>'sha256' AND r.voice_id=narration->>'voiceId' AND r.characters=(narration->>'characters')::integer AND r.period_end=pe)
   THEN RAISE EXCEPTION 'D10_VOICE_RESERVATION_CONFLICT'; END IF;
 END LOOP;
 RETURN response;
END $$;

-- Audio can be inserted only for an existing scoped, running, paid, reserved job,
-- exact per-language reservation and exact pending R2 artifact, not for arbitrary content.
CREATE POLICY d10_preview_worker_voice_private ON content.media_assets FOR INSERT TO d10_preview_worker WITH CHECK (
 asset_role='audio' AND hosting_provider='r2' AND visibility='private' AND playback_type='none' AND playback_status='restricted' AND processing_status='ready'
 AND mime_type='audio/wav' AND width_px IS NULL AND height_px IS NULL AND duration_seconds>0 AND duration_seconds<=120
 AND language IN ('es','en') AND retention_until>now() AND retention_until<=now()+interval '7 days' AND file_size_bytes>44 AND file_size_bytes<=4194304
 AND EXISTS (
 SELECT 1 FROM private.d10_preview_jobs j
 JOIN private.d10_preview_scope s ON s.actor_id=j.actor_id AND s.organization_id=j.organization_id AND s.enabled AND s.video_storage_limit_bytes>0
 JOIN core.organizations o ON o.id=j.organization_id AND o.tenant_kind='personal' AND o.status='active'
 JOIN core.organization_members m ON m.organization_id=o.id AND m.user_id=j.actor_id AND m.role='owner' AND m.status='active'
 JOIN content.content_items c ON c.id=j.content_id AND c.organization_id=j.organization_id
 JOIN commerce.usage_records u ON u.organization_id=j.organization_id AND u.request_key='preview:'||j.id::text
 JOIN commerce.subscriptions sub ON sub.organization_id=o.id AND sub.provider='stripe' AND sub.status='active' AND now()>=sub.period_start AND now()<sub.period_end
 JOIN commerce.plans p ON p.id=sub.plan_id AND p.available AND p.code NOT IN ('free','personal_free')
 JOIN commerce.entitlements e ON e.plan_id=p.id AND e.feature_code='voiceover' AND e.enabled
 JOIN commerce.entitlements v ON v.plan_id=p.id AND v.feature_code='video_processing' AND v.enabled
 JOIN private.d10_voice_language_reservations b ON b.job_id=j.id AND b.organization_id=j.organization_id AND b.language=media_assets.language AND b.period_end>now()
 WHERE j.status='running' AND j.action='publish' AND u.status='reserved' AND u.period_end>now() AND u.resource_code='processed_pieces'
 AND u.amount=jsonb_array_length(j.payload->'variants') AND j.payload->'narrationConfirmed'='true'::jsonb
 AND b.narration_sha256=j.payload->'narrations'->media_assets.language->>'sha256' AND b.voice_id=j.payload->'narrations'->media_assets.language->>'voiceId'
 AND c.status='draft' AND c.visibility='private' AND c.rights_status='authorized'
 AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='processing' ORDER BY cp.recorded_at DESC,cp.id DESC LIMIT 1),false)
 AND j.content_id=media_assets.content_id AND j.payload->>'originalAssetId'=media_assets.parent_asset_id::text
 AND media_assets.storage_path='d10-media-processed/voice/'||j.organization_id::text||'/'||j.content_id::text||'/'||media_assets.id::text||'.wav'
 AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(j.payload->'variants')='array' THEN j.payload->'variants' ELSE '[]'::jsonb END) variant
  WHERE variant->>'language'=media_assets.language AND variant->'voiceover'='true'::jsonb)
 AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(j.result->'pendingObjects')='array' THEN j.result->'pendingObjects' ELSE '[]'::jsonb END) po
  WHERE po->>'id'=media_assets.id::text AND po->>'storagePath'=media_assets.storage_path AND po->>'kind'='voice'
  AND po->>'language'=media_assets.language AND po->>'bytes'=media_assets.file_size_bytes::text AND po->>'sha256' ~ '^[a-f0-9]{64}$')
 ));

-- Only the submitting actor may read a single WAV while the job awaits alignment review.
CREATE FUNCTION api.d10_preview_read_voice_review(p_actor uuid,p_job uuid,p_asset uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE j record; item jsonb; result jsonb; asset_key text;
BEGIN
 SELECT jb.organization_id,jb.content_id,jb.payload,jb.result INTO STRICT j FROM private.d10_preview_jobs jb
 WHERE jb.id=p_job AND jb.actor_id=p_actor AND jb.status='review_required' AND jb.action='publish' AND jb.result->>'phase'='voice_alignment_review';
 PERFORM private.d10_preview_voice_scope(p_actor,j.organization_id,j.content_id);
 SELECT v INTO STRICT item FROM jsonb_array_elements(CASE WHEN jsonb_typeof(j.result->'voices')='array' THEN j.result->'voices' ELSE '[]'::jsonb END) v
 WHERE v->>'assetId'=p_asset::text AND v->>'language' IN ('es','en') AND v->>'audioSha256' ~ '^[a-f0-9]{64}$' AND v->>'bytes' ~ '^[1-9][0-9]{0,6}$';
 IF NOT EXISTS(SELECT 1 FROM private.d10_voice_language_reservations r WHERE r.job_id=p_job AND r.organization_id=j.organization_id AND r.period_end>now()
  AND r.language=item->>'language' AND r.narration_sha256=item->>'narrationSha256' AND r.voice_id=item->>'voiceId') THEN RETURN NULL; END IF;
 asset_key:='d10-media-processed/voice/'||j.organization_id::text||'/'||j.content_id::text||'/'||p_asset::text||'.wav';
 SELECT jsonb_build_object('organizationId',j.organization_id,'contentId',j.content_id,'assetId',a.id,'storagePath',a.storage_path,'bytes',a.file_size_bytes,'sha256',item->>'audioSha256')
 INTO STRICT result FROM content.media_assets a WHERE a.id=p_asset AND a.content_id=j.content_id AND a.storage_path=asset_key
 AND a.parent_asset_id::text=j.payload->>'originalAssetId' AND a.asset_role='audio' AND a.hosting_provider='r2' AND a.visibility='private'
 AND a.mime_type='audio/wav' AND a.processing_status='ready' AND a.deleted_at IS NULL AND a.retention_until>now()
 AND a.language=item->>'language' AND a.file_size_bytes=(item->>'bytes')::bigint AND a.file_size_bytes BETWEEN 45 AND 4194304;
 RETURN result;
EXCEPTION WHEN no_data_found OR too_many_rows THEN RETURN NULL;
END $$;

-- No regeneration or new quota. Only an exact reviewed snapshot may resume.
CREATE FUNCTION api.d10_preview_approve_voice_review(p_actor uuid,p_job uuid,p_review_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE j record; entry jsonb; n integer; updated integer;
BEGIN
 IF p_review_hash IS NULL OR p_review_hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'D10_VOICE_REVIEW_HASH'; END IF;
 SELECT jb.organization_id,jb.content_id,jb.payload,jb.result,jb.status INTO STRICT j FROM private.d10_preview_jobs jb
 WHERE jb.id=p_job AND jb.actor_id=p_actor AND jb.action='publish' FOR UPDATE;
 PERFORM private.d10_preview_voice_scope(p_actor,j.organization_id,j.content_id);
 IF j.status IN ('queued','running') AND j.result->>'phase'='voice_render_approved' AND j.result->>'reviewHash'=p_review_hash THEN
  RETURN jsonb_build_object('jobId',p_job,'status',j.status);
 END IF;
 IF j.status='review_required' AND j.result->'voice'->>'reviewHash'=p_review_hash THEN RETURN jsonb_build_object('jobId',p_job,'status',j.status); END IF;
 IF j.status IS DISTINCT FROM 'review_required' OR j.result->>'phase' IS DISTINCT FROM 'voice_alignment_review' OR j.result->>'reviewHash' IS DISTINCT FROM p_review_hash
 OR jsonb_typeof(j.result->'voices') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'D10_VOICE_REVIEW_STATE'; END IF;
 n:=jsonb_array_length(j.result->'voices');
 IF n NOT BETWEEN 1 AND 2 OR n<>(SELECT count(*) FROM private.d10_voice_language_reservations r WHERE r.job_id=p_job AND r.organization_id=j.organization_id AND r.period_end>now())
 OR n<>(SELECT count(DISTINCT v->>'language') FROM jsonb_array_elements(j.result->'voices') v)
 OR NOT EXISTS(SELECT 1 FROM commerce.usage_records u WHERE u.organization_id=j.organization_id AND u.request_key='preview:'||p_job::text
   AND u.resource_code='processed_pieces' AND u.status='reserved' AND u.period_end>now() AND u.amount=jsonb_array_length(j.payload->'variants'))
 THEN RAISE EXCEPTION 'D10_VOICE_RESERVATION_REQUIRED'; END IF;
 FOR entry IN SELECT value FROM jsonb_array_elements(j.result->'voices') LOOP
  IF api.d10_preview_read_voice_review(p_actor,p_job,(entry->>'assetId')::uuid) IS NULL
   OR entry->>'segmentsSha256' IS NULL OR entry->>'segmentsSha256' !~ '^[a-f0-9]{64}$'
   OR jsonb_typeof(entry->'segments') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'D10_VOICE_REVIEW_INTEGRITY'; END IF;
 END LOOP;
 UPDATE private.d10_preview_jobs SET status='queued',result=jsonb_set(j.result,'{phase}','"voice_render_approved"'::jsonb),updated_at=now()
 WHERE id=p_job AND actor_id=p_actor AND status='review_required';
 GET DIAGNOSTICS updated=ROW_COUNT;
 IF updated<>1 THEN RAISE EXCEPTION 'D10_VOICE_REVIEW_STATE'; END IF;
 RETURN jsonb_build_object('jobId',p_job,'status','queued');
END $$;

REVOKE ALL ON FUNCTION private.d10_preview_voice_scope(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,d10_preview_gateway,d10_preview_worker;
REVOKE ALL ON FUNCTION api.d10_preview_enqueue_reviewed_voice(uuid,uuid,uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,d10_preview_gateway,d10_preview_worker;
REVOKE ALL ON FUNCTION api.d10_preview_read_voice_review(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,d10_preview_gateway,d10_preview_worker;
REVOKE ALL ON FUNCTION api.d10_preview_approve_voice_review(uuid,uuid,text) FROM PUBLIC,anon,authenticated,d10_preview_gateway,d10_preview_worker;
GRANT EXECUTE ON FUNCTION private.d10_preview_voice_scope(uuid,uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION api.d10_preview_enqueue_reviewed_voice(uuid,uuid,uuid,uuid,text,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION api.d10_preview_read_voice_review(uuid,uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION api.d10_preview_approve_voice_review(uuid,uuid,text) TO service_role;
GRANT SELECT(payload),UPDATE(status,result,updated_at) ON private.d10_preview_jobs TO service_role;
-- Paid offers/entitlements remain unchanged; enabling them requires configuration and live validation.
COMMIT;
