-- Applied to the private preview deployment; do not re-apply without checking migration history.
-- Non-public data access via an existing service_role server credential, SECURITY INVOKER.
CREATE FUNCTION api.d10_preview_enqueue_metered(p_actor uuid,p_org uuid,p_content uuid,p_action text,p_request uuid,p_hash text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE new_job uuid; existing_hash text; job_status text; amounts jsonb; n integer;
BEGIN
 IF p_actor IS NULL OR p_org IS NULL OR p_content IS NULL OR p_request IS NULL OR p_hash IS NULL OR p_hash !~ '^[a-f0-9]{64}$' OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR p_payload->>'requestId' IS DISTINCT FROM p_request::text THEN
   RAISE EXCEPTION 'D10_PREVIEW_INVALID_INPUT';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM private.d10_preview_scope s JOIN core.organization_members m ON m.organization_id=s.organization_id AND m.user_id=s.actor_id
   JOIN core.organizations o ON o.id=s.organization_id
   WHERE s.actor_id=p_actor AND s.organization_id=p_org AND s.enabled AND s.video_storage_limit_bytes>0 AND m.status='active' AND m.role IN ('owner','admin','editor') AND o.status='active') THEN
   RAISE EXCEPTION 'D10_PREVIEW_SCOPE_REQUIRED';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM content.content_items c WHERE c.id=p_content AND c.organization_id=p_org AND c.status='draft' AND c.visibility='private' AND c.rights_status='authorized'
   AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='processing' ORDER BY cp.recorded_at DESC,cp.id DESC LIMIT 1),false)) THEN
   RAISE EXCEPTION 'D10_PREVIEW_CONTENT_NOT_AUTHORIZED';
 END IF;
 IF p_action='speech' THEN amounts:=jsonb_build_object('scripts',1);
 ELSIF p_action='publish' THEN
   IF jsonb_typeof(p_payload->'variants') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'D10_PREVIEW_INVALID_VARIANTS'; END IF;
   n:=jsonb_array_length(p_payload->'variants');
   IF n NOT BETWEEN 1 AND 2 THEN RAISE EXCEPTION 'D10_PREVIEW_INVALID_VARIANTS'; END IF;
   amounts:=jsonb_build_object('processed_pieces',n);
 ELSE RAISE EXCEPTION 'D10_PREVIEW_INVALID_ACTION'; END IF;
 INSERT INTO private.d10_preview_jobs(actor_id,organization_id,content_id,action,request_id,request_hash,payload)
 VALUES(p_actor,p_org,p_content,p_action,p_request,p_hash,p_payload)
 ON CONFLICT(actor_id,request_id) DO NOTHING RETURNING id,status INTO new_job,job_status;
 IF new_job IS NULL THEN
   SELECT id,status,request_hash INTO new_job,job_status,existing_hash FROM private.d10_preview_jobs WHERE actor_id=p_actor AND request_id=p_request;
   IF existing_hash IS DISTINCT FROM p_hash THEN RAISE EXCEPTION 'D10_PREVIEW_IDEMPOTENCY_CONFLICT'; END IF;
 ELSE
   PERFORM api.reserve_usage(p_org,'preview:'||new_job::text,amounts);
 END IF;
 RETURN jsonb_build_object('jobId',new_job,'status',job_status);
END $$;
REVOKE ALL ON FUNCTION api.d10_preview_enqueue_metered(uuid,uuid,uuid,text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION api.d10_preview_enqueue_metered(uuid,uuid,uuid,text,uuid,text,jsonb) TO service_role;
GRANT SELECT(actor_id,organization_id,enabled,video_storage_limit_bytes) ON private.d10_preview_scope TO service_role;
GRANT SELECT(id,actor_id,request_id,request_hash,status) ON private.d10_preview_jobs TO service_role;
GRANT INSERT(actor_id,organization_id,content_id,action,request_id,request_hash,payload) ON private.d10_preview_jobs TO service_role;
