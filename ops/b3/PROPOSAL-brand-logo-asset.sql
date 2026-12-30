-- REVIEW ONLY: not yet applied. No existing RPC, subscription, policy or queue is replaced.
BEGIN;
CREATE FUNCTION private.d10_preview_brand_capacity(p_actor uuid,p_org uuid,p_content uuid)
RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE cap bigint;
BEGIN
 SELECT least(s.video_storage_limit_bytes,coalesce(l.quantity,s.video_storage_limit_bytes)) INTO STRICT cap
 FROM private.d10_preview_scope s
 JOIN core.organizations o ON o.id=s.organization_id AND o.tenant_kind='personal' AND o.status='active'
 JOIN core.organization_members m ON m.organization_id=o.id AND m.user_id=s.actor_id AND m.role='owner' AND m.status='active'
 JOIN core.profiles pr ON pr.id=s.actor_id AND pr.whatsapp_verified_at IS NOT NULL
 JOIN content.content_items c ON c.id=p_content AND c.organization_id=o.id AND c.status='draft' AND c.visibility='private' AND c.rights_status='authorized'
 JOIN commerce.subscriptions sub ON sub.organization_id=o.id AND sub.provider='stripe' AND sub.status='active' AND now()>=sub.period_start AND now()<sub.period_end
 JOIN commerce.plans p ON p.id=sub.plan_id AND p.available AND p.code NOT IN ('free','personal_free')
 JOIN commerce.entitlements e ON e.plan_id=p.id AND e.feature_code='video_branding' AND e.enabled
 JOIN commerce.entitlements v ON v.plan_id=p.id AND v.feature_code='video_processing' AND v.enabled
 LEFT JOIN commerce.plan_limits l ON l.plan_id=p.id AND l.resource_code='video_storage_bytes'
 WHERE s.actor_id=p_actor AND s.organization_id=p_org AND s.enabled AND s.video_storage_limit_bytes>0
 AND (l.plan_id IS NULL OR l.quantity>0)
 AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='processing' ORDER BY recorded_at DESC,id DESC LIMIT 1),false);
 IF cap IS NULL OR cap<=0 THEN RAISE EXCEPTION 'D10_BRAND_DENIED'; END IF;
 RETURN cap;
END $$;
CREATE FUNCTION api.d10_preview_brand_reserve(p_actor uuid,p_org uuid,p_content uuid,p_upload uuid,p_sha text,p_bytes bigint,p_width integer,p_height integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE cap bigint; used bigint; key text; prior content.media_assets%ROWTYPE;
BEGIN
 IF p_upload IS NULL OR p_sha IS NULL OR p_sha !~ '^[a-f0-9]{64}$' OR p_bytes IS NULL OR p_bytes NOT BETWEEN 45 AND 2097152
 OR p_width IS NULL OR p_height IS NULL OR p_width NOT BETWEEN 8 AND 2048 OR p_height NOT BETWEEN 8 AND 2048 THEN
  RAISE EXCEPTION 'D10_BRAND_INVALID_INPUT';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('d10-preview-storage:'||p_org::text,0));
 cap:=private.d10_preview_brand_capacity(p_actor,p_org,p_content);
 key:='d10-media-originals/branding/'||p_org::text||'/'||p_content::text||'/'||p_upload::text||'-'||p_sha||'.png';
 SELECT * INTO prior FROM content.media_assets WHERE id=p_upload FOR UPDATE;
 IF FOUND THEN
  IF prior.content_id IS DISTINCT FROM p_content OR prior.storage_path IS DISTINCT FROM key OR prior.asset_role IS DISTINCT FROM 'temporary'
   OR prior.hosting_provider IS DISTINCT FROM 'r2' OR prior.visibility IS DISTINCT FROM 'private' OR prior.mime_type IS DISTINCT FROM 'image/png'
   OR prior.file_size_bytes IS DISTINCT FROM p_bytes OR prior.width_px IS DISTINCT FROM p_width OR prior.height_px IS DISTINCT FROM p_height
   OR prior.deleted_at IS NOT NULL OR prior.retention_until IS NULL OR prior.retention_until<=now()
   OR prior.processing_status NOT IN ('pending','ready') THEN RAISE EXCEPTION 'D10_BRAND_IDEMPOTENCY_CONFLICT'; END IF;
  RETURN jsonb_build_object('assetId',p_upload,'storagePath',key,'status',prior.processing_status);
 END IF;
 SELECT (SELECT coalesce(sum(a.file_size_bytes),0) FROM content.media_assets a JOIN content.content_items i ON i.id=a.content_id WHERE i.organization_id=p_org AND a.hosting_provider='r2' AND a.deleted_at IS NULL)
 + (SELECT count(*)*104857600::bigint FROM content.processing_jobs j WHERE j.organization_id=p_org AND j.action='compress_video' AND j.status<>'succeeded')
 + (SELECT coalesce(sum(CASE WHEN obj->>'bytes' ~ '^[1-9][0-9]{0,8}$' THEN greatest(1,(obj->>'bytes')::bigint) ELSE 104857600 END),0)
    FROM private.d10_preview_jobs j CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(j.result->'pendingObjects')='array' THEN j.result->'pendingObjects' ELSE '[]'::jsonb END) obj
    WHERE j.organization_id=p_org AND j.action='publish' AND j.status IN ('running','uncertain','failed')) INTO used;
 IF used+p_bytes>cap THEN RAISE EXCEPTION 'D10_BRAND_STORAGE_CAPACITY'; END IF;
 INSERT INTO content.media_assets(id,content_id,asset_role,hosting_provider,storage_path,playback_type,playback_status,processing_status,visibility,mime_type,file_size_bytes,width_px,height_px,retention_until)
 VALUES(p_upload,p_content,'temporary','r2',key,'none','restricted','pending','private','image/png',p_bytes,p_width,p_height,now()+interval '7 days');
 RETURN jsonb_build_object('assetId',p_upload,'storagePath',key,'status','pending');
END $$;
CREATE FUNCTION api.d10_preview_brand_complete(p_actor uuid,p_org uuid,p_content uuid,p_upload uuid,p_sha text,p_bytes bigint,p_width integer,p_height integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE reservation jsonb; n integer;
BEGIN
 reservation:=api.d10_preview_brand_reserve(p_actor,p_org,p_content,p_upload,p_sha,p_bytes,p_width,p_height);
 UPDATE content.media_assets SET processing_status='ready' WHERE id=p_upload AND content_id=p_content AND processing_status IN ('pending','ready') AND storage_path=reservation->>'storagePath';
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'D10_BRAND_NOT_RESERVED'; END IF;
 RETURN jsonb_build_object('assetId',p_upload,'status','ready');
END $$;
CREATE FUNCTION api.d10_preview_enqueue_logo(p_actor uuid,p_org uuid,p_content uuid,p_action text,p_request uuid,p_hash text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE asset uuid; sha text; key text; n integer;
BEGIN
 PERFORM private.d10_preview_brand_capacity(p_actor,p_org,p_content);
 IF p_action IS DISTINCT FROM 'publish' OR jsonb_typeof(p_payload->'variants') IS DISTINCT FROM 'array' OR p_payload->>'logoAssetId' IS NULL OR p_payload->>'logoSha256' IS NULL THEN RAISE EXCEPTION 'D10_BRAND_INVALID_JOB'; END IF;
 n:=jsonb_array_length(p_payload->'variants'); asset:=(p_payload->>'logoAssetId')::uuid; sha:=p_payload->>'logoSha256';
 IF sha !~ '^[a-f0-9]{64}$' OR n NOT BETWEEN 1 AND 2 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_payload->'variants') v
 WHERE v->'logo' IS DISTINCT FROM 'true'::jsonb OR v->'voiceover' IS DISTINCT FROM 'false'::jsonb OR v->'cover' IS DISTINCT FROM 'false'::jsonb OR v->'endScreen' IS DISTINCT FROM 'false'::jsonb) THEN RAISE EXCEPTION 'D10_BRAND_INVALID_JOB'; END IF;
 key:='d10-media-originals/branding/'||p_org::text||'/'||p_content::text||'/'||asset::text||'-'||sha||'.png';
 IF NOT EXISTS(SELECT 1 FROM content.media_assets a WHERE a.id=asset AND a.content_id=p_content AND a.asset_role='temporary' AND a.hosting_provider='r2' AND a.visibility='private' AND a.mime_type='image/png' AND a.processing_status='ready' AND a.storage_path=key AND a.deleted_at IS NULL AND a.retention_until>now()) THEN RAISE EXCEPTION 'D10_BRAND_NOT_READY'; END IF;
 RETURN api.d10_preview_enqueue_metered(p_actor,p_org,p_content,p_action,p_request,p_hash,p_payload);
END $$;
REVOKE ALL ON FUNCTION private.d10_preview_brand_capacity(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,d10_preview_gateway,d10_preview_worker;
REVOKE ALL ON FUNCTION api.d10_preview_brand_reserve(uuid,uuid,uuid,uuid,text,bigint,integer,integer) FROM PUBLIC,anon,authenticated,d10_preview_gateway,d10_preview_worker;
REVOKE ALL ON FUNCTION api.d10_preview_brand_complete(uuid,uuid,uuid,uuid,text,bigint,integer,integer) FROM PUBLIC,anon,authenticated,d10_preview_gateway,d10_preview_worker;
REVOKE ALL ON FUNCTION api.d10_preview_enqueue_logo(uuid,uuid,uuid,text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,d10_preview_gateway,d10_preview_worker;
GRANT EXECUTE ON FUNCTION private.d10_preview_brand_capacity(uuid,uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION api.d10_preview_brand_reserve(uuid,uuid,uuid,uuid,text,bigint,integer,integer) TO service_role;
GRANT EXECUTE ON FUNCTION api.d10_preview_brand_complete(uuid,uuid,uuid,uuid,text,bigint,integer,integer) TO service_role;
GRANT EXECUTE ON FUNCTION api.d10_preview_enqueue_logo(uuid,uuid,uuid,text,uuid,text,jsonb) TO service_role;
-- Needed for counting pending render objects; existing service role only, not browser or worker.
GRANT SELECT(organization_id,action,result) ON private.d10_preview_jobs TO service_role;
-- Feature only: no activation of paid plans/subscriptions and no free entitlement.
INSERT INTO commerce.entitlements(plan_id,feature_code,enabled)
SELECT id,'video_branding',true FROM commerce.plans WHERE code IN ('essential','business','growth','personal_premium')
ON CONFLICT(plan_id,feature_code) DO NOTHING;
COMMIT;
