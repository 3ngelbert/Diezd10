-- Run only after the dedicated voice quota proposal is applied. No rows are inserted.
DO $verify$
BEGIN
 IF private.d10_voice_original_limit(2)<>0 OR private.d10_voice_original_limit(8)<>2
 OR private.d10_voice_original_limit(16)<>4 OR private.d10_voice_original_limit(24)<>7
 OR private.d10_voice_original_limit(-1) IS NOT NULL THEN RAISE EXCEPTION 'D10_VOICE_LIMIT_TEST_FAILED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='private' AND c.relname='d10_voice_original_reservations' AND c.relrowsecurity)
 THEN RAISE EXCEPTION 'D10_VOICE_RLS_TEST_FAILED'; END IF;
 IF has_table_privilege('anon','private.d10_voice_original_reservations','SELECT')
 OR has_table_privilege('authenticated','private.d10_voice_original_reservations','SELECT')
 OR has_table_privilege('d10_preview_worker','private.d10_voice_original_reservations','INSERT')
 OR has_table_privilege('d10_preview_gateway','private.d10_voice_original_reservations','INSERT')
 OR NOT has_table_privilege('service_role','private.d10_voice_original_reservations','INSERT')
 OR has_function_privilege('anon','api.d10_preview_enqueue_voice(uuid,uuid,uuid,uuid,text,jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','api.d10_preview_enqueue_voice(uuid,uuid,uuid,uuid,text,jsonb)','EXECUTE')
 OR NOT has_function_privilege('service_role','api.d10_preview_enqueue_voice(uuid,uuid,uuid,uuid,text,jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'D10_VOICE_GRANTS_TEST_FAILED'; END IF;
 IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='api' AND p.proname='d10_preview_enqueue_voice' AND p.prosecdef)
 THEN RAISE EXCEPTION 'D10_VOICE_INVOKER_TEST_FAILED'; END IF;
END $verify$;
SELECT 'D10 voice quota: static DB checks passed' AS status;
