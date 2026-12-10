# 20 — Contratos SQL para integrar (inventario estático)
Extraídos de los dos scripts instalados según propietario; no es introspección de producción. Las firmas reemplazadas por 03+04 prevalecen. Revisar cuerpo, permisos y tipos retornados en fuente antes de implementar.

## Mapa de consumo
- Gateway servidor: public_feed, public_places, public_evidence, public_accessibility, public_badges, public_comments, nearby_places, evaluate_compatibility y consume_visitor_content. La migración revoca acceso directo a varias vistas incluso para authenticated. No saltar gate a través de otros endpoints.
- JWT usuario: my_social_profile, my_collections, my_collection_items, visible_circles, visible_circle_items, visible_context_comments y RPC sociales; no usar service_role para suplantar auth.uid().
- Privilegiado: challenge WhatsApp, moderación, reserva/finalización de recursos y workers según grants exactos; verificar p_actor/p_auth_user en servidor.
- Catálogo: public_plans, personal_plans, my_subscription, my_usage, my_personal_workspace. No inventar códigos de plan ni estados.
- RAG: search_public_knowledge, search_internal_knowledge y search_commercial_knowledge; vector1536 y modelo coherente; filtros SQL antes de recuperación. No modificar public.documents/match_documents sin auditar dependencias.

## Firmas extraídas
- `api.add_circle_card(p_circle uuid,p_place uuid,p_content uuid,p_experience uuid)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.approve_business_claim(p_claim uuid,p_reviewer uuid)` (FUNCTION; Diezd10_01_instalacion.sql)
- `api.archive_expired_experiences()` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.begin_whatsapp_challenge(p_phone text,p_name text,p_username text,p_token_hash text,p_browser_hash text)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.claim_processing_job(p_worker uuid)` (FUNCTION; Diezd10_01_instalacion.sql)
- `api.complete_comment_analysis(p_comment uuid,p_revision integer,p_model text,p_insights jsonb)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.complete_whatsapp_identity(p_challenge uuid,p_browser_hash text,p_auth_user uuid)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.confirm_whatsapp_challenge(p_token_hash text,p_sender text,p_event_id text)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.consume_visitor_content(p_session_hash text,p_kind text,p_target uuid)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.create_circle(p_title text,p_visibility text DEFAULT 'private',p_description text DEFAULT NULL)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.create_collection(p_title text,p_visibility text DEFAULT 'private')` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.create_comment(p_place uuid,p_body text,p_request_id uuid, p_content uuid DEFAULT NULL,p_parent uuid DEFAULT NULL,p_input_method text DEFAULT 'text',p_as_merchant uuid DEFAULT NULL)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.create_context_comment(p_circle_item uuid,p_experience uuid,p_body text,p_request_id uuid)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.create_experience(p_org uuid,p_title text,p_kind text,p_visibility text,p_place uuid DEFAULT NULL,p_starts timestamptz DEFAULT NULL,p_ends timestamptz DEFAULT NULL,p_description text DEFAULT NULL,p_category text DEFAULT 'other')` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.create_organization(p_name text)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.create_social_invitation(p_circle uuid,p_experience uuid,p_role text,p_recipient_username text DEFAULT NULL,p_max_uses integer DEFAULT 1,p_days integer DEFAULT 7)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.delete_collection(p_collection uuid)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.delete_comment(p_comment uuid)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.delete_context_comment(p_id uuid)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.edit_comment(p_comment uuid,p_revision integer,p_body text)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.evaluate_compatibility(p_place uuid,p_requirements jsonb)` (FUNCTION; Diezd10_01_instalacion.sql)
- `api.fail_comment_analysis(p_comment uuid,p_revision integer,p_expected_attempts integer)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.finalize_usage(p_org uuid,p_request_key text,p_success boolean)` (FUNCTION; Diezd10_01_instalacion.sql)
- `api.find_user_by_phone(p_actor uuid,p_phone text)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.join_public_circle(p_circle uuid)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.moderate_comment(p_comment uuid,p_revision integer,p_decision text,p_note text DEFAULT NULL)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.moderate_context_comment(p_id uuid,p_status text)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.nearby_places(p_lat double precision,p_lon double precision,p_radius_m integer DEFAULT 1000,p_limit integer DEFAULT 30)` (FUNCTION; Diezd10_01_instalacion.sql)
- `api.record_consent(p_purpose text,p_version text,p_granted boolean)` (FUNCTION; Diezd10_01_instalacion.sql)
- `api.redeem_social_invitation(p_token text)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.register_consumer(p_name text)` (FUNCTION; Diezd10_01_instalacion.sql)
- `api.remove_circle_card(p_item uuid)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.remove_circle_member(p_circle uuid,p_user uuid)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.remove_collection_card(p_item uuid)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.reorder_collection_card(p_item uuid,p_position integer)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.report_comment(p_comment uuid,p_reason text,p_details text DEFAULT NULL)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.report_context_comment(p_id uuid,p_reason text,p_details text DEFAULT NULL)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.request_business_claim(p_org uuid,p_place uuid)` (FUNCTION; Diezd10_01_instalacion.sql)
- `api.reserve_usage(p_org uuid,p_request_key text,p_amounts jsonb)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.resolve_verified_phone(p_phone text)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.review_comment_insight(p_insight uuid,p_decision text,p_note text DEFAULT NULL)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.review_comment_insight_merchant(p_insight uuid,p_decision text)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.revoke_social_invitation(p_id uuid)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.save_app_settings(p_language text,p_autoplay boolean,p_captions boolean,p_audio_description boolean,p_response text)` (FUNCTION; Diezd10_01_instalacion.sql)
- `api.save_collection_card(p_collection uuid,p_place uuid,p_content uuid,p_experience uuid,p_note text DEFAULT NULL)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.save_experience_profile(p_id uuid,p_name text,p_requirements jsonb)` (FUNCTION; Diezd10_01_instalacion.sql)
- `api.search_commercial_knowledge(p_assistant uuid,p_embedding extensions.vector(1536),p_model text,p_limit integer DEFAULT 8)` (FUNCTION; Diezd10_01_instalacion.sql)
- `api.search_internal_knowledge(p_org uuid,p_embedding extensions.vector(1536),p_model text,p_limit integer DEFAULT 8)` (FUNCTION; Diezd10_01_instalacion.sql)
- `api.search_public_knowledge(p_embedding extensions.vector(1536),p_model text,p_place uuid DEFAULT NULL,p_limit integer DEFAULT 8)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.set_comment_reaction(p_comment uuid,p_liked boolean)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.set_experience_rsvp(p_experience uuid,p_rsvp text)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.set_experience_status(p_id uuid,p_status text)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.set_social_privacy(p_discover boolean,p_contact boolean)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.submit_community_report(p_place uuid,p_criterion uuid,p_value jsonb,p_description text)` (FUNCTION; Diezd10_01_instalacion.sql)
- `api.update_circle(p_circle uuid,p_title text,p_visibility text,p_description text,p_whatsapp_url text DEFAULT NULL)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.update_collection(p_collection uuid,p_title text,p_visibility text,p_description text DEFAULT NULL)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.whatsapp_challenge_status(p_id uuid,p_browser_hash text)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.whatsapp_contact_for_user(p_actor uuid,p_username text)` (FUNCTION; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.comment_work_queue` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.my_app_settings` (VIEW; Diezd10_01_instalacion.sql)
- `api.my_business_locations` (VIEW; Diezd10_01_instalacion.sql)
- `api.my_circle_members` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.my_claims` (VIEW; Diezd10_01_instalacion.sql)
- `api.my_collection_items` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.my_collections` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.my_comment_reactions` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.my_comments` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.my_content` (VIEW; Diezd10_01_instalacion.sql)
- `api.my_context_comments` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.my_experience_profiles` (VIEW; Diezd10_01_instalacion.sql)
- `api.my_experiences` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.my_media` (VIEW; Diezd10_01_instalacion.sql)
- `api.my_organizations` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.my_personal_workspace` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.my_place_comment_insights` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.my_processing_jobs` (VIEW; Diezd10_01_instalacion.sql)
- `api.my_profile` (VIEW; Diezd10_01_instalacion.sql)
- `api.my_requirements` (VIEW; Diezd10_01_instalacion.sql)
- `api.my_scripts` (VIEW; Diezd10_01_instalacion.sql)
- `api.my_social_invitations` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.my_social_profile` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.my_subscription` (VIEW; Diezd10_01_instalacion.sql)
- `api.my_usage` (VIEW; Diezd10_01_instalacion.sql)
- `api.personal_plans` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.public_accessibility` (VIEW; Diezd10_01_instalacion.sql)
- `api.public_accessibility_coverage` (VIEW; Diezd10_01_instalacion.sql)
- `api.public_audio_descriptions` (VIEW; Diezd10_01_instalacion.sql)
- `api.public_badges` (VIEW; Diezd10_01_instalacion.sql)
- `api.public_captions` (VIEW; Diezd10_01_instalacion.sql)
- `api.public_categories` (VIEW; Diezd10_01_instalacion.sql)
- `api.public_comments` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.public_criteria` (VIEW; Diezd10_01_instalacion.sql)
- `api.public_evidence` (VIEW; Diezd10_01_instalacion.sql)
- `api.public_experiences` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.public_feed` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.public_places` (VIEW; Diezd10_01_instalacion.sql)
- `api.public_plans` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.public_user_profiles` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.shared_collection_items` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.visible_circle_items` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.visible_circles` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)
- `api.visible_context_comments` (VIEW; Diezd10_03_04_actualizacion_v1_2.sql)

## Grants/revokes explícitos (orden de scripts)
No incluye permisos dinámicos dentro de DO; revisar fuente completa.

### Diezd10_01_instalacion.sql
```sql
GRANT SELECT ON api.public_places,api.public_categories,api.public_criteria,api.public_feed,api.public_captions,
GRANT SELECT ON api.my_profile,api.my_organizations,api.my_business_locations,api.my_claims,api.my_content,api.my_media,
GRANT EXECUTE ON FUNCTION api.nearby_places(double precision,double precision,integer,integer),api.evaluate_compatibility(uuid,jsonb) TO anon,authenticated;
GRANT EXECUTE ON FUNCTION api.register_consumer(text),api.create_organization(text),api.request_business_claim(uuid,uuid),
```

### Diezd10_03_04_actualizacion_v1_2.sql
```sql
REVOKE ALL ON api.public_comments,api.my_comments,api.my_comment_reactions,api.my_place_comment_insights,api.comment_work_queue
GRANT SELECT ON api.public_comments TO anon,authenticated,service_role;
GRANT SELECT ON api.my_comments,api.my_comment_reactions,api.my_place_comment_insights TO authenticated,service_role;
GRANT SELECT ON api.comment_work_queue TO service_role;
GRANT EXECUTE ON FUNCTION api.create_comment(uuid,text,uuid,uuid,uuid,text,uuid),api.edit_comment(uuid,integer,text),
GRANT EXECUTE ON FUNCTION api.moderate_comment(uuid,integer,text,text),api.complete_comment_analysis(uuid,integer,text,jsonb),
REVOKE EXECUTE ON FUNCTION api.register_consumer(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON TABLE api.my_social_profile FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.my_social_profile TO service_role;
REVOKE ALL ON TABLE api.public_user_profiles FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.public_user_profiles TO service_role;
REVOKE ALL ON TABLE api.public_experiences FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.public_experiences TO service_role;
REVOKE ALL ON TABLE api.my_collections FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.my_collections TO service_role;
REVOKE ALL ON TABLE api.my_collection_items FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.my_collection_items TO service_role;
REVOKE ALL ON TABLE api.shared_collection_items FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.shared_collection_items TO service_role;
REVOKE ALL ON TABLE api.visible_circles FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.visible_circles TO service_role;
REVOKE ALL ON TABLE api.visible_circle_items FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.visible_circle_items TO service_role;
REVOKE ALL ON TABLE api.visible_context_comments FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.visible_context_comments TO service_role;
REVOKE ALL ON TABLE api.my_experiences FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.my_experiences TO service_role;
REVOKE ALL ON TABLE api.my_personal_workspace FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.my_personal_workspace TO service_role;
REVOKE ALL ON TABLE api.personal_plans FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.personal_plans TO service_role;
REVOKE ALL ON TABLE api.my_circle_members FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.my_circle_members TO service_role;
REVOKE ALL ON TABLE api.my_social_invitations FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.my_social_invitations TO service_role;
REVOKE ALL ON TABLE api.my_context_comments FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE api.my_context_comments TO service_role;
GRANT SELECT ON TABLE api.my_social_profile TO authenticated;
GRANT SELECT ON TABLE api.my_collections TO authenticated;
GRANT SELECT ON TABLE api.my_collection_items TO authenticated;
GRANT SELECT ON TABLE api.shared_collection_items TO authenticated;
GRANT SELECT ON TABLE api.visible_circles TO authenticated;
GRANT SELECT ON TABLE api.visible_circle_items TO authenticated;
GRANT SELECT ON TABLE api.visible_context_comments TO authenticated;
GRANT SELECT ON TABLE api.my_experiences TO authenticated;
GRANT SELECT ON TABLE api.my_personal_workspace TO authenticated;
GRANT SELECT ON TABLE api.my_circle_members TO authenticated;
GRANT SELECT ON TABLE api.my_social_invitations TO authenticated;
GRANT SELECT ON TABLE api.my_context_comments TO authenticated;
GRANT SELECT ON api.personal_plans TO anon,authenticated;
REVOKE SELECT ON api.public_feed,api.public_places,api.public_captions,api.public_audio_descriptions,api.public_accessibility,api.public_evidence,api.public_accessibility_coverage,api.public_badges,api.public_comments FROM PUBLIC,anon,authenticated;
GRANT SELECT ON api.public_feed,api.public_places,api.public_captions,api.public_audio_descriptions,api.public_accessibility,api.public_evidence,api.public_accessibility_coverage,api.public_badges,api.public_comments TO service_role;
REVOKE EXECUTE ON FUNCTION api.nearby_places(double precision,double precision,integer,integer),api.evaluate_compatibility(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION api.nearby_places(double precision,double precision,integer,integer),api.evaluate_compatibility(uuid,jsonb) TO service_role;
REVOKE EXECUTE ON FUNCTION api.register_consumer(text) FROM PUBLIC,anon,authenticated;
```
