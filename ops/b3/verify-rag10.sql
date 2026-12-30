-- Solo lectura. Ejecutar como operador autorizado de Rag 10; no consulta contenido de clientes.
BEGIN READ ONLY;
SELECT table_schema, table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE (table_schema,table_name) IN (('content','transcriptions'),('content','caption_tracks'),('content','caption_segments'),('content','scripts'),('content','media_assets'),('content','processing_jobs'),('commerce','plans'),('commerce','resources'),('commerce','plan_limits'),('commerce','usage_records'))
ORDER BY table_schema, table_name, ordinal_position;
SELECT schemaname,tablename,indexname,indexdef FROM pg_indexes
WHERE schemaname IN ('content','commerce') AND tablename IN ('transcriptions','caption_tracks','caption_segments','scripts','processing_jobs','usage_records');
SELECT n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),pg_get_functiondef(p.oid),
 has_function_privilege('anon',p.oid,'execute') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'execute') AS authenticated_execute,
 has_function_privilege('service_role',p.oid,'execute') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='api' AND p.proname IN ('reserve_usage','finalize_usage','claim_processing_job_scoped','pub02_reserve_compression','pub02_confirm_and_claim','pub02_finish_compression','b3_finish_original_stt');
SELECT p.code,p.available,l.resource_code,l.quantity FROM commerce.plans p LEFT JOIN commerce.plan_limits l ON l.plan_id=p.id
WHERE p.code IN ('free','essential','business') ORDER BY p.code,l.resource_code;
SELECT p.code,e.feature_code,e.enabled FROM commerce.entitlements e JOIN commerce.plans p ON p.id=e.plan_id
WHERE p.code IN ('free','essential','business') ORDER BY p.code,e.feature_code;
ROLLBACK;
