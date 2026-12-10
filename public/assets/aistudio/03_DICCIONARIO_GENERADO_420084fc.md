> REFERENCIA BASE 01 (79 tablas). Para cambios v1.2 consultar [05_DICCIONARIO_MIGRACION_V1_2.md](05_DICCIONARIO_MIGRACION_V1_2.md). No usar como esquema completo actual.

# Diccionario de datos generado directamente del SQL v1

Fuente: `Diezd10_01_instalacion.sql`. Extracción estática, no introspección de Supabase instalado. Se incluyen definiciones exactas de columnas/tipos/default/PK/FK/CHECK/UNIQUE; índices y vistas explícitos; firmas de funciones. Triggers, grants dinámicos, seeds y cuerpos completos de funciones se consultan en SQL fuente. No ejecutar este Markdown.

| Esquema | Tablas |
|---|---:|
| api | 0 |
| core | 6 |
| geo | 9 |
| content | 13 |
| accessibility | 10 |
| private | 13 |
| knowledge | 4 |
| analytics | 5 |
| commerce | 19 |

## Tablas (79)

### `core.profiles`

```sql
CREATE TABLE core.profiles (
 id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 full_name text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 1 AND 160),
 whatsapp_e164 text CHECK (whatsapp_e164 ~ '^\+[1-9][0-9]{7,14}$'),
 email text CHECK (email IS NULL OR length(email)<=320),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (whatsapp_e164 IS NOT NULL OR email IS NOT NULL)
);
```

### `core.organizations`

```sql
CREATE TABLE core.organizations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','archived')),
 created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
```

### `core.organization_members`

```sql
CREATE TABLE core.organization_members (
 organization_id uuid NOT NULL REFERENCES core.organizations(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('owner','admin','editor','viewer','billing')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(organization_id,user_id)
);
```

### `core.business_profiles`

```sql
CREATE TABLE core.business_profiles (
 organization_id uuid PRIMARY KEY REFERENCES core.organizations(id) ON DELETE CASCADE,
 trade_name text NOT NULL, legal_name text, description text, website_url text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
```

### `private.legacy_clients`

```sql
CREATE TABLE private.legacy_clients (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), legacy_id bigint NOT NULL UNIQUE,
 full_name text NOT NULL, phone_raw text, email_raw text, business_name text,
 products_services text, interest text, acquisition_channel text, last_quote_reference text,
 legacy_created_at timestamp, legacy_updated_at timestamp, original_record jsonb NOT NULL,
 imported_at timestamptz NOT NULL DEFAULT now()
);
```

### `private.user_consents`

```sql
CREATE TABLE private.user_consents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 purpose text NOT NULL, policy_version text NOT NULL, granted boolean NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now()
);
```

### `geo.countries`

```sql
CREATE TABLE geo.countries (code text PRIMARY KEY CHECK(code ~ '^[A-Z]{2}$'), name text NOT NULL);
```

### `geo.administrative_areas`

```sql
CREATE TABLE geo.administrative_areas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), country_code text NOT NULL REFERENCES geo.countries(code),
 parent_id uuid REFERENCES geo.administrative_areas(id), area_type text NOT NULL CHECK(area_type IN ('state','municipality','locality','other')),
 external_code text NOT NULL, name text NOT NULL, UNIQUE(country_code,area_type,external_code)
);
```

### `geo.urban_zones`

```sql
CREATE TABLE geo.urban_zones (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), area_id uuid REFERENCES geo.administrative_areas(id),
 name text NOT NULL, boundary extensions.geometry(MultiPolygon,4326), created_at timestamptz NOT NULL DEFAULT now()
);
```

### `geo.place_categories`

```sql
CREATE TABLE geo.place_categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL,
 parent_id uuid REFERENCES geo.place_categories(id), scian_code text
);
```

### `geo.places`

```sql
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
```

### `geo.place_external_ids`

```sql
CREATE TABLE geo.place_external_ids (
 place_id uuid NOT NULL REFERENCES geo.places(id) ON DELETE CASCADE, provider text NOT NULL, external_id text NOT NULL,
 source_url text, linked_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(provider,external_id)
);
```

### `geo.import_batches`

```sql
CREATE TABLE geo.import_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider text NOT NULL DEFAULT 'DENUE', edition text NOT NULL,
 source_url text, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','completed','failed')),
 created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz, row_count bigint CHECK(row_count>=0)
);
```

### `geo.denue_establishments`

```sql
CREATE TABLE geo.denue_establishments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), batch_id uuid NOT NULL REFERENCES geo.import_batches(id),
 denue_id text NOT NULL, clee text, trade_name text NOT NULL, legal_name text, scian_code text,
 activity_description text, staff_stratum text, address text, postal_code text, state_code text,
 municipality_code text, locality_code text, phone text, website text,
 latitude double precision CHECK(latitude BETWEEN -90 AND 90), longitude double precision CHECK(longitude BETWEEN -180 AND 180),
 raw_record jsonb NOT NULL, imported_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(batch_id,denue_id), CHECK((latitude IS NULL)=(longitude IS NULL))
);
```

### `geo.place_match_candidates`

```sql
CREATE TABLE geo.place_match_candidates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), denue_record_id uuid NOT NULL REFERENCES geo.denue_establishments(id),
 place_id uuid NOT NULL REFERENCES geo.places(id), score numeric CHECK(score BETWEEN 0 AND 1),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','rejected')),
 reason jsonb NOT NULL DEFAULT '{}'::jsonb, reviewed_by uuid REFERENCES auth.users(id), reviewed_at timestamptz,
 UNIQUE(denue_record_id,place_id)
);
```

### `core.business_locations`

```sql
CREATE TABLE core.business_locations (
 organization_id uuid NOT NULL REFERENCES core.organizations(id) ON DELETE CASCADE,
 place_id uuid NOT NULL REFERENCES geo.places(id), verified_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(organization_id,place_id), UNIQUE(place_id)
);
```

### `core.business_claims`

```sql
CREATE TABLE core.business_claims (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 place_id uuid NOT NULL REFERENCES geo.places(id), requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','disputed','withdrawn')),
 reviewed_by uuid REFERENCES auth.users(id), reviewed_at timestamptz, review_note text,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,organization_id)
);
```

### `private.claim_evidence`

```sql
CREATE TABLE private.claim_evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim_id uuid NOT NULL, organization_id uuid NOT NULL,
 evidence_type text NOT NULL CHECK(evidence_type IN ('video','document','account_control','other')),
 storage_provider text NOT NULL, storage_path text NOT NULL, retention_until timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(claim_id,organization_id) REFERENCES core.business_claims(id,organization_id) ON DELETE CASCADE
);
```

### `commerce.products`

```sql
CREATE TABLE commerce.products (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('subscription','addon','service')), active boolean NOT NULL DEFAULT true
);
```

### `commerce.plans`

```sql
CREATE TABLE commerce.plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES commerce.products(id),
 code text NOT NULL UNIQUE, name text NOT NULL, launch_phase smallint NOT NULL CHECK(launch_phase BETWEEN 1 AND 3),
 available boolean NOT NULL DEFAULT false
);
```

### `commerce.plan_prices`

```sql
CREATE TABLE commerce.plan_prices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), plan_id uuid NOT NULL REFERENCES commerce.plans(id),
 amount_minor bigint NOT NULL CHECK(amount_minor>=0), currency text NOT NULL DEFAULT 'MXN' CHECK(currency ~ '^[A-Z]{3}$'),
 interval_unit text NOT NULL DEFAULT 'month' CHECK(interval_unit='month'),
 tax_behavior text NOT NULL DEFAULT 'unspecified' CHECK(tax_behavior IN ('unspecified','inclusive','exclusive')),
 stripe_price_id text UNIQUE, effective_from timestamptz NOT NULL DEFAULT now(), effective_until timestamptz,
 UNIQUE(id,plan_id), CHECK(effective_until IS NULL OR effective_until>effective_from)
);
```

### `commerce.resources`

```sql
CREATE TABLE commerce.resources (
 code text PRIMARY KEY, name text NOT NULL, unit text NOT NULL,
 accounting text NOT NULL CHECK(accounting IN ('period','capacity'))
);
```

### `commerce.plan_limits`

```sql
CREATE TABLE commerce.plan_limits (
 plan_id uuid NOT NULL REFERENCES commerce.plans(id) ON DELETE CASCADE, resource_code text NOT NULL REFERENCES commerce.resources(code),
 quantity bigint NOT NULL CHECK(quantity>=0), PRIMARY KEY(plan_id,resource_code)
);
```

### `commerce.entitlements`

```sql
CREATE TABLE commerce.entitlements (
 plan_id uuid NOT NULL REFERENCES commerce.plans(id) ON DELETE CASCADE, feature_code text NOT NULL,
 enabled boolean NOT NULL DEFAULT false, PRIMARY KEY(plan_id,feature_code)
);
```

### `commerce.subscriptions`

```sql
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
```

### `commerce.subscription_events`

```sql
CREATE TABLE commerce.subscription_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subscription_id uuid NOT NULL REFERENCES commerce.subscriptions(id),
 event_type text NOT NULL, old_state jsonb, new_state jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
```

### `commerce.addon_grants`

```sql
CREATE TABLE commerce.addon_grants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 product_id uuid REFERENCES commerce.products(id), resource_code text NOT NULL REFERENCES commerce.resources(code),
 quantity bigint NOT NULL CHECK(quantity>0), starts_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz NOT NULL,
 active boolean NOT NULL DEFAULT true, CHECK(ends_at>starts_at)
);
```

### `commerce.contract_versions`

```sql
CREATE TABLE commerce.contract_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), version text NOT NULL UNIQUE, document_url text NOT NULL,
 document_sha256 text NOT NULL CHECK(document_sha256 ~ '^[a-fA-F0-9]{64}$'), active boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
```

### `commerce.contracts`

```sql
CREATE TABLE commerce.contracts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL, contract_version_id uuid NOT NULL REFERENCES commerce.contract_versions(id),
 plan_id uuid NOT NULL REFERENCES commerce.plans(id), price_id uuid NOT NULL, amount_minor bigint NOT NULL CHECK(amount_minor>=0),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'), recurring_accepted boolean NOT NULL,
 accepted_at timestamptz NOT NULL DEFAULT now(), acceptance_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
 FOREIGN KEY(price_id,plan_id) REFERENCES commerce.plan_prices(id,plan_id)
);
```

### `commerce.webhook_events`

```sql
CREATE TABLE commerce.webhook_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider text NOT NULL, external_event_id text NOT NULL,
 event_type text NOT NULL, livemode boolean, signature_verified boolean NOT NULL CHECK(signature_verified),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','processed','failed','ignored')),
 payload jsonb NOT NULL DEFAULT '{}'::jsonb, received_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0), error text, UNIQUE(provider,external_event_id)
);
```

### `commerce.payments`

```sql
CREATE TABLE commerce.payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 subscription_id uuid, provider text NOT NULL DEFAULT 'stripe', external_payment_id text NOT NULL,
 amount_minor bigint NOT NULL CHECK(amount_minor>=0), currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 status text NOT NULL CHECK(status IN ('pending','succeeded','failed','refunded','partially_refunded')),
 created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz,
 FOREIGN KEY(subscription_id,organization_id) REFERENCES commerce.subscriptions(id,organization_id), UNIQUE(provider,external_payment_id), UNIQUE(id,organization_id)
);
```

### `commerce.billing_profiles`

```sql
CREATE TABLE commerce.billing_profiles (
 organization_id uuid PRIMARY KEY REFERENCES core.organizations(id), rfc text, legal_name text, fiscal_regime text,
 fiscal_postal_code text, cfdi_use text, provider_customer_id text, updated_at timestamptz NOT NULL DEFAULT now()
);
```

### `commerce.invoices`

```sql
CREATE TABLE commerce.invoices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 payment_id uuid, fiscal_uuid uuid UNIQUE, provider_invoice_id text UNIQUE,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','issued','failed','canceled','replaced')),
 xml_path text, pdf_path text, replacement_invoice_id uuid REFERENCES commerce.invoices(id), created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(payment_id,organization_id) REFERENCES commerce.payments(id,organization_id)
);
```

### `commerce.usage_records`

```sql
CREATE TABLE commerce.usage_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 request_key text NOT NULL CHECK(length(request_key) BETWEEN 1 AND 200), resource_code text NOT NULL REFERENCES commerce.resources(code),
 plan_id uuid NOT NULL REFERENCES commerce.plans(id), period_start timestamptz NOT NULL, period_end timestamptz NOT NULL,
 amount bigint NOT NULL CHECK(amount>0), status text NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','consumed','released')),
 provider text, cost_minor numeric(18,6) CHECK(cost_minor>=0), cost_currency text CHECK(cost_currency ~ '^[A-Z]{3}$'),
 reserved_at timestamptz NOT NULL DEFAULT now(), finalized_at timestamptz,
 UNIQUE(organization_id,request_key,resource_code), CHECK(period_end>period_start)
);
```

### `commerce.free_budget_limits`

```sql
CREATE TABLE commerce.free_budget_limits (
 resource_code text PRIMARY KEY REFERENCES commerce.resources(code), monthly_quantity bigint NOT NULL CHECK(monthly_quantity>=0)
);
```

### `content.content_items`

```sql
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
```

### `content.content_permissions`

```sql
CREATE TABLE content.content_permissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_id uuid NOT NULL REFERENCES content.content_items(id),
 purpose text NOT NULL CHECK(purpose IN ('playback','processing','distribution','knowledge','commercial_data')),
 granted boolean NOT NULL, evidence_ref text, terms_version text, recorded_at timestamptz NOT NULL DEFAULT now(),
 recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
```

### `content.media_assets`

```sql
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
```

### `content.scripts`

```sql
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
```

### `content.transcriptions`

```sql
CREATE TABLE content.transcriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_id uuid NOT NULL REFERENCES content.content_items(id) ON DELETE CASCADE,
 asset_id uuid NOT NULL, language text NOT NULL, transcript text NOT NULL, model text,
 created_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(asset_id,content_id) REFERENCES content.media_assets(id,content_id)
);
```

### `content.caption_tracks`

```sql
CREATE TABLE content.caption_tracks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_id uuid NOT NULL REFERENCES content.content_items(id) ON DELETE CASCADE,
 asset_id uuid, language text NOT NULL, kind text NOT NULL DEFAULT 'captions' CHECK(kind IN ('captions','subtitles','descriptions')),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved','retired')), created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(asset_id,content_id) REFERENCES content.media_assets(id,content_id)
);
```

### `content.caption_segments`

```sql
CREATE TABLE content.caption_segments (
 track_id uuid NOT NULL REFERENCES content.caption_tracks(id) ON DELETE CASCADE, sequence integer NOT NULL CHECK(sequence>=0),
 start_ms bigint NOT NULL CHECK(start_ms>=0), end_ms bigint NOT NULL, body text NOT NULL,
 PRIMARY KEY(track_id,sequence), CHECK(end_ms>start_ms)
);
```

### `content.audio_descriptions`

```sql
CREATE TABLE content.audio_descriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_id uuid NOT NULL REFERENCES content.content_items(id) ON DELETE CASCADE,
 asset_id uuid, language text NOT NULL, description text NOT NULL, status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved','retired')),
 FOREIGN KEY(asset_id,content_id) REFERENCES content.media_assets(id,content_id)
);
```

### `content.processing_jobs`

```sql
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
```

### `content.social_accounts`

```sql
CREATE TABLE content.social_accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 platform text NOT NULL CHECK(platform IN ('facebook','instagram','tiktok','youtube')), external_account_id text NOT NULL,
 credential_ref text, scopes text[] NOT NULL DEFAULT '{}', status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','authorized','revoked','expired')),
 expires_at timestamptz, UNIQUE(platform,external_account_id), UNIQUE(id,organization_id)
);
```

### `content.publications`

```sql
CREATE TABLE content.publications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 content_id uuid NOT NULL, social_account_id uuid, platform text NOT NULL CHECK(platform IN ('facebook','instagram','tiktok','youtube','d10')),
 method text NOT NULL CHECK(method IN ('manual','assisted','automatic')), status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','queued','published','failed','withdrawn')),
 external_post_id text, external_url text, request_key text NOT NULL, scheduled_at timestamptz, published_at timestamptz,
 FOREIGN KEY(content_id,organization_id) REFERENCES content.content_items(id,organization_id), FOREIGN KEY(social_account_id,organization_id) REFERENCES content.social_accounts(id,organization_id),
 UNIQUE(organization_id,request_key)
);
```

### `content.publication_attempts`

```sql
CREATE TABLE content.publication_attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), publication_id uuid NOT NULL REFERENCES content.publications(id),
 attempted_at timestamptz NOT NULL DEFAULT now(), success boolean NOT NULL, error_code text, error_message text
);
```

### `content.publication_metrics`

```sql
CREATE TABLE content.publication_metrics (
 publication_id uuid NOT NULL REFERENCES content.publications(id), observed_at timestamptz NOT NULL DEFAULT now(),
 metric_code text NOT NULL, metric_value bigint NOT NULL CHECK(metric_value>=0), PRIMARY KEY(publication_id,observed_at,metric_code)
);
```

### `accessibility.categories`

```sql
CREATE TABLE accessibility.categories (code text PRIMARY KEY,name text NOT NULL);
```

### `accessibility.criteria`

```sql
CREATE TABLE accessibility.criteria (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL, version integer NOT NULL CHECK(version>0),
 category_code text NOT NULL REFERENCES accessibility.categories(code), label text NOT NULL,
 value_type text NOT NULL CHECK(value_type IN ('boolean','number','text')), unit text, active boolean NOT NULL DEFAULT true,
 UNIQUE(code,version)
);
```

### `accessibility.place_criteria`

```sql
CREATE TABLE accessibility.place_criteria (
 place_id uuid NOT NULL REFERENCES geo.places(id) ON DELETE CASCADE,
 criterion_id uuid NOT NULL REFERENCES accessibility.criteria(id),
 applicability text NOT NULL DEFAULT 'unknown' CHECK(applicability IN ('applicable','not_applicable','unknown')),
 reviewed_at timestamptz, reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 PRIMARY KEY(place_id,criterion_id)
);
```

### `accessibility.assessments`

```sql
CREATE TABLE accessibility.assessments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), place_id uuid NOT NULL REFERENCES geo.places(id),
 evaluator_id uuid REFERENCES auth.users(id) ON DELETE SET NULL, methodology_version text NOT NULL,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','in_review','approved','rejected','expired')),
 assessed_at timestamptz NOT NULL DEFAULT now(), valid_until timestamptz, UNIQUE(id,place_id),
 CHECK(valid_until IS NULL OR valid_until>assessed_at)
);
```

### `accessibility.observations`

```sql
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
```

### `accessibility.evidence`

```sql
CREATE TABLE accessibility.evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), observation_id uuid NOT NULL REFERENCES accessibility.observations(id),
 provider text NOT NULL, storage_path text, external_url text, visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','public')),
 authorized_for_publication boolean NOT NULL DEFAULT false, retention_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), CHECK(visibility<>'public' OR authorized_for_publication)
);
```

### `accessibility.community_reports`

```sql
CREATE TABLE accessibility.community_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), place_id uuid NOT NULL REFERENCES geo.places(id),
 user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL, criterion_id uuid REFERENCES accessibility.criteria(id),
 reported_value jsonb, description text, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','reviewed','accepted','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz
);
```

### `accessibility.verification_reviews`

```sql
CREATE TABLE accessibility.verification_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), observation_id uuid NOT NULL REFERENCES accessibility.observations(id),
 reviewer_id uuid REFERENCES auth.users(id), decision text NOT NULL, notes text, created_at timestamptz NOT NULL DEFAULT now()
);
```

### `accessibility.badges`

```sql
CREATE TABLE accessibility.badges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), place_id uuid NOT NULL REFERENCES geo.places(id), assessment_id uuid NOT NULL,
 badge_code text NOT NULL DEFAULT 'D10', status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','revoked','expired')),
 granted_at timestamptz, valid_until timestamptz, FOREIGN KEY(assessment_id,place_id) REFERENCES accessibility.assessments(id,place_id),
 CHECK(status<>'active' OR (granted_at IS NOT NULL AND valid_until IS NOT NULL AND valid_until>granted_at))
);
```

### `accessibility.place_improvements`

```sql
CREATE TABLE accessibility.place_improvements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), place_id uuid NOT NULL REFERENCES geo.places(id), criterion_id uuid REFERENCES accessibility.criteria(id),
 description text NOT NULL, observation_id uuid REFERENCES accessibility.observations(id), recorded_at timestamptz NOT NULL DEFAULT now()
);
```

### `private.experience_profiles`

```sql
CREATE TABLE private.experience_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 80), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,user_id)
);
```

### `private.user_requirements`

```sql
CREATE TABLE private.user_requirements (
 profile_id uuid NOT NULL REFERENCES private.experience_profiles(id) ON DELETE CASCADE, criterion_id uuid NOT NULL REFERENCES accessibility.criteria(id),
 importance text NOT NULL CHECK(importance IN ('required','preferred')), comparison text NOT NULL CHECK(comparison IN ('eq','gte','lte')),
 desired_value jsonb NOT NULL CHECK(jsonb_typeof(desired_value) IN ('boolean','number','string')),
 PRIMARY KEY(profile_id,criterion_id)
);
```

### `private.user_app_settings`

```sql
CREATE TABLE private.user_app_settings (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, language text NOT NULL DEFAULT 'es-MX',
 autoplay boolean NOT NULL DEFAULT true, captions boolean NOT NULL DEFAULT true, audio_description boolean NOT NULL DEFAULT false,
 preferred_response text NOT NULL DEFAULT 'text' CHECK(preferred_response IN ('text','audio','both')), updated_at timestamptz NOT NULL DEFAULT now()
);
```

### `private.saved_places`

```sql
CREATE TABLE private.saved_places (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, place_id uuid NOT NULL REFERENCES geo.places(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,place_id)
);
```

### `knowledge.sources`

```sql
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
```

### `knowledge.documents`

```sql
CREATE TABLE knowledge.documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_id uuid NOT NULL REFERENCES knowledge.sources(id) ON DELETE CASCADE,
 version integer NOT NULL DEFAULT 1 CHECK(version>0), title text NOT NULL, body text,
 storage_provider text, storage_path text, file_size_bytes bigint CHECK(file_size_bytes>=0), content_hash text,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','superseded','retired')),
 created_at timestamptz NOT NULL DEFAULT now(), retention_until timestamptz, UNIQUE(source_id,version)
);
```

### `knowledge.chunks`

```sql
CREATE TABLE knowledge.chunks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), document_id uuid NOT NULL REFERENCES knowledge.documents(id) ON DELETE CASCADE,
 ordinal integer NOT NULL CHECK(ordinal>=0), body text NOT NULL, metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 embedding extensions.vector(1536), embedding_model text, embedding_created_at timestamptz,
 search_vector tsvector GENERATED ALWAYS AS (to_tsvector('spanish'::regconfig,body)) STORED,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(document_id,ordinal),
 CHECK(embedding IS NULL OR embedding_model IS NOT NULL)
);
```

### `knowledge.facts`

```sql
CREATE TABLE knowledge.facts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_id uuid NOT NULL REFERENCES knowledge.sources(id),
 fact_code text NOT NULL, fact_value jsonb NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','rejected','retired')),
 verification_status text NOT NULL DEFAULT 'unreviewed' CHECK(verification_status IN ('unreviewed','declared','evidence_reviewed','verified','rejected')),
 reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, reviewed_at timestamptz,
 observed_at timestamptz NOT NULL DEFAULT now(), valid_until timestamptz,
 CHECK(verification_status NOT IN ('evidence_reviewed','verified') OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);
```

### `analytics.events`

```sql
CREATE TABLE analytics.events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_code text NOT NULL CHECK(event_code IN ('video_play','profile_view','route_click','whatsapp_click','download','search','feedback','publication_success','publication_failure')),
 place_id uuid REFERENCES geo.places(id), organization_id uuid REFERENCES core.organizations(id), content_id uuid REFERENCES content.content_items(id),
 zone_id uuid REFERENCES geo.urban_zones(id), occurred_at timestamptz NOT NULL DEFAULT now(), channel text CHECK(channel IN ('web','whatsapp','other'))
);
```

### `analytics.demand_events`

```sql
CREATE TABLE analytics.demand_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), zone_id uuid REFERENCES geo.urban_zones(id), category_id uuid REFERENCES geo.place_categories(id),
 outcome text NOT NULL CHECK(outcome IN ('resolved','partial','no_confirmed_match','no_coverage','unavailable','error')),
 candidates_count integer NOT NULL DEFAULT 0 CHECK(candidates_count>=0), compatible_count integer NOT NULL DEFAULT 0 CHECK(compatible_count>=0),
 reasons text[] NOT NULL DEFAULT '{}', occurred_at timestamptz NOT NULL DEFAULT now(),
 CHECK(compatible_count<=candidates_count), CHECK(reasons <@ ARRAY['documented_barrier','insufficient_information','missing_coverage','closed','out_of_range','technical_error']::text[])
);
```

### `analytics.demand_requirements`

```sql
CREATE TABLE analytics.demand_requirements (
 demand_id uuid NOT NULL REFERENCES analytics.demand_events(id) ON DELETE CASCADE,
 criterion_id uuid NOT NULL REFERENCES accessibility.criteria(id), importance text NOT NULL CHECK(importance IN ('required','preferred')),
 PRIMARY KEY(demand_id,criterion_id)
);
```

### `analytics.experience_feedback`

```sql
CREATE TABLE analytics.experience_feedback (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), place_id uuid NOT NULL REFERENCES geo.places(id),
 outcome text NOT NULL CHECK(outcome IN ('confirmed_visit','information_correct','information_incorrect','not_visited')),
 criterion_id uuid REFERENCES accessibility.criteria(id), occurred_at timestamptz NOT NULL DEFAULT now()
);
```

### `analytics.zone_metrics`

```sql
CREATE TABLE analytics.zone_metrics (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), zone_id uuid NOT NULL REFERENCES geo.urban_zones(id),
 metric_code text NOT NULL, period_start date NOT NULL, period_end date NOT NULL, metric_value numeric NOT NULL CHECK(metric_value>=0),
 sample_size bigint NOT NULL CHECK(sample_size>=0), release_status text NOT NULL DEFAULT 'internal' CHECK(release_status IN ('internal','approved','suppressed')),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(zone_id,metric_code,period_start,period_end), CHECK(period_end>period_start)
);
```

### `private.communication_channels`

```sql
CREATE TABLE private.communication_channels (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid REFERENCES core.organizations(id),
 kind text NOT NULL CHECK(kind IN ('whatsapp','web')), scope text NOT NULL CHECK(scope IN ('shared_internal','urban','commercial')),
 external_channel_id text NOT NULL, credential_ref text, status text NOT NULL DEFAULT 'inactive' CHECK(status IN ('inactive','active','revoked')),
 UNIQUE(kind,external_channel_id), CHECK(scope<>'commercial' OR organization_id IS NOT NULL),
 CHECK(scope='commercial' OR organization_id IS NULL), UNIQUE(id,organization_id)
);
```

### `private.assistant_configs`

```sql
CREATE TABLE private.assistant_configs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid REFERENCES core.organizations(id), channel_id uuid REFERENCES private.communication_channels(id),
 purpose text NOT NULL CHECK(purpose IN ('urban','internal','commercial')), name text NOT NULL, instructions text, model text,
 config jsonb NOT NULL DEFAULT '{}'::jsonb, active boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((purpose='urban' AND organization_id IS NULL) OR (purpose IN ('internal','commercial') AND organization_id IS NOT NULL))
);
```

### `private.contacts`

```sql
CREATE TABLE private.contacts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id), full_name text,
 phone_e164 text CHECK(phone_e164 ~ '^\+[1-9][0-9]{7,14}$'), email text, external_ref text,
 state text NOT NULL DEFAULT 'unknown' CHECK(state IN ('unknown','lead','customer','inactive','opted_out')),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,organization_id), CHECK(phone_e164 IS NOT NULL OR email IS NOT NULL)
);
```

### `private.contact_consents`

```sql
CREATE TABLE private.contact_consents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, contact_id uuid NOT NULL,
 purpose text NOT NULL, granted boolean NOT NULL, evidence_ref text, source text, recorded_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(contact_id,organization_id) REFERENCES private.contacts(id,organization_id) ON DELETE CASCADE
);
```

### `private.conversations`

```sql
CREATE TABLE private.conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 channel_id uuid NOT NULL, contact_id uuid NOT NULL, external_conversation_id text, status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','human','closed')),
 memory_enabled boolean NOT NULL DEFAULT false, retention_until timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(channel_id,organization_id) REFERENCES private.communication_channels(id,organization_id),
 FOREIGN KEY(contact_id,organization_id) REFERENCES private.contacts(id,organization_id),
 UNIQUE(organization_id,channel_id,contact_id), UNIQUE(id,organization_id)
);
```

### `private.messages`

```sql
CREATE TABLE private.messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL, organization_id uuid NOT NULL,
 external_message_id text, direction text NOT NULL CHECK(direction IN ('inbound','outbound')),
 body text, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','delivered','read','failed','received')),
 created_at timestamptz NOT NULL DEFAULT now(), retention_until timestamptz,
 FOREIGN KEY(conversation_id,organization_id) REFERENCES private.conversations(id,organization_id) ON DELETE CASCADE,
 UNIQUE(organization_id,external_message_id)
);
```

### `commerce.campaigns`

```sql
CREATE TABLE commerce.campaigns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 channel_id uuid NOT NULL, name text NOT NULL, template_external_id text NOT NULL, template_language text NOT NULL,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','scheduled','running','paused','completed','canceled')),
 budget_minor bigint CHECK(budget_minor>=0), currency text NOT NULL DEFAULT 'MXN', scheduled_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(channel_id,organization_id) REFERENCES private.communication_channels(id,organization_id), UNIQUE(id,organization_id)
);
```

### `commerce.campaign_contacts`

```sql
CREATE TABLE commerce.campaign_contacts (
 campaign_id uuid NOT NULL, organization_id uuid NOT NULL, contact_id uuid NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','excluded','sent','delivered','read','replied','failed','opted_out','converted')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0), next_followup_at timestamptz, last_external_message_id text,
 PRIMARY KEY(campaign_id,contact_id), FOREIGN KEY(campaign_id,organization_id) REFERENCES commerce.campaigns(id,organization_id) ON DELETE CASCADE,
 FOREIGN KEY(contact_id,organization_id) REFERENCES private.contacts(id,organization_id)
);
```

## Índices explícitos

```sql
CREATE INDEX profiles_phone_idx ON core.profiles(whatsapp_e164) WHERE whatsapp_e164 IS NOT NULL;
CREATE INDEX organization_members_user_idx ON core.organization_members(user_id,organization_id);
CREATE INDEX user_consents_user_idx ON private.user_consents(user_id,purpose,recorded_at DESC);
CREATE INDEX urban_zones_boundary_idx ON geo.urban_zones USING gist(boundary);
CREATE INDEX places_location_idx ON geo.places USING gist(location);
CREATE INDEX places_zone_category_idx ON geo.places(zone_id,category_id,status);
CREATE INDEX places_name_idx ON geo.places(lower(name));
CREATE INDEX place_external_ids_place_idx ON geo.place_external_ids(place_id);
CREATE INDEX denue_id_idx ON geo.denue_establishments(denue_id);
CREATE INDEX denue_name_idx ON geo.denue_establishments(lower(trade_name),postal_code);
CREATE UNIQUE INDEX business_claims_pending_idx ON core.business_claims(organization_id,place_id) WHERE status='pending';
CREATE UNIQUE INDEX plan_prices_current_idx ON commerce.plan_prices(plan_id,currency) WHERE effective_until IS NULL;
CREATE INDEX addon_grants_org_idx ON commerce.addon_grants(organization_id,resource_code,ends_at);
CREATE INDEX contracts_org_idx ON commerce.contracts(organization_id,accepted_at DESC);
CREATE INDEX usage_org_resource_idx ON commerce.usage_records(organization_id,resource_code,period_start,period_end,status);
CREATE INDEX usage_global_idx ON commerce.usage_records(plan_id,resource_code,reserved_at,status);
CREATE INDEX content_org_idx ON content.content_items(organization_id,created_at DESC);
CREATE INDEX content_feed_idx ON content.content_items(status,published_at DESC) WHERE status='published';
CREATE INDEX content_permissions_lookup_idx ON content.content_permissions(content_id,purpose,recorded_at DESC);
CREATE INDEX media_assets_content_idx ON content.media_assets(content_id,asset_role);
CREATE INDEX media_assets_retention_idx ON content.media_assets(retention_until) WHERE deleted_at IS NULL;
CREATE INDEX media_assets_availability_idx ON content.media_assets(hosting_provider,last_availability_check) WHERE hosting_provider='youtube';
CREATE INDEX scripts_org_idx ON content.scripts(organization_id,created_at DESC);
CREATE INDEX processing_jobs_queue_idx ON content.processing_jobs(priority DESC,run_after,created_at) WHERE status='queued';
CREATE INDEX processing_jobs_org_idx ON content.processing_jobs(organization_id,created_at DESC);
CREATE INDEX observations_place_criterion_idx ON accessibility.observations(place_id,criterion_id,observed_at DESC);
CREATE INDEX community_reports_status_idx ON accessibility.community_reports(status,created_at);
CREATE INDEX badges_place_idx ON accessibility.badges(place_id,status,valid_until);
CREATE INDEX sources_place_idx ON knowledge.sources(place_id,status,visibility);
CREATE INDEX sources_org_idx ON knowledge.sources(organization_id,status,visibility);
CREATE UNIQUE INDEX documents_current_idx ON knowledge.documents(source_id) WHERE status='active';
CREATE INDEX chunks_search_idx ON knowledge.chunks USING gin(search_vector);
CREATE INDEX knowledge_facts_source_idx ON knowledge.facts(source_id,fact_code,status);
CREATE INDEX analytics_events_org_idx ON analytics.events(organization_id,occurred_at);
CREATE INDEX analytics_events_zone_idx ON analytics.events(zone_id,occurred_at);
CREATE INDEX demand_zone_idx ON analytics.demand_events(zone_id,category_id,occurred_at);
CREATE UNIQUE INDEX contacts_phone_idx ON private.contacts(organization_id,phone_e164) WHERE phone_e164 IS NOT NULL;
CREATE UNIQUE INDEX contacts_email_idx ON private.contacts(organization_id,lower(email)) WHERE email IS NOT NULL;
CREATE INDEX contact_consents_lookup_idx ON private.contact_consents(organization_id,contact_id,purpose,recorded_at DESC);
CREATE INDEX campaign_contacts_queue_idx ON commerce.campaign_contacts(campaign_id,state,next_followup_at);
```

## ALTER TABLE explícitos

```sql
```

## Vistas (24)

### `api.public_places`

```sql
CREATE VIEW api.public_places WITH (security_barrier=true) AS
 SELECT p.id,p.name,p.description,p.address,p.postal_code,p.public_phone,p.public_website,p.public_whatsapp,p.public_hours,
 p.latitude,p.longitude,p.category_id,p.zone_id,p.area_id,p.country_code FROM geo.places p WHERE p.status='published';
```

### `api.public_categories`

```sql
CREATE VIEW api.public_categories WITH (security_barrier=true) AS SELECT id,code,name,parent_id FROM geo.place_categories;
```

### `api.public_criteria`

```sql
CREATE VIEW api.public_criteria WITH (security_barrier=true) AS SELECT id,code,version,category_code,label,value_type,unit FROM accessibility.criteria WHERE active;
```

### `api.public_feed`

```sql
CREATE VIEW api.public_feed WITH (security_barrier=true) AS
 SELECT c.id AS content_id,c.place_id,c.title,c.description,c.language,c.published_at,a.id AS asset_id,a.hosting_provider,a.playback_type,
 a.external_video_id,a.public_url,a.duration_seconds,a.width_px,a.height_px,a.last_availability_check
 FROM content.content_items c JOIN geo.places p ON p.id=c.place_id JOIN content.media_assets a ON a.content_id=c.id
 WHERE c.status='published' AND c.kind='video' AND c.rights_status='authorized' AND p.status='published'
 AND a.visibility='public' AND a.processing_status='ready' AND a.playback_status='available' AND a.deleted_at IS NULL
 AND (a.retention_until IS NULL OR a.retention_until>now())
 AND ((a.playback_type='html5' AND a.hosting_provider='r2' AND a.public_url IS NOT NULL) OR (a.playback_type='youtube' AND a.hosting_provider='youtube'))
 AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='playback' ORDER BY cp.recorded_at DESC,cp.id DESC LIMIT 1),false);
```

### `api.public_captions`

```sql
CREATE VIEW api.public_captions WITH (security_barrier=true) AS
 SELECT t.id AS track_id,t.content_id,t.language,t.kind,s.sequence,s.start_ms,s.end_ms,s.body
 FROM content.caption_tracks t JOIN content.caption_segments s ON s.track_id=t.id
 WHERE t.status='approved' AND EXISTS(SELECT 1 FROM api.public_feed f WHERE f.content_id=t.content_id);
```

### `api.public_audio_descriptions`

```sql
CREATE VIEW api.public_audio_descriptions WITH (security_barrier=true) AS
 SELECT d.id,d.content_id,d.language,d.description FROM content.audio_descriptions d
 WHERE d.status='approved' AND EXISTS(SELECT 1 FROM api.public_feed f WHERE f.content_id=d.content_id);
```

### `api.public_accessibility`

```sql
CREATE VIEW api.public_accessibility WITH (security_barrier=true) AS
 SELECT DISTINCT ON (o.place_id,o.criterion_id) o.id AS observation_id,o.place_id,o.criterion_id,c.code,c.label,c.value_type,c.unit,
 CASE WHEN o.verification_status='unknown' THEN NULL ELSE o.observed_value END AS observed_value,
 o.verification_status,o.observed_at,o.valid_until,o.public_summary
 FROM accessibility.observations o JOIN accessibility.criteria c ON c.id=o.criterion_id JOIN geo.places p ON p.id=o.place_id
 LEFT JOIN accessibility.assessments a ON a.id=o.assessment_id
 WHERE p.status='published' AND c.active AND o.publication_status='published' AND (o.valid_until IS NULL OR o.valid_until>now())
 AND (o.verification_status<>'verified' OR (a.status='approved' AND (a.valid_until IS NULL OR a.valid_until>now())))
 ORDER BY o.place_id,o.criterion_id,o.observed_at DESC,o.id DESC;
```

### `api.public_evidence`

```sql
CREATE VIEW api.public_evidence WITH (security_barrier=true) AS
 SELECT e.id,o.place_id,o.criterion_id,e.external_url,e.created_at
 FROM accessibility.evidence e JOIN api.public_accessibility o ON o.observation_id=e.observation_id
 WHERE e.visibility='public' AND e.authorized_for_publication AND e.external_url ~ '^https://'
 AND (e.retention_until IS NULL OR e.retention_until>now());
```

### `api.public_accessibility_coverage`

```sql
CREATE VIEW api.public_accessibility_coverage WITH (security_barrier=true) AS
 SELECT p.id AS place_id,count(pc.criterion_id) FILTER(WHERE pc.applicability='applicable') AS applicable_count,
 count(pc.criterion_id) FILTER(WHERE pc.applicability='applicable' AND o.verification_status IN ('verified','evidence_reviewed')) AS evidence_count,
 count(pc.criterion_id) FILTER(WHERE pc.applicability='unknown') AS unknown_applicability_count,
 round(100.0*count(pc.criterion_id) FILTER(WHERE pc.applicability='applicable' AND o.verification_status IN ('verified','evidence_reviewed'))/
 nullif(count(pc.criterion_id) FILTER(WHERE pc.applicability='applicable'),0),1) AS evidence_coverage_percent
 FROM geo.places p LEFT JOIN accessibility.place_criteria pc ON pc.place_id=p.id AND EXISTS(SELECT 1 FROM accessibility.criteria c WHERE c.id=pc.criterion_id AND c.active)
 LEFT JOIN api.public_accessibility o ON o.place_id=pc.place_id AND o.criterion_id=pc.criterion_id
 WHERE p.status='published' GROUP BY p.id;
```

### `api.public_badges`

```sql
CREATE VIEW api.public_badges WITH (security_barrier=true) AS
 SELECT b.place_id,b.badge_code,b.granted_at,b.valid_until FROM accessibility.badges b
 JOIN accessibility.assessments a ON a.id=b.assessment_id AND a.place_id=b.place_id JOIN geo.places p ON p.id=b.place_id
 WHERE b.status='active' AND b.valid_until>now() AND a.status='approved' AND (a.valid_until IS NULL OR a.valid_until>now()) AND p.status='published';
```

### `api.public_plans`

```sql
CREATE VIEW api.public_plans WITH (security_barrier=true) AS
 SELECT p.code,p.name,p.launch_phase,p.available,pr.amount_minor,pr.currency,pr.tax_behavior,
 (SELECT jsonb_object_agg(l.resource_code,l.quantity) FROM commerce.plan_limits l WHERE l.plan_id=p.id) AS limits
 FROM commerce.plans p JOIN commerce.plan_prices pr ON pr.plan_id=p.id WHERE pr.effective_until IS NULL AND pr.effective_from<=now();
```

### `api.my_profile`

```sql
CREATE VIEW api.my_profile WITH (security_barrier=true) AS SELECT id,full_name,whatsapp_e164,email,created_at,updated_at FROM core.profiles WHERE id=auth.uid();
```

### `api.my_organizations`

```sql
CREATE VIEW api.my_organizations WITH (security_barrier=true) AS
 SELECT o.id,o.name,m.role,o.status FROM core.organizations o JOIN core.organization_members m ON m.organization_id=o.id
 WHERE m.user_id=auth.uid() AND m.status='active' AND o.status='active';
```

### `api.my_business_locations`

```sql
CREATE VIEW api.my_business_locations WITH (security_barrier=true) AS
 SELECT b.organization_id,b.place_id,p.name,b.verified_at FROM core.business_locations b JOIN geo.places p ON p.id=b.place_id WHERE core.is_member(b.organization_id);
```

### `api.my_claims`

```sql
CREATE VIEW api.my_claims WITH (security_barrier=true) AS
 SELECT id,organization_id,place_id,status,created_at,reviewed_at FROM core.business_claims WHERE core.is_member(organization_id);
```

### `api.my_content`

```sql
CREATE VIEW api.my_content WITH (security_barrier=true) AS
 SELECT id,organization_id,place_id,kind,title,description,language,status,rights_status,created_at,published_at
 FROM content.content_items WHERE core.is_member(organization_id);
```

### `api.my_media`

```sql
CREATE VIEW api.my_media WITH (security_barrier=true) AS
 SELECT a.id,a.content_id,c.organization_id,a.asset_role,a.hosting_provider,a.external_video_id,a.playback_status,a.processing_status,a.duration_seconds,
 a.file_size_bytes,a.retention_until,a.created_at FROM content.media_assets a JOIN content.content_items c ON c.id=a.content_id WHERE core.is_member(c.organization_id);
```

### `api.my_scripts`

```sql
CREATE VIEW api.my_scripts WITH (security_barrier=true) AS
 SELECT id,organization_id,content_id,place_id,title,objective,hook,introduction,first_body,first_open_loop,second_body,second_open_loop,
 final_body,call_to_action,full_script,suggested_visuals,publication_text,estimated_seconds,status,created_at FROM content.scripts WHERE core.is_member(organization_id);
```

### `api.my_processing_jobs`

```sql
CREATE VIEW api.my_processing_jobs WITH (security_barrier=true) AS
 SELECT id,organization_id,content_id,asset_id,action,status,attempts,created_at,finished_at FROM content.processing_jobs WHERE core.is_member(organization_id);
```

### `api.my_subscription`

```sql
CREATE VIEW api.my_subscription WITH (security_barrier=true) AS
 SELECT s.organization_id,p.code AS plan_code,s.status,s.period_start,s.period_end,s.cancel_at_period_end,pr.amount_minor,pr.currency
 FROM commerce.subscriptions s JOIN commerce.plans p ON p.id=s.plan_id JOIN commerce.plan_prices pr ON pr.id=s.price_id
 WHERE core.is_member(s.organization_id,ARRAY['owner','admin','billing']);
```

### `api.my_usage`

```sql
CREATE VIEW api.my_usage WITH (security_barrier=true) AS
 SELECT organization_id,resource_code,period_start,period_end,status,sum(amount) AS amount FROM commerce.usage_records
 WHERE core.is_member(organization_id,ARRAY['owner','admin','billing']) GROUP BY organization_id,resource_code,period_start,period_end,status;
```

### `api.my_experience_profiles`

```sql
CREATE VIEW api.my_experience_profiles WITH (security_barrier=true) AS
 SELECT id,name,created_at FROM private.experience_profiles WHERE user_id=auth.uid();
```

### `api.my_requirements`

```sql
CREATE VIEW api.my_requirements WITH (security_barrier=true) AS
 SELECT r.profile_id,r.criterion_id,r.importance,r.comparison,r.desired_value FROM private.user_requirements r JOIN private.experience_profiles p ON p.id=r.profile_id WHERE p.user_id=auth.uid();
```

### `api.my_app_settings`

```sql
CREATE VIEW api.my_app_settings WITH (security_barrier=true) AS
 SELECT language,autoplay,captions,audio_description,preferred_response FROM private.user_app_settings WHERE user_id=auth.uid();
```

## Funciones (22): firma y atributos; cuerpo en SQL fuente

### `knowledge.check_source_content`

```sql
CREATE FUNCTION knowledge.check_source_content() RETURNS trigger LANGUAGE plpgsql SET search_path=''
```

### `private.check_assistant_channel`

```sql
CREATE FUNCTION private.check_assistant_channel() RETURNS trigger LANGUAGE plpgsql SET search_path=''
```

### `accessibility.check_observation_type`

```sql
CREATE FUNCTION accessibility.check_observation_type() RETURNS trigger LANGUAGE plpgsql SET search_path=''
```

### `core.is_member`

```sql
CREATE FUNCTION core.is_member(p_org uuid, p_roles text[] DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
```

### `core.normalize_phone`

```sql
CREATE FUNCTION core.normalize_phone(p_phone text) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=''
```

### `api.register_consumer`

```sql
CREATE FUNCTION api.register_consumer(p_name text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
```

### `api.resolve_verified_phone`

```sql
CREATE FUNCTION api.resolve_verified_phone(p_phone text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
```

### `api.create_organization`

```sql
CREATE FUNCTION api.create_organization(p_name text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
```

### `api.request_business_claim`

```sql
CREATE FUNCTION api.request_business_claim(p_org uuid,p_place uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
```

### `api.approve_business_claim`

```sql
CREATE FUNCTION api.approve_business_claim(p_claim uuid,p_reviewer uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
```

### `api.record_consent`

```sql
CREATE FUNCTION api.record_consent(p_purpose text,p_version text,p_granted boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
```

### `api.save_experience_profile`

```sql
CREATE FUNCTION api.save_experience_profile(p_id uuid,p_name text,p_requirements jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
```

### `api.save_app_settings`

```sql
CREATE FUNCTION api.save_app_settings(p_language text,p_autoplay boolean,p_captions boolean,p_audio_description boolean,p_response text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
```

### `api.submit_community_report`

```sql
CREATE FUNCTION api.submit_community_report(p_place uuid,p_criterion uuid,p_value jsonb,p_description text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
```

### `api.reserve_usage`

```sql
CREATE FUNCTION api.reserve_usage(p_org uuid,p_request_key text,p_amounts jsonb) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
```

### `api.finalize_usage`

```sql
CREATE FUNCTION api.finalize_usage(p_org uuid,p_request_key text,p_success boolean) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
```

### `api.claim_processing_job`

```sql
CREATE FUNCTION api.claim_processing_job(p_worker uuid) RETURNS SETOF content.processing_jobs
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
```

### `api.nearby_places`

```sql
CREATE FUNCTION api.nearby_places(p_lat double precision,p_lon double precision,p_radius_m integer DEFAULT 1000,p_limit integer DEFAULT 30)
RETURNS TABLE(place_id uuid,name text,distance_m double precision) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
```

### `api.evaluate_compatibility`

```sql
CREATE FUNCTION api.evaluate_compatibility(p_place uuid,p_requirements jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
```

### `api.search_public_knowledge`

```sql
CREATE FUNCTION api.search_public_knowledge(p_embedding extensions.vector(1536),p_model text,p_place uuid DEFAULT NULL,p_limit integer DEFAULT 8)
RETURNS TABLE(chunk_id uuid,place_id uuid,body text,source_title text,source_url text,verification_status text,observed_at timestamptz,similarity double precision)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
```

### `api.search_internal_knowledge`

```sql
CREATE FUNCTION api.search_internal_knowledge(p_org uuid,p_embedding extensions.vector(1536),p_model text,p_limit integer DEFAULT 8)
RETURNS TABLE(chunk_id uuid,body text,source_title text,verification_status text,similarity double precision)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
```

### `api.search_commercial_knowledge`

```sql
CREATE FUNCTION api.search_commercial_knowledge(p_assistant uuid,p_embedding extensions.vector(1536),p_model text,p_limit integer DEFAULT 8)
RETURNS TABLE(chunk_id uuid,body text,source_title text,verification_status text,similarity double precision)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
```

## Políticas RLS explícitas

```sql
CREATE POLICY profiles_self ON core.profiles FOR SELECT TO authenticated USING(id=auth.uid());
CREATE POLICY members_self ON core.organization_members FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY experience_self ON private.experience_profiles FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY settings_self ON private.user_app_settings FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY requirements_self ON private.user_requirements FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM private.experience_profiles p WHERE p.id=profile_id AND p.user_id=auth.uid()));
CREATE POLICY content_member ON content.content_items FOR SELECT TO authenticated USING(core.is_member(organization_id));
CREATE POLICY scripts_member ON content.scripts FOR SELECT TO authenticated USING(core.is_member(organization_id));
CREATE POLICY jobs_member ON content.processing_jobs FOR SELECT TO authenticated USING(core.is_member(organization_id));
```

## Nota de permisos
El archivo fuente aplica revocaciones/grants en bloques dinámicos, activa RLS en todas las tablas nuevas y concede vistas/RPC específicas. Leer sección 12 del SQL completo; este índice no reemplaza la auditoría ni pruebas.
