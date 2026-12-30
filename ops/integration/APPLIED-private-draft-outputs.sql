-- Applied after explicit authorization. Do not reapply without checking migration history.
GRANT INSERT (id,organization_id,content_id,place_id,title,objective,input_parameters,hook,introduction,first_body,first_open_loop,second_body,second_open_loop,final_body,call_to_action,full_script,estimated_seconds,status,model,prompt_version,created_by) ON content.scripts TO d10_preview_worker;
CREATE POLICY d10_preview_worker_script_draft ON content.scripts FOR INSERT TO d10_preview_worker WITH CHECK (status='draft' AND EXISTS (
 SELECT 1 FROM private.d10_preview_jobs j
 JOIN private.d10_preview_scope s ON s.actor_id=j.actor_id AND s.organization_id=j.organization_id AND s.enabled AND s.video_storage_limit_bytes>0
 JOIN core.organizations o ON o.id=j.organization_id AND o.tenant_kind='personal' AND o.status='active'
 JOIN core.organization_members m ON m.organization_id=o.id AND m.user_id=j.actor_id AND m.role='owner' AND m.status='active'
 JOIN content.content_items c ON c.id=j.content_id AND c.organization_id=j.organization_id
 JOIN commerce.usage_records u ON u.organization_id=j.organization_id AND u.request_key='preview:'||j.id::text
 
 WHERE j.status='running' AND j.action='speech' AND u.status='reserved' AND u.period_end>now()
 AND u.resource_code='scripts' AND u.amount=1
 AND c.status='draft' AND c.visibility='private' AND c.rights_status='authorized'
 AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='processing' ORDER BY cp.recorded_at DESC,cp.id DESC LIMIT 1),false)
 AND j.organization_id=scripts.organization_id AND j.content_id=scripts.content_id AND j.actor_id=scripts.created_by AND c.place_id IS NOT DISTINCT FROM scripts.place_id
));
GRANT SELECT(parent_asset_id,playback_type) ON content.media_assets TO d10_preview_worker;
GRANT INSERT (id,content_id,parent_asset_id,asset_role,hosting_provider,storage_path,playback_type,playback_status,processing_status,visibility,mime_type,duration_seconds,file_size_bytes,width_px,height_px,language,retention_until) ON content.media_assets TO d10_preview_worker;
CREATE POLICY d10_preview_worker_processed_private ON content.media_assets FOR INSERT TO d10_preview_worker WITH CHECK (
 asset_role='processed' AND hosting_provider='r2' AND visibility='private' AND playback_type='none' AND playback_status='restricted' AND processing_status='ready' AND mime_type='video/mp4'
 AND retention_until>now() AND retention_until<=now()+interval '7 days' AND file_size_bytes>0 AND file_size_bytes<=104857600 AND duration_seconds>0 AND duration_seconds<=120
 AND EXISTS (
 SELECT 1 FROM private.d10_preview_jobs j
 JOIN private.d10_preview_scope s ON s.actor_id=j.actor_id AND s.organization_id=j.organization_id AND s.enabled AND s.video_storage_limit_bytes>0
 JOIN core.organizations o ON o.id=j.organization_id AND o.tenant_kind='personal' AND o.status='active'
 JOIN core.organization_members m ON m.organization_id=o.id AND m.user_id=j.actor_id AND m.role='owner' AND m.status='active'
 JOIN content.content_items c ON c.id=j.content_id AND c.organization_id=j.organization_id
 JOIN commerce.usage_records u ON u.organization_id=j.organization_id AND u.request_key='preview:'||j.id::text
 
 WHERE j.status='running' AND j.action='publish' AND u.status='reserved' AND u.period_end>now()
 AND u.resource_code='processed_pieces' AND u.amount=jsonb_array_length(j.payload->'variants')
 AND c.status='draft' AND c.visibility='private' AND c.rights_status='authorized'
 AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='processing' ORDER BY cp.recorded_at DESC,cp.id DESC LIMIT 1),false)
 AND j.content_id=media_assets.content_id AND j.payload->>'originalAssetId'=media_assets.parent_asset_id::text AND media_assets.storage_path='d10-media-processed/processed/'||j.organization_id::text||'/'||j.content_id::text||'/'||media_assets.id::text||'.mp4' AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(j.result->'pendingObjects')='array' THEN j.result->'pendingObjects' ELSE '[]'::jsonb END) po WHERE po->>'id'=media_assets.id::text AND po->>'storagePath'=media_assets.storage_path)
)
);
GRANT INSERT(content_id,asset_id,language,kind,status), SELECT(id,content_id,asset_id,kind,status) ON content.caption_tracks TO d10_preview_worker;
CREATE POLICY d10_preview_worker_caption_draft ON content.caption_tracks FOR INSERT TO d10_preview_worker WITH CHECK (status='draft' AND kind='captions' AND EXISTS (
 SELECT 1 FROM private.d10_preview_jobs j
 JOIN private.d10_preview_scope s ON s.actor_id=j.actor_id AND s.organization_id=j.organization_id AND s.enabled AND s.video_storage_limit_bytes>0
 JOIN core.organizations o ON o.id=j.organization_id AND o.tenant_kind='personal' AND o.status='active'
 JOIN core.organization_members m ON m.organization_id=o.id AND m.user_id=j.actor_id AND m.role='owner' AND m.status='active'
 JOIN content.content_items c ON c.id=j.content_id AND c.organization_id=j.organization_id
 JOIN commerce.usage_records u ON u.organization_id=j.organization_id AND u.request_key='preview:'||j.id::text
 JOIN content.media_assets a ON a.content_id=j.content_id
 WHERE j.status='running' AND j.action='publish' AND u.status='reserved' AND u.period_end>now()
 AND u.resource_code='processed_pieces' AND u.amount=jsonb_array_length(j.payload->'variants')
 AND c.status='draft' AND c.visibility='private' AND c.rights_status='authorized'
 AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='processing' ORDER BY cp.recorded_at DESC,cp.id DESC LIMIT 1),false)
 AND j.content_id=caption_tracks.content_id AND a.id=caption_tracks.asset_id AND a.visibility='private' AND a.asset_role='processed' AND a.hosting_provider='r2' AND a.playback_type='none' AND a.deleted_at IS NULL AND j.payload->>'originalAssetId'=a.parent_asset_id::text AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(j.result->'pendingObjects')='array' THEN j.result->'pendingObjects' ELSE '[]'::jsonb END) po WHERE po->>'id'=a.id::text AND po->>'storagePath'=a.storage_path)
));
CREATE POLICY d10_preview_worker_caption_read ON content.caption_tracks FOR SELECT TO d10_preview_worker USING (status='draft' AND kind='captions' AND EXISTS (
 SELECT 1 FROM private.d10_preview_jobs j
 JOIN private.d10_preview_scope s ON s.actor_id=j.actor_id AND s.organization_id=j.organization_id AND s.enabled AND s.video_storage_limit_bytes>0
 JOIN core.organizations o ON o.id=j.organization_id AND o.tenant_kind='personal' AND o.status='active'
 JOIN core.organization_members m ON m.organization_id=o.id AND m.user_id=j.actor_id AND m.role='owner' AND m.status='active'
 JOIN content.content_items c ON c.id=j.content_id AND c.organization_id=j.organization_id
 JOIN commerce.usage_records u ON u.organization_id=j.organization_id AND u.request_key='preview:'||j.id::text
 JOIN content.media_assets a ON a.content_id=j.content_id
 WHERE j.status='running' AND j.action='publish' AND u.status='reserved' AND u.period_end>now()
 AND u.resource_code='processed_pieces' AND u.amount=jsonb_array_length(j.payload->'variants')
 AND c.status='draft' AND c.visibility='private' AND c.rights_status='authorized'
 AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='processing' ORDER BY cp.recorded_at DESC,cp.id DESC LIMIT 1),false)
 AND j.content_id=caption_tracks.content_id AND a.id=caption_tracks.asset_id AND a.visibility='private' AND a.asset_role='processed' AND a.hosting_provider='r2' AND a.playback_type='none' AND a.deleted_at IS NULL AND j.payload->>'originalAssetId'=a.parent_asset_id::text AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(j.result->'pendingObjects')='array' THEN j.result->'pendingObjects' ELSE '[]'::jsonb END) po WHERE po->>'id'=a.id::text AND po->>'storagePath'=a.storage_path)
));
GRANT INSERT(track_id,sequence,start_ms,end_ms,body) ON content.caption_segments TO d10_preview_worker;
CREATE POLICY d10_preview_worker_caption_segments_draft ON content.caption_segments FOR INSERT TO d10_preview_worker WITH CHECK (EXISTS (
 SELECT 1 FROM private.d10_preview_jobs j
 JOIN private.d10_preview_scope s ON s.actor_id=j.actor_id AND s.organization_id=j.organization_id AND s.enabled AND s.video_storage_limit_bytes>0
 JOIN core.organizations o ON o.id=j.organization_id AND o.tenant_kind='personal' AND o.status='active'
 JOIN core.organization_members m ON m.organization_id=o.id AND m.user_id=j.actor_id AND m.role='owner' AND m.status='active'
 JOIN content.content_items c ON c.id=j.content_id AND c.organization_id=j.organization_id
 JOIN commerce.usage_records u ON u.organization_id=j.organization_id AND u.request_key='preview:'||j.id::text
 JOIN content.caption_tracks t ON t.content_id=j.content_id JOIN content.media_assets a ON a.id=t.asset_id AND a.content_id=j.content_id
 WHERE j.status='running' AND j.action='publish' AND u.status='reserved' AND u.period_end>now()
 AND u.resource_code='processed_pieces' AND u.amount=jsonb_array_length(j.payload->'variants')
 AND c.status='draft' AND c.visibility='private' AND c.rights_status='authorized'
 AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='processing' ORDER BY cp.recorded_at DESC,cp.id DESC LIMIT 1),false)
 AND t.id=caption_segments.track_id AND t.status='draft' AND t.kind='captions' AND a.visibility='private' AND a.asset_role='processed' AND a.hosting_provider='r2' AND a.playback_type='none' AND a.deleted_at IS NULL AND j.payload->>'originalAssetId'=a.parent_asset_id::text AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(j.result->'pendingObjects')='array' THEN j.result->'pendingObjects' ELSE '[]'::jsonb END) po WHERE po->>'id'=a.id::text AND po->>'storagePath'=a.storage_path)
));
