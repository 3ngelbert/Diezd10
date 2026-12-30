-- Applied private preview storage coordination; does not alter regular PUB-02 RPCs.
CREATE FUNCTION api.d10_preview_pub02_reserve(p_actor uuid,p_organization_id uuid,p_content_id uuid,p_original_asset_id uuid,p_extension text,p_original_bytes bigint,p_duration_seconds numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE cap bigint; plan_cap bigint; used_bytes bigint; pending_bytes bigint; pending_render_bytes bigint;
BEGIN
 IF p_original_bytes IS NULL OR p_original_bytes NOT BETWEEN 1 AND 104857600 THEN RAISE EXCEPTION 'D10_PREVIEW_INVALID_BYTES'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('d10-preview-storage:'||p_organization_id::text,0));
 SELECT s.video_storage_limit_bytes INTO cap FROM private.d10_preview_scope s
 JOIN core.organizations o ON o.id=s.organization_id
 WHERE s.actor_id=p_actor AND s.organization_id=p_organization_id AND s.enabled AND o.tenant_kind='personal' AND o.personal_owner_id=p_actor AND o.status='active';
 IF cap IS NULL OR cap<=0 THEN RAISE EXCEPTION 'D10_PREVIEW_STORAGE_REQUIRED'; END IF;
 SELECT l.quantity INTO plan_cap FROM commerce.plan_limits l WHERE l.resource_code='video_storage_bytes' AND l.plan_id=coalesce(
  (SELECT sub.plan_id FROM commerce.subscriptions sub WHERE sub.organization_id=p_organization_id AND sub.provider='stripe' AND sub.status='active' AND now()>=sub.period_start AND now()<sub.period_end),
  (SELECT id FROM commerce.plans WHERE code='personal_free'));
 IF plan_cap IS NOT NULL THEN cap:=least(cap,plan_cap); END IF;
 IF NOT EXISTS(SELECT 1 FROM content.processing_jobs j WHERE j.organization_id=p_organization_id AND j.request_key='pub02:'||p_original_asset_id::text) THEN
   SELECT
    (SELECT coalesce(sum(a.file_size_bytes),0) FROM content.media_assets a JOIN content.content_items c ON c.id=a.content_id WHERE c.organization_id=p_organization_id AND a.hosting_provider='r2' AND a.deleted_at IS NULL),
    (SELECT count(*)*104857600::bigint FROM content.processing_jobs j WHERE j.organization_id=p_organization_id AND j.action='compress_video' AND j.status<>'succeeded'),
    (SELECT coalesce(sum(CASE WHEN obj->>'bytes' ~ '^[1-9][0-9]{0,8}$' THEN greatest(1,(obj->>'bytes')::bigint) ELSE 104857600 END),0)
     FROM private.d10_preview_jobs j CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(j.result->'pendingObjects')='array' THEN j.result->'pendingObjects' ELSE '[]'::jsonb END) obj
     WHERE j.organization_id=p_organization_id AND j.action='publish' AND j.status IN ('running','uncertain','failed'))
    INTO used_bytes,pending_bytes,pending_render_bytes;
    -- Each unresolved compression holds one maximum output; orphaned render outputs stay charged until reconciliation.
    IF used_bytes+pending_bytes+pending_render_bytes+p_original_bytes+104857600>cap THEN RAISE EXCEPTION 'D10_PREVIEW_STORAGE_CAPACITY'; END IF;
 END IF;
 RETURN api.pub02_reserve_compression(p_actor,p_organization_id,p_content_id,p_original_asset_id,p_extension,p_original_bytes,p_duration_seconds);
END $$;
REVOKE ALL ON FUNCTION api.d10_preview_pub02_reserve(uuid,uuid,uuid,uuid,text,bigint,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION api.d10_preview_pub02_reserve(uuid,uuid,uuid,uuid,text,bigint,numeric) TO service_role;
GRANT SELECT (organization_id,action,result) ON private.d10_preview_jobs TO service_role;
CREATE POLICY d10_preview_worker_pending_compression_read ON content.processing_jobs FOR SELECT TO d10_preview_worker USING (
 action='compress_video' AND status<>'succeeded' AND EXISTS(
  SELECT 1 FROM private.d10_preview_scope s JOIN core.organizations o ON o.id=s.organization_id
  WHERE s.organization_id=processing_jobs.organization_id AND s.enabled AND s.video_storage_limit_bytes>0 AND o.tenant_kind='personal' AND o.status='active'
 )
);
