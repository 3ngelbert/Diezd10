-- DIEZD10 / D10 BUSINESS | instalación inicial v1 | 2026-12-06
-- Ejecutar como postgres en SQL Editor de Supabase. Una sola ejecución.
-- No borra ni renombra tablas, funciones, Auth ni Storage existentes.
-- Si existe alguna tabla de esta versión, detiene la instalación completa.
-- Los servicios externos, OTP, Stripe, R2, n8n y workflows requieren configuración aparte.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '0';
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace
             WHERE e.extname IN ('vector','postgis') AND n.nspname <> 'extensions') THEN
    RAISE EXCEPTION 'vector/PostGIS deben estar en extensions para esta migración; revisar ubicación antes de continuar';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce')) OR EXISTS (SELECT 1 FROM pg_proc f JOIN pg_namespace n ON n.oid=f.pronamespace WHERE n.nspname IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce')) THEN
    RAISE EXCEPTION 'Ya existen objetos de aplicación en alguno de los nueve esquemas. No ejecutar una segunda instalación; usar migraciones.';
  END IF;
  IF to_regclass('public.clientes') IS NULL THEN
    RAISE EXCEPTION 'No se encontró public.clientes. Comprueba que sea el proyecto correcto o restaura el respaldo.';
  END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS api;
CREATE SCHEMA IF NOT EXISTS core;
CREATE SCHEMA IF NOT EXISTS geo;
CREATE SCHEMA IF NOT EXISTS content;
CREATE SCHEMA IF NOT EXISTS accessibility;
CREATE SCHEMA IF NOT EXISTS private;
CREATE SCHEMA IF NOT EXISTS knowledge;
CREATE SCHEMA IF NOT EXISTS analytics;
CREATE SCHEMA IF NOT EXISTS commerce;
-- Cerrar los esquemas nuevos antes de crear objetos. No modificar esquemas gestionados por Supabase.
DO $$ DECLARE s text; BEGIN
  FOREACH s IN ARRAY ARRAY['api','core','geo','content','accessibility','private','knowledge','analytics','commerce'] LOOP
    EXECUTE format('REVOKE ALL ON SCHEMA %I FROM PUBLIC, anon, authenticated, service_role',s);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role',s);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role',s);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role',s);
  END LOOP;
END $$;
SET LOCAL search_path = pg_catalog, extensions, public;

-- 1. IDENTIDAD, ORGANIZACIONES Y CONTACTOS LEGADOS
CREATE TABLE core.profiles (
 id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 full_name text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 1 AND 160),
 whatsapp_e164 text CHECK (whatsapp_e164 ~ '^\+[1-9][0-9]{7,14}$'),
 email text CHECK (email IS NULL OR length(email)<=320),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (whatsapp_e164 IS NOT NULL OR email IS NOT NULL)
);
CREATE INDEX profiles_phone_idx ON core.profiles(whatsapp_e164) WHERE whatsapp_e164 IS NOT NULL;
CREATE TABLE core.organizations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','archived')),
 created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE core.organization_members (
 organization_id uuid NOT NULL REFERENCES core.organizations(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('owner','admin','editor','viewer','billing')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(organization_id,user_id)
);
CREATE INDEX organization_members_user_idx ON core.organization_members(user_id,organization_id);
CREATE TABLE core.business_profiles (
 organization_id uuid PRIMARY KEY REFERENCES core.organizations(id) ON DELETE CASCADE,
 trade_name text NOT NULL, legal_name text, description text, website_url text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
-- CRM propio de Diezd10 (no confundir con la cartera de cada comerciante).
-- La copia conserva TODAS las columnas originales, incluso las que no se normalizan aún.
CREATE TABLE private.legacy_clients (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), legacy_id bigint NOT NULL UNIQUE,
 full_name text NOT NULL, phone_raw text, email_raw text, business_name text,
 products_services text, interest text, acquisition_channel text, last_quote_reference text,
 legacy_created_at timestamp, legacy_updated_at timestamp, original_record jsonb NOT NULL,
 imported_at timestamptz NOT NULL DEFAULT now()
);
LOCK TABLE public.clientes IN SHARE MODE;
INSERT INTO private.legacy_clients(legacy_id,full_name,phone_raw,email_raw,business_name,products_services,
 interest,acquisition_channel,last_quote_reference,legacy_created_at,legacy_updated_at,original_record)
SELECT c.id,c.nombre,c.telefono,c.correo,c.negocio,c."Producto S",c."Interes",c."Canal",c."Folio de última cot",
 c.creado_en,c.actualizado_en,to_jsonb(c) FROM public.clientes c;
-- No crear cuentas Auth, consentimientos comerciales ni organizaciones automáticamente a partir de estos prospectos.
DO $$ BEGIN
 IF (SELECT count(*) FROM private.legacy_clients) <> (SELECT count(*) FROM public.clientes) THEN
   RAISE EXCEPTION 'La copia de clientes no coincide con el origen';
 END IF;
END $$;
CREATE TABLE private.user_consents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 purpose text NOT NULL, policy_version text NOT NULL, granted boolean NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX user_consents_user_idx ON private.user_consents(user_id,purpose,recorded_at DESC);

-- 2. GEO: lugares independientes de sus propietarios y fuente DENUE versionada
CREATE TABLE geo.countries (code text PRIMARY KEY CHECK(code ~ '^[A-Z]{2}$'), name text NOT NULL);
INSERT INTO geo.countries VALUES ('MX','México');
CREATE TABLE geo.administrative_areas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), country_code text NOT NULL REFERENCES geo.countries(code),
 parent_id uuid REFERENCES geo.administrative_areas(id), area_type text NOT NULL CHECK(area_type IN ('state','municipality','locality','other')),
 external_code text NOT NULL, name text NOT NULL, UNIQUE(country_code,area_type,external_code)
);
CREATE TABLE geo.urban_zones (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), area_id uuid REFERENCES geo.administrative_areas(id),
 name text NOT NULL, boundary extensions.geometry(MultiPolygon,4326), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX urban_zones_boundary_idx ON geo.urban_zones USING gist(boundary);
CREATE TABLE geo.place_categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL,
 parent_id uuid REFERENCES geo.place_categories(id), scian_code text
);
CREATE TABLE geo.places (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), country_code text NOT NULL DEFAULT 'MX' REFERENCES geo.countries(code),
 area_id uuid REFERENCES geo.administrative_areas(id), zone_id uuid REFERENCES geo.urban_zones(id),
 category_id uuid REFERENCES geo.place_categories(id), name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 300),
 description text, address text, postal_code text, public_phone text, public_website text, public_whatsapp text,
 public_hours jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(public_hours)='object'),
 latitude double precision CHECK(latitude BETWEEN -90 AND 90), longitude double precision CHECK(longitude BETWEEN -180 AND 180),
 location extensions.geography(Point,4326) GENERATED ALWAYS AS
  (CASE WHEN latitude IS NOT NULL AND longitude IS NOT NULL THEN extensions.st_setsrid(extensions.st_makepoint(longitude,latitude),4326)::extensions.geography END) STORED,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','retired')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((latitude IS NULL)=(longitude IS NULL))
);
CREATE INDEX places_location_idx ON geo.places USING gist(location);
CREATE INDEX places_zone_category_idx ON geo.places(zone_id,category_id,status);
CREATE INDEX places_name_idx ON geo.places(lower(name));
CREATE TABLE geo.place_external_ids (
 place_id uuid NOT NULL REFERENCES geo.places(id) ON DELETE CASCADE, provider text NOT NULL, external_id text NOT NULL,
 source_url text, linked_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(provider,external_id)
);
CREATE INDEX place_external_ids_place_idx ON geo.place_external_ids(place_id);
CREATE TABLE geo.import_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider text NOT NULL DEFAULT 'DENUE', edition text NOT NULL,
 source_url text, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','completed','failed')),
 created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz, row_count bigint CHECK(row_count>=0)
);
CREATE TABLE geo.denue_establishments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), batch_id uuid NOT NULL REFERENCES geo.import_batches(id),
 denue_id text NOT NULL, clee text, trade_name text NOT NULL, legal_name text, scian_code text,
 activity_description text, staff_stratum text, address text, postal_code text, state_code text,
 municipality_code text, locality_code text, phone text, website text,
 latitude double precision CHECK(latitude BETWEEN -90 AND 90), longitude double precision CHECK(longitude BETWEEN -180 AND 180),
 raw_record jsonb NOT NULL, imported_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(batch_id,denue_id), CHECK((latitude IS NULL)=(longitude IS NULL))
);
CREATE INDEX denue_id_idx ON geo.denue_establishments(denue_id);
CREATE INDEX denue_name_idx ON geo.denue_establishments(lower(trade_name),postal_code);
CREATE TABLE geo.place_match_candidates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), denue_record_id uuid NOT NULL REFERENCES geo.denue_establishments(id),
 place_id uuid NOT NULL REFERENCES geo.places(id), score numeric CHECK(score BETWEEN 0 AND 1),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','rejected')),
 reason jsonb NOT NULL DEFAULT '{}'::jsonb, reviewed_by uuid REFERENCES auth.users(id), reviewed_at timestamptz,
 UNIQUE(denue_record_id,place_id)
);
CREATE TABLE core.business_locations (
 organization_id uuid NOT NULL REFERENCES core.organizations(id) ON DELETE CASCADE,
 place_id uuid NOT NULL REFERENCES geo.places(id), verified_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(organization_id,place_id), UNIQUE(place_id)
);
CREATE TABLE core.business_claims (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 place_id uuid NOT NULL REFERENCES geo.places(id), requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','disputed','withdrawn')),
 reviewed_by uuid REFERENCES auth.users(id), reviewed_at timestamptz, review_note text,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,organization_id)
);
CREATE UNIQUE INDEX business_claims_pending_idx ON core.business_claims(organization_id,place_id) WHERE status='pending';
CREATE TABLE private.claim_evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim_id uuid NOT NULL, organization_id uuid NOT NULL,
 evidence_type text NOT NULL CHECK(evidence_type IN ('video','document','account_control','other')),
 storage_provider text NOT NULL, storage_path text NOT NULL, retention_until timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(claim_id,organization_id) REFERENCES core.business_claims(id,organization_id) ON DELETE CASCADE
);

-- 3. COMMERCE: planes, suscripción por organización, complementos, cuotas y facturación
CREATE TABLE commerce.products (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('subscription','addon','service')), active boolean NOT NULL DEFAULT true
);
CREATE TABLE commerce.plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES commerce.products(id),
 code text NOT NULL UNIQUE, name text NOT NULL, launch_phase smallint NOT NULL CHECK(launch_phase BETWEEN 1 AND 3),
 available boolean NOT NULL DEFAULT false
);
CREATE TABLE commerce.plan_prices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), plan_id uuid NOT NULL REFERENCES commerce.plans(id),
 amount_minor bigint NOT NULL CHECK(amount_minor>=0), currency text NOT NULL DEFAULT 'MXN' CHECK(currency ~ '^[A-Z]{3}$'),
 interval_unit text NOT NULL DEFAULT 'month' CHECK(interval_unit='month'),
 tax_behavior text NOT NULL DEFAULT 'unspecified' CHECK(tax_behavior IN ('unspecified','inclusive','exclusive')),
 stripe_price_id text UNIQUE, effective_from timestamptz NOT NULL DEFAULT now(), effective_until timestamptz,
 UNIQUE(id,plan_id), CHECK(effective_until IS NULL OR effective_until>effective_from)
);
CREATE UNIQUE INDEX plan_prices_current_idx ON commerce.plan_prices(plan_id,currency) WHERE effective_until IS NULL;
CREATE TABLE commerce.resources (
 code text PRIMARY KEY, name text NOT NULL, unit text NOT NULL,
 accounting text NOT NULL CHECK(accounting IN ('period','capacity'))
);
CREATE TABLE commerce.plan_limits (
 plan_id uuid NOT NULL REFERENCES commerce.plans(id) ON DELETE CASCADE, resource_code text NOT NULL REFERENCES commerce.resources(code),
 quantity bigint NOT NULL CHECK(quantity>=0), PRIMARY KEY(plan_id,resource_code)
);
CREATE TABLE commerce.entitlements (
 plan_id uuid NOT NULL REFERENCES commerce.plans(id) ON DELETE CASCADE, feature_code text NOT NULL,
 enabled boolean NOT NULL DEFAULT false, PRIMARY KEY(plan_id,feature_code)
);
CREATE TABLE commerce.subscriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL UNIQUE REFERENCES core.organizations(id),
 plan_id uuid NOT NULL REFERENCES commerce.plans(id), price_id uuid NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','past_due','canceled','suspended')),
 provider text NOT NULL CHECK(provider IN ('free','stripe')), stripe_customer_id text UNIQUE, stripe_subscription_id text UNIQUE,
 period_start timestamptz, period_end timestamptz, cancel_at_period_end boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(price_id,plan_id) REFERENCES commerce.plan_prices(id,plan_id), UNIQUE(id,organization_id),
 CHECK((period_start IS NULL AND period_end IS NULL) OR (period_start IS NOT NULL AND period_end IS NOT NULL AND period_end>period_start)),
 CHECK(provider <> 'stripe' OR status <> 'active' OR (stripe_subscription_id IS NOT NULL AND period_start IS NOT NULL AND period_end IS NOT NULL))
);
CREATE TABLE commerce.subscription_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subscription_id uuid NOT NULL REFERENCES commerce.subscriptions(id),
 event_type text NOT NULL, old_state jsonb, new_state jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE commerce.addon_grants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 product_id uuid REFERENCES commerce.products(id), resource_code text NOT NULL REFERENCES commerce.resources(code),
 quantity bigint NOT NULL CHECK(quantity>0), starts_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz NOT NULL,
 active boolean NOT NULL DEFAULT true, CHECK(ends_at>starts_at)
);
CREATE INDEX addon_grants_org_idx ON commerce.addon_grants(organization_id,resource_code,ends_at);
CREATE TABLE commerce.contract_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), version text NOT NULL UNIQUE, document_url text NOT NULL,
 document_sha256 text NOT NULL CHECK(document_sha256 ~ '^[a-fA-F0-9]{64}$'), active boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE commerce.contracts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL, contract_version_id uuid NOT NULL REFERENCES commerce.contract_versions(id),
 plan_id uuid NOT NULL REFERENCES commerce.plans(id), price_id uuid NOT NULL, amount_minor bigint NOT NULL CHECK(amount_minor>=0),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'), recurring_accepted boolean NOT NULL,
 accepted_at timestamptz NOT NULL DEFAULT now(), acceptance_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
 FOREIGN KEY(price_id,plan_id) REFERENCES commerce.plan_prices(id,plan_id)
);
CREATE INDEX contracts_org_idx ON commerce.contracts(organization_id,accepted_at DESC);
CREATE TABLE commerce.webhook_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider text NOT NULL, external_event_id text NOT NULL,
 event_type text NOT NULL, livemode boolean, signature_verified boolean NOT NULL CHECK(signature_verified),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','processed','failed','ignored')),
 payload jsonb NOT NULL DEFAULT '{}'::jsonb, received_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0), error text, UNIQUE(provider,external_event_id)
);
CREATE TABLE commerce.payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 subscription_id uuid, provider text NOT NULL DEFAULT 'stripe', external_payment_id text NOT NULL,
 amount_minor bigint NOT NULL CHECK(amount_minor>=0), currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 status text NOT NULL CHECK(status IN ('pending','succeeded','failed','refunded','partially_refunded')),
 created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz,
 FOREIGN KEY(subscription_id,organization_id) REFERENCES commerce.subscriptions(id,organization_id), UNIQUE(provider,external_payment_id), UNIQUE(id,organization_id)
);
CREATE TABLE commerce.billing_profiles (
 organization_id uuid PRIMARY KEY REFERENCES core.organizations(id), rfc text, legal_name text, fiscal_regime text,
 fiscal_postal_code text, cfdi_use text, provider_customer_id text, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE commerce.invoices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 payment_id uuid, fiscal_uuid uuid UNIQUE, provider_invoice_id text UNIQUE,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','issued','failed','canceled','replaced')),
 xml_path text, pdf_path text, replacement_invoice_id uuid REFERENCES commerce.invoices(id), created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(payment_id,organization_id) REFERENCES commerce.payments(id,organization_id)
);
CREATE TABLE commerce.usage_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 request_key text NOT NULL CHECK(length(request_key) BETWEEN 1 AND 200), resource_code text NOT NULL REFERENCES commerce.resources(code),
 plan_id uuid NOT NULL REFERENCES commerce.plans(id), period_start timestamptz NOT NULL, period_end timestamptz NOT NULL,
 amount bigint NOT NULL CHECK(amount>0), status text NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','consumed','released')),
 provider text, cost_minor numeric(18,6) CHECK(cost_minor>=0), cost_currency text CHECK(cost_currency ~ '^[A-Z]{3}$'),
 reserved_at timestamptz NOT NULL DEFAULT now(), finalized_at timestamptz,
 UNIQUE(organization_id,request_key,resource_code), CHECK(period_end>period_start)
);
CREATE INDEX usage_org_resource_idx ON commerce.usage_records(organization_id,resource_code,period_start,period_end,status);
CREATE INDEX usage_global_idx ON commerce.usage_records(plan_id,resource_code,reserved_at,status);
CREATE TABLE commerce.free_budget_limits (
 resource_code text PRIMARY KEY REFERENCES commerce.resources(code), monthly_quantity bigint NOT NULL CHECK(monthly_quantity>=0)
);
INSERT INTO commerce.products(code,name,kind) VALUES
 ('d10_subscription','D10 Business','subscription'),('accessibility_review','Evaluación de accesibilidad','service'),
 ('extra_processing','Capacidad adicional de procesamiento','addon'),('extra_messaging','Mensajería adicional','addon'),
 ('consulting','Consultoría y automatización a medida','service');
INSERT INTO commerce.plans(product_id,code,name,launch_phase,available)
 SELECT p.id,v.code,v.name,v.phase,v.available FROM commerce.products p CROSS JOIN
 (VALUES ('free','Free',1,true),('essential','Essential',1,false),('business','Business',2,false),('growth','Growth',3,false)) v(code,name,phase,available)
 WHERE p.code='d10_subscription';
-- Precios en centavos. Essential permanece no disponible hasta configurar Stripe y validar impuestos/contrato.
INSERT INTO commerce.plan_prices(plan_id,amount_minor,tax_behavior)
 SELECT p.id,v.amount,CASE WHEN v.amount=0 THEN 'inclusive' ELSE 'unspecified' END
 FROM commerce.plans p JOIN (VALUES ('free',0),('essential',35000),('business',60000),('growth',320000)) v(code,amount) USING(code);
INSERT INTO commerce.resources VALUES
 ('original_videos','Videos originales','video','period'),('original_seconds','Duración original','second','period'),
 ('processed_pieces','Piezas procesadas','piece','period'),('scripts','Guiones D10 Speech','script','period'),
 ('internal_ai_queries','Consultas internas IA','query','period'),('private_documents','Documentos privados','document','capacity'),
 ('document_storage_bytes','Almacenamiento documental','byte','capacity'),('commercial_whatsapp','Asistente comercial WhatsApp','assistant','capacity'),
 ('commercial_web','Asistente comercial web','assistant','capacity'),('stored_contacts','Contactos almacenados','contact','capacity'),
 ('campaign_contacts','Contactos de campaña','contact','period'),('commercial_ai_replies','Respuestas IA comerciales','reply','period'),
 ('locations','Establecimientos','place','capacity'),('max_original_seconds','Duración máxima individual','second','capacity'),
 ('video_storage_bytes','Almacenamiento audiovisual','byte','capacity');
-- Se propone 1 establecimiento por plan base, ampliable con complementos en planes de pago.
-- Límites autorizados. Ausencia de fila = recurso no configurado, nunca ilimitado.
-- Para Growth se usa 200 consultas internas como mínimo inicial conservador; documentos y almacenamiento quedan pendientes.
INSERT INTO commerce.plan_limits(plan_id,resource_code,quantity)
 SELECT p.id,v.resource,v.quantity FROM commerce.plans p JOIN (VALUES
 ('free','original_videos',2),('free','original_seconds',120),('free','processed_pieces',2),('free','scripts',2),('free','max_original_seconds',60),('free','locations',1),
 ('essential','locations',1),('essential','original_videos',8),('essential','original_seconds',1200),('essential','processed_pieces',16),('essential','scripts',16),
 ('business','locations',1),('business','original_videos',16),('business','original_seconds',2700),('business','processed_pieces',32),('business','scripts',32),
 ('business','internal_ai_queries',200),('business','private_documents',50),('business','document_storage_bytes',250000000),
 ('growth','locations',1),('growth','original_videos',24),('growth','original_seconds',5400),('growth','processed_pieces',48),('growth','scripts',60),
 ('growth','internal_ai_queries',200),('growth','commercial_whatsapp',1),('growth','commercial_web',1),('growth','stored_contacts',2000),
 ('growth','campaign_contacts',500),('growth','commercial_ai_replies',1500)
 ) v(code,resource,quantity) ON p.code=v.code;
INSERT INTO commerce.plan_limits(plan_id,resource_code,quantity)
 SELECT p.id,r.code,0 FROM commerce.plans p CROSS JOIN commerce.resources r
 WHERE r.code NOT IN ('locations','video_storage_bytes','max_original_seconds')
 AND NOT (p.code='growth' AND r.code IN ('private_documents','document_storage_bytes'))
 ON CONFLICT DO NOTHING;
INSERT INTO commerce.entitlements(plan_id,feature_code,enabled)
 SELECT p.id,f.code,CASE
 WHEN f.code IN ('public_profile','public_knowledge','accessibility_contribution','video_processing','d10_speech','manual_download') THEN true
 WHEN f.code IN ('private_knowledge','internal_assistant') THEN p.code IN ('business','growth')
 WHEN f.code IN ('commercial_assistant','contact_import','campaigns') THEN p.code='growth'
 ELSE false END
 FROM commerce.plans p CROSS JOIN (VALUES ('public_profile'),('public_knowledge'),('accessibility_contribution'),('video_processing'),
 ('d10_speech'),('manual_download'),('private_knowledge'),('internal_assistant'),('commercial_assistant'),('contact_import'),('campaigns'),('automatic_social_publication')) f(code);
-- Presupuesto inicial conservador: procesamiento gratuito equivalente a 50 negocios usando toda su cuota.
-- Cambiar con pruebas reales, no es una autorización de gasto ni garantía de costo.
INSERT INTO commerce.free_budget_limits VALUES ('original_videos',100),('original_seconds',6000),('processed_pieces',100),('scripts',100);

-- 4. CONTENIDO, D10 SPEECH, PROCESAMIENTO Y DISTRIBUCIÓN
CREATE TABLE content.content_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid REFERENCES core.organizations(id), place_id uuid NOT NULL REFERENCES geo.places(id),
 kind text NOT NULL DEFAULT 'video' CHECK(kind IN ('video','image','document','audio','post')),
 title text NOT NULL, description text, language text NOT NULL DEFAULT 'es-MX',
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','in_review','published','retired')),
 rights_status text NOT NULL DEFAULT 'pending' CHECK(rights_status IN ('pending','authorized','revoked')),
 created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz,
 FOREIGN KEY(organization_id,place_id) REFERENCES core.business_locations(organization_id,place_id), UNIQUE(id,organization_id),
 CHECK(status<>'published' OR (rights_status='authorized' AND published_at IS NOT NULL))
);
CREATE INDEX content_org_idx ON content.content_items(organization_id,created_at DESC);
CREATE INDEX content_feed_idx ON content.content_items(status,published_at DESC) WHERE status='published';
CREATE TABLE content.content_permissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_id uuid NOT NULL REFERENCES content.content_items(id),
 purpose text NOT NULL CHECK(purpose IN ('playback','processing','distribution','knowledge','commercial_data')),
 granted boolean NOT NULL, evidence_ref text, terms_version text, recorded_at timestamptz NOT NULL DEFAULT now(),
 recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE INDEX content_permissions_lookup_idx ON content.content_permissions(content_id,purpose,recorded_at DESC);
CREATE TABLE content.media_assets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_id uuid NOT NULL REFERENCES content.content_items(id) ON DELETE CASCADE,
 parent_asset_id uuid, asset_role text NOT NULL CHECK(asset_role IN ('original','temporary','processed','thumbnail','captions','audio','external')),
 hosting_provider text NOT NULL CHECK(hosting_provider IN ('r2','supabase','youtube')),
 storage_path text, external_video_id text, external_url text, public_url text,
 playback_type text NOT NULL DEFAULT 'none' CHECK(playback_type IN ('none','html5','youtube')),
 playback_status text NOT NULL DEFAULT 'pending' CHECK(playback_status IN ('pending','available','unavailable','restricted','deleted')),
 processing_status text NOT NULL DEFAULT 'pending' CHECK(processing_status IN ('pending','running','ready','failed','deleted')),
 visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','public')),
 mime_type text, duration_seconds numeric CHECK(duration_seconds>0), file_size_bytes bigint CHECK(file_size_bytes>=0),
 width_px integer CHECK(width_px>0), height_px integer CHECK(height_px>0), language text,
 retention_until timestamptz, last_availability_check timestamptz, deleted_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,content_id), FOREIGN KEY(parent_asset_id,content_id) REFERENCES content.media_assets(id,content_id),
 CHECK((hosting_provider='youtube' AND external_video_id IS NOT NULL AND external_video_id ~ '^[A-Za-z0-9_-]{11}$' AND storage_path IS NULL) OR
       (hosting_provider IN ('r2','supabase') AND storage_path IS NOT NULL AND external_video_id IS NULL)),
 CHECK(playback_type<>'youtube' OR hosting_provider='youtube'), CHECK(playback_type<>'html5' OR hosting_provider='r2'),
 CHECK(public_url IS NULL OR (visibility='public' AND public_url ~ '^https://')),
 CHECK(asset_role NOT IN ('original','temporary') OR visibility='private'),
 CHECK(NOT (asset_role='processed' AND visibility='public' AND hosting_provider='r2') OR retention_until IS NOT NULL)
);
CREATE INDEX media_assets_content_idx ON content.media_assets(content_id,asset_role);
CREATE INDEX media_assets_retention_idx ON content.media_assets(retention_until) WHERE deleted_at IS NULL;
CREATE INDEX media_assets_availability_idx ON content.media_assets(hosting_provider,last_availability_check) WHERE hosting_provider='youtube';
CREATE TABLE content.scripts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 content_id uuid, place_id uuid, title text NOT NULL, objective text, input_parameters jsonb NOT NULL DEFAULT '{}'::jsonb,
 hook text NOT NULL, introduction text NOT NULL, first_body text NOT NULL, first_open_loop text NOT NULL,
 second_body text NOT NULL, second_open_loop text NOT NULL, final_body text NOT NULL, call_to_action text NOT NULL,
 full_script text NOT NULL, suggested_visuals text, publication_text text, estimated_seconds integer CHECK(estimated_seconds>0),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','edited','approved','archived')), model text, prompt_version text,
 created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(content_id,organization_id) REFERENCES content.content_items(id,organization_id),
 FOREIGN KEY(organization_id,place_id) REFERENCES core.business_locations(organization_id,place_id)
);
CREATE INDEX scripts_org_idx ON content.scripts(organization_id,created_at DESC);
CREATE TABLE content.transcriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_id uuid NOT NULL REFERENCES content.content_items(id) ON DELETE CASCADE,
 asset_id uuid NOT NULL, language text NOT NULL, transcript text NOT NULL, model text,
 created_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(asset_id,content_id) REFERENCES content.media_assets(id,content_id)
);
CREATE TABLE content.caption_tracks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_id uuid NOT NULL REFERENCES content.content_items(id) ON DELETE CASCADE,
 asset_id uuid, language text NOT NULL, kind text NOT NULL DEFAULT 'captions' CHECK(kind IN ('captions','subtitles','descriptions')),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved','retired')), created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(asset_id,content_id) REFERENCES content.media_assets(id,content_id)
);
CREATE TABLE content.caption_segments (
 track_id uuid NOT NULL REFERENCES content.caption_tracks(id) ON DELETE CASCADE, sequence integer NOT NULL CHECK(sequence>=0),
 start_ms bigint NOT NULL CHECK(start_ms>=0), end_ms bigint NOT NULL, body text NOT NULL,
 PRIMARY KEY(track_id,sequence), CHECK(end_ms>start_ms)
);
CREATE TABLE content.audio_descriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_id uuid NOT NULL REFERENCES content.content_items(id) ON DELETE CASCADE,
 asset_id uuid, language text NOT NULL, description text NOT NULL, status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved','retired')),
 FOREIGN KEY(asset_id,content_id) REFERENCES content.media_assets(id,content_id)
);
CREATE TABLE content.processing_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 content_id uuid, asset_id uuid, request_key text NOT NULL, action text NOT NULL,
 status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','succeeded','failed','canceled')),
 priority smallint NOT NULL DEFAULT 0, attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0), max_attempts integer NOT NULL DEFAULT 3 CHECK(max_attempts BETWEEN 1 AND 10),
 run_after timestamptz NOT NULL DEFAULT now(), lease_until timestamptz, worker_token uuid, last_error text,
 created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
 FOREIGN KEY(content_id,organization_id) REFERENCES content.content_items(id,organization_id),
 FOREIGN KEY(asset_id,content_id) REFERENCES content.media_assets(id,content_id),
 CHECK(asset_id IS NULL OR content_id IS NOT NULL), UNIQUE(organization_id,request_key)
);
CREATE INDEX processing_jobs_queue_idx ON content.processing_jobs(priority DESC,run_after,created_at) WHERE status='queued';
CREATE INDEX processing_jobs_org_idx ON content.processing_jobs(organization_id,created_at DESC);
-- Preparación para OAuth y publicación posterior: solo referencias a secretos, jamás tokens en texto plano.
CREATE TABLE content.social_accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 platform text NOT NULL CHECK(platform IN ('facebook','instagram','tiktok','youtube')), external_account_id text NOT NULL,
 credential_ref text, scopes text[] NOT NULL DEFAULT '{}', status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','authorized','revoked','expired')),
 expires_at timestamptz, UNIQUE(platform,external_account_id), UNIQUE(id,organization_id)
);
CREATE TABLE content.publications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 content_id uuid NOT NULL, social_account_id uuid, platform text NOT NULL CHECK(platform IN ('facebook','instagram','tiktok','youtube','d10')),
 method text NOT NULL CHECK(method IN ('manual','assisted','automatic')), status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','queued','published','failed','withdrawn')),
 external_post_id text, external_url text, request_key text NOT NULL, scheduled_at timestamptz, published_at timestamptz,
 FOREIGN KEY(content_id,organization_id) REFERENCES content.content_items(id,organization_id), FOREIGN KEY(social_account_id,organization_id) REFERENCES content.social_accounts(id,organization_id),
 UNIQUE(organization_id,request_key)
);
CREATE TABLE content.publication_attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), publication_id uuid NOT NULL REFERENCES content.publications(id),
 attempted_at timestamptz NOT NULL DEFAULT now(), success boolean NOT NULL, error_code text, error_message text
);
CREATE TABLE content.publication_metrics (
 publication_id uuid NOT NULL REFERENCES content.publications(id), observed_at timestamptz NOT NULL DEFAULT now(),
 metric_code text NOT NULL, metric_value bigint NOT NULL CHECK(metric_value>=0), PRIMARY KEY(publication_id,observed_at,metric_code)
);

-- 5. ACCESIBILIDAD Y PERSONALIZACIÓN
CREATE TABLE accessibility.categories (code text PRIMARY KEY,name text NOT NULL);
INSERT INTO accessibility.categories VALUES ('mobility','Movilidad'),('visual','Visual'),('hearing','Auditiva'),('sensory','Sensorial'),('general','General');
CREATE TABLE accessibility.criteria (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL, version integer NOT NULL CHECK(version>0),
 category_code text NOT NULL REFERENCES accessibility.categories(code), label text NOT NULL,
 value_type text NOT NULL CHECK(value_type IN ('boolean','number','text')), unit text, active boolean NOT NULL DEFAULT true,
 UNIQUE(code,version)
);
INSERT INTO accessibility.criteria(code,version,category_code,label,value_type,unit) VALUES
 ('step_free_entry',1,'mobility','Entrada sin escalones','boolean',NULL),('door_width',1,'mobility','Ancho libre de puerta','number','cm'),
 ('accessible_restroom',1,'mobility','Baño adaptado (según evaluación)','boolean',NULL),('wheelchair_space',1,'mobility','Espacio de circulación para silla de ruedas','boolean',NULL),
 ('accessible_parking',1,'mobility','Estacionamiento accesible','boolean',NULL),('audio_menu',1,'visual','Menú en audio','boolean',NULL),
 ('braille_menu',1,'visual','Menú en braille','boolean',NULL),('text_service',1,'hearing','Atención mediante texto','boolean',NULL),
 ('sign_language',1,'hearing','Atención en lengua de señas','boolean',NULL),('captions',1,'hearing','Videos con subtítulos','boolean',NULL),
 ('quiet_environment',1,'sensory','Ambiente tranquilo','boolean',NULL),('moderate_lighting',1,'sensory','Iluminación moderada','boolean',NULL),
 ('assistance_animals',1,'general','Admite animales de asistencia','boolean',NULL),('pet_friendly',1,'general','Admite mascotas','boolean',NULL),
 ('child_friendly',1,'general','Adecuado para niños','boolean',NULL),('vegetarian_options',1,'general','Opciones vegetarianas','boolean',NULL),
 ('english_service',1,'general','Atención en inglés','boolean',NULL);
-- Criterios de arranque, no metodología de certificación aprobada.
CREATE TABLE accessibility.place_criteria (
 place_id uuid NOT NULL REFERENCES geo.places(id) ON DELETE CASCADE,
 criterion_id uuid NOT NULL REFERENCES accessibility.criteria(id),
 applicability text NOT NULL DEFAULT 'unknown' CHECK(applicability IN ('applicable','not_applicable','unknown')),
 reviewed_at timestamptz, reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 PRIMARY KEY(place_id,criterion_id)
);
CREATE TABLE accessibility.assessments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), place_id uuid NOT NULL REFERENCES geo.places(id),
 evaluator_id uuid REFERENCES auth.users(id) ON DELETE SET NULL, methodology_version text NOT NULL,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','in_review','approved','rejected','expired')),
 assessed_at timestamptz NOT NULL DEFAULT now(), valid_until timestamptz, UNIQUE(id,place_id),
 CHECK(valid_until IS NULL OR valid_until>assessed_at)
);
CREATE TABLE accessibility.observations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), place_id uuid NOT NULL REFERENCES geo.places(id), criterion_id uuid NOT NULL REFERENCES accessibility.criteria(id),
 assessment_id uuid, observed_value jsonb, source_type text NOT NULL CHECK(source_type IN ('merchant','community','editorial','ai_extraction','assessment')),
 verification_status text NOT NULL DEFAULT 'unreviewed' CHECK(verification_status IN ('unreviewed','declared','evidence_reviewed','verified','rejected','unknown')),
 publication_status text NOT NULL DEFAULT 'draft' CHECK(publication_status IN ('draft','published','retired')),
 submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 observed_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz, valid_until timestamptz,
 source_reference text, public_summary text,
 FOREIGN KEY(assessment_id,place_id) REFERENCES accessibility.assessments(id,place_id),
 CHECK(valid_until IS NULL OR valid_until>observed_at),
 CHECK(verification_status NOT IN ('evidence_reviewed','verified') OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 CHECK(verification_status<>'verified' OR assessment_id IS NOT NULL),
 CHECK(publication_status<>'published' OR verification_status IN ('declared','evidence_reviewed','verified','unknown'))
);
CREATE INDEX observations_place_criterion_idx ON accessibility.observations(place_id,criterion_id,observed_at DESC);
CREATE TABLE accessibility.evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), observation_id uuid NOT NULL REFERENCES accessibility.observations(id),
 provider text NOT NULL, storage_path text, external_url text, visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','public')),
 authorized_for_publication boolean NOT NULL DEFAULT false, retention_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), CHECK(visibility<>'public' OR authorized_for_publication)
);
CREATE TABLE accessibility.community_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), place_id uuid NOT NULL REFERENCES geo.places(id),
 user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL, criterion_id uuid REFERENCES accessibility.criteria(id),
 reported_value jsonb, description text, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','reviewed','accepted','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz
);
CREATE INDEX community_reports_status_idx ON accessibility.community_reports(status,created_at);
CREATE TABLE accessibility.verification_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), observation_id uuid NOT NULL REFERENCES accessibility.observations(id),
 reviewer_id uuid REFERENCES auth.users(id), decision text NOT NULL, notes text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE accessibility.badges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), place_id uuid NOT NULL REFERENCES geo.places(id), assessment_id uuid NOT NULL,
 badge_code text NOT NULL DEFAULT 'D10', status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','revoked','expired')),
 granted_at timestamptz, valid_until timestamptz, FOREIGN KEY(assessment_id,place_id) REFERENCES accessibility.assessments(id,place_id),
 CHECK(status<>'active' OR (granted_at IS NOT NULL AND valid_until IS NOT NULL AND valid_until>granted_at))
);
CREATE INDEX badges_place_idx ON accessibility.badges(place_id,status,valid_until);
CREATE TABLE accessibility.place_improvements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), place_id uuid NOT NULL REFERENCES geo.places(id), criterion_id uuid REFERENCES accessibility.criteria(id),
 description text NOT NULL, observation_id uuid REFERENCES accessibility.observations(id), recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE private.experience_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 80), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,user_id)
);
CREATE TABLE private.user_requirements (
 profile_id uuid NOT NULL REFERENCES private.experience_profiles(id) ON DELETE CASCADE, criterion_id uuid NOT NULL REFERENCES accessibility.criteria(id),
 importance text NOT NULL CHECK(importance IN ('required','preferred')), comparison text NOT NULL CHECK(comparison IN ('eq','gte','lte')),
 desired_value jsonb NOT NULL CHECK(jsonb_typeof(desired_value) IN ('boolean','number','string')),
 PRIMARY KEY(profile_id,criterion_id)
);
CREATE TABLE private.user_app_settings (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, language text NOT NULL DEFAULT 'es-MX',
 autoplay boolean NOT NULL DEFAULT true, captions boolean NOT NULL DEFAULT true, audio_description boolean NOT NULL DEFAULT false,
 preferred_response text NOT NULL DEFAULT 'text' CHECK(preferred_response IN ('text','audio','both')), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE private.saved_places (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, place_id uuid NOT NULL REFERENCES geo.places(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,place_id)
);

-- 6. CONOCIMIENTO: un único repositorio, con alcance explícito y permisos en recuperación
CREATE TABLE knowledge.sources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid REFERENCES core.organizations(id), place_id uuid REFERENCES geo.places(id),
 content_id uuid REFERENCES content.content_items(id), source_type text NOT NULL CHECK(source_type IN ('denue','website','merchant','community','assessment','video','document','editorial','legacy')),
 title text NOT NULL, source_url text, visibility text NOT NULL CHECK(visibility IN ('public','private')),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved','retired')),
 verification_status text NOT NULL DEFAULT 'unreviewed' CHECK(verification_status IN ('unreviewed','declared','evidence_reviewed','verified','rejected')),
 rights_status text NOT NULL DEFAULT 'pending' CHECK(rights_status IN ('pending','authorized','revoked')),
 purposes text[] NOT NULL DEFAULT '{}', observed_at timestamptz, valid_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(organization_id,place_id) REFERENCES core.business_locations(organization_id,place_id),
 FOREIGN KEY(content_id,organization_id) REFERENCES content.content_items(id,organization_id),
 CHECK(visibility<>'private' OR organization_id IS NOT NULL),
 CHECK(visibility<>'public' OR place_id IS NOT NULL),
 CHECK(status<>'approved' OR (rights_status='authorized' AND verification_status NOT IN ('unreviewed','rejected'))),
 CHECK(purposes <@ ARRAY['urban','internal','commercial','speech']::text[]),
 CHECK(visibility<>'private' OR NOT ('urban'=ANY(purposes)))
);
CREATE INDEX sources_place_idx ON knowledge.sources(place_id,status,visibility);
CREATE INDEX sources_org_idx ON knowledge.sources(organization_id,status,visibility);
CREATE TABLE knowledge.documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_id uuid NOT NULL REFERENCES knowledge.sources(id) ON DELETE CASCADE,
 version integer NOT NULL DEFAULT 1 CHECK(version>0), title text NOT NULL, body text,
 storage_provider text, storage_path text, file_size_bytes bigint CHECK(file_size_bytes>=0), content_hash text,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','superseded','retired')),
 created_at timestamptz NOT NULL DEFAULT now(), retention_until timestamptz, UNIQUE(source_id,version)
);
CREATE UNIQUE INDEX documents_current_idx ON knowledge.documents(source_id) WHERE status='active';
CREATE TABLE knowledge.chunks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), document_id uuid NOT NULL REFERENCES knowledge.documents(id) ON DELETE CASCADE,
 ordinal integer NOT NULL CHECK(ordinal>=0), body text NOT NULL, metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 embedding extensions.vector(1536), embedding_model text, embedding_created_at timestamptz,
 search_vector tsvector GENERATED ALWAYS AS (to_tsvector('spanish'::regconfig,body)) STORED,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(document_id,ordinal),
 CHECK(embedding IS NULL OR embedding_model IS NOT NULL)
);
CREATE INDEX chunks_search_idx ON knowledge.chunks USING gin(search_vector);
-- Exacta al principio: no crear un índice vectorial pesado sin volumen ni medición. Añadir HNSW por migración posterior.
CREATE TABLE knowledge.facts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_id uuid NOT NULL REFERENCES knowledge.sources(id),
 fact_code text NOT NULL, fact_value jsonb NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','rejected','retired')),
 verification_status text NOT NULL DEFAULT 'unreviewed' CHECK(verification_status IN ('unreviewed','declared','evidence_reviewed','verified','rejected')),
 reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, reviewed_at timestamptz,
 observed_at timestamptz NOT NULL DEFAULT now(), valid_until timestamptz,
 CHECK(verification_status NOT IN ('evidence_reviewed','verified') OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE INDEX knowledge_facts_source_idx ON knowledge.facts(source_id,fact_code,status);

-- 7. MÉTRICAS. No guardar números de teléfono, diagnósticos, consultas textuales ni coordenadas individuales aquí.
CREATE TABLE analytics.events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_code text NOT NULL CHECK(event_code IN ('video_play','profile_view','route_click','whatsapp_click','download','search','feedback','publication_success','publication_failure')),
 place_id uuid REFERENCES geo.places(id), organization_id uuid REFERENCES core.organizations(id), content_id uuid REFERENCES content.content_items(id),
 zone_id uuid REFERENCES geo.urban_zones(id), occurred_at timestamptz NOT NULL DEFAULT now(), channel text CHECK(channel IN ('web','whatsapp','other'))
);
CREATE INDEX analytics_events_org_idx ON analytics.events(organization_id,occurred_at);
CREATE INDEX analytics_events_zone_idx ON analytics.events(zone_id,occurred_at);
CREATE TABLE analytics.demand_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), zone_id uuid REFERENCES geo.urban_zones(id), category_id uuid REFERENCES geo.place_categories(id),
 outcome text NOT NULL CHECK(outcome IN ('resolved','partial','no_confirmed_match','no_coverage','unavailable','error')),
 candidates_count integer NOT NULL DEFAULT 0 CHECK(candidates_count>=0), compatible_count integer NOT NULL DEFAULT 0 CHECK(compatible_count>=0),
 reasons text[] NOT NULL DEFAULT '{}', occurred_at timestamptz NOT NULL DEFAULT now(),
 CHECK(compatible_count<=candidates_count), CHECK(reasons <@ ARRAY['documented_barrier','insufficient_information','missing_coverage','closed','out_of_range','technical_error']::text[])
);
CREATE INDEX demand_zone_idx ON analytics.demand_events(zone_id,category_id,occurred_at);
CREATE TABLE analytics.demand_requirements (
 demand_id uuid NOT NULL REFERENCES analytics.demand_events(id) ON DELETE CASCADE,
 criterion_id uuid NOT NULL REFERENCES accessibility.criteria(id), importance text NOT NULL CHECK(importance IN ('required','preferred')),
 PRIMARY KEY(demand_id,criterion_id)
);
CREATE TABLE analytics.experience_feedback (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), place_id uuid NOT NULL REFERENCES geo.places(id),
 outcome text NOT NULL CHECK(outcome IN ('confirmed_visit','information_correct','information_incorrect','not_visited')),
 criterion_id uuid REFERENCES accessibility.criteria(id), occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE analytics.zone_metrics (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), zone_id uuid NOT NULL REFERENCES geo.urban_zones(id),
 metric_code text NOT NULL, period_start date NOT NULL, period_end date NOT NULL, metric_value numeric NOT NULL CHECK(metric_value>=0),
 sample_size bigint NOT NULL CHECK(sample_size>=0), release_status text NOT NULL DEFAULT 'internal' CHECK(release_status IN ('internal','approved','suppressed')),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(zone_id,metric_code,period_start,period_end), CHECK(period_end>period_start)
);
-- Exportaciones institucionales deben pasar revisión de privacidad. No se da acceso público a métricas crudas.

-- 8. PREPARACIÓN FASES 2/3 (inactivas comercialmente; no crear memoria de chats en fase 1)
CREATE TABLE private.communication_channels (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid REFERENCES core.organizations(id),
 kind text NOT NULL CHECK(kind IN ('whatsapp','web')), scope text NOT NULL CHECK(scope IN ('shared_internal','urban','commercial')),
 external_channel_id text NOT NULL, credential_ref text, status text NOT NULL DEFAULT 'inactive' CHECK(status IN ('inactive','active','revoked')),
 UNIQUE(kind,external_channel_id), CHECK(scope<>'commercial' OR organization_id IS NOT NULL),
 CHECK(scope='commercial' OR organization_id IS NULL), UNIQUE(id,organization_id)
);
CREATE TABLE private.assistant_configs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid REFERENCES core.organizations(id), channel_id uuid REFERENCES private.communication_channels(id),
 purpose text NOT NULL CHECK(purpose IN ('urban','internal','commercial')), name text NOT NULL, instructions text, model text,
 config jsonb NOT NULL DEFAULT '{}'::jsonb, active boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((purpose='urban' AND organization_id IS NULL) OR (purpose IN ('internal','commercial') AND organization_id IS NOT NULL))
);
CREATE TABLE private.contacts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id), full_name text,
 phone_e164 text CHECK(phone_e164 ~ '^\+[1-9][0-9]{7,14}$'), email text, external_ref text,
 state text NOT NULL DEFAULT 'unknown' CHECK(state IN ('unknown','lead','customer','inactive','opted_out')),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,organization_id), CHECK(phone_e164 IS NOT NULL OR email IS NOT NULL)
);
CREATE UNIQUE INDEX contacts_phone_idx ON private.contacts(organization_id,phone_e164) WHERE phone_e164 IS NOT NULL;
CREATE UNIQUE INDEX contacts_email_idx ON private.contacts(organization_id,lower(email)) WHERE email IS NOT NULL;
CREATE TABLE private.contact_consents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, contact_id uuid NOT NULL,
 purpose text NOT NULL, granted boolean NOT NULL, evidence_ref text, source text, recorded_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(contact_id,organization_id) REFERENCES private.contacts(id,organization_id) ON DELETE CASCADE
);
CREATE INDEX contact_consents_lookup_idx ON private.contact_consents(organization_id,contact_id,purpose,recorded_at DESC);
CREATE TABLE private.conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 channel_id uuid NOT NULL, contact_id uuid NOT NULL, external_conversation_id text, status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','human','closed')),
 memory_enabled boolean NOT NULL DEFAULT false, retention_until timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(channel_id,organization_id) REFERENCES private.communication_channels(id,organization_id),
 FOREIGN KEY(contact_id,organization_id) REFERENCES private.contacts(id,organization_id),
 UNIQUE(organization_id,channel_id,contact_id), UNIQUE(id,organization_id)
);
CREATE TABLE private.messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL, organization_id uuid NOT NULL,
 external_message_id text, direction text NOT NULL CHECK(direction IN ('inbound','outbound')),
 body text, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','delivered','read','failed','received')),
 created_at timestamptz NOT NULL DEFAULT now(), retention_until timestamptz,
 FOREIGN KEY(conversation_id,organization_id) REFERENCES private.conversations(id,organization_id) ON DELETE CASCADE,
 UNIQUE(organization_id,external_message_id)
);
CREATE TABLE commerce.campaigns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 channel_id uuid NOT NULL, name text NOT NULL, template_external_id text NOT NULL, template_language text NOT NULL,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','scheduled','running','paused','completed','canceled')),
 budget_minor bigint CHECK(budget_minor>=0), currency text NOT NULL DEFAULT 'MXN', scheduled_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(channel_id,organization_id) REFERENCES private.communication_channels(id,organization_id), UNIQUE(id,organization_id)
);
CREATE TABLE commerce.campaign_contacts (
 campaign_id uuid NOT NULL, organization_id uuid NOT NULL, contact_id uuid NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','excluded','sent','delivered','read','replied','failed','opted_out','converted')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0), next_followup_at timestamptz, last_external_message_id text,
 PRIMARY KEY(campaign_id,contact_id), FOREIGN KEY(campaign_id,organization_id) REFERENCES commerce.campaigns(id,organization_id) ON DELETE CASCADE,
 FOREIGN KEY(contact_id,organization_id) REFERENCES private.contacts(id,organization_id)
);
CREATE INDEX campaign_contacts_queue_idx ON commerce.campaign_contacts(campaign_id,state,next_followup_at);

-- Integridad de referencias opcionales: NULL en FK compuesta no debe permitir cruzar organizaciones.
CREATE FUNCTION knowledge.check_source_content() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.content_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM content.content_items c WHERE c.id=NEW.content_id
   AND c.organization_id IS NOT DISTINCT FROM NEW.organization_id AND c.place_id IS NOT DISTINCT FROM NEW.place_id) THEN
   RAISE EXCEPTION 'La fuente y su contenido deben pertenecer al mismo lugar y organización';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER source_content_check BEFORE INSERT OR UPDATE ON knowledge.sources FOR EACH ROW EXECUTE FUNCTION knowledge.check_source_content();
CREATE FUNCTION private.check_assistant_channel() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.channel_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM private.communication_channels c WHERE c.id=NEW.channel_id AND (
   (NEW.purpose='urban' AND c.scope='urban') OR (NEW.purpose='internal' AND c.scope='shared_internal') OR
   (NEW.purpose='commercial' AND c.scope='commercial' AND c.organization_id=NEW.organization_id))) THEN
   RAISE EXCEPTION 'Canal incompatible con organización o finalidad';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER assistant_channel_check BEFORE INSERT OR UPDATE ON private.assistant_configs FOR EACH ROW EXECUTE FUNCTION private.check_assistant_channel();
CREATE FUNCTION accessibility.check_observation_type() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE t text;
BEGIN
 SELECT value_type INTO t FROM accessibility.criteria WHERE id=NEW.criterion_id;
 IF NEW.observed_value IS NOT NULL AND jsonb_typeof(NEW.observed_value) <> (CASE t WHEN 'text' THEN 'string' ELSE t END) THEN
   RAISE EXCEPTION 'Tipo de observación incompatible con criterio';
 END IF;
 IF NEW.verification_status IN ('declared','evidence_reviewed','verified') AND NEW.observed_value IS NULL THEN
   RAISE EXCEPTION 'Observación sin valor';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER observation_type_check BEFORE INSERT OR UPDATE ON accessibility.observations FOR EACH ROW EXECUTE FUNCTION accessibility.check_observation_type();

-- 9. FUNCIONES Y SEGURIDAD. Solo API de proyecciones seleccionadas y funciones autenticadas.
CREATE FUNCTION core.is_member(p_org uuid, p_roles text[] DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM core.organization_members m JOIN core.organizations o ON o.id=m.organization_id
  WHERE m.organization_id=p_org AND m.user_id=auth.uid() AND m.status='active' AND o.status='active'
  AND (p_roles IS NULL OR m.role=ANY(p_roles)));
$$;
CREATE FUNCTION core.normalize_phone(p_phone text) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE d text;
BEGIN
 IF p_phone IS NULL THEN RETURN NULL; END IF;
 d:=regexp_replace(p_phone,'[^0-9]','','g');
 -- Adaptación de identificadores mexicanos antiguos 521 + 10 dígitos. No asumir código de país para números locales.
 IF d ~ '^521[0-9]{10}$' THEN d:='52'||substring(d FROM 4); END IF;
 IF d !~ '^[1-9][0-9]{7,14}$' THEN RETURN NULL; END IF;
 RETURN '+'||d;
END $$;
CREATE FUNCTION api.register_consumer(p_name text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); ph text; em text;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Autenticación requerida'; END IF;
 IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION 'Nombre inválido'; END IF;
 SELECT CASE WHEN phone_confirmed_at IS NOT NULL THEN core.normalize_phone(phone) END,
        CASE WHEN email_confirmed_at IS NOT NULL THEN lower(nullif(btrim(email),'')) END
 INTO ph,em FROM auth.users WHERE id=u;
 IF ph IS NULL AND em IS NULL THEN RAISE EXCEPTION 'Verifica teléfono o correo antes de registrarte'; END IF;
 INSERT INTO core.profiles(id,full_name,whatsapp_e164,email) VALUES(u,btrim(p_name),ph,em)
 ON CONFLICT(id) DO UPDATE SET full_name=excluded.full_name,whatsapp_e164=excluded.whatsapp_e164,email=excluded.email,updated_at=now();
 INSERT INTO private.user_app_settings(user_id) VALUES(u) ON CONFLICT DO NOTHING;
 RETURN u;
END $$;
-- Solo backend confiable: resolver identidad desde teléfono realmente verificado en Auth.
-- Nunca usar un número escrito libremente por el visitante como prueba de identidad.
CREATE FUNCTION api.resolve_verified_phone(p_phone text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN count(*)=1 THEN (array_agg(u.id))[1] ELSE NULL END FROM auth.users u JOIN core.profiles p ON p.id=u.id
 WHERE u.phone_confirmed_at IS NOT NULL AND core.normalize_phone(u.phone)=core.normalize_phone(p_phone);
$$;
CREATE FUNCTION api.create_organization(p_name text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); o uuid;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM core.profiles WHERE id=u) THEN RAISE EXCEPTION 'Completa el registro primero'; END IF;
 IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Nombre inválido'; END IF;
 INSERT INTO core.organizations(name,created_by) VALUES(btrim(p_name),u) RETURNING id INTO o;
 INSERT INTO core.organization_members(organization_id,user_id,role) VALUES(o,u,'owner');
 INSERT INTO core.business_profiles(organization_id,trade_name) VALUES(o,btrim(p_name));
 INSERT INTO commerce.subscriptions(organization_id,plan_id,price_id,status,provider)
 SELECT o,p.id,pr.id,'active','free' FROM commerce.plans p JOIN commerce.plan_prices pr ON pr.plan_id=p.id
 WHERE p.code='free' AND pr.effective_until IS NULL AND pr.currency='MXN';
 RETURN o;
END $$;
CREATE FUNCTION api.request_business_claim(p_org uuid,p_place uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r uuid;
BEGIN
 IF NOT core.is_member(p_org,ARRAY['owner','admin']) THEN RAISE EXCEPTION 'Sin permisos'; END IF;
 IF NOT EXISTS(SELECT 1 FROM geo.places WHERE id=p_place AND status='published') THEN RAISE EXCEPTION 'Lugar no disponible'; END IF;
 IF EXISTS(SELECT 1 FROM core.business_locations WHERE organization_id=p_org AND place_id=p_place) THEN RAISE EXCEPTION 'Lugar ya vinculado'; END IF;
 INSERT INTO core.business_claims(organization_id,place_id,requested_by) VALUES(p_org,p_place,auth.uid())
 ON CONFLICT(organization_id,place_id) WHERE status='pending' DO NOTHING RETURNING id INTO r;
 IF r IS NULL THEN SELECT id INTO r FROM core.business_claims WHERE organization_id=p_org AND place_id=p_place AND status='pending'; END IF;
 RETURN r;
END $$;
-- Solo servicio administrativo; aprobación tras revisión de pruebas. No es verificación de accesibilidad.
CREATE FUNCTION api.approve_business_claim(p_claim uuid,p_reviewer uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c core.business_claims%ROWTYPE; pid uuid; cap bigint;
BEGIN
 SELECT * INTO c FROM core.business_claims WHERE id=p_claim FOR UPDATE;
 IF NOT FOUND OR c.status<>'pending' OR p_reviewer IS NULL THEN RAISE EXCEPTION 'Reclamación no aprobable'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.claim_evidence WHERE claim_id=p_claim AND retention_until>now()) THEN RAISE EXCEPTION 'Falta evidencia'; END IF;
 PERFORM 1 FROM core.organizations WHERE id=c.organization_id AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Organización inactiva'; END IF;
 SELECT p.id INTO pid FROM commerce.plans p WHERE p.code='free';
 SELECT plan_id INTO pid FROM commerce.subscriptions WHERE organization_id=c.organization_id AND (provider='free' OR (provider='stripe' AND status='active' AND now()>=period_start AND now()<period_end));
 IF pid IS NULL THEN SELECT id INTO pid FROM commerce.plans WHERE code='free'; END IF;
 SELECT quantity INTO cap FROM commerce.plan_limits WHERE plan_id=pid AND resource_code='locations';
 IF cap IS NULL THEN RAISE EXCEPTION 'Límite de establecimientos no configurado'; END IF;
 IF EXISTS(SELECT 1 FROM commerce.plans WHERE id=pid AND code<>'free') THEN
 SELECT cap+coalesce(sum(quantity),0) INTO cap FROM commerce.addon_grants WHERE organization_id=c.organization_id AND resource_code='locations' AND active AND now()>=starts_at AND now()<ends_at;
 END IF;
 IF (SELECT count(*) FROM core.business_locations WHERE organization_id=c.organization_id)>=cap THEN RAISE EXCEPTION 'Límite de establecimientos alcanzado'; END IF;
 INSERT INTO core.business_locations(organization_id,place_id,verified_at) VALUES(c.organization_id,c.place_id,now());
 UPDATE core.business_claims SET status='approved',reviewed_by=p_reviewer,reviewed_at=now() WHERE id=p_claim;
END $$;
CREATE FUNCTION api.record_consent(p_purpose text,p_version text,p_granted boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r uuid; u uuid:=auth.uid();
BEGIN
 IF u IS NULL OR p_purpose IS NULL OR p_version IS NULL OR p_purpose NOT IN ('privacy_notice','personalization','marketing') OR length(btrim(p_version)) NOT BETWEEN 1 AND 100 OR p_granted IS NULL THEN RAISE EXCEPTION 'Consentimiento inválido'; END IF;
 PERFORM 1 FROM core.profiles WHERE id=u FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Completa el registro'; END IF;
 INSERT INTO private.user_consents(user_id,purpose,policy_version,granted) VALUES(u,p_purpose,p_version,p_granted) RETURNING id INTO r;
 IF p_purpose='personalization' AND NOT p_granted THEN DELETE FROM private.experience_profiles WHERE user_id=u; END IF;
 RETURN r;
END $$;
CREATE FUNCTION api.save_experience_profile(p_id uuid,p_name text,p_requirements jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); r uuid; x record; t text; consent boolean;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Autenticación requerida'; END IF;
 -- Serializa cambios de perfiles para una misma cuenta.
 PERFORM 1 FROM core.profiles WHERE id=u FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Completa el registro'; END IF;
 SELECT granted INTO consent FROM private.user_consents WHERE user_id=u AND purpose='personalization' ORDER BY recorded_at DESC,id DESC LIMIT 1;
 IF consent IS DISTINCT FROM true THEN RAISE EXCEPTION 'Personalización privada requiere consentimiento'; END IF;
 IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 80 OR jsonb_typeof(p_requirements) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Perfil inválido'; END IF;
 IF jsonb_array_length(p_requirements)>50 THEN RAISE EXCEPTION 'Demasiados requisitos'; END IF;
 IF p_id IS NULL THEN
   IF (SELECT count(*) FROM private.experience_profiles WHERE user_id=u)>=10 THEN RAISE EXCEPTION 'Límite de perfiles alcanzado'; END IF;
   INSERT INTO private.experience_profiles(user_id,name) VALUES(u,btrim(p_name)) RETURNING id INTO r;
 ELSE
   UPDATE private.experience_profiles SET name=btrim(p_name) WHERE id=p_id AND user_id=u RETURNING id INTO r;
   IF r IS NULL THEN RAISE EXCEPTION 'Perfil no autorizado'; END IF;
 END IF;
 DELETE FROM private.user_requirements WHERE profile_id=r;
 FOR x IN SELECT * FROM jsonb_to_recordset(p_requirements) AS a(criterion_id uuid,importance text,comparison text,desired_value jsonb) LOOP
   SELECT value_type INTO t FROM accessibility.criteria WHERE id=x.criterion_id AND active;
   IF t IS NULL OR x.desired_value IS NULL OR jsonb_typeof(x.desired_value) <> (CASE t WHEN 'text' THEN 'string' ELSE t END)
      OR (t<>'number' AND x.comparison<>'eq') THEN RAISE EXCEPTION 'Requisito incompatible con el criterio'; END IF;
   INSERT INTO private.user_requirements(profile_id,criterion_id,importance,comparison,desired_value)
   VALUES(r,x.criterion_id,x.importance,x.comparison,x.desired_value);
 END LOOP;
 RETURN r;
END $$;
CREATE FUNCTION api.save_app_settings(p_language text,p_autoplay boolean,p_captions boolean,p_audio_description boolean,p_response text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM core.profiles WHERE id=auth.uid()) THEN RAISE EXCEPTION 'Registro requerido'; END IF;
 INSERT INTO private.user_app_settings(user_id,language,autoplay,captions,audio_description,preferred_response)
 VALUES(auth.uid(),p_language,p_autoplay,p_captions,p_audio_description,p_response)
 ON CONFLICT(user_id) DO UPDATE SET language=excluded.language,autoplay=excluded.autoplay,captions=excluded.captions,
 audio_description=excluded.audio_description,preferred_response=excluded.preferred_response,updated_at=now();
END $$;
CREATE FUNCTION api.submit_community_report(p_place uuid,p_criterion uuid,p_value jsonb,p_description text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); r uuid;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Registro requerido'; END IF;
 PERFORM 1 FROM core.profiles WHERE id=u FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Completa el registro'; END IF;
 IF NOT EXISTS(SELECT 1 FROM geo.places WHERE id=p_place AND status='published') THEN RAISE EXCEPTION 'Lugar no disponible'; END IF;
 IF (SELECT count(*) FROM accessibility.community_reports WHERE user_id=u AND created_at>now()-interval '1 day')>=10 THEN RAISE EXCEPTION 'Límite diario de aportaciones'; END IF;
 IF length(coalesce(p_description,''))>2000 OR octet_length(coalesce(p_value::text,''))>2000 THEN RAISE EXCEPTION 'Aportación demasiado extensa'; END IF;
 INSERT INTO accessibility.community_reports(place_id,user_id,criterion_id,reported_value,description)
 VALUES(p_place,u,p_criterion,p_value,p_description) RETURNING id INTO r;
 RETURN r;
END $$;

-- 10. RESERVA ATÓMICA DE CUOTAS PARA BACKEND/n8n. No aceptar organization_id desde un cliente sin comprobar membresía.
CREATE FUNCTION api.reserve_usage(p_org uuid,p_request_key text,p_amounts jsonb) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE pid uuid; pcode text; s commerce.subscriptions%ROWTYPE; ps timestamptz; pe timestamptz; month_start timestamptz;
 x record; q bigint; used bigint; global_q bigint; global_used bigint; existing jsonb; normalized jsonb; free_id uuid;
BEGIN
 IF p_request_key IS NULL OR length(p_request_key) NOT BETWEEN 1 AND 200 OR jsonb_typeof(p_amounts) IS DISTINCT FROM 'object' OR p_amounts='{}'::jsonb THEN RAISE EXCEPTION 'Solicitud inválida'; END IF;
 PERFORM 1 FROM core.organizations WHERE id=p_org AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Organización no activa'; END IF;
 IF NOT EXISTS(SELECT 1 FROM core.business_locations WHERE organization_id=p_org) THEN RAISE EXCEPTION 'Reclamación verificada requerida para consumir'; END IF;
 SELECT * INTO s FROM commerce.subscriptions WHERE organization_id=p_org FOR UPDATE;
 SELECT id INTO free_id FROM commerce.plans WHERE code='free';
 month_start:=date_trunc('month',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
 pid:=free_id; ps:=month_start; pe:=((month_start AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC';
 IF s.provider='stripe' AND s.status='active' AND now()>=s.period_start AND now()<s.period_end THEN
   pid:=s.plan_id; ps:=s.period_start; pe:=s.period_end;
 END IF;
 SELECT code INTO pcode FROM commerce.plans WHERE id=pid;
 IF pcode IS NULL THEN RAISE EXCEPTION 'No hay plan efectivo'; END IF;
 -- Validación y normalización de montos antes de reservar.
 SELECT jsonb_object_agg(key,(value::text)::bigint) INTO normalized FROM jsonb_each(p_amounts)
 WHERE jsonb_typeof(value)='number' AND value::text ~ '^[1-9][0-9]{0,12}$';
 IF normalized IS NULL OR normalized<>p_amounts THEN RAISE EXCEPTION 'Cuotas deben ser enteros positivos'; END IF;
 SELECT jsonb_object_agg(resource_code,amount) INTO existing FROM commerce.usage_records WHERE organization_id=p_org AND request_key=p_request_key;
 IF existing IS NOT NULL THEN
   IF existing=normalized AND NOT EXISTS(SELECT 1 FROM commerce.usage_records WHERE organization_id=p_org AND request_key=p_request_key AND status='released') THEN RETURN; END IF;
   RAISE EXCEPTION 'Clave de idempotencia reutilizada o liberada';
 END IF;
 FOR x IN SELECT key AS resource,(value::text)::bigint AS amount FROM jsonb_each(normalized) ORDER BY key LOOP
   SELECT l.quantity INTO q FROM commerce.plan_limits l JOIN commerce.resources r ON r.code=l.resource_code
    WHERE l.plan_id=pid AND l.resource_code=x.resource AND r.accounting='period';
   IF q IS NULL THEN RAISE EXCEPTION 'Recurso de período no configurado: %',x.resource; END IF;
   IF pcode<>'free' THEN
     SELECT q+coalesce(sum(quantity),0) INTO q FROM commerce.addon_grants WHERE organization_id=p_org AND resource_code=x.resource AND active AND now()>=starts_at AND now()<ends_at;
   END IF;
   SELECT coalesce(sum(amount),0) INTO used FROM commerce.usage_records WHERE organization_id=p_org AND resource_code=x.resource
    AND reserved_at>=ps AND reserved_at<pe AND status IN ('reserved','consumed');
   IF used+x.amount>q THEN RAISE EXCEPTION 'Cuota insuficiente: %',x.resource; END IF;
   IF pcode='free' THEN
     SELECT monthly_quantity INTO global_q FROM commerce.free_budget_limits WHERE resource_code=x.resource FOR UPDATE;
     IF global_q IS NULL THEN RAISE EXCEPTION 'Presupuesto gratuito no configurado: %',x.resource; END IF;
     SELECT coalesce(sum(amount),0) INTO global_used FROM commerce.usage_records WHERE plan_id=free_id AND resource_code=x.resource
      AND reserved_at>=month_start AND status IN ('reserved','consumed');
     IF global_used+x.amount>global_q THEN RAISE EXCEPTION 'Presupuesto gratuito agotado: %',x.resource; END IF;
   END IF;
   INSERT INTO commerce.usage_records(organization_id,request_key,resource_code,plan_id,period_start,period_end,amount)
   VALUES(p_org,p_request_key,x.resource,pid,ps,pe,x.amount);
 END LOOP;
END $$;
CREATE FUNCTION api.finalize_usage(p_org uuid,p_request_key text,p_success boolean) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_success IS NULL THEN RAISE EXCEPTION 'Resultado requerido'; END IF;
 PERFORM 1 FROM core.organizations WHERE id=p_org FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM commerce.usage_records WHERE organization_id=p_org AND request_key=p_request_key) THEN RAISE EXCEPTION 'Reserva inexistente'; END IF;
 IF EXISTS(SELECT 1 FROM commerce.usage_records WHERE organization_id=p_org AND request_key=p_request_key
    AND status<> 'reserved' AND status<>CASE WHEN p_success THEN 'consumed' ELSE 'released' END) THEN RAISE EXCEPTION 'Reserva ya finalizada con resultado distinto'; END IF;
 UPDATE commerce.usage_records SET status=CASE WHEN p_success THEN 'consumed' ELSE 'released' END,finalized_at=now()
 WHERE organization_id=p_org AND request_key=p_request_key AND status='reserved';
END $$;
-- Solo trabajadores de confianza. Reclamo concurrente y arrendamiento de trabajo; el worker debe validar el token al completar.
CREATE FUNCTION api.claim_processing_job(p_worker uuid) RETURNS SETOF content.processing_jobs
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_worker IS NULL THEN RAISE EXCEPTION 'Worker requerido'; END IF;
 UPDATE content.processing_jobs SET status='failed',finished_at=now(),last_error='Intentos agotados'
 WHERE status='running' AND lease_until<now() AND attempts>=max_attempts;
 RETURN QUERY WITH candidate AS (
   SELECT id FROM content.processing_jobs WHERE (status='queued' AND run_after<=now() OR status='running' AND lease_until<now()) AND attempts<max_attempts
   ORDER BY priority DESC,run_after,created_at LIMIT 1 FOR UPDATE SKIP LOCKED
 ) UPDATE content.processing_jobs j SET status='running',attempts=j.attempts+1,lease_until=now()+interval '15 minutes',worker_token=p_worker
 FROM candidate WHERE j.id=candidate.id RETURNING j.*;
END $$;

-- 11. PROYECCIONES API: publicar únicamente campos explícitamente permitidos.
-- Vistas de propietario intencionales: tablas base no accesibles al cliente. Filtros obligatorios, sin SELECT * en API pública.
CREATE VIEW api.public_places WITH (security_barrier=true) AS
 SELECT p.id,p.name,p.description,p.address,p.postal_code,p.public_phone,p.public_website,p.public_whatsapp,p.public_hours,
 p.latitude,p.longitude,p.category_id,p.zone_id,p.area_id,p.country_code FROM geo.places p WHERE p.status='published';
CREATE VIEW api.public_categories WITH (security_barrier=true) AS SELECT id,code,name,parent_id FROM geo.place_categories;
CREATE VIEW api.public_criteria WITH (security_barrier=true) AS SELECT id,code,version,category_code,label,value_type,unit FROM accessibility.criteria WHERE active;
CREATE VIEW api.public_feed WITH (security_barrier=true) AS
 SELECT c.id AS content_id,c.place_id,c.title,c.description,c.language,c.published_at,a.id AS asset_id,a.hosting_provider,a.playback_type,
 a.external_video_id,a.public_url,a.duration_seconds,a.width_px,a.height_px,a.last_availability_check
 FROM content.content_items c JOIN geo.places p ON p.id=c.place_id JOIN content.media_assets a ON a.content_id=c.id
 WHERE c.status='published' AND c.kind='video' AND c.rights_status='authorized' AND p.status='published'
 AND a.visibility='public' AND a.processing_status='ready' AND a.playback_status='available' AND a.deleted_at IS NULL
 AND (a.retention_until IS NULL OR a.retention_until>now())
 AND ((a.playback_type='html5' AND a.hosting_provider='r2' AND a.public_url IS NOT NULL) OR (a.playback_type='youtube' AND a.hosting_provider='youtube'))
 AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='playback' ORDER BY cp.recorded_at DESC,cp.id DESC LIMIT 1),false);
CREATE VIEW api.public_captions WITH (security_barrier=true) AS
 SELECT t.id AS track_id,t.content_id,t.language,t.kind,s.sequence,s.start_ms,s.end_ms,s.body
 FROM content.caption_tracks t JOIN content.caption_segments s ON s.track_id=t.id
 WHERE t.status='approved' AND EXISTS(SELECT 1 FROM api.public_feed f WHERE f.content_id=t.content_id);
CREATE VIEW api.public_audio_descriptions WITH (security_barrier=true) AS
 SELECT d.id,d.content_id,d.language,d.description FROM content.audio_descriptions d
 WHERE d.status='approved' AND EXISTS(SELECT 1 FROM api.public_feed f WHERE f.content_id=d.content_id);
-- Seleccionar observación vigente más reciente por criterio; conflictos y nueva evidencia pasan por revisión editorial.
CREATE VIEW api.public_accessibility WITH (security_barrier=true) AS
 SELECT DISTINCT ON (o.place_id,o.criterion_id) o.id AS observation_id,o.place_id,o.criterion_id,c.code,c.label,c.value_type,c.unit,
 CASE WHEN o.verification_status='unknown' THEN NULL ELSE o.observed_value END AS observed_value,
 o.verification_status,o.observed_at,o.valid_until,o.public_summary
 FROM accessibility.observations o JOIN accessibility.criteria c ON c.id=o.criterion_id JOIN geo.places p ON p.id=o.place_id
 LEFT JOIN accessibility.assessments a ON a.id=o.assessment_id
 WHERE p.status='published' AND c.active AND o.publication_status='published' AND (o.valid_until IS NULL OR o.valid_until>now())
 AND (o.verification_status<>'verified' OR (a.status='approved' AND (a.valid_until IS NULL OR a.valid_until>now())))
 ORDER BY o.place_id,o.criterion_id,o.observed_at DESC,o.id DESC;
CREATE VIEW api.public_evidence WITH (security_barrier=true) AS
 SELECT e.id,o.place_id,o.criterion_id,e.external_url,e.created_at
 FROM accessibility.evidence e JOIN api.public_accessibility o ON o.observation_id=e.observation_id
 WHERE e.visibility='public' AND e.authorized_for_publication AND e.external_url ~ '^https://'
 AND (e.retention_until IS NULL OR e.retention_until>now());
CREATE VIEW api.public_accessibility_coverage WITH (security_barrier=true) AS
 SELECT p.id AS place_id,count(pc.criterion_id) FILTER(WHERE pc.applicability='applicable') AS applicable_count,
 count(pc.criterion_id) FILTER(WHERE pc.applicability='applicable' AND o.verification_status IN ('verified','evidence_reviewed')) AS evidence_count,
 count(pc.criterion_id) FILTER(WHERE pc.applicability='unknown') AS unknown_applicability_count,
 round(100.0*count(pc.criterion_id) FILTER(WHERE pc.applicability='applicable' AND o.verification_status IN ('verified','evidence_reviewed'))/
 nullif(count(pc.criterion_id) FILTER(WHERE pc.applicability='applicable'),0),1) AS evidence_coverage_percent
 FROM geo.places p LEFT JOIN accessibility.place_criteria pc ON pc.place_id=p.id AND EXISTS(SELECT 1 FROM accessibility.criteria c WHERE c.id=pc.criterion_id AND c.active)
 LEFT JOIN api.public_accessibility o ON o.place_id=pc.place_id AND o.criterion_id=pc.criterion_id
 WHERE p.status='published' GROUP BY p.id;
CREATE VIEW api.public_badges WITH (security_barrier=true) AS
 SELECT b.place_id,b.badge_code,b.granted_at,b.valid_until FROM accessibility.badges b
 JOIN accessibility.assessments a ON a.id=b.assessment_id AND a.place_id=b.place_id JOIN geo.places p ON p.id=b.place_id
 WHERE b.status='active' AND b.valid_until>now() AND a.status='approved' AND (a.valid_until IS NULL OR a.valid_until>now()) AND p.status='published';
CREATE VIEW api.public_plans WITH (security_barrier=true) AS
 SELECT p.code,p.name,p.launch_phase,p.available,pr.amount_minor,pr.currency,pr.tax_behavior,
 (SELECT jsonb_object_agg(l.resource_code,l.quantity) FROM commerce.plan_limits l WHERE l.plan_id=p.id) AS limits
 FROM commerce.plans p JOIN commerce.plan_prices pr ON pr.plan_id=p.id WHERE pr.effective_until IS NULL AND pr.effective_from<=now();
CREATE VIEW api.my_profile WITH (security_barrier=true) AS SELECT id,full_name,whatsapp_e164,email,created_at,updated_at FROM core.profiles WHERE id=auth.uid();
CREATE VIEW api.my_organizations WITH (security_barrier=true) AS
 SELECT o.id,o.name,m.role,o.status FROM core.organizations o JOIN core.organization_members m ON m.organization_id=o.id
 WHERE m.user_id=auth.uid() AND m.status='active' AND o.status='active';
CREATE VIEW api.my_business_locations WITH (security_barrier=true) AS
 SELECT b.organization_id,b.place_id,p.name,b.verified_at FROM core.business_locations b JOIN geo.places p ON p.id=b.place_id WHERE core.is_member(b.organization_id);
CREATE VIEW api.my_claims WITH (security_barrier=true) AS
 SELECT id,organization_id,place_id,status,created_at,reviewed_at FROM core.business_claims WHERE core.is_member(organization_id);
CREATE VIEW api.my_content WITH (security_barrier=true) AS
 SELECT id,organization_id,place_id,kind,title,description,language,status,rights_status,created_at,published_at
 FROM content.content_items WHERE core.is_member(organization_id);
CREATE VIEW api.my_media WITH (security_barrier=true) AS
 SELECT a.id,a.content_id,c.organization_id,a.asset_role,a.hosting_provider,a.external_video_id,a.playback_status,a.processing_status,a.duration_seconds,
 a.file_size_bytes,a.retention_until,a.created_at FROM content.media_assets a JOIN content.content_items c ON c.id=a.content_id WHERE core.is_member(c.organization_id);
CREATE VIEW api.my_scripts WITH (security_barrier=true) AS
 SELECT id,organization_id,content_id,place_id,title,objective,hook,introduction,first_body,first_open_loop,second_body,second_open_loop,
 final_body,call_to_action,full_script,suggested_visuals,publication_text,estimated_seconds,status,created_at FROM content.scripts WHERE core.is_member(organization_id);
CREATE VIEW api.my_processing_jobs WITH (security_barrier=true) AS
 SELECT id,organization_id,content_id,asset_id,action,status,attempts,created_at,finished_at FROM content.processing_jobs WHERE core.is_member(organization_id);
CREATE VIEW api.my_subscription WITH (security_barrier=true) AS
 SELECT s.organization_id,p.code AS plan_code,s.status,s.period_start,s.period_end,s.cancel_at_period_end,pr.amount_minor,pr.currency
 FROM commerce.subscriptions s JOIN commerce.plans p ON p.id=s.plan_id JOIN commerce.plan_prices pr ON pr.id=s.price_id
 WHERE core.is_member(s.organization_id,ARRAY['owner','admin','billing']);
CREATE VIEW api.my_usage WITH (security_barrier=true) AS
 SELECT organization_id,resource_code,period_start,period_end,status,sum(amount) AS amount FROM commerce.usage_records
 WHERE core.is_member(organization_id,ARRAY['owner','admin','billing']) GROUP BY organization_id,resource_code,period_start,period_end,status;
CREATE VIEW api.my_experience_profiles WITH (security_barrier=true) AS
 SELECT id,name,created_at FROM private.experience_profiles WHERE user_id=auth.uid();
CREATE VIEW api.my_requirements WITH (security_barrier=true) AS
 SELECT r.profile_id,r.criterion_id,r.importance,r.comparison,r.desired_value FROM private.user_requirements r JOIN private.experience_profiles p ON p.id=r.profile_id WHERE p.user_id=auth.uid();
CREATE VIEW api.my_app_settings WITH (security_barrier=true) AS
 SELECT language,autoplay,captions,audio_description,preferred_response FROM private.user_app_settings WHERE user_id=auth.uid();
CREATE FUNCTION api.nearby_places(p_lat double precision,p_lon double precision,p_radius_m integer DEFAULT 1000,p_limit integer DEFAULT 30)
RETURNS TABLE(place_id uuid,name text,distance_m double precision) LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT p.id,p.name,extensions.st_distance(p.location,extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography)
 FROM geo.places p WHERE p.status='published' AND p_lat BETWEEN -90 AND 90 AND p_lon BETWEEN -180 AND 180
 AND p_radius_m BETWEEN 1 AND 20000 AND p.location IS NOT NULL
 AND extensions.st_dwithin(p.location,extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography,p_radius_m)
 ORDER BY p.location OPERATOR(extensions.<->) extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography
 LIMIT greatest(1,least(coalesce(p_limit,30),100));
$$;
-- Compatibilidad determinista, sin almacenar necesidades de la consulta. Solo lee datos publicados.
CREATE FUNCTION api.evaluate_compatibility(p_place uuid,p_requirements jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE x record; o record; t text; matches boolean; result text; details jsonb:='[]'::jsonb;
 required_missing integer:=0; required_failed integer:=0; required_declared integer:=0;
 required_count integer:=0; preferred_count integer:=0; preferred_matches integer:=0; seen uuid[]:='{}';
BEGIN
 IF NOT EXISTS(SELECT 1 FROM api.public_places WHERE id=p_place) THEN RAISE EXCEPTION 'Lugar no disponible'; END IF;
 IF jsonb_typeof(p_requirements) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Requisitos inválidos'; END IF;
 IF jsonb_array_length(p_requirements)>50 THEN RAISE EXCEPTION 'Demasiados requisitos'; END IF;
 FOR x IN SELECT * FROM jsonb_to_recordset(p_requirements) AS a(criterion_id uuid,importance text,comparison text,desired_value jsonb) LOOP
  SELECT value_type INTO t FROM api.public_criteria WHERE id=x.criterion_id;
  IF t IS NULL OR x.criterion_id=ANY(seen) OR x.importance IS NULL OR x.importance NOT IN ('required','preferred')
    OR x.comparison IS NULL OR x.comparison NOT IN ('eq','gte','lte') OR x.desired_value IS NULL
    OR jsonb_typeof(x.desired_value)<>(CASE t WHEN 'text' THEN 'string' ELSE t END)
    OR (t<>'number' AND x.comparison<>'eq') THEN RAISE EXCEPTION 'Requisito inválido'; END IF;
  seen:=array_append(seen,x.criterion_id);
  SELECT observed_value,verification_status,observed_at INTO o FROM api.public_accessibility WHERE place_id=p_place AND criterion_id=x.criterion_id;
  matches:=NULL;
  IF FOUND AND o.observed_value IS NOT NULL AND jsonb_typeof(o.observed_value)=jsonb_typeof(x.desired_value) THEN
   matches:=CASE x.comparison WHEN 'eq' THEN o.observed_value=x.desired_value WHEN 'gte' THEN o.observed_value>=x.desired_value WHEN 'lte' THEN o.observed_value<=x.desired_value END;
  END IF;
  IF x.importance='required' THEN
   required_count:=required_count+1;
   IF matches IS NULL THEN required_missing:=required_missing+1;
   ELSIF NOT matches THEN required_failed:=required_failed+1;
   ELSIF o.verification_status NOT IN ('verified','evidence_reviewed') THEN required_declared:=required_declared+1;
   END IF;
  ELSE preferred_count:=preferred_count+1; IF matches IS TRUE THEN preferred_matches:=preferred_matches+1; END IF;
  END IF;
  details:=details||jsonb_build_array(jsonb_build_object('criterion_id',x.criterion_id,'importance',x.importance,'matches',matches,'verification_status',coalesce(o.verification_status,'unknown'),'observed_at',o.observed_at));
 END LOOP;
 result:=CASE WHEN required_failed>0 THEN 'not_compatible' WHEN required_missing>0 OR required_count=0 THEN 'insufficient_information'
 WHEN required_declared>0 THEN 'compatible_declared' ELSE 'compatible_evidence' END;
 RETURN jsonb_build_object('result',result,'required_count',required_count,'required_failed',required_failed,'required_missing',required_missing,
 'preferred_count',preferred_count,'preferred_matches',preferred_matches,'details',details);
END $$;

-- Recuperación pública: solo aprobados, autorizados, vigentes y publicados, modelo coincidente.
-- Se concede a service_role únicamente para limitar abuso y validar la petición en el backend.
CREATE FUNCTION api.search_public_knowledge(p_embedding extensions.vector(1536),p_model text,p_place uuid DEFAULT NULL,p_limit integer DEFAULT 8)
RETURNS TABLE(chunk_id uuid,place_id uuid,body text,source_title text,source_url text,verification_status text,observed_at timestamptz,similarity double precision)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT c.id,s.place_id,c.body,s.title,s.source_url,s.verification_status,s.observed_at,1-(c.embedding OPERATOR(extensions.<=>) p_embedding)
 FROM knowledge.chunks c JOIN knowledge.documents d ON d.id=c.document_id JOIN knowledge.sources s ON s.id=d.source_id JOIN geo.places p ON p.id=s.place_id
 WHERE s.visibility='public' AND s.status='approved' AND s.rights_status='authorized' AND 'urban'=ANY(s.purposes)
 AND p.status='published' AND (s.valid_until IS NULL OR s.valid_until>now()) AND d.status='active' AND (d.retention_until IS NULL OR d.retention_until>now())
 AND c.embedding IS NOT NULL AND c.embedding_model=p_model AND (p_place IS NULL OR s.place_id=p_place)
 ORDER BY c.embedding OPERATOR(extensions.<=>) p_embedding LIMIT greatest(1,least(coalesce(p_limit,8),50));
$$;
-- Consulta interna: acceso privado solo a la organización indicada, finalidad interna y suscripción activa habilitada.
-- El backend debe autenticar al comerciante y validar su membresía. No se expone al navegador.
CREATE FUNCTION api.search_internal_knowledge(p_org uuid,p_embedding extensions.vector(1536),p_model text,p_limit integer DEFAULT 8)
RETURNS TABLE(chunk_id uuid,body text,source_title text,verification_status text,similarity double precision)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT c.id,c.body,s.title,s.verification_status,1-(c.embedding OPERATOR(extensions.<=>) p_embedding)
 FROM knowledge.chunks c JOIN knowledge.documents d ON d.id=c.document_id JOIN knowledge.sources s ON s.id=d.source_id
 WHERE s.organization_id=p_org AND s.status='approved' AND s.rights_status='authorized' AND 'internal'=ANY(s.purposes)
 AND (s.valid_until IS NULL OR s.valid_until>now()) AND d.status='active' AND (d.retention_until IS NULL OR d.retention_until>now())
 AND c.embedding IS NOT NULL AND c.embedding_model=p_model
 AND EXISTS(SELECT 1 FROM commerce.subscriptions sub JOIN commerce.entitlements e ON e.plan_id=sub.plan_id
 JOIN core.organizations o ON o.id=sub.organization_id WHERE sub.organization_id=p_org AND o.status='active' AND sub.status='active'
 AND sub.provider='stripe' AND now()>=sub.period_start AND now()<sub.period_end AND e.feature_code='private_knowledge' AND e.enabled)
 ORDER BY c.embedding OPERATOR(extensions.<=>) p_embedding LIMIT greatest(1,least(coalesce(p_limit,8),50));
$$;

-- Preparación Growth: la configuración y el canal determinan la organización, no el texto del visitante.
CREATE FUNCTION api.search_commercial_knowledge(p_assistant uuid,p_embedding extensions.vector(1536),p_model text,p_limit integer DEFAULT 8)
RETURNS TABLE(chunk_id uuid,body text,source_title text,verification_status text,similarity double precision)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT c.id,c.body,s.title,s.verification_status,1-(c.embedding OPERATOR(extensions.<=>) p_embedding)
 FROM private.assistant_configs ac JOIN private.communication_channels ch ON ch.id=ac.channel_id AND ch.organization_id=ac.organization_id
 JOIN knowledge.sources s ON s.organization_id=ac.organization_id JOIN knowledge.documents d ON d.source_id=s.id JOIN knowledge.chunks c ON c.document_id=d.id
 WHERE ac.id=p_assistant AND ac.active AND ac.purpose='commercial' AND ch.scope='commercial' AND ch.status='active'
 AND s.status='approved' AND s.rights_status='authorized' AND 'commercial'=ANY(s.purposes) AND (s.valid_until IS NULL OR s.valid_until>now())
 AND d.status='active' AND (d.retention_until IS NULL OR d.retention_until>now()) AND c.embedding IS NOT NULL AND c.embedding_model=p_model
 AND EXISTS(SELECT 1 FROM commerce.subscriptions sub JOIN commerce.entitlements e ON e.plan_id=sub.plan_id JOIN core.organizations o ON o.id=sub.organization_id
 WHERE sub.organization_id=ac.organization_id AND sub.provider='stripe' AND sub.status='active' AND now()>=sub.period_start AND now()<sub.period_end
 AND o.status='active' AND e.feature_code='commercial_assistant' AND e.enabled)
 ORDER BY c.embedding OPERATOR(extensions.<=>) p_embedding LIMIT greatest(1,least(coalesce(p_limit,8),50));
$$;

-- 12. CIERRE DE PERMISOS. Sin lectura/escritura directa de tablas desde anon/authenticated.
DO $$ DECLARE s text; t record; BEGIN
 FOREACH s IN ARRAY ARRAY['api','core','geo','content','accessibility','private','knowledge','analytics','commerce'] LOOP
   EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM PUBLIC, anon, authenticated, service_role',s);
   EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA %I FROM PUBLIC, anon, authenticated, service_role',s);
   EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA %I FROM PUBLIC, anon, authenticated, service_role',s);
   EXECUTE format('GRANT USAGE ON SCHEMA %I TO service_role',s);
   EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO service_role',s);
   EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO service_role',s);
   EXECUTE format('GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA %I TO service_role',s);
 END LOOP;
 FOR t IN SELECT schemaname,tablename FROM pg_tables WHERE schemaname IN ('core','geo','content','accessibility','private','knowledge','analytics','commerce','api') LOOP
   EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY',t.schemaname,t.tablename);
 END LOOP;
END $$;
-- Políticas defensivas: actualmente no hay GRANT directo a estas tablas. Mutaciones mediante RPC/backend.
CREATE POLICY profiles_self ON core.profiles FOR SELECT TO authenticated USING(id=auth.uid());
CREATE POLICY members_self ON core.organization_members FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY experience_self ON private.experience_profiles FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY settings_self ON private.user_app_settings FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY requirements_self ON private.user_requirements FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM private.experience_profiles p WHERE p.id=profile_id AND p.user_id=auth.uid()));
CREATE POLICY content_member ON content.content_items FOR SELECT TO authenticated USING(core.is_member(organization_id));
CREATE POLICY scripts_member ON content.scripts FOR SELECT TO authenticated USING(core.is_member(organization_id));
CREATE POLICY jobs_member ON content.processing_jobs FOR SELECT TO authenticated USING(core.is_member(organization_id));
GRANT USAGE ON SCHEMA api TO anon,authenticated;
-- core.is_member no revela membresías ajenas; uso por las vistas/políticas de miembro.
GRANT EXECUTE ON FUNCTION core.is_member(uuid,text[]) TO authenticated;
GRANT SELECT ON api.public_places,api.public_categories,api.public_criteria,api.public_feed,api.public_captions,
 api.public_audio_descriptions,api.public_accessibility,api.public_evidence,api.public_accessibility_coverage,api.public_badges,api.public_plans TO anon,authenticated;
GRANT SELECT ON api.my_profile,api.my_organizations,api.my_business_locations,api.my_claims,api.my_content,api.my_media,
 api.my_scripts,api.my_processing_jobs,api.my_subscription,api.my_usage,api.my_experience_profiles,api.my_requirements,api.my_app_settings TO authenticated;
GRANT EXECUTE ON FUNCTION api.nearby_places(double precision,double precision,integer,integer),api.evaluate_compatibility(uuid,jsonb) TO anon,authenticated;
GRANT EXECUTE ON FUNCTION api.register_consumer(text),api.create_organization(text),api.request_business_claim(uuid,uuid),
 api.record_consent(text,text,boolean),api.save_experience_profile(uuid,text,jsonb),api.save_app_settings(text,boolean,boolean,boolean,text),
 api.submit_community_report(uuid,uuid,jsonb,text) TO authenticated;
-- IMPORTANTE: funciones de aprobación, búsqueda RAG, identificación telefónica, reserva y trabajos quedan solo en service_role.
-- La clave service_role jamás se entrega al navegador. n8n/backend validan identidad, rol, finalidad, cuotas, webhooks y datos de entrada.

-- Protección de datos legados que no necesita el frontend nuevo. No alterar documents, match_documents ni negocios_web.
-- Si una automatización antigua usaba anon/authenticated para clientes, envios o chats, moverla a un backend autorizado.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['clientes','envios','n8n_chat_histories'] LOOP
   IF to_regclass(format('public.%I',t)) IS NOT NULL THEN
     EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
     EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated',t);
     EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.%I TO service_role',t);
   END IF;
 END LOOP;
END $$;

-- 13. COMPROBACIONES ANTES DE CONFIRMAR. Si alguna falla, no se confirma la migración.
DO $$ BEGIN
 IF (SELECT count(*) FROM private.legacy_clients)<>(SELECT count(*) FROM public.clientes) THEN RAISE EXCEPTION 'Clientes no conciliados'; END IF;
 IF EXISTS(SELECT 1 FROM public.clientes c LEFT JOIN private.legacy_clients l ON l.legacy_id=c.id WHERE l.original_record IS DISTINCT FROM to_jsonb(c)) THEN
   RAISE EXCEPTION 'Se detectó diferencia en datos originales de clientes'; END IF;
 IF (SELECT count(*) FROM commerce.plans)<>4 THEN RAISE EXCEPTION 'Planes no conciliados'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('core','geo','content','accessibility','private','knowledge','analytics','commerce','api') AND c.relkind IN ('r','p') AND NOT c.relrowsecurity) THEN
   RAISE EXCEPTION 'Tabla sin RLS'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('core','geo','content','accessibility','private','knowledge','analytics','commerce','api') AND c.relkind IN ('r','p') AND (has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE'))) THEN RAISE EXCEPTION 'Acceso directo inesperado a una tabla nueva'; END IF;
 IF has_table_privilege('anon','private.legacy_clients','SELECT') OR has_table_privilege('anon','public.clientes','SELECT') OR has_table_privilege('authenticated','public.clientes','SELECT') OR has_table_privilege('authenticated','knowledge.chunks','SELECT') OR
    has_table_privilege('authenticated','commerce.subscriptions','UPDATE') OR has_table_privilege('anon','api.my_profile','SELECT') OR
    has_function_privilege('authenticated','api.resolve_verified_phone(text)','EXECUTE') OR
    has_function_privilege('anon','api.register_consumer(text)','EXECUTE') THEN RAISE EXCEPTION 'Permisos inseguros'; END IF;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
-- Resumen no contiene datos personales. Ejecutar el archivo de verificación aparte para el diagnóstico completo.
SELECT (SELECT count(*) FROM public.clientes) AS clientes_originales,
       (SELECT count(*) FROM private.legacy_clients) AS clientes_conservados,
       (SELECT count(*) FROM commerce.plans) AS planes,
       (SELECT count(*) FROM pg_tables WHERE schemaname IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce')) AS tablas_nuevas;
