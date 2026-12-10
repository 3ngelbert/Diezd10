-- DIEZD10 | verificación posterior a instalación (solo lectura, sin datos personales)
-- Ejecutar en el mismo SQL Editor. No ejecuta ni modifica servicios externos.
-- 1) Resumen general. Debe mostrar 9 esquemas y 4 planes; los clientes deben coincidir.
SELECT (SELECT count(*) FROM information_schema.schemata WHERE schema_name IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce')) AS esquemas_d10,
       (SELECT count(*) FROM public.clientes) AS clientes_originales,
       (SELECT count(*) FROM private.legacy_clients) AS clientes_copiados,
       (SELECT count(*) FROM public.clientes c FULL JOIN private.legacy_clients l ON l.legacy_id=c.id WHERE l.original_record IS DISTINCT FROM to_jsonb(c)) AS diferencias_clientes,
       (SELECT count(*) FROM commerce.plans) AS planes,
       (SELECT count(*) FROM pg_tables WHERE schemaname IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce')) AS tablas_d10;
-- 2) Extensiones y tablas por esquema.
SELECT e.extname,e.extversion,n.nspname AS esquema FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname IN ('postgis','vector');
SELECT schemaname,count(*) AS tablas,count(*) FILTER(WHERE rowsecurity) AS tablas_con_rls
FROM pg_tables WHERE schemaname IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce') GROUP BY schemaname ORDER BY schemaname;
-- 3) Planes y cuotas. amount_minor está en centavos.
SELECT code,name,launch_phase,available,amount_minor/100.0 AS precio_mxn,tax_behavior,limits FROM api.public_plans ORDER BY launch_phase,amount_minor;
-- 4) Debe retornar cero filas: acceso directo a cualquier tabla de aplicación por roles frontend.
SELECT n.nspname AS esquema,c.relname AS tabla,
 has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS anon_tiene_acceso,
 has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS authenticated_tiene_acceso
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce') AND c.relkind IN ('r','p')
AND (has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE'));
-- 5) Funciones API: revisar que operaciones sensibles solo sean ejecutables por service_role.
SELECT p.proname AS funcion,pg_get_function_identity_arguments(p.oid) AS argumentos,p.prosecdef AS security_definer,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='api' ORDER BY p.proname;
-- 6) Comprobación de RAG anterior, sin mostrar documentos ni mensajes.
SELECT to_regclass('public.documents') AS tabla_rag,to_regclass('public.n8n_chat_histories') AS memoria_anterior,
 to_regclass('public.negocios_web') AS webs_anteriores;
SELECT n.nspname AS esquema,p.proname AS funcion,pg_get_function_identity_arguments(p.oid) AS argumentos,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='match_documents';
-- 7) Diagnóstico del legado. documents/negocios_web se conservan sin alterar permisos para no romper las webs anteriores.
-- Cualquier acceso anon/authenticated a documentos, clientes o historial debe revisarse; no publicar esta salida con terceros.
SELECT c.relname AS tabla,c.relrowsecurity AS rls,
 has_table_privilege('anon',c.oid,'SELECT') AS anon_select,
 has_table_privilege('authenticated',c.oid,'SELECT') AS authenticated_select,
 has_table_privilege('service_role',c.oid,'SELECT') AS service_select
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r'
AND c.relname IN ('clientes','documents','negocios_web','n8n_chat_histories','envios') ORDER BY c.relname;
-- 8) Estado de la exposición de esquemas. El ajuste final se comprueba también en Dashboard > API settings.
SELECT current_setting('pgrst.db_schemas',true) AS configuracion_sesion_pgrst;
