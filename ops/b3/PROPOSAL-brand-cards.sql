-- REVIEW ONLY: new service-only functions and a narrow thumbnail policy.
-- No existing functions, queue, subscriptions, entitlements or quotas are modified.
BEGIN;
CREATE FUNCTION api.d10_preview_enqueue_brand_cards(p_actor uuid,p_org uuid,p_content uuid,p_action text,p_request uuid,p_hash text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v jsonb; card jsonb; n integer; n_cards integer:=0; lang text; langs text[]:='{}'; asset uuid; logo uuid; sha text; has_logo boolean; video_seconds numeric;
BEGIN
 PERFORM private.d10_preview_brand_capacity(p_actor,p_org,p_content);
 IF p_action IS DISTINCT FROM 'publish' OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
 OR jsonb_typeof(p_payload->'variants') IS DISTINCT FROM 'array' OR jsonb_typeof(p_payload->'brandCards') IS DISTINCT FROM 'object'
 OR p_payload->'brandTextConfirmed' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'D10_BRAND_CARDS_INVALID'; END IF;
 n:=jsonb_array_length(p_payload->'variants');
 IF n NOT BETWEEN 1 AND 2 THEN RAISE EXCEPTION 'D10_BRAND_CARDS_INVALID'; END IF;
 asset:=(p_payload->>'originalAssetId')::uuid;
 SELECT a.duration_seconds INTO STRICT video_seconds FROM content.media_assets a WHERE a.id=asset AND a.content_id=p_content
  AND a.asset_role='original' AND a.hosting_provider='r2' AND a.visibility='private' AND a.deleted_at IS NULL AND (a.retention_until IS NULL OR a.retention_until>now());
 IF video_seconds IS NULL OR video_seconds<=0 OR video_seconds>120 THEN RAISE EXCEPTION 'D10_BRAND_DURATION'; END IF;
 has_logo:=(p_payload ? 'logoAssetId') OR (p_payload ? 'logoSha256');
 IF has_logo THEN
  logo:=(p_payload->>'logoAssetId')::uuid; sha:=p_payload->>'logoSha256';
  IF logo IS NULL OR sha IS NULL OR sha !~ '^[a-f0-9]{64}$' OR NOT EXISTS (
   SELECT 1 FROM content.media_assets a WHERE a.id=logo AND a.content_id=p_content AND a.asset_role='temporary'
   AND a.hosting_provider='r2' AND a.visibility='private' AND a.mime_type='image/png' AND a.processing_status='ready'
   AND a.storage_path='d10-media-originals/branding/'||p_org::text||'/'||p_content::text||'/'||logo::text||'-'||sha||'.png'
   AND a.deleted_at IS NULL AND a.retention_until>now()
  ) THEN RAISE EXCEPTION 'D10_BRAND_NOT_READY'; END IF;
 END IF;
 FOR v IN SELECT value FROM jsonb_array_elements(p_payload->'variants') LOOP
  lang:=v->>'language';
  IF lang IS NULL OR lang NOT IN ('es','en') OR lang=ANY(langs)
   OR v->'voiceover' IS DISTINCT FROM 'false'::jsonb OR v->'subtitles' IS DISTINCT FROM 'true'::jsonb
   OR v->'burnIn' IS DISTINCT FROM 'true'::jsonb OR v->>'audioMode' IS DISTINCT FROM 'original'
   OR v->'logo' IS DISTINCT FROM to_jsonb(has_logo)
   OR jsonb_typeof(v->'cover') IS DISTINCT FROM 'boolean' OR jsonb_typeof(v->'endScreen') IS DISTINCT FROM 'boolean'
  THEN RAISE EXCEPTION 'D10_BRAND_CARDS_INVALID'; END IF;
  langs:=array_append(langs,lang);
  IF v->'cover'='true'::jsonb OR v->'endScreen'='true'::jsonb THEN
   n_cards:=n_cards+1; card:=p_payload->'brandCards'->lang;
   IF jsonb_typeof(card) IS DISTINCT FROM 'object' OR jsonb_typeof(card->'title') IS DISTINCT FROM 'string'
    OR jsonb_typeof(card->'cta') IS DISTINCT FROM 'string' OR (SELECT count(*) FROM jsonb_object_keys(card))<>2
    OR length(btrim(card->>'title')) NOT BETWEEN 1 AND 56 OR length(card->>'cta')>90
    OR (card->>'title') ~ '[[:cntrl:]]' OR (card->>'cta') ~ '[[:cntrl:]]'
    OR (v->'endScreen'='true'::jsonb AND (length(btrim(card->>'cta'))=0 OR video_seconds<3))
    OR (v->'endScreen'='false'::jsonb AND card->>'cta'<>'')
   THEN RAISE EXCEPTION 'D10_BRAND_CARDS_INVALID'; END IF;
  END IF;
 END LOOP;
 IF n_cards=0 OR n_cards<>(SELECT count(*) FROM jsonb_object_keys(p_payload->'brandCards')) THEN RAISE EXCEPTION 'D10_BRAND_CARDS_INVALID'; END IF;
 RETURN api.d10_preview_enqueue_metered(p_actor,p_org,p_content,p_action,p_request,p_hash,p_payload);
END $$;

-- The worker can insert only a specific private JPEG recorded in a live reserved
-- job, with paid entitlement, authorized personal scope and exact typed path.
-- Existing column grants already include these fields; no new table grants.
CREATE POLICY d10_preview_worker_cover_private ON content.media_assets FOR INSERT TO d10_preview_worker WITH CHECK (
 asset_role='thumbnail' AND hosting_provider='r2' AND visibility='private'
 AND playback_type='none' AND playback_status='restricted' AND processing_status='ready'
 AND mime_type='image/jpeg' AND duration_seconds IS NULL AND width_px=720 AND height_px=1280
 AND language IN ('es','en') AND retention_until>now() AND retention_until<=now()+interval '7 days'
 AND file_size_bytes>0 AND file_size_bytes<=4194304
 AND EXISTS (
 SELECT 1 FROM private.d10_preview_jobs j
 JOIN private.d10_preview_scope s ON s.actor_id=j.actor_id AND s.organization_id=j.organization_id AND s.enabled AND s.video_storage_limit_bytes>0
 JOIN core.organizations o ON o.id=j.organization_id AND o.tenant_kind='personal' AND o.status='active'
 JOIN core.organization_members m ON m.organization_id=o.id AND m.user_id=j.actor_id AND m.role='owner' AND m.status='active'
 JOIN content.content_items c ON c.id=j.content_id AND c.organization_id=j.organization_id
 JOIN commerce.usage_records u ON u.organization_id=j.organization_id AND u.request_key='preview:'||j.id::text
 JOIN commerce.subscriptions sub ON sub.organization_id=o.id AND sub.provider='stripe' AND sub.status='active' AND now()>=sub.period_start AND now()<sub.period_end
 JOIN commerce.plans p ON p.id=sub.plan_id AND p.available AND p.code NOT IN ('free','personal_free')
 JOIN commerce.entitlements e ON e.plan_id=p.id AND e.feature_code='video_branding' AND e.enabled
 JOIN commerce.entitlements v ON v.plan_id=p.id AND v.feature_code='video_processing' AND v.enabled
 WHERE j.status='running' AND j.action='publish' AND u.status='reserved' AND u.period_end>now()
 AND u.resource_code='processed_pieces' AND u.amount=jsonb_array_length(j.payload->'variants')
 AND j.payload->'brandTextConfirmed'='true'::jsonb
 AND c.status='draft' AND c.visibility='private' AND c.rights_status='authorized'
 AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='processing' ORDER BY cp.recorded_at DESC,cp.id DESC LIMIT 1),false)
 AND j.content_id=media_assets.content_id AND j.payload->>'originalAssetId'=media_assets.parent_asset_id::text
 AND media_assets.storage_path='d10-media-processed/processed/'||j.organization_id::text||'/'||j.content_id::text||'/'||media_assets.id::text||'.jpg'
 AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(j.payload->'variants')='array' THEN j.payload->'variants' ELSE '[]'::jsonb END) variant
  WHERE variant->>'language'=media_assets.language AND variant->'cover'='true'::jsonb)
 AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(j.result->'pendingObjects')='array' THEN j.result->'pendingObjects' ELSE '[]'::jsonb END) po
  WHERE po->>'id'=media_assets.id::text AND po->>'storagePath'=media_assets.storage_path AND po->>'kind'='cover'
  AND po->>'language'=media_assets.language AND po->>'bytes'=media_assets.file_size_bytes::text AND po->>'sha256' ~ '^[a-f0-9]{64}$')
 ));

-- Read one completed cover by the submitting actor, through the private Gateway.
-- No arbitrary object key, public URL, signed URL, or new direct frontend grants.
CREATE FUNCTION api.d10_preview_read_cover(p_actor uuid,p_job uuid,p_asset uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE j record; item jsonb; result jsonb; asset_key text;
BEGIN
 SELECT jb.organization_id,jb.content_id,jb.result INTO STRICT j FROM private.d10_preview_jobs jb
 WHERE jb.id=p_job AND jb.actor_id=p_actor AND jb.status='review_required' AND jb.action='publish';
 PERFORM private.d10_preview_brand_capacity(p_actor,j.organization_id,j.content_id);
 SELECT v INTO STRICT item FROM jsonb_array_elements(CASE WHEN jsonb_typeof(j.result->'assets')='array' THEN j.result->'assets' ELSE '[]'::jsonb END) v
 WHERE v->>'id'=p_asset::text AND v->>'kind'='cover' AND v->>'language' IN ('es','en') AND v->>'sha256' ~ '^[a-f0-9]{64}$' AND v->>'bytes' ~ '^[1-9][0-9]{0,6}$';
 asset_key:='d10-media-processed/processed/'||j.organization_id::text||'/'||j.content_id::text||'/'||p_asset::text||'.jpg';
 SELECT jsonb_build_object('organizationId',j.organization_id,'contentId',j.content_id,'assetId',a.id,'storagePath',a.storage_path,'bytes',a.file_size_bytes,'sha256',item->>'sha256')
 INTO STRICT result FROM content.media_assets a WHERE a.id=p_asset AND a.content_id=j.content_id AND a.storage_path=asset_key
 AND a.asset_role='thumbnail' AND a.hosting_provider='r2' AND a.visibility='private' AND a.mime_type='image/jpeg' AND a.processing_status='ready'
 AND a.deleted_at IS NULL AND a.retention_until>now() AND a.language=item->>'language'
 AND a.file_size_bytes=(item->>'bytes')::bigint AND a.file_size_bytes BETWEEN 1 AND 4194304;
 RETURN result;
EXCEPTION WHEN no_data_found OR too_many_rows THEN RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION api.d10_preview_enqueue_brand_cards(uuid,uuid,uuid,text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,d10_preview_gateway,d10_preview_worker;
REVOKE ALL ON FUNCTION api.d10_preview_read_cover(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,d10_preview_gateway,d10_preview_worker;
GRANT EXECUTE ON FUNCTION api.d10_preview_enqueue_brand_cards(uuid,uuid,uuid,text,uuid,text,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION api.d10_preview_read_cover(uuid,uuid,uuid) TO service_role;
-- Existing service role already has the other job columns used by this read.
GRANT SELECT(content_id) ON private.d10_preview_jobs TO service_role;
COMMIT;
