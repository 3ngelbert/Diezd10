> REFERENCIA BASE 01 (79 tablas). Para cambios v1.2 consultar [05_DICCIONARIO_MIGRACION_V1_2.md](05_DICCIONARIO_MIGRACION_V1_2.md). No usar como esquema completo actual.

# Relaciones de clave foránea (extracción del DDL v1)

Cada fila lista las tablas objetivo de las referencias declaradas en CREATE TABLE. Para columnas, FK compuestas, ON DELETE, cardinalidad y nulabilidad consultar diccionario y SQL. No inferir que una relación es obligatoria sólo por aparecer aquí.

| Tabla hija | Referencias |
|---|---|
| `core.profiles` | `auth.users` |
| `core.organizations` | `auth.users` |
| `core.organization_members` | `auth.users`, `core.organizations` |
| `core.business_profiles` | `core.organizations` |
| `private.legacy_clients` | Sin FK declarada en CREATE TABLE |
| `private.user_consents` | `auth.users` |
| `geo.countries` | Sin FK declarada en CREATE TABLE |
| `geo.administrative_areas` | `geo.administrative_areas`, `geo.countries` |
| `geo.urban_zones` | `geo.administrative_areas` |
| `geo.place_categories` | `geo.place_categories` |
| `geo.places` | `geo.administrative_areas`, `geo.countries`, `geo.place_categories`, `geo.urban_zones` |
| `geo.place_external_ids` | `geo.places` |
| `geo.import_batches` | Sin FK declarada en CREATE TABLE |
| `geo.denue_establishments` | `geo.import_batches` |
| `geo.place_match_candidates` | `auth.users`, `geo.denue_establishments`, `geo.places` |
| `core.business_locations` | `core.organizations`, `geo.places` |
| `core.business_claims` | `auth.users`, `core.organizations`, `geo.places` |
| `private.claim_evidence` | `core.business_claims` |
| `commerce.products` | Sin FK declarada en CREATE TABLE |
| `commerce.plans` | `commerce.products` |
| `commerce.plan_prices` | `commerce.plans` |
| `commerce.resources` | Sin FK declarada en CREATE TABLE |
| `commerce.plan_limits` | `commerce.plans`, `commerce.resources` |
| `commerce.entitlements` | `commerce.plans` |
| `commerce.subscriptions` | `commerce.plan_prices`, `commerce.plans`, `core.organizations` |
| `commerce.subscription_events` | `commerce.subscriptions` |
| `commerce.addon_grants` | `commerce.products`, `commerce.resources`, `core.organizations` |
| `commerce.contract_versions` | Sin FK declarada en CREATE TABLE |
| `commerce.contracts` | `auth.users`, `commerce.contract_versions`, `commerce.plan_prices`, `commerce.plans`, `core.organizations` |
| `commerce.webhook_events` | Sin FK declarada en CREATE TABLE |
| `commerce.payments` | `commerce.subscriptions`, `core.organizations` |
| `commerce.billing_profiles` | `core.organizations` |
| `commerce.invoices` | `commerce.invoices`, `commerce.payments`, `core.organizations` |
| `commerce.usage_records` | `commerce.plans`, `commerce.resources`, `core.organizations` |
| `commerce.free_budget_limits` | `commerce.resources` |
| `content.content_items` | `auth.users`, `core.business_locations`, `core.organizations`, `geo.places` |
| `content.content_permissions` | `auth.users`, `content.content_items` |
| `content.media_assets` | `content.content_items`, `content.media_assets` |
| `content.scripts` | `auth.users`, `content.content_items`, `core.business_locations`, `core.organizations` |
| `content.transcriptions` | `content.content_items`, `content.media_assets` |
| `content.caption_tracks` | `content.content_items`, `content.media_assets` |
| `content.caption_segments` | `content.caption_tracks` |
| `content.audio_descriptions` | `content.content_items`, `content.media_assets` |
| `content.processing_jobs` | `content.content_items`, `content.media_assets`, `core.organizations` |
| `content.social_accounts` | `core.organizations` |
| `content.publications` | `content.content_items`, `content.social_accounts`, `core.organizations` |
| `content.publication_attempts` | `content.publications` |
| `content.publication_metrics` | `content.publications` |
| `accessibility.categories` | Sin FK declarada en CREATE TABLE |
| `accessibility.criteria` | `accessibility.categories` |
| `accessibility.place_criteria` | `accessibility.criteria`, `auth.users`, `geo.places` |
| `accessibility.assessments` | `auth.users`, `geo.places` |
| `accessibility.observations` | `accessibility.assessments`, `accessibility.criteria`, `auth.users`, `geo.places` |
| `accessibility.evidence` | `accessibility.observations` |
| `accessibility.community_reports` | `accessibility.criteria`, `auth.users`, `geo.places` |
| `accessibility.verification_reviews` | `accessibility.observations`, `auth.users` |
| `accessibility.badges` | `accessibility.assessments`, `geo.places` |
| `accessibility.place_improvements` | `accessibility.criteria`, `accessibility.observations`, `geo.places` |
| `private.experience_profiles` | `auth.users` |
| `private.user_requirements` | `accessibility.criteria`, `private.experience_profiles` |
| `private.user_app_settings` | `auth.users` |
| `private.saved_places` | `auth.users`, `geo.places` |
| `knowledge.sources` | `content.content_items`, `core.business_locations`, `core.organizations`, `geo.places` |
| `knowledge.documents` | `knowledge.sources` |
| `knowledge.chunks` | `knowledge.documents` |
| `knowledge.facts` | `auth.users`, `knowledge.sources` |
| `analytics.events` | `content.content_items`, `core.organizations`, `geo.places`, `geo.urban_zones` |
| `analytics.demand_events` | `geo.place_categories`, `geo.urban_zones` |
| `analytics.demand_requirements` | `accessibility.criteria`, `analytics.demand_events` |
| `analytics.experience_feedback` | `accessibility.criteria`, `geo.places` |
| `analytics.zone_metrics` | `geo.urban_zones` |
| `private.communication_channels` | `core.organizations` |
| `private.assistant_configs` | `core.organizations`, `private.communication_channels` |
| `private.contacts` | `core.organizations` |
| `private.contact_consents` | `private.contacts` |
| `private.conversations` | `core.organizations`, `private.communication_channels`, `private.contacts` |
| `private.messages` | `private.conversations` |
| `commerce.campaigns` | `core.organizations`, `private.communication_channels` |
| `commerce.campaign_contacts` | `commerce.campaigns`, `private.contacts` |

## Relaciones agregadas por ALTER TABLE, si existen

```sql
```
