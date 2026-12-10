# 05 — Diccionario de migración 03+04 v1.2

Generado desde el SQL consolidado, no inventario de base en ejecución. La base 01 se describe en 03_DICCIONARIO_GENERADO.md. Los bloques DDL de abajo son referencia, no ejecutar individualmente. Consultar SQL completo para triggers, permisos y funciones.

## Tablas nuevas (18)

### `content.comments`
```sql
CREATE TABLE content.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id uuid NOT NULL REFERENCES geo.places(id),
  content_id uuid REFERENCES content.content_items(id),
  parent_id uuid REFERENCES content.comments(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  merchant_organization_id uuid REFERENCES core.organizations(id) ON DELETE SET NULL,
  request_id uuid NOT NULL,
  body text,
  input_method text NOT NULL DEFAULT 'text' CHECK(input_method IN ('text','voice')),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','hidden','rejected','deleted')),
  revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
  analysis_status text NOT NULL DEFAULT 'pending' CHECK(analysis_status IN ('pending','complete','error')),
  analysis_attempts integer NOT NULL DEFAULT 0 CHECK(analysis_attempts>=0),
  moderation_note text CHECK(length(moderation_note)<=500),
  moderated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  published_at timestamptz,
  deleted_at timestamptz,
  UNIQUE(author_id,request_id),
  CHECK(parent_id IS NULL OR parent_id<>id),
  CHECK((status='deleted' AND body IS NULL AND deleted_at IS NOT NULL)
     OR (status<>'deleted' AND body IS NOT NULL AND length(btrim(body)) BETWEEN 1 AND 2000 AND deleted_at IS NULL)),
  CHECK(status<>'published' OR published_at IS NOT NULL)
);
```

### `content.comment_reactions`
```sql
CREATE TABLE content.comment_reactions (
  comment_id uuid NOT NULL REFERENCES content.comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(comment_id,user_id)
);
```

### `content.comment_reports`
```sql
CREATE TABLE content.comment_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id uuid NOT NULL REFERENCES content.comments(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  comment_revision integer NOT NULL CHECK(comment_revision>0),
  reason text NOT NULL CHECK(reason IN ('spam','abuse','privacy','false_information','other')),
  details text CHECK(length(details)<=500),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','resolved','obsolete')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE(comment_id,reporter_id,comment_revision)
);
```

### `knowledge.comment_insights`
```sql
CREATE TABLE knowledge.comment_insights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id uuid NOT NULL REFERENCES content.comments(id) ON DELETE CASCADE,
  comment_revision integer NOT NULL CHECK(comment_revision>0),
  ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 20),
  kind text NOT NULL CHECK(kind IN ('fact','opinion','question','suggestion','correction')),
  topic text NOT NULL CHECK(topic IN ('accessibility','commercial','experience','other')),
  fact_code text NOT NULL CHECK(fact_code ~ '^[a-z][a-z0-9_]{0,79}$'),
  fact_value jsonb,
  source_quote text CHECK(length(source_quote) BETWEEN 1 AND 500),
  criterion_id uuid REFERENCES accessibility.criteria(id),
  model_reference text NOT NULL CHECK(length(btrim(model_reference)) BETWEEN 1 AND 150),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected','superseded')),
  merchant_decision text CHECK(merchant_decision IN ('confirmed','disputed','unknown')),
  merchant_reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  merchant_reviewed_at timestamptz,
  editorial_note text CHECK(length(editorial_note)<=500),
  editorial_reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(comment_id,comment_revision,ordinal),
  CHECK(fact_value IS NULL OR octet_length(fact_value::text)<=2000),
  CHECK(status='superseded' OR (fact_value IS NOT NULL AND source_quote IS NOT NULL)),
  CHECK(criterion_id IS NULL OR topic='accessibility')
);
```

### `private.whatsapp_auth_challenges`
```sql
CREATE TABLE private.whatsapp_auth_challenges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), token_hash text NOT NULL UNIQUE CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 browser_hash text NOT NULL CHECK(browser_hash ~ '^[a-f0-9]{64}$'),
 phone_e164 text NOT NULL CHECK(phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
 requested_name text NOT NULL CHECK(length(btrim(requested_name)) BETWEEN 1 AND 160),
 requested_username text NOT NULL CHECK(requested_username ~ '^[a-z0-9_][a-z0-9_.]{2,29}$'),
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes',
 confirmed_at timestamptz, consumed_at timestamptz, inbound_event_id text UNIQUE,
 auth_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '15 minutes'),
 CHECK(confirmed_at IS NULL OR confirmed_at BETWEEN created_at AND expires_at),
 CHECK(consumed_at IS NULL OR (confirmed_at IS NOT NULL AND consumed_at BETWEEN confirmed_at AND expires_at))
);
```

### `content.experiences`
```sql
CREATE TABLE content.experiences (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations(id),
 created_by uuid NOT NULL REFERENCES auth.users(id), title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 200),
 description text CHECK(length(description)<=5000), kind text NOT NULL CHECK(kind IN ('permanent','temporary')),
 category text NOT NULL DEFAULT 'other', visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('public','private')),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','in_review','published','archived','canceled')),
 place_id uuid REFERENCES geo.places(id), location_label text, location_point extensions.geography(Point,4326),
 starts_at timestamptz, ends_at timestamptz, timezone text NOT NULL DEFAULT 'America/Mexico_City',
 capacity integer CHECK(capacity>0), published_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,organization_id), CHECK((kind='permanent' AND ends_at IS NULL) OR (kind='temporary' AND starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at>starts_at)),
 CHECK(status<>'published' OR published_at IS NOT NULL)
);
```

### `content.experience_members`
```sql
CREATE TABLE content.experience_members (
 experience_id uuid NOT NULL REFERENCES content.experiences(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL DEFAULT 'participant' CHECK(role IN ('collaborator','participant')), rsvp text NOT NULL DEFAULT 'interested' CHECK(rsvp IN ('interested','going','declined')),
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(experience_id,user_id)
);
```

### `content.collections`
```sql
CREATE TABLE content.collections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 120), description text CHECK(length(description)<=1000),
 visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','public')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
```

### `content.collection_items`
```sql
CREATE TABLE content.collection_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),collection_id uuid NOT NULL REFERENCES content.collections(id) ON DELETE CASCADE,
 place_id uuid REFERENCES geo.places(id),content_id uuid REFERENCES content.content_items(id),experience_id uuid REFERENCES content.experiences(id),
 personal_note text CHECK(length(personal_note)<=2000),sort_order integer NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(place_id,content_id,experience_id)=1),UNIQUE NULLS NOT DISTINCT(collection_id,place_id,content_id,experience_id)
);
```

### `core.circles`
```sql
CREATE TABLE core.circles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner_id uuid NOT NULL REFERENCES auth.users(id), title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 120),
 description text CHECK(length(description)<=2000),visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('public','private')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')), whatsapp_group_url text CHECK(whatsapp_group_url ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]+$'),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
```

### `core.circle_members`
```sql
CREATE TABLE core.circle_members (
 circle_id uuid NOT NULL REFERENCES core.circles(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL DEFAULT 'member' CHECK(role IN ('admin','member')),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(circle_id,user_id)
);
```

### `content.circle_items`
```sql
CREATE TABLE content.circle_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),circle_id uuid NOT NULL REFERENCES core.circles(id) ON DELETE CASCADE,
 added_by uuid NOT NULL REFERENCES auth.users(id),place_id uuid REFERENCES geo.places(id),content_id uuid REFERENCES content.content_items(id),experience_id uuid REFERENCES content.experiences(id),
 sort_order integer NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(place_id,content_id,experience_id)=1), UNIQUE NULLS NOT DISTINCT(circle_id,place_id,content_id,experience_id)
);
```

### `core.social_invitations`
```sql
CREATE TABLE core.social_invitations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),circle_id uuid REFERENCES core.circles(id) ON DELETE CASCADE,experience_id uuid REFERENCES content.experiences(id) ON DELETE CASCADE,
 created_by uuid NOT NULL REFERENCES auth.users(id),recipient_id uuid REFERENCES auth.users(id),token_hash text NOT NULL UNIQUE CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 role text NOT NULL CHECK(role IN ('member','participant','collaborator')),expires_at timestamptz NOT NULL,max_uses integer NOT NULL DEFAULT 1 CHECK(max_uses BETWEEN 1 AND 100),
 used_count integer NOT NULL DEFAULT 0 CHECK(used_count>=0 AND used_count<=max_uses),revoked_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(circle_id,experience_id)=1),CHECK((circle_id IS NOT NULL AND role='member') OR (experience_id IS NOT NULL AND role IN ('participant','collaborator'))),
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '30 days'),CHECK(recipient_id IS NULL OR max_uses=1)
);
```

### `content.context_comments`
```sql
CREATE TABLE content.context_comments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),circle_item_id uuid REFERENCES content.circle_items(id) ON DELETE CASCADE,experience_id uuid REFERENCES content.experiences(id) ON DELETE CASCADE,
 author_id uuid NOT NULL REFERENCES auth.users(id),request_id uuid NOT NULL,body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 2000),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','hidden','deleted')), created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(circle_item_id,experience_id)=1),UNIQUE(author_id,request_id)
);
```

### `content.context_comment_reports`
```sql
CREATE TABLE content.context_comment_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),comment_id uuid NOT NULL REFERENCES content.context_comments(id) ON DELETE CASCADE,
 reporter_id uuid NOT NULL REFERENCES auth.users(id),reason text NOT NULL CHECK(reason IN ('spam','abuse','privacy','false_information','other')),
 details text CHECK(length(details)<=500),status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','resolved')),
 created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(comment_id,reporter_id)
);
```

### `analytics.visitor_sessions`
```sql
CREATE TABLE analytics.visitor_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),session_hash text NOT NULL UNIQUE CHECK(session_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 CHECK(expires_at>created_at)
);
```

### `analytics.visitor_content_views`
```sql
CREATE TABLE analytics.visitor_content_views (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),visitor_id uuid NOT NULL REFERENCES analytics.visitor_sessions(id) ON DELETE CASCADE,
 place_id uuid REFERENCES geo.places(id),content_id uuid REFERENCES content.content_items(id),experience_id uuid REFERENCES content.experiences(id),
 counts_toward_limit boolean NOT NULL DEFAULT true,viewed_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(place_id,content_id,experience_id)=1),UNIQUE NULLS NOT DISTINCT(visitor_id,place_id,content_id,experience_id)
);
```

### `analytics.social_public_events`
```sql
CREATE TABLE analytics.social_public_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),request_id uuid NOT NULL UNIQUE, event_code text NOT NULL CHECK(event_code IN ('save','share','circle_add','experience_link')),
 place_id uuid REFERENCES geo.places(id),content_id uuid REFERENCES content.content_items(id),experience_id uuid REFERENCES content.experiences(id),occurred_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(place_id,content_id,experience_id)=1)
);
```

## Columnas, restricciones y cambios sobre tablas existentes

```sql
ALTER TABLE core.profiles ADD COLUMN username text,
 ADD COLUMN whatsapp_verified_at timestamptz,
 ADD COLUMN discover_by_phone boolean NOT NULL DEFAULT false,
 ADD COLUMN allow_whatsapp_contact boolean NOT NULL DEFAULT false,
 ADD CONSTRAINT d10_username_format CHECK(username ~ '^[a-z0-9_][a-z0-9_.]{2,29}$'),
 ADD CONSTRAINT d10_verified_phone CHECK(whatsapp_verified_at IS NULL OR whatsapp_e164 IS NOT NULL);
```

```sql
ALTER TABLE core.organizations ADD COLUMN tenant_kind text NOT NULL DEFAULT 'business' CHECK(tenant_kind IN ('business','personal')),
 ADD COLUMN personal_owner_id uuid REFERENCES auth.users(id),
 ADD CONSTRAINT d10_tenant_owner CHECK((tenant_kind='personal')=(personal_owner_id IS NOT NULL));
```

```sql
ALTER TABLE content.content_items ALTER COLUMN place_id DROP NOT NULL,
 ADD COLUMN visibility text NOT NULL DEFAULT 'public' CHECK(visibility IN ('public','private')),
 ADD COLUMN related_place_id uuid REFERENCES geo.places(id), ADD COLUMN experience_id uuid,
 ADD CONSTRAINT d10_content_experience_fk FOREIGN KEY(experience_id,organization_id) REFERENCES content.experiences(id,organization_id),
 ADD CONSTRAINT d10_content_scope CHECK((organization_id IS NOT NULL OR place_id IS NOT NULL) AND (experience_id IS NULL OR organization_id IS NOT NULL));
```

```sql
ALTER TABLE content.content_items ALTER COLUMN visibility SET DEFAULT 'private';
```

```sql
ALTER TABLE content.comments ALTER COLUMN place_id DROP NOT NULL, ADD CONSTRAINT d10_comment_target CHECK(place_id IS NOT NULL OR content_id IS NOT NULL);
```

```sql
ALTER TABLE knowledge.sources ADD COLUMN personal_origin_content_id uuid REFERENCES content.content_items(id),
 ADD CONSTRAINT d10_personal_source_scope CHECK(personal_origin_content_id IS NULL OR (organization_id IS NULL AND content_id IS NULL AND visibility='public' AND source_type='video'));
```

## Funciones declaradas y sustituidas (firmas del archivo)

Funciones `api` de usuario se conceden explícitamente al rol authenticated; sensibles sólo service_role. Funciones auxiliares internas no exponer por Data API. Revisar ACL del final del SQL. Las firmas reemplazadas mantienen contrato; los cuerpos incluyen cambios de autorización.

| Función | Firma (argumentos) |
|---|---|
| `content.comment_target_public` | `p_place uuid,p_content uuid` |
| `content.comment_require_user` | `` |
| `api.create_comment` | `p_place uuid,p_body text,p_request_id uuid, p_content uuid DEFAULT NULL,p_parent uuid DEFAULT NULL,p_input_method text DEFAULT 'text',p_as_merchant uuid DEFAULT NULL` |
| `api.edit_comment` | `p_comment uuid,p_revision integer,p_body text` |
| `api.delete_comment` | `p_comment uuid` |
| `api.set_comment_reaction` | `p_comment uuid,p_liked boolean` |
| `api.report_comment` | `p_comment uuid,p_reason text,p_details text DEFAULT NULL` |
| `api.moderate_comment` | `p_comment uuid,p_revision integer,p_decision text,p_note text DEFAULT NULL` |
| `api.complete_comment_analysis` | `p_comment uuid,p_revision integer,p_model text,p_insights jsonb` |
| `api.fail_comment_analysis` | `p_comment uuid,p_revision integer,p_expected_attempts integer` |
| `api.review_comment_insight_merchant` | `p_insight uuid,p_decision text` |
| `api.review_comment_insight` | `p_insight uuid,p_decision text,p_note text DEFAULT NULL` |
| `api.begin_whatsapp_challenge` | `p_phone text,p_name text,p_username text,p_token_hash text,p_browser_hash text` |
| `api.confirm_whatsapp_challenge` | `p_token_hash text,p_sender text,p_event_id text` |
| `api.whatsapp_challenge_status` | `p_id uuid,p_browser_hash text` |
| `core.guard_personal_membership` | `` |
| `core.guard_business_only` | `` |
| `commerce.guard_plan_tenant` | `` |
| `core.ensure_personal_workspace` | `p_user uuid` |
| `api.complete_whatsapp_identity` | `p_challenge uuid,p_browser_hash text,p_auth_user uuid` |
| `api.resolve_verified_phone` | `p_phone text` |
| `content.comment_require_user` | `` |
| `api.set_social_privacy` | `p_discover boolean,p_contact boolean` |
| `api.find_user_by_phone` | `p_actor uuid,p_phone text` |
| `api.whatsapp_contact_for_user` | `p_actor uuid,p_username text` |
| `content.guard_content_owner` | `` |
| `content.is_public_item` | `p_id uuid` |
| `content.guard_asset_visibility` | `` |
| `content.guard_privacy_change` | `` |
| `content.guard_experience_privacy` | `` |
| `content.comment_target_public` | `p_place uuid,p_content uuid` |
| `knowledge.check_source_content` | `` |
| `core.circle_access` | `p_circle uuid,p_actor uuid,p_write boolean DEFAULT false` |
| `content.experience_access` | `p_experience uuid,p_actor uuid,p_write boolean DEFAULT false` |
| `content.card_public` | `p_place uuid,p_content uuid,p_experience uuid` |
| `content.guard_shared_card` | `` |
| `api.create_collection` | `p_title text,p_visibility text DEFAULT 'private'` |
| `api.save_collection_card` | `p_collection uuid,p_place uuid,p_content uuid,p_experience uuid,p_note text DEFAULT NULL` |
| `api.update_collection` | `p_collection uuid,p_title text,p_visibility text,p_description text DEFAULT NULL` |
| `api.remove_collection_card` | `p_item uuid` |
| `api.reorder_collection_card` | `p_item uuid,p_position integer` |
| `api.delete_collection` | `p_collection uuid` |
| `api.create_circle` | `p_title text,p_visibility text DEFAULT 'private',p_description text DEFAULT NULL` |
| `core.circle_admin` | `p_circle uuid,p_actor uuid` |
| `api.update_circle` | `p_circle uuid,p_title text,p_visibility text,p_description text,p_whatsapp_url text DEFAULT NULL` |
| `api.join_public_circle` | `p_circle uuid` |
| `api.remove_circle_member` | `p_circle uuid,p_user uuid` |
| `api.add_circle_card` | `p_circle uuid,p_place uuid,p_content uuid,p_experience uuid` |
| `api.remove_circle_card` | `p_item uuid` |
| `api.create_social_invitation` | `p_circle uuid,p_experience uuid,p_role text,p_recipient_username text DEFAULT NULL,p_max_uses integer DEFAULT 1,p_days integer DEFAULT 7` |
| `api.redeem_social_invitation` | `p_token text` |
| `api.revoke_social_invitation` | `p_id uuid` |
| `api.create_context_comment` | `p_circle_item uuid,p_experience uuid,p_body text,p_request_id uuid` |
| `api.delete_context_comment` | `p_id uuid` |
| `api.report_context_comment` | `p_id uuid,p_reason text,p_details text DEFAULT NULL` |
| `api.moderate_context_comment` | `p_id uuid,p_status text` |
| `api.create_experience` | `p_org uuid,p_title text,p_kind text,p_visibility text,p_place uuid DEFAULT NULL,p_starts timestamptz DEFAULT NULL,p_ends timestamptz DEFAULT NULL,p_description text DEFAULT NULL,p_category text DEFAULT 'other'` |
| `api.set_experience_rsvp` | `p_experience uuid,p_rsvp text` |
| `api.consume_visitor_content` | `p_session_hash text,p_kind text,p_target uuid` |
| `api.reserve_usage` | `p_org uuid,p_request_key text,p_amounts jsonb` |
| `api.search_public_knowledge` | `p_embedding extensions.vector(1536),p_model text,p_place uuid DEFAULT NULL,p_limit integer DEFAULT 8` |
| `api.create_organization` | `p_name text` |
| `api.complete_comment_analysis` | `p_comment uuid,p_revision integer,p_model text,p_insights jsonb` |
| `api.archive_expired_experiences` | `` |
| `api.set_experience_status` | `p_id uuid,p_status text` |
| `core.guard_tenant_kind` | `` |

## Vistas nuevas/redefinidas

- `api.public_comments`
- `api.my_comments`
- `api.my_comment_reactions`
- `api.my_place_comment_insights`
- `api.comment_work_queue`
- `api.my_social_profile`
- `api.public_user_profiles`
- `api.public_feed`
- `api.public_experiences`
- `api.public_comments`
- `api.comment_work_queue`
- `api.my_collections`
- `api.my_collection_items`
- `api.shared_collection_items`
- `api.visible_circles`
- `api.visible_circle_items`
- `api.visible_context_comments`
- `api.my_experiences`
- `api.my_personal_workspace`
- `api.my_organizations`
- `api.public_plans`
- `api.personal_plans`
- `api.my_circle_members`
- `api.my_social_invitations`
- `api.my_context_comments`

## Relaciones clave

- `core.organizations.personal_owner_id` → auth.users; único para personal. `core.organization_members` owner único personal; business locations/claims sólo business.
- `content.experiences.organization_id` → core.organizations; `content.content_items.experience_id,organization_id` → content.experiences(id,organization_id). `related_place_id` → geo.places, no propiedad.
- Colecciones → auth.users; items → colección y exactamente una tarjeta pública (lugar/contenido/experiencia). Círculos → auth.users; miembros → círculo y auth.users; items → círculo y una tarjeta pública. Context comments → tarjeta círculo o experiencia exactamente una; reports → contextual comment.
- Invitación → círculo o experiencia exactamente uno; destinatario opcional auth.users; hash único, no token en texto plano. Experiencia miembros → experiencia/usuario con rol y RSVP.
- Comunidad: comments → place o content y auth.users; parent autorref; reactions/reports/insights → comment, revisión; no RAG automático.
- Visitor views → session + referencia FK única; social events → referencia pública sin identidad. `personal_origin_content_id` → contenido personal público revisado sobre lugar relacionado, permiso conocimiento.

## Invariantes

9 esquemas; 97 tablas (79 + 18), 44 vistas, 80 funciones declaradas. Todas las tablas D10 con RLS, ninguna lectura/escritura directa frontend. No modificar datos legados. 4 planes Business + personal_free/personal_premium. Premium inactivo/sin precio; Free compartido global. Conteo esperado no prueba ejecución.
