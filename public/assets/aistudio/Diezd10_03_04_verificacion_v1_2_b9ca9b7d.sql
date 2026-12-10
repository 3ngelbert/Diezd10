-- DIEZD10 v1.2 | VERIFICACIÓN DE SOLO LECTURA | ejecutar DESPUÉS de migración consolidada.
-- No muestra datos personales, tokens, teléfonos ni mensajes.
WITH expected(schema_name,expected_tables) AS (VALUES
 ('api',0),('core',9),('geo',9),('content',23),('accessibility',10),('private',14),('knowledge',5),('analytics',8),('commerce',19))
SELECT e.schema_name,e.expected_tables,count(t.tablename) AS actual,count(t.tablename) FILTER(WHERE t.rowsecurity) AS rls,
 CASE WHEN count(t.tablename)=e.expected_tables AND count(t.tablename) FILTER(WHERE t.rowsecurity)=e.expected_tables THEN 'COINCIDE' ELSE 'REVISAR' END AS status
FROM expected e LEFT JOIN pg_tables t ON t.schemaname=e.schema_name GROUP BY e.schema_name,e.expected_tables ORDER BY e.schema_name;
SELECT count(*) AS tablas_d10,count(*) FILTER(WHERE rowsecurity) AS con_rls FROM pg_tables WHERE schemaname IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce');
SELECT (SELECT count(*) FROM public.clientes) AS clientes_originales,(SELECT count(*) FROM private.legacy_clients) AS clientes_copiados,
 (SELECT count(*) FROM public.clientes c FULL JOIN private.legacy_clients l ON l.legacy_id=c.id WHERE l.original_record IS DISTINCT FROM to_jsonb(c)) AS diferencias_desde_copia_original;
-- Diferencias posteriores pueden corresponder a altas/ediciones normales del legado; no sobrescribir ni borrar para igualarlas.
SELECT e.extname,e.extversion,n.nspname AS schema_name FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname IN ('postgis','vector');
SELECT code,name,available,amount_minor/100.0 AS precio_mxn,limits FROM api.public_plans ORDER BY launch_phase,amount_minor;
SELECT code,name,available,amount_minor/100.0 AS precio_mxn,limits FROM api.personal_plans ORDER BY code;
SELECT p.code,e.feature_code,e.enabled FROM commerce.entitlements e JOIN commerce.plans p ON p.id=e.plan_id WHERE e.feature_code='voiceover' ORDER BY p.code;
-- Debe devolver cero filas (tablas nuevas y antiguas D10 sin acceso directo por roles frontend).
SELECT n.nspname,c.relname,c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce') AND c.relkind IN ('r','p') AND (NOT c.relrowsecurity OR has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE'));
-- Esperado: todas las columnas true.
SELECT NOT has_table_privilege('anon','api.public_feed','SELECT') AS gate_anon,
 NOT has_table_privilege('authenticated','api.public_feed','SELECT') AS gate_auth_sin_verificar,
 has_table_privilege('service_role','api.public_feed','SELECT') AS backend_feed,
 NOT has_function_privilege('authenticated','api.confirm_whatsapp_challenge(text,text,text)','EXECUTE') AS webhook_protegido,
 NOT has_function_privilege('anon','api.complete_whatsapp_identity(uuid,text,uuid)','EXECUTE') AS auth_protegido,
 NOT has_function_privilege('authenticated','api.register_consumer(text)','EXECUTE') AS alta_antigua_cerrada,
 has_function_privilege('authenticated','api.create_circle(text,text,text)','EXECUTE') AS crear_circulo,
 NOT has_function_privilege('anon','api.create_circle(text,text,text)','EXECUTE') AS anon_no_crea_circulo,
 NOT has_function_privilege('authenticated','api.moderate_context_comment(uuid,text)','EXECUTE') AS moderacion_protegida;
SELECT to_regclass('public.documents') AS rag_anterior,to_regclass('public.negocios_web') AS webs_anteriores,to_regclass('public.n8n_chat_histories') AS memoria_anterior;
SELECT n.nspname AS esquema,count(*) AS funciones FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce') GROUP BY n.nspname ORDER BY n.nspname;
SELECT schemaname,count(*) AS vistas FROM pg_views WHERE schemaname IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce') GROUP BY schemaname ORDER BY schemaname;
-- No equivale a prueba de dos identidades/organizaciones. Ejecutar las pruebas del manual 12 antes de producción.
