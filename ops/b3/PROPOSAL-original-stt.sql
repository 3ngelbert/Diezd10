-- CANDIDATO NO APLICADO. Comparar verify-rag10.sql con el catálogo y revisar grants y bloqueo con dos sesiones.
-- Sólo cubre el resultado STT con texto y marcas válidas. No instalar mientras PUB-02 no acredite el hash del original.
BEGIN;
ALTER TABLE content.transcriptions
  ADD COLUMN b3_source_sha256 text CHECK (b3_source_sha256 ~ '^[0-9a-f]{64}$'),
  ADD COLUMN b3_original_track_id uuid REFERENCES content.caption_tracks(id);
CREATE UNIQUE INDEX b3_original_stt_identity ON content.transcriptions(asset_id,b3_source_sha256,model)
  WHERE b3_source_sha256 IS NOT NULL;

CREATE FUNCTION api.b3_finish_original_stt(p_org uuid,p_job uuid,p_worker uuid,p_asset uuid,
  p_sha text,p_language text,p_text text,p_segments jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE job content.processing_jobs%ROWTYPE; tid uuid; xid uuid; cue jsonb;
  n int:=0; prev bigint:=0; a bigint; b bigint; max_ms bigint;
BEGIN
 IF p_org IS NULL OR p_job IS NULL OR p_worker IS NULL OR p_asset IS NULL OR
    p_sha IS NULL OR p_sha !~ '^[0-9a-f]{64}$' OR p_language IS NULL OR p_language !~ '^[a-z]{2}$' OR
    p_text IS NULL OR length(btrim(p_text)) NOT BETWEEN 1 AND 160000 OR
    jsonb_typeof(p_segments) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'B3_INVALID_INPUT'; END IF;
 IF jsonb_array_length(p_segments) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'B3_SEGMENT_COUNT'; END IF;
 SELECT * INTO job FROM content.processing_jobs j WHERE j.id=p_job AND j.organization_id=p_org AND j.asset_id=p_asset
  AND j.action='b3_transcribe_original' AND j.status='running' AND j.worker_token=p_worker
  AND j.lease_until>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'B3_JOB_SCOPE'; END IF;
 PERFORM 1 FROM content.content_items c WHERE c.id=job.content_id AND c.organization_id=p_org
   AND c.rights_status='authorized' AND c.status<>'retired' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'B3_RIGHTS'; END IF;
 IF NOT coalesce((SELECT bool_and(granted) FROM content.content_permissions cp
   WHERE cp.content_id=job.content_id AND cp.purpose='processing' AND cp.recorded_at=(SELECT max(t.recorded_at)
     FROM content.content_permissions t WHERE t.content_id=job.content_id AND t.purpose='processing')),false)
 THEN RAISE EXCEPTION 'B3_RIGHTS'; END IF;
 SELECT floor(m.duration_seconds*1000)::bigint INTO max_ms FROM content.media_assets m
 WHERE m.id=p_asset AND m.content_id=job.content_id AND m.asset_role='original' AND m.visibility='private'
   AND m.hosting_provider='r2' AND m.processing_status='ready' AND m.deleted_at IS NULL AND m.duration_seconds<=120 FOR UPDATE;
 IF max_ms IS NULL OR max_ms<1 THEN RAISE EXCEPTION 'B3_ORIGINAL'; END IF;
 SELECT id INTO xid FROM content.transcriptions
  WHERE asset_id=p_asset AND b3_source_sha256=p_sha AND model='whisper-large-v3-turbo';
 IF xid IS NULL THEN
   INSERT INTO content.caption_tracks(content_id,asset_id,language,kind,status)
     VALUES(job.content_id,p_asset,p_language,'captions','draft') RETURNING id INTO tid;
   FOR cue IN SELECT value FROM jsonb_array_elements(p_segments) LOOP
     IF jsonb_typeof(cue) IS DISTINCT FROM 'object' OR (cue->>'sequence') IS DISTINCT FROM n::text
       OR coalesce(cue->>'start_ms','') !~ '^[0-9]{1,6}$' OR coalesce(cue->>'end_ms','') !~ '^[0-9]{1,6}$'
       OR jsonb_typeof(cue->'body') IS DISTINCT FROM 'string' OR length(btrim(cue->>'body')) NOT BETWEEN 1 AND 4000
       THEN RAISE EXCEPTION 'B3_SEGMENT'; END IF;
     a:=(cue->>'start_ms')::bigint; b:=(cue->>'end_ms')::bigint;
     IF a<prev OR b<=a OR b>max_ms THEN RAISE EXCEPTION 'B3_TIMING'; END IF;
     INSERT INTO content.caption_segments(track_id,sequence,start_ms,end_ms,body) VALUES(tid,n,a,b,cue->>'body');
     prev:=b; n:=n+1;
   END LOOP;
   INSERT INTO content.transcriptions(content_id,asset_id,language,transcript,model,b3_source_sha256,b3_original_track_id)
      VALUES(job.content_id,p_asset,p_language,p_text,'whisper-large-v3-turbo',p_sha,tid) RETURNING id INTO xid;
 END IF;
 UPDATE content.processing_jobs SET status='succeeded',finished_at=clock_timestamp(),lease_until=NULL,worker_token=NULL,last_error=NULL
   WHERE id=p_job AND lease_until>clock_timestamp();
 IF NOT FOUND THEN RAISE EXCEPTION 'B3_LEASE_EXPIRED'; END IF;
 RETURN xid;
END $$;
REVOKE ALL ON FUNCTION api.b3_finish_original_stt(uuid,uuid,uuid,uuid,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION api.b3_finish_original_stt(uuid,uuid,uuid,uuid,text,text,text,jsonb) TO service_role;
COMMIT;
