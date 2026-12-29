BEGIN;
-- D10 audiovisual catalog only; no prices, subscriptions, payments or scope changes.
DO $$
BEGIN
 IF (SELECT count(*) FROM commerce.plans WHERE code IN ('essential','business','growth','personal_premium'))<>4 THEN RAISE EXCEPTION 'D10_EXPECTED_PLANS'; END IF;
 IF (SELECT count(*) FROM commerce.plan_limits l JOIN commerce.plans p ON p.id=l.plan_id WHERE (p.code,l.resource_code,l.quantity) IN (('essential','original_videos',8),('business','original_videos',16),('growth','original_videos',24),('growth','processed_pieces',48),('growth','scripts',60),('growth','original_seconds',5400)))<>6 THEN RAISE EXCEPTION 'D10_CATALOG_CHANGED'; END IF;
END $$;
INSERT INTO commerce.plan_limits(plan_id,resource_code,quantity)
 SELECT id,'max_original_seconds',120 FROM commerce.plans WHERE code='growth'
 ON CONFLICT(plan_id,resource_code) DO UPDATE SET quantity=excluded.quantity;
INSERT INTO commerce.plan_limits(plan_id,resource_code,quantity)
 SELECT pp.id,l.resource_code,l.quantity FROM commerce.plans pp CROSS JOIN commerce.plans g JOIN commerce.plan_limits l ON l.plan_id=g.id
 WHERE pp.code='personal_premium' AND g.code='growth'
 AND l.resource_code IN ('original_videos','original_seconds','max_original_seconds','processed_pieces','scripts')
 ON CONFLICT(plan_id,resource_code) DO UPDATE SET quantity=excluded.quantity;
INSERT INTO commerce.entitlements(plan_id,feature_code,enabled)
 SELECT p.id,f.code,true FROM commerce.plans p CROSS JOIN (VALUES('voiceover'),('video_processing'),('video_branding'),('d10_speech'),('manual_download')) f(code)
 WHERE p.code IN ('essential','business','growth','personal_premium')
 ON CONFLICT(plan_id,feature_code) DO UPDATE SET enabled=excluded.enabled;
UPDATE commerce.plans SET available=true WHERE code IN ('essential','business','growth','personal_premium') AND NOT available;
COMMIT;
