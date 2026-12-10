-- DIEZD10 | 03 + 04 CONSOLIDADAS | v1.2 | 2026-12-08 (México)
-- ÚNICO script para instalación 01 ya existente (79 tablas), comunidad 03 NO ejecutada.
-- No repetir 01 ni ejecutar 03 anterior aparte. Respalda antes. Si falla, toda la transacción se revierte.
-- No toca public.clientes, private.legacy_clients ni RAG legado. No elimina datos al instalar.
-- Cambio intencional: lectura de descubrimiento vía backend, no anon/authenticated directamente.
-- Auth entrante, FFmpeg, R2 y pagos requieren servicios y pruebas adicionales; SQL no crea sesión.
-- DIEZD10 / D10 COMUNIDAD | Migración 03 | 2026-12-08
-- Ejecutar una sola vez en SQL Editor, como postgres, después de la instalación 01.
-- Conserva las 79 tablas existentes, clientes, RAG y los nueve esquemas.
-- No ejecuta DELETE/DROP de datos durante la instalación. Las mutaciones de las
-- funciones sólo ocurren cuando se invocan posteriormente.
-- Requiere registro autenticado (core.profiles) para participar; lectura pública.
-- Los comentarios nuevos/editados esperan moderación. Los hallazgos IA son
-- candidatos, nunca hechos verificados ni embeddings activos automáticamente.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';
SET LOCAL search_path = pg_catalog;
SELECT pg_advisory_xact_lock(401003);
DO $$ BEGIN
 IF (SELECT count(*) FROM pg_tables WHERE schemaname IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce'))<>79 THEN RAISE EXCEPTION 'Se esperaba instalación 01 con 79 tablas y sin migración 03. No ejecutar: revisar inventario.'; END IF;
 IF to_regclass('private.legacy_clients') IS NULL OR to_regclass('public.clientes') IS NULL THEN RAISE EXCEPTION 'Faltan tablas de clientes; revisar antes de migrar'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='postgis' AND n.nspname='extensions') OR NOT EXISTS(SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='vector' AND n.nspname='extensions') THEN RAISE EXCEPTION 'Extensiones requeridas no coinciden con 01'; END IF;
END $$;


-- 0. Comprobar dependencias de la instalación original. No reinstalarla.
DO $$
DECLARE obj text;
BEGIN
  FOREACH obj IN ARRAY ARRAY['core.profiles','core.organizations',
    'core.business_locations','geo.places','content.content_items',
    'accessibility.criteria','knowledge.sources','knowledge.facts',
    'api.public_feed','api.public_places'] LOOP
    IF to_regclass(obj) IS NULL THEN
      RAISE EXCEPTION 'Falta dependencia de instalación 01: %',obj;
    END IF;
  END LOOP;
  IF to_regprocedure('core.is_member(uuid,text[])') IS NULL THEN
    RAISE EXCEPTION 'Falta core.is_member(uuid,text[])';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE (n.nspname='content' AND c.relname IN ('comments','comment_reactions','comment_reports'))
        OR (n.nspname='knowledge' AND c.relname='comment_insights')
        OR (n.nspname='api' AND c.relname IN ('public_comments','my_comments',
            'my_comment_reactions','my_place_comment_insights','comment_work_queue'))) THEN
    RAISE EXCEPTION 'Ya existen objetos de D10 Comunidad. Ejecuta la verificación 03, no reinstales.';
  END IF;
END $$;

-- 1. Comentarios. Un lugar es obligatorio; content_id NULL = comentario de perfil.
-- parent_id NULL = comentario raíz; las respuestas tienen un solo nivel.
-- Se conserva el usuario autor de forma privada. No se publica su UUID ni contacto.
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
ALTER TABLE content.comments ENABLE ROW LEVEL SECURITY;
CREATE INDEX comments_place_idx ON content.comments(place_id,status,created_at DESC,id);
CREATE INDEX comments_content_idx ON content.comments(content_id,status,created_at DESC,id);
CREATE INDEX comments_parent_idx ON content.comments(parent_id,created_at);
CREATE INDEX comments_author_idx ON content.comments(author_id,created_at DESC);
CREATE INDEX comments_queue_idx ON content.comments(status,analysis_status,created_at);

-- 2. Reacciones: un me gusta por usuario y comentario.
CREATE TABLE content.comment_reactions (
  comment_id uuid NOT NULL REFERENCES content.comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(comment_id,user_id)
);
ALTER TABLE content.comment_reactions ENABLE ROW LEVEL SECURITY;
CREATE INDEX comment_reactions_user_idx ON content.comment_reactions(user_id,comment_id);

-- 3. Denuncias privadas. Un usuario puede denunciar una vez por revisión.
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
ALTER TABLE content.comment_reports ENABLE ROW LEVEL SECURITY;
CREATE INDEX comment_reports_queue_idx ON content.comment_reports(status,created_at);
CREATE INDEX comment_reports_reporter_idx ON content.comment_reports(reporter_id,created_at DESC);

-- 4. Hallazgos de IA. No duplicar knowledge.facts ni accessibility.observations:
-- esta tabla es una bandeja de revisión previa, vinculada al comentario y su versión.
-- La aceptación editorial es autorización para evaluar/promover el candidato,
-- NO equivale a verificación de accesibilidad ni publicación en RAG.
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
ALTER TABLE knowledge.comment_insights ENABLE ROW LEVEL SECURITY;
CREATE INDEX comment_insights_queue_idx ON knowledge.comment_insights(status,created_at);
CREATE INDEX comment_insights_comment_idx ON knowledge.comment_insights(comment_id,comment_revision);

-- 5. Lecturas autorizadas. Misma estrategia que instalación 01: vistas con
-- filtros explícitos y security_barrier, sin privilegios de tablas al frontend.
-- Sólo se exponen comentarios publicados cuyo lugar/video siga disponible.
CREATE VIEW api.public_comments WITH (security_barrier=true) AS
WITH eligible AS (
 SELECT c.* FROM content.comments c JOIN geo.places p ON p.id=c.place_id
 WHERE c.status='published' AND p.status='published'
 AND (c.content_id IS NULL OR EXISTS (
   SELECT 1 FROM api.public_feed f WHERE f.content_id=c.content_id AND f.place_id=c.place_id))
)
SELECT c.id,c.place_id,c.content_id,c.parent_id,c.body,c.input_method,
 CASE WHEN c.merchant_organization_id IS NOT NULL AND EXISTS (
     SELECT 1 FROM core.business_locations l JOIN core.organizations o ON o.id=l.organization_id
     WHERE l.organization_id=c.merchant_organization_id AND l.place_id=c.place_id AND o.status='active')
   THEN p.name
   WHEN split_part(btrim(coalesce(pr.full_name,'')),' ',1) ~ '^[[:alpha:]-]{1,40}$'
   THEN split_part(btrim(pr.full_name),' ',1) ELSE 'Usuario D10' END AS author_label,
 (c.merchant_organization_id IS NOT NULL AND EXISTS (
     SELECT 1 FROM core.business_locations l JOIN core.organizations o ON o.id=l.organization_id
     WHERE l.organization_id=c.merchant_organization_id AND l.place_id=c.place_id AND o.status='active')) AS is_merchant,
 c.created_at,c.edited_at,c.published_at,
 (SELECT count(*) FROM content.comment_reactions r WHERE r.comment_id=c.id) AS reaction_count
FROM eligible c JOIN geo.places p ON p.id=c.place_id
LEFT JOIN core.profiles pr ON pr.id=c.author_id
WHERE c.parent_id IS NULL OR EXISTS(SELECT 1 FROM eligible root WHERE root.id=c.parent_id AND root.parent_id IS NULL);

CREATE VIEW api.my_comments WITH (security_barrier=true) AS
SELECT id,place_id,content_id,parent_id,body,input_method,status,revision,created_at,updated_at,edited_at,published_at
FROM content.comments WHERE author_id=auth.uid();

CREATE VIEW api.my_comment_reactions WITH (security_barrier=true) AS
SELECT r.comment_id,r.created_at FROM content.comment_reactions r
WHERE r.user_id=auth.uid() AND EXISTS(SELECT 1 FROM api.public_comments c WHERE c.id=r.comment_id);

-- Comerciante: sólo candidatos actuales de sus establecimientos verificados.
-- No contiene teléfono, correo, UUID de autores ni denuncias privadas.
CREATE VIEW api.my_place_comment_insights WITH (security_barrier=true) AS
SELECT i.id,c.place_id,c.id AS comment_id,i.kind,i.topic,i.fact_code,i.fact_value,i.source_quote,
 i.criterion_id,i.status,i.merchant_decision,i.merchant_reviewed_at,i.created_at
FROM knowledge.comment_insights i JOIN content.comments c ON c.id=i.comment_id
JOIN core.business_locations l ON l.place_id=c.place_id
WHERE core.is_member(l.organization_id,ARRAY['owner','admin','editor']::text[])
 AND i.comment_revision=c.revision AND i.status IN ('pending','accepted')
 AND EXISTS(SELECT 1 FROM api.public_comments v WHERE v.id=c.id);

-- Cola sólo backend/n8n. Moderación, denuncias y extracción se distinguen.
-- La extracción se dispara exclusivamente sobre comentarios públicos actuales.
CREATE VIEW api.comment_work_queue WITH (security_barrier=true) AS
SELECT c.id AS comment_id,c.place_id,c.content_id,c.parent_id,c.revision,c.body,c.status,
 c.analysis_status,c.analysis_attempts,c.created_at,
 (SELECT count(*) FROM content.comment_reports r WHERE r.comment_id=c.id AND r.comment_revision=c.revision AND r.status='pending') AS pending_reports,
 (c.status='pending') AS needs_moderation,
 (c.status='published' AND c.analysis_status='pending' AND c.analysis_attempts<3
   AND EXISTS(SELECT 1 FROM api.public_comments v WHERE v.id=c.id)) AS needs_extraction
FROM content.comments c
WHERE c.status IN ('pending','published') AND (
 c.status='pending' OR EXISTS(SELECT 1 FROM content.comment_reports r WHERE r.comment_id=c.id AND r.comment_revision=c.revision AND r.status='pending')
 OR (c.status='published' AND c.analysis_status='pending' AND c.analysis_attempts<3 AND EXISTS(SELECT 1 FROM api.public_comments v WHERE v.id=c.id)));

-- 6. Funciones internas. Todas las escrituras del frontend pasan por RPC.
CREATE FUNCTION content.comment_target_public(p_place uuid,p_content uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM geo.places p WHERE p.id=p_place AND p.status='published')
 AND (p_content IS NULL OR EXISTS(SELECT 1 FROM api.public_feed f WHERE f.content_id=p_content AND f.place_id=p_place));
$$;

-- El bloqueo del perfil serializa el límite diario por usuario.
CREATE FUNCTION content.comment_require_user() RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid();
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Registro requerido'; END IF;
 PERFORM 1 FROM core.profiles p WHERE p.id=u FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Completa tu registro en Diezd10'; END IF;
 RETURN u;
END $$;

CREATE FUNCTION api.create_comment(p_place uuid,p_body text,p_request_id uuid,
 p_content uuid DEFAULT NULL,p_parent uuid DEFAULT NULL,p_input_method text DEFAULT 'text',p_as_merchant uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); existing_id uuid; result_id uuid; root content.comments%ROWTYPE;
BEGIN
 IF p_request_id IS NULL THEN RAISE EXCEPTION 'Se requiere request_id UUID'; END IF;
 SELECT id INTO existing_id FROM content.comments WHERE author_id=u AND request_id=p_request_id;
 IF existing_id IS NOT NULL THEN RETURN existing_id; END IF;
 IF p_body IS NULL OR length(btrim(p_body)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Comentario de 1 a 2000 caracteres requerido'; END IF;
 IF p_input_method IS NULL OR p_input_method NOT IN ('text','voice') THEN RAISE EXCEPTION 'Método de entrada inválido'; END IF;
 IF NOT content.comment_target_public(p_place,p_content) THEN RAISE EXCEPTION 'Lugar o video no disponible'; END IF;
 IF p_parent IS NOT NULL THEN
   SELECT * INTO root FROM content.comments WHERE id=p_parent FOR SHARE;
   IF NOT FOUND OR root.parent_id IS NOT NULL OR root.status<>'published'
     OR root.place_id IS DISTINCT FROM p_place OR root.content_id IS DISTINCT FROM p_content THEN
     RAISE EXCEPTION 'Respuesta inválida: sólo un nivel, en el mismo lugar/video público';
   END IF;
 END IF;
 IF p_as_merchant IS NOT NULL AND (NOT core.is_member(p_as_merchant,ARRAY['owner','admin','editor']::text[])
   OR NOT EXISTS(SELECT 1 FROM core.business_locations l WHERE l.organization_id=p_as_merchant AND l.place_id=p_place)) THEN
   RAISE EXCEPTION 'No autorizado para responder como este negocio';
 END IF;
 IF (SELECT count(*) FROM content.comments WHERE author_id=u AND created_at>now()-interval '1 day')>=30 THEN
   RAISE EXCEPTION 'Límite diario de comentarios alcanzado';
 END IF;
 INSERT INTO content.comments(place_id,content_id,parent_id,author_id,merchant_organization_id,request_id,body,input_method)
 VALUES(p_place,p_content,p_parent,u,p_as_merchant,p_request_id,btrim(p_body),p_input_method) RETURNING id INTO result_id;
 RETURN result_id;
END $$;

CREATE FUNCTION api.edit_comment(p_comment uuid,p_revision integer,p_body text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); c content.comments%ROWTYPE;
BEGIN
 IF p_body IS NULL OR length(btrim(p_body)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Comentario inválido'; END IF;
 SELECT * INTO c FROM content.comments WHERE id=p_comment AND author_id=u FOR UPDATE;
 IF NOT FOUND OR c.status='deleted' THEN RAISE EXCEPTION 'Comentario no editable'; END IF;
 IF c.revision IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'La revisión cambió; recarga el comentario'; END IF;
 IF NOT content.comment_target_public(c.place_id,c.content_id) THEN RAISE EXCEPTION 'Lugar o video no disponible'; END IF;
 IF c.body=btrim(p_body) THEN RETURN c.revision; END IF;
 -- Límite adicional para evitar edición/reextracción abusiva.
 IF c.edited_at IS NOT NULL AND c.edited_at>now()-interval '30 seconds' THEN RAISE EXCEPTION 'Espera antes de editar nuevamente'; END IF;
 UPDATE content.comments SET body=btrim(p_body),revision=c.revision+1,status='pending',
   analysis_status='pending',analysis_attempts=0,moderated_at=NULL,moderation_note=NULL,
   updated_at=now(),edited_at=now(),published_at=NULL WHERE id=c.id;
 UPDATE knowledge.comment_insights SET status='superseded',fact_value=NULL,source_quote=NULL,editorial_note=NULL WHERE comment_id=c.id AND status<>'superseded';
 UPDATE content.comment_reports SET status='obsolete',resolved_at=now() WHERE comment_id=c.id AND status='pending';
 RETURN c.revision+1;
END $$;

CREATE FUNCTION api.delete_comment(p_comment uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); c content.comments%ROWTYPE;
BEGIN
 SELECT * INTO c FROM content.comments WHERE id=p_comment AND author_id=u FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Comentario no autorizado'; END IF;
 IF c.status='deleted' THEN RETURN; END IF;
 -- Retirar texto y hallazgos derivados; el hilo deja de verse si se retira su raíz.
 UPDATE content.comments SET status='deleted',body=NULL,deleted_at=now(),updated_at=now(),revision=c.revision+1,
  moderation_note=NULL,analysis_status='complete' WHERE id=c.id;
 UPDATE knowledge.comment_insights SET status='superseded',fact_value=NULL,source_quote=NULL,editorial_note=NULL WHERE comment_id=c.id;
 UPDATE content.comment_reports SET status='obsolete',resolved_at=now(),details=NULL WHERE comment_id=c.id;
END $$;

CREATE FUNCTION api.set_comment_reaction(p_comment uuid,p_liked boolean) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); n bigint;
BEGIN
 IF p_liked IS NULL THEN RAISE EXCEPTION 'Reacción inválida'; END IF;
 IF p_liked THEN
   IF NOT EXISTS(SELECT 1 FROM api.public_comments v WHERE v.id=p_comment) THEN RAISE EXCEPTION 'Comentario no disponible'; END IF;
   INSERT INTO content.comment_reactions(comment_id,user_id) VALUES(p_comment,u) ON CONFLICT DO NOTHING;
 ELSE
   DELETE FROM content.comment_reactions WHERE comment_id=p_comment AND user_id=u;
 END IF;
 SELECT count(*) INTO n FROM content.comment_reactions WHERE comment_id=p_comment
 AND EXISTS(SELECT 1 FROM api.public_comments v WHERE v.id=p_comment);
 RETURN n;
END $$;

CREATE FUNCTION api.report_comment(p_comment uuid,p_reason text,p_details text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); v integer; r uuid;
BEGIN
 IF p_reason IS NULL OR p_reason NOT IN ('spam','abuse','privacy','false_information','other') OR length(coalesce(p_details,''))>500 THEN RAISE EXCEPTION 'Denuncia inválida'; END IF;
 SELECT revision INTO v FROM content.comments WHERE id=p_comment FOR SHARE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM api.public_comments x WHERE x.id=p_comment) THEN RAISE EXCEPTION 'Comentario no disponible'; END IF;
 SELECT id INTO r FROM content.comment_reports WHERE comment_id=p_comment AND reporter_id=u AND comment_revision=v;
 IF r IS NOT NULL THEN RETURN r; END IF;
 IF (SELECT count(*) FROM content.comment_reports WHERE reporter_id=u AND created_at>now()-interval '1 day')>=10 THEN RAISE EXCEPTION 'Límite diario de denuncias'; END IF;
 INSERT INTO content.comment_reports(comment_id,reporter_id,comment_revision,reason,details)
 VALUES(p_comment,u,v,p_reason,nullif(btrim(p_details),'')) RETURNING id INTO r;
 RETURN r;
END $$;

-- 7. Backend de moderación. Un comerciante no puede ocultar críticas de otros.
-- service_role únicamente; n8n/backend deben autenticar al moderador y registrar
-- sus decisiones en su sistema operativo. No usar el modelo como verificador.
CREATE FUNCTION api.moderate_comment(p_comment uuid,p_revision integer,p_decision text,p_note text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c content.comments%ROWTYPE;
BEGIN
 IF p_decision IS NULL OR p_decision NOT IN ('published','hidden','rejected') OR length(coalesce(p_note,''))>500 THEN RAISE EXCEPTION 'Decisión inválida'; END IF;
 SELECT * INTO c FROM content.comments WHERE id=p_comment FOR UPDATE;
 IF NOT FOUND OR c.revision IS DISTINCT FROM p_revision OR c.status='deleted' THEN RAISE EXCEPTION 'Comentario o revisión no vigente'; END IF;
 IF c.status IN ('hidden','rejected') AND p_decision='published' THEN RAISE EXCEPTION 'El comentario retirado requiere una nueva edición y revisión'; END IF;
 IF p_decision='published' AND (NOT content.comment_target_public(c.place_id,c.content_id) OR
    (c.parent_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM api.public_comments v WHERE v.id=c.parent_id AND v.parent_id IS NULL))) THEN RAISE EXCEPTION 'Destino del comentario no disponible'; END IF;
 UPDATE content.comments SET status=p_decision,moderation_note=p_note,moderated_at=now(),updated_at=now(),
  published_at=CASE WHEN p_decision='published' THEN coalesce(published_at,now()) ELSE published_at END
 WHERE id=c.id;
 IF p_decision<>'published' THEN
   UPDATE knowledge.comment_insights SET status='superseded',fact_value=NULL,source_quote=NULL,editorial_note=NULL WHERE comment_id=c.id;
 END IF;
 UPDATE content.comment_reports SET status='resolved',resolved_at=now()
 WHERE comment_id=c.id AND comment_revision=c.revision AND status='pending';
END $$;

-- n8n entrega una lista JSON con máximo 20 candidatos. [] = sin hallazgos.
-- Se comprueba que source_quote realmente exista en la revisión del comentario.
-- No confiar en JSON de la IA para decidir visibilidad ni verificación.
CREATE FUNCTION api.complete_comment_analysis(p_comment uuid,p_revision integer,p_model text,p_insights jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c content.comments%ROWTYPE; item jsonb; pos integer:=0; q text;
BEGIN
 SELECT * INTO c FROM content.comments WHERE id=p_comment FOR UPDATE;
 IF NOT FOUND OR c.revision IS DISTINCT FROM p_revision OR NOT EXISTS(SELECT 1 FROM api.public_comments v WHERE v.id=p_comment) THEN RAISE EXCEPTION 'Comentario o revisión no disponible'; END IF;
 IF c.analysis_status='complete' THEN
   RETURN (SELECT count(*)::integer FROM knowledge.comment_insights WHERE comment_id=c.id AND comment_revision=c.revision AND status<>'superseded');
 END IF;
 IF c.analysis_status<>'pending' OR c.analysis_attempts>=3 THEN RAISE EXCEPTION 'Análisis no habilitado'; END IF;
 IF p_model IS NULL OR length(btrim(p_model)) NOT BETWEEN 1 AND 150 OR p_insights IS NULL OR jsonb_typeof(p_insights)<>'array' THEN RAISE EXCEPTION 'Resultado de análisis inválido'; END IF;
 IF jsonb_array_length(p_insights)>20 OR octet_length(p_insights::text)>60000 THEN RAISE EXCEPTION 'Demasiados hallazgos'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_insights) LOOP
   pos:=pos+1;
   q:=item->>'source_quote';
   IF jsonb_typeof(item)<>'object' OR q IS NULL OR length(btrim(q)) NOT BETWEEN 1 AND 500 OR strpos(c.body,q)=0
     OR NOT (item ? 'fact_value') OR item->'fact_value'='null'::jsonb THEN RAISE EXCEPTION 'Hallazgo sin valor o cita textual válida: %',pos; END IF;
   INSERT INTO knowledge.comment_insights(comment_id,comment_revision,ordinal,kind,topic,fact_code,fact_value,source_quote,criterion_id,model_reference)
   VALUES(c.id,c.revision,pos,item->>'kind',item->>'topic',item->>'fact_code',item->'fact_value',q,
      nullif(item->>'criterion_id','')::uuid,btrim(p_model));
 END LOOP;
 UPDATE content.comments SET analysis_status='complete',analysis_attempts=analysis_attempts+1,updated_at=now() WHERE id=c.id;
 RETURN pos;
END $$;

-- Fallos transitorios: el workflow puede reintentar hasta tres intentos fallidos.
CREATE FUNCTION api.fail_comment_analysis(p_comment uuid,p_revision integer,p_expected_attempts integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE content.comments SET analysis_attempts=analysis_attempts+1,
  analysis_status=CASE WHEN analysis_attempts+1>=3 THEN 'error' ELSE 'pending' END,updated_at=now()
 WHERE id=p_comment AND revision=p_revision AND status='published' AND analysis_status='pending'
 AND analysis_attempts=p_expected_attempts;
END $$;

-- El comerciante confirma, disputa o declara que desconoce el dato.
-- No modifica status editorial, observaciones ni distintivos D10.
CREATE FUNCTION api.review_comment_insight_merchant(p_insight uuid,p_decision text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); cid uuid; c content.comments%ROWTYPE;
BEGIN
 IF p_decision IS NULL OR p_decision NOT IN ('confirmed','disputed','unknown') THEN RAISE EXCEPTION 'Decisión inválida'; END IF;
 SELECT comment_id INTO cid FROM knowledge.comment_insights WHERE id=p_insight;
 IF NOT FOUND THEN RAISE EXCEPTION 'Hallazgo no disponible'; END IF;
 SELECT * INTO c FROM content.comments WHERE id=cid FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM core.business_locations l WHERE l.place_id=c.place_id AND core.is_member(l.organization_id,ARRAY['owner','admin','editor']::text[]))
   OR NOT EXISTS(SELECT 1 FROM api.public_comments v WHERE v.id=c.id) THEN RAISE EXCEPTION 'Hallazgo no autorizado'; END IF;
 UPDATE knowledge.comment_insights SET merchant_decision=p_decision,merchant_reviewed_by=u,merchant_reviewed_at=now()
 WHERE id=p_insight AND comment_revision=c.revision AND status IN ('pending','accepted');
 IF NOT FOUND THEN RAISE EXCEPTION 'Hallazgo no vigente'; END IF;
END $$;

-- D10 revisa de manera independiente. Aceptar NO escribe en el RAG.
CREATE FUNCTION api.review_comment_insight(p_insight uuid,p_decision text,p_note text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cid uuid; c content.comments%ROWTYPE;
BEGIN
 IF p_decision IS NULL OR p_decision NOT IN ('accepted','rejected') OR length(coalesce(p_note,''))>500 THEN RAISE EXCEPTION 'Decisión inválida'; END IF;
 SELECT comment_id INTO cid FROM knowledge.comment_insights WHERE id=p_insight;
 IF NOT FOUND THEN RAISE EXCEPTION 'Hallazgo no disponible'; END IF;
 SELECT * INTO c FROM content.comments WHERE id=cid FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM api.public_comments v WHERE v.id=c.id) THEN RAISE EXCEPTION 'Comentario no disponible'; END IF;
 UPDATE knowledge.comment_insights SET status=p_decision,editorial_note=p_note,editorial_reviewed_at=now()
 WHERE id=p_insight AND comment_revision=c.revision AND status IN ('pending','accepted','rejected');
 IF NOT FOUND THEN RAISE EXCEPTION 'Hallazgo no vigente'; END IF;
END $$;

-- 8. Permisos explícitos. RLS activado en las cuatro tablas; política por defecto
-- deniega acceso directo a anon/authenticated. Sólo RPC/vistas del esquema api.
-- service_role puede leer tablas para operación interna, pero muta mediante RPC.
REVOKE ALL ON content.comments,content.comment_reactions,content.comment_reports,knowledge.comment_insights
 FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON content.comments,content.comment_reactions,content.comment_reports,knowledge.comment_insights TO service_role;
REVOKE ALL ON api.public_comments,api.my_comments,api.my_comment_reactions,api.my_place_comment_insights,api.comment_work_queue
 FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON api.public_comments TO anon,authenticated,service_role;
GRANT SELECT ON api.my_comments,api.my_comment_reactions,api.my_place_comment_insights TO authenticated,service_role;
GRANT SELECT ON api.comment_work_queue TO service_role;

REVOKE ALL ON FUNCTION content.comment_target_public(uuid,uuid),content.comment_require_user(),
 api.create_comment(uuid,text,uuid,uuid,uuid,text,uuid),api.edit_comment(uuid,integer,text),api.delete_comment(uuid),
 api.set_comment_reaction(uuid,boolean),api.report_comment(uuid,text,text),api.review_comment_insight_merchant(uuid,text),
 api.moderate_comment(uuid,integer,text,text),api.complete_comment_analysis(uuid,integer,text,jsonb),
 api.fail_comment_analysis(uuid,integer,integer),api.review_comment_insight(uuid,text,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION api.create_comment(uuid,text,uuid,uuid,uuid,text,uuid),api.edit_comment(uuid,integer,text),
 api.delete_comment(uuid),api.set_comment_reaction(uuid,boolean),api.report_comment(uuid,text,text),
 api.review_comment_insight_merchant(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION api.moderate_comment(uuid,integer,text,text),api.complete_comment_analysis(uuid,integer,text,jsonb),
 api.fail_comment_analysis(uuid,integer,integer),api.review_comment_insight(uuid,text,text) TO service_role;

-- 9. Comprobaciones antes del COMMIT. Si falla alguna, la transacción se revierte.
DO $$
DECLARE t text; f text;
BEGIN
 FOREACH t IN ARRAY ARRAY['content.comments','content.comment_reactions','content.comment_reports','knowledge.comment_insights'] LOOP
   IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass(t) AND relrowsecurity) THEN RAISE EXCEPTION 'Falta RLS en %',t; END IF;
   IF has_table_privilege('anon',t,'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated',t,'SELECT,INSERT,UPDATE,DELETE') THEN
      RAISE EXCEPTION 'Permisos directos inseguros en %',t;
   END IF;
 END LOOP;
 FOREACH f IN ARRAY ARRAY['api.moderate_comment(uuid,integer,text,text)','api.complete_comment_analysis(uuid,integer,text,jsonb)',
 'api.fail_comment_analysis(uuid,integer,integer)','api.review_comment_insight(uuid,text,text)'] LOOP
   IF has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR NOT has_function_privilege('service_role',f,'EXECUTE') THEN
      RAISE EXCEPTION 'Permisos RPC inseguros: %',f;
   END IF;
 END LOOP;
 IF has_function_privilege('anon','api.create_comment(uuid,text,uuid,uuid,uuid,text,uuid)','EXECUTE')
 OR has_table_privilege('anon','api.my_comments','SELECT') OR has_table_privilege('authenticated','api.comment_work_queue','SELECT')
 OR NOT has_table_privilege('anon','api.public_comments','SELECT') OR NOT has_function_privilege('authenticated','api.create_comment(uuid,text,uuid,uuid,uuid,text,uuid)','EXECUTE') THEN
   RAISE EXCEPTION 'Permisos de Comunidad incorrectos';
 END IF;
END $$;

-- 04: Identidad entrante, planificación social y creación personal.
-- Parte de la transacción consolidada; NO ejecutar esta sección por separado.
SELECT pg_advisory_xact_lock(401004);
ALTER TABLE core.profiles ADD COLUMN username text,
 ADD COLUMN whatsapp_verified_at timestamptz,
 ADD COLUMN discover_by_phone boolean NOT NULL DEFAULT false,
 ADD COLUMN allow_whatsapp_contact boolean NOT NULL DEFAULT false,
 ADD CONSTRAINT d10_username_format CHECK(username ~ '^[a-z0-9_][a-z0-9_.]{2,29}$'),
 ADD CONSTRAINT d10_verified_phone CHECK(whatsapp_verified_at IS NULL OR whatsapp_e164 IS NOT NULL);
CREATE UNIQUE INDEX d10_username_unique ON core.profiles(lower(username)) WHERE username IS NOT NULL;
CREATE UNIQUE INDEX d10_verified_phone_unique ON core.profiles(whatsapp_e164) WHERE whatsapp_verified_at IS NOT NULL;
-- No asumir que los perfiles legados están verificados por el nuevo método.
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
CREATE INDEX whatsapp_challenges_expiry_idx ON private.whatsapp_auth_challenges(expires_at);
CREATE INDEX whatsapp_challenges_phone_idx ON private.whatsapp_auth_challenges(phone_e164,created_at DESC);
ALTER TABLE private.whatsapp_auth_challenges ENABLE ROW LEVEL SECURITY;
-- Backend emite token aleatorio y cookie independiente; guarda sólo SHA-256.
CREATE FUNCTION api.begin_whatsapp_challenge(p_phone text,p_name text,p_username text,p_token_hash text,p_browser_hash text) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE ph text:=core.normalize_phone(p_phone); v uuid;
BEGIN
 IF ph IS NULL OR p_token_hash IS NULL OR p_browser_hash IS NULL THEN RAISE EXCEPTION 'Solicitud inválida'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(ph,401004));
 IF (SELECT count(*) FROM private.whatsapp_auth_challenges WHERE phone_e164=ph AND created_at>now()-interval '1 hour')>=5 THEN RAISE EXCEPTION 'Intenta más tarde'; END IF;
 INSERT INTO private.whatsapp_auth_challenges(phone_e164,requested_name,requested_username,token_hash,browser_hash)
 VALUES(ph,btrim(p_name),lower(btrim(p_username)),p_token_hash,p_browser_hash) RETURNING id INTO v; RETURN v;
END $$;
-- Llamar SOLAMENTE desde webhook autenticado de Evolution, con remitente real, nunca el teléfono del texto.
CREATE FUNCTION api.confirm_whatsapp_challenge(p_token_hash text,p_sender text,p_event_id text) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE ph text:=core.normalize_phone(p_sender);
BEGIN
 IF ph IS NULL OR p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 250 THEN RETURN false; END IF;
 UPDATE private.whatsapp_auth_challenges SET confirmed_at=now(),inbound_event_id=p_event_id
 WHERE token_hash=p_token_hash AND phone_e164=ph AND expires_at>now() AND confirmed_at IS NULL AND consumed_at IS NULL;
 RETURN FOUND;
EXCEPTION WHEN unique_violation THEN RETURN false;
END $$;
-- Consulta de estado sólo para backend que posee cookie del navegador; nunca devuelve PII.
CREATE FUNCTION api.whatsapp_challenge_status(p_id uuid,p_browser_hash text) RETURNS text
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce((SELECT CASE WHEN consumed_at IS NOT NULL THEN 'consumed' WHEN expires_at<=now() THEN 'expired' WHEN confirmed_at IS NOT NULL THEN 'confirmed' ELSE 'pending' END FROM private.whatsapp_auth_challenges WHERE id=p_id AND browser_hash=p_browser_hash),'invalid');
$$;
-- Workspace técnico personal: NO es negocio, no DENUE, no reclamaciones/sucursales.
ALTER TABLE core.organizations ADD COLUMN tenant_kind text NOT NULL DEFAULT 'business' CHECK(tenant_kind IN ('business','personal')),
 ADD COLUMN personal_owner_id uuid REFERENCES auth.users(id),
 ADD CONSTRAINT d10_tenant_owner CHECK((tenant_kind='personal')=(personal_owner_id IS NOT NULL));
CREATE UNIQUE INDEX d10_personal_owner_unique ON core.organizations(personal_owner_id) WHERE personal_owner_id IS NOT NULL;
CREATE FUNCTION core.guard_personal_membership() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM core.organizations o WHERE o.id=NEW.organization_id AND o.tenant_kind='personal' AND (o.personal_owner_id<>NEW.user_id OR NEW.role<>'owner')) THEN RAISE EXCEPTION 'Espacio personal de un solo propietario'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER d10_personal_membership BEFORE INSERT OR UPDATE ON core.organization_members FOR EACH ROW EXECUTE FUNCTION core.guard_personal_membership();
CREATE FUNCTION core.guard_business_only() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM core.organizations o WHERE o.id=NEW.organization_id AND o.tenant_kind='business') THEN RAISE EXCEPTION 'Sólo organizaciones comerciales'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER d10_claim_business_only BEFORE INSERT OR UPDATE ON core.business_claims FOR EACH ROW EXECUTE FUNCTION core.guard_business_only();
CREATE TRIGGER d10_location_business_only BEFORE INSERT OR UPDATE ON core.business_locations FOR EACH ROW EXECUTE FUNCTION core.guard_business_only();
CREATE TRIGGER d10_profile_business_only BEFORE INSERT OR UPDATE ON core.business_profiles FOR EACH ROW EXECUTE FUNCTION core.guard_business_only();
-- Catálogo independiente; Premium no disponible y sin precio hasta validarlo.
INSERT INTO commerce.products(code,name,kind) VALUES('d10_personal','Diezd10 Personal','subscription');
INSERT INTO commerce.plans(product_id,code,name,launch_phase,available)
 SELECT id,'personal_free','Personal Free',1,true FROM commerce.products WHERE code='d10_personal'
 UNION ALL SELECT id,'personal_premium','Personal Premium',1,false FROM commerce.products WHERE code='d10_personal';
INSERT INTO commerce.plan_prices(plan_id,amount_minor,tax_behavior) SELECT id,0,'inclusive' FROM commerce.plans WHERE code='personal_free';
INSERT INTO commerce.resources(code,name,unit,accounting) VALUES('voiceover_seconds','Voz en off','second','period');
INSERT INTO commerce.plan_limits(plan_id,resource_code,quantity)
 SELECT p.id,v.code,v.q FROM commerce.plans p CROSS JOIN (VALUES ('original_videos',2),('original_seconds',120),('processed_pieces',2),('scripts',2),('max_original_seconds',60),('voiceover_seconds',0)) v(code,q) WHERE p.code='personal_free';
INSERT INTO commerce.entitlements(plan_id,feature_code,enabled)
 SELECT p.id,v.feature,v.enabled FROM commerce.plans p CROSS JOIN (VALUES ('video_processing',true),('d10_speech',true),('manual_download',true),('voiceover',false),('private_knowledge',false)) v(feature,enabled) WHERE p.code='personal_free';
-- Voz en off es futura para pago: no habilitar sin precio, cuota y prueba de costos.
INSERT INTO commerce.entitlements(plan_id,feature_code,enabled) SELECT id,'voiceover',false FROM commerce.plans WHERE code IN ('free','essential','business','growth','personal_premium');
CREATE FUNCTION commerce.guard_plan_tenant() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM core.organizations o JOIN commerce.plans p ON p.id=NEW.plan_id JOIN commerce.products pr ON pr.id=p.product_id WHERE o.id=NEW.organization_id AND ((o.tenant_kind='personal' AND pr.code='d10_personal') OR (o.tenant_kind='business' AND pr.code='d10_subscription'))) THEN RAISE EXCEPTION 'Plan incompatible con propietario'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER d10_subscription_tenant BEFORE INSERT OR UPDATE ON commerce.subscriptions FOR EACH ROW EXECUTE FUNCTION commerce.guard_plan_tenant();
CREATE FUNCTION core.ensure_personal_workspace(p_user uuid) RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $$
DECLARE o uuid;
BEGIN
 PERFORM 1 FROM core.profiles WHERE id=p_user AND whatsapp_verified_at IS NOT NULL AND username IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Perfil sin confirmar'; END IF;
 SELECT id INTO o FROM core.organizations WHERE personal_owner_id=p_user;
 IF o IS NULL THEN
 INSERT INTO core.organizations(name,created_by,tenant_kind,personal_owner_id) VALUES('Espacio personal',p_user,'personal',p_user) RETURNING id INTO o;
 INSERT INTO core.organization_members(organization_id,user_id,role) VALUES(o,p_user,'owner');
 INSERT INTO commerce.subscriptions(organization_id,plan_id,price_id,status,provider)
 SELECT o,p.id,pr.id,'active','free' FROM commerce.plans p JOIN commerce.plan_prices pr ON pr.plan_id=p.id WHERE p.code='personal_free' AND pr.effective_until IS NULL;
 END IF;
 RETURN o;
END $$;
-- NO crea ni emite sesiones Auth. Backend debe completar puente Auth soportado y probarlo.
-- Sólo aceptar UUID de una cuenta Auth cuyo teléfono haya sido confirmado realmente por el backend tras prueba entrante.
CREATE FUNCTION api.complete_whatsapp_identity(p_challenge uuid,p_browser_hash text,p_auth_user uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c private.whatsapp_auth_challenges%ROWTYPE; existing core.profiles%ROWTYPE; o uuid; ph text;
BEGIN
 SELECT * INTO c FROM private.whatsapp_auth_challenges WHERE id=p_challenge AND browser_hash=p_browser_hash FOR UPDATE;
 IF NOT FOUND OR c.expires_at<=now() OR c.confirmed_at IS NULL OR c.consumed_at IS NOT NULL THEN RAISE EXCEPTION 'Solicitud no válida'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(c.phone_e164,401005));
 SELECT core.normalize_phone(phone) INTO ph FROM auth.users WHERE id=p_auth_user AND phone_confirmed_at IS NOT NULL;
 IF ph IS DISTINCT FROM c.phone_e164 THEN RAISE EXCEPTION 'Auth no coincide con el remitente'; END IF;
 IF EXISTS(SELECT 1 FROM core.profiles WHERE whatsapp_e164=ph AND id<>p_auth_user AND whatsapp_verified_at IS NOT NULL) THEN RAISE EXCEPTION 'Identidad ya vinculada; recuperación asistida'; END IF;
 SELECT * INTO existing FROM core.profiles WHERE id=p_auth_user FOR UPDATE;
 IF FOUND AND existing.whatsapp_verified_at IS NOT NULL AND existing.whatsapp_e164 IS DISTINCT FROM ph THEN RAISE EXCEPTION 'Cambio de número requiere revisión'; END IF;
 IF existing.username IS NULL THEN
 INSERT INTO core.profiles(id,full_name,whatsapp_e164,username,whatsapp_verified_at) VALUES(p_auth_user,c.requested_name,ph,c.requested_username,now())
 ON CONFLICT(id) DO UPDATE SET whatsapp_e164=excluded.whatsapp_e164,username=excluded.username,whatsapp_verified_at=excluded.whatsapp_verified_at,updated_at=now();
 ELSE
 UPDATE core.profiles SET whatsapp_e164=ph,whatsapp_verified_at=coalesce(whatsapp_verified_at,now()),updated_at=now() WHERE id=p_auth_user;
 END IF;
 INSERT INTO private.user_app_settings(user_id) VALUES(p_auth_user) ON CONFLICT DO NOTHING;
 o:=core.ensure_personal_workspace(p_auth_user);
 UPDATE private.whatsapp_auth_challenges SET consumed_at=now(),auth_user_id=p_auth_user WHERE id=c.id;
 RETURN o;
END $$;
-- Cerrar alta antigua en navegador; conservar firma para compatibilidad backend histórico.
REVOKE EXECUTE ON FUNCTION api.register_consumer(text) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION api.resolve_verified_phone(p_phone text) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT p.id FROM core.profiles p WHERE p.whatsapp_verified_at IS NOT NULL AND p.whatsapp_e164=core.normalize_phone(p_phone);
$$;
CREATE OR REPLACE FUNCTION content.comment_require_user() RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); BEGIN
 PERFORM 1 FROM core.profiles WHERE id=u AND whatsapp_verified_at IS NOT NULL AND username IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Confirma tu WhatsApp'; END IF; RETURN u;
END $$;
CREATE VIEW api.my_social_profile WITH (security_barrier=true) AS SELECT p.id,p.full_name,p.username,p.whatsapp_verified_at,p.discover_by_phone,p.allow_whatsapp_contact,o.id AS personal_workspace_id FROM core.profiles p LEFT JOIN core.organizations o ON o.personal_owner_id=p.id WHERE p.id=auth.uid();
CREATE VIEW api.public_user_profiles WITH (security_barrier=true) AS SELECT username,full_name FROM core.profiles WHERE whatsapp_verified_at IS NOT NULL AND username IS NOT NULL;
CREATE FUNCTION api.set_social_privacy(p_discover boolean,p_contact boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); BEGIN UPDATE core.profiles SET discover_by_phone=p_discover,allow_whatsapp_contact=p_contact,updated_at=now() WHERE id=u; END $$;
-- Backend sólo: validar actor confirmado, rate limit y preferencia; devolver handle, no teléfono.
CREATE FUNCTION api.find_user_by_phone(p_actor uuid,p_phone text) RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT username FROM core.profiles WHERE whatsapp_e164=core.normalize_phone(p_phone) AND whatsapp_verified_at IS NOT NULL AND discover_by_phone AND EXISTS(SELECT 1 FROM core.profiles p WHERE p.id=p_actor AND p.whatsapp_verified_at IS NOT NULL);
$$;
-- El enlace directo sólo con opt-in; backend no expone el número en listados ni búsquedas masivas.
CREATE FUNCTION api.whatsapp_contact_for_user(p_actor uuid,p_username text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT whatsapp_e164 FROM core.profiles WHERE username=lower(p_username) AND allow_whatsapp_contact AND whatsapp_verified_at IS NOT NULL AND EXISTS(SELECT 1 FROM core.profiles p WHERE p.id=p_actor AND p.whatsapp_verified_at IS NOT NULL);
$$;

-- Experiencias independientes: una ubicación no implica propiedad comercial del lugar.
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
CREATE INDEX d10_experience_discovery ON content.experiences(status,visibility,ends_at);
CREATE INDEX d10_experience_org ON content.experiences(organization_id,created_at DESC);
CREATE INDEX d10_experience_geo ON content.experiences USING gist(location_point);
ALTER TABLE content.experiences ENABLE ROW LEVEL SECURITY;
CREATE TABLE content.experience_members (
 experience_id uuid NOT NULL REFERENCES content.experiences(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL DEFAULT 'participant' CHECK(role IN ('collaborator','participant')), rsvp text NOT NULL DEFAULT 'interested' CHECK(rsvp IN ('interested','going','declined')),
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(experience_id,user_id)
);
CREATE INDEX d10_experience_member_user ON content.experience_members(user_id,experience_id);
ALTER TABLE content.experience_members ENABLE ROW LEVEL SECURITY;
-- Los contenidos históricos conservan visibilidad; los nuevos nacen privados.
ALTER TABLE content.content_items ALTER COLUMN place_id DROP NOT NULL,
 ADD COLUMN visibility text NOT NULL DEFAULT 'public' CHECK(visibility IN ('public','private')),
 ADD COLUMN related_place_id uuid REFERENCES geo.places(id), ADD COLUMN experience_id uuid,
 ADD CONSTRAINT d10_content_experience_fk FOREIGN KEY(experience_id,organization_id) REFERENCES content.experiences(id,organization_id),
 ADD CONSTRAINT d10_content_scope CHECK((organization_id IS NOT NULL OR place_id IS NOT NULL) AND (experience_id IS NULL OR organization_id IS NOT NULL));
ALTER TABLE content.content_items ALTER COLUMN visibility SET DEFAULT 'private';
CREATE FUNCTION content.guard_content_owner() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.place_id IS NULL AND NEW.experience_id IS NULL AND NOT EXISTS(SELECT 1 FROM core.organizations o WHERE o.id=NEW.organization_id AND o.tenant_kind='personal') THEN RAISE EXCEPTION 'Contenido sin lugar requiere titular personal o experiencia'; END IF;
 IF NEW.organization_id IS NOT NULL AND EXISTS(SELECT 1 FROM core.organizations o WHERE o.id=NEW.organization_id AND o.tenant_kind='personal' AND NEW.place_id IS NOT NULL) THEN RAISE EXCEPTION 'Usa related_place_id, no propiedad comercial del lugar'; END IF;
 IF NEW.experience_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM content.experiences e WHERE e.id=NEW.experience_id AND e.organization_id=NEW.organization_id AND (NEW.visibility='private' OR e.visibility='public')) THEN RAISE EXCEPTION 'Alcance de contenido incompatible con experiencia'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER d10_content_owner BEFORE INSERT OR UPDATE ON content.content_items FOR EACH ROW EXECUTE FUNCTION content.guard_content_owner();
CREATE INDEX d10_content_experience_idx ON content.content_items(experience_id);
CREATE FUNCTION content.is_public_item(p_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM content.content_items c LEFT JOIN content.experiences e ON e.id=c.experience_id
 WHERE c.id=p_id AND c.status='published' AND c.visibility='public' AND c.rights_status='authorized'
 AND (c.organization_id IS NULL OR EXISTS(SELECT 1 FROM core.organizations o WHERE o.id=c.organization_id AND o.status='active'))
 AND (c.place_id IS NULL OR EXISTS(SELECT 1 FROM geo.places p WHERE p.id=c.place_id AND p.status='published'))
 AND (c.related_place_id IS NULL OR EXISTS(SELECT 1 FROM geo.places p WHERE p.id=c.related_place_id AND p.status='published'))
 AND (c.experience_id IS NULL OR (e.visibility='public' AND e.status='published' AND (e.ends_at IS NULL OR e.ends_at>now()))));
$$;
CREATE OR REPLACE VIEW api.public_feed WITH (security_barrier=true) AS
 SELECT c.id AS content_id,coalesce(c.place_id,c.related_place_id) AS place_id,c.title,c.description,c.language,c.published_at,a.id AS asset_id,a.hosting_provider,a.playback_type,
 a.external_video_id,a.public_url,a.duration_seconds,a.width_px,a.height_px,a.last_availability_check
 FROM content.content_items c JOIN content.media_assets a ON a.content_id=c.id
 WHERE content.is_public_item(c.id) AND c.kind='video'
 AND a.visibility='public' AND a.processing_status='ready' AND a.playback_status='available' AND a.deleted_at IS NULL
 AND (a.retention_until IS NULL OR a.retention_until>now())
 AND ((a.playback_type='html5' AND a.hosting_provider='r2' AND a.public_url IS NOT NULL) OR (a.playback_type='youtube' AND a.hosting_provider='youtube'))
 AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='playback' ORDER BY cp.recorded_at DESC,cp.id DESC LIMIT 1),false);
CREATE VIEW api.public_experiences WITH (security_barrier=true) AS SELECT e.id,e.title,e.description,e.kind,e.category,e.place_id,e.location_label,e.starts_at,e.ends_at,e.timezone,e.capacity,e.published_at FROM content.experiences e JOIN core.organizations o ON o.id=e.organization_id WHERE e.visibility='public' AND e.status='published' AND o.status='active' AND (e.ends_at IS NULL OR e.ends_at>now()) AND (e.place_id IS NULL OR EXISTS(SELECT 1 FROM geo.places p WHERE p.id=e.place_id AND p.status='published'));
CREATE FUNCTION content.guard_asset_visibility() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.visibility='public' AND NOT EXISTS(SELECT 1 FROM content.content_items c LEFT JOIN content.experiences e ON e.id=c.experience_id WHERE c.id=NEW.content_id AND c.visibility='public' AND (c.experience_id IS NULL OR e.visibility='public')) THEN RAISE EXCEPTION 'Activo privado no puede tener URL pública'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER d10_asset_visibility BEFORE INSERT OR UPDATE ON content.media_assets FOR EACH ROW EXECUTE FUNCTION content.guard_asset_visibility();
-- No convertir contenido público a privado si ya tiene activos públicos sin retirarlos previamente.
CREATE FUNCTION content.guard_privacy_change() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.visibility='private' AND OLD.visibility='public' AND EXISTS(SELECT 1 FROM content.media_assets a WHERE a.content_id=NEW.id AND a.visibility='public' AND a.deleted_at IS NULL) THEN RAISE EXCEPTION 'Retira activos públicos y revoca URLs antes de privatizar'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER d10_content_privacy BEFORE UPDATE ON content.content_items FOR EACH ROW EXECUTE FUNCTION content.guard_privacy_change();
CREATE FUNCTION content.guard_experience_privacy() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.visibility='private' AND OLD.visibility='public' AND EXISTS(SELECT 1 FROM content.content_items c WHERE c.experience_id=NEW.id AND c.visibility='public') THEN RAISE EXCEPTION 'Privatiza primero los contenidos asociados'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER d10_experience_privacy BEFORE UPDATE ON content.experiences FOR EACH ROW EXECUTE FUNCTION content.guard_experience_privacy();
-- Comentarios de videos personales públicos sin lugar: mantener mismo módulo Comunidad.
ALTER TABLE content.comments ALTER COLUMN place_id DROP NOT NULL, ADD CONSTRAINT d10_comment_target CHECK(place_id IS NOT NULL OR content_id IS NOT NULL);
CREATE OR REPLACE FUNCTION content.comment_target_public(p_place uuid,p_content uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN p_content IS NULL THEN EXISTS(SELECT 1 FROM geo.places p WHERE p.id=p_place AND p.status='published') ELSE EXISTS(SELECT 1 FROM api.public_feed f WHERE f.content_id=p_content AND f.place_id IS NOT DISTINCT FROM p_place) END;
$$;
CREATE OR REPLACE VIEW api.public_comments WITH (security_barrier=true) AS
WITH eligible AS (SELECT c.* FROM content.comments c WHERE c.status='published' AND content.comment_target_public(c.place_id,c.content_id))
SELECT c.id,c.place_id,c.content_id,c.parent_id,c.body,c.input_method,
 CASE WHEN c.merchant_organization_id IS NOT NULL AND EXISTS(SELECT 1 FROM core.business_locations l JOIN core.organizations o ON o.id=l.organization_id WHERE l.organization_id=c.merchant_organization_id AND l.place_id=c.place_id AND o.status='active') THEN p.name
 WHEN pr.username IS NOT NULL THEN '@'||pr.username ELSE 'Usuario D10' END AS author_label,
 (c.merchant_organization_id IS NOT NULL AND EXISTS(SELECT 1 FROM core.business_locations l JOIN core.organizations o ON o.id=l.organization_id WHERE l.organization_id=c.merchant_organization_id AND l.place_id=c.place_id AND o.status='active')) AS is_merchant,
 c.created_at,c.edited_at,c.published_at,(SELECT count(*) FROM content.comment_reactions r WHERE r.comment_id=c.id) AS reaction_count
FROM eligible c LEFT JOIN geo.places p ON p.id=c.place_id LEFT JOIN core.profiles pr ON pr.id=c.author_id
WHERE c.parent_id IS NULL OR EXISTS(SELECT 1 FROM eligible root WHERE root.id=c.parent_id AND root.parent_id IS NULL);
-- WF21: no extracción automática de comentarios sin lugar vinculado.
CREATE OR REPLACE VIEW api.comment_work_queue WITH (security_barrier=true) AS
SELECT c.id AS comment_id,c.place_id,c.content_id,c.parent_id,c.revision,c.body,c.status,c.analysis_status,c.analysis_attempts,c.created_at,
 (SELECT count(*) FROM content.comment_reports r WHERE r.comment_id=c.id AND r.comment_revision=c.revision AND r.status='pending') AS pending_reports,
 (c.status='pending') AS needs_moderation,
 (c.place_id IS NOT NULL AND c.status='published' AND c.analysis_status='pending' AND c.analysis_attempts<3 AND EXISTS(SELECT 1 FROM api.public_comments v WHERE v.id=c.id)) AS needs_extraction
FROM content.comments c WHERE c.status IN ('pending','published') AND (c.status='pending' OR EXISTS(SELECT 1 FROM content.comment_reports r WHERE r.comment_id=c.id AND r.comment_revision=c.revision AND r.status='pending') OR (c.place_id IS NOT NULL AND c.status='published' AND c.analysis_status='pending' AND c.analysis_attempts<3 AND EXISTS(SELECT 1 FROM api.public_comments v WHERE v.id=c.id)));
-- Nunca promover fuentes privadas o colaborativas al RAG público. La búsqueda se filtra dinámicamente.
-- Fuente editorial D10 de un video personal sobre lugar ajeno, sin fingir pertenencia comercial.
ALTER TABLE knowledge.sources ADD COLUMN personal_origin_content_id uuid REFERENCES content.content_items(id),
 ADD CONSTRAINT d10_personal_source_scope CHECK(personal_origin_content_id IS NULL OR (organization_id IS NULL AND content_id IS NULL AND visibility='public' AND source_type='video'));
CREATE INDEX d10_personal_source_idx ON knowledge.sources(personal_origin_content_id);
CREATE OR REPLACE FUNCTION knowledge.check_source_content() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.content_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM content.content_items c WHERE c.id=NEW.content_id AND c.organization_id IS NOT DISTINCT FROM NEW.organization_id AND coalesce(c.place_id,c.related_place_id) IS NOT DISTINCT FROM NEW.place_id) THEN RAISE EXCEPTION 'Fuente y contenido incompatibles'; END IF;
 IF NEW.content_id IS NOT NULL AND NEW.visibility='public' AND NOT content.is_public_item(NEW.content_id) THEN RAISE EXCEPTION 'Contenido no público'; END IF;
 IF NEW.personal_origin_content_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM content.content_items c JOIN core.organizations o ON o.id=c.organization_id WHERE c.id=NEW.personal_origin_content_id AND o.tenant_kind='personal' AND c.related_place_id=NEW.place_id AND content.is_public_item(c.id) AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='knowledge' ORDER BY cp.recorded_at DESC,cp.id DESC LIMIT 1),false)) THEN RAISE EXCEPTION 'Origen personal no autorizado para conocimiento público'; END IF;
 RETURN NEW;
END $$;

-- Colecciones personales y círculos independientes. Las tarjetas son referencias, no copias del lugar.
CREATE TABLE content.collections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 120), description text CHECK(length(description)<=1000),
 visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','public')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX d10_collection_owner ON content.collections(owner_id,created_at DESC);
ALTER TABLE content.collections ENABLE ROW LEVEL SECURITY;
CREATE TABLE content.collection_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),collection_id uuid NOT NULL REFERENCES content.collections(id) ON DELETE CASCADE,
 place_id uuid REFERENCES geo.places(id),content_id uuid REFERENCES content.content_items(id),experience_id uuid REFERENCES content.experiences(id),
 personal_note text CHECK(length(personal_note)<=2000),sort_order integer NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(place_id,content_id,experience_id)=1),UNIQUE NULLS NOT DISTINCT(collection_id,place_id,content_id,experience_id)
);
CREATE INDEX d10_collection_item_order ON content.collection_items(collection_id,sort_order,created_at);
ALTER TABLE content.collection_items ENABLE ROW LEVEL SECURITY;
CREATE TABLE core.circles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner_id uuid NOT NULL REFERENCES auth.users(id), title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 120),
 description text CHECK(length(description)<=2000),visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('public','private')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')), whatsapp_group_url text CHECK(whatsapp_group_url ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]+$'),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX d10_circle_owner ON core.circles(owner_id,created_at DESC);
ALTER TABLE core.circles ENABLE ROW LEVEL SECURITY;
CREATE TABLE core.circle_members (
 circle_id uuid NOT NULL REFERENCES core.circles(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL DEFAULT 'member' CHECK(role IN ('admin','member')),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(circle_id,user_id)
);
CREATE INDEX d10_circle_member_user ON core.circle_members(user_id,circle_id);
ALTER TABLE core.circle_members ENABLE ROW LEVEL SECURITY;
CREATE TABLE content.circle_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),circle_id uuid NOT NULL REFERENCES core.circles(id) ON DELETE CASCADE,
 added_by uuid NOT NULL REFERENCES auth.users(id),place_id uuid REFERENCES geo.places(id),content_id uuid REFERENCES content.content_items(id),experience_id uuid REFERENCES content.experiences(id),
 sort_order integer NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(place_id,content_id,experience_id)=1), UNIQUE NULLS NOT DISTINCT(circle_id,place_id,content_id,experience_id)
);
CREATE INDEX d10_circle_item_order ON content.circle_items(circle_id,sort_order,created_at);
ALTER TABLE content.circle_items ENABLE ROW LEVEL SECURITY;
CREATE TABLE core.social_invitations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),circle_id uuid REFERENCES core.circles(id) ON DELETE CASCADE,experience_id uuid REFERENCES content.experiences(id) ON DELETE CASCADE,
 created_by uuid NOT NULL REFERENCES auth.users(id),recipient_id uuid REFERENCES auth.users(id),token_hash text NOT NULL UNIQUE CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 role text NOT NULL CHECK(role IN ('member','participant','collaborator')),expires_at timestamptz NOT NULL,max_uses integer NOT NULL DEFAULT 1 CHECK(max_uses BETWEEN 1 AND 100),
 used_count integer NOT NULL DEFAULT 0 CHECK(used_count>=0 AND used_count<=max_uses),revoked_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(circle_id,experience_id)=1),CHECK((circle_id IS NOT NULL AND role='member') OR (experience_id IS NOT NULL AND role IN ('participant','collaborator'))),
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '30 days'),CHECK(recipient_id IS NULL OR max_uses=1)
);
ALTER TABLE core.social_invitations ENABLE ROW LEVEL SECURITY;
CREATE INDEX d10_invites_circle ON core.social_invitations(circle_id,expires_at);
CREATE INDEX d10_invites_experience ON core.social_invitations(experience_id,expires_at);
-- Comentarios contextuales aislados de content.comments y WF21. No copiar al RAG público.
CREATE TABLE content.context_comments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),circle_item_id uuid REFERENCES content.circle_items(id) ON DELETE CASCADE,experience_id uuid REFERENCES content.experiences(id) ON DELETE CASCADE,
 author_id uuid NOT NULL REFERENCES auth.users(id),request_id uuid NOT NULL,body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 2000),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','hidden','deleted')), created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(circle_item_id,experience_id)=1),UNIQUE(author_id,request_id)
);
ALTER TABLE content.context_comments ENABLE ROW LEVEL SECURITY;
CREATE INDEX d10_context_circle_comments ON content.context_comments(circle_item_id,created_at);
CREATE INDEX d10_context_experience_comments ON content.context_comments(experience_id,created_at);
CREATE TABLE content.context_comment_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),comment_id uuid NOT NULL REFERENCES content.context_comments(id) ON DELETE CASCADE,
 reporter_id uuid NOT NULL REFERENCES auth.users(id),reason text NOT NULL CHECK(reason IN ('spam','abuse','privacy','false_information','other')),
 details text CHECK(length(details)<=500),status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','resolved')),
 created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(comment_id,reporter_id)
);
ALTER TABLE content.context_comment_reports ENABLE ROW LEVEL SECURITY;
-- Predicados internos: p_actor es siempre identidad validada por backend o auth.uid(), nunca parámetro público arbitrario.
CREATE FUNCTION core.circle_access(p_circle uuid,p_actor uuid,p_write boolean DEFAULT false) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM core.circles c WHERE c.id=p_circle AND c.status='active' AND (c.owner_id=p_actor OR EXISTS(SELECT 1 FROM core.circle_members m WHERE m.circle_id=c.id AND m.user_id=p_actor) OR (NOT p_write AND c.visibility='public' AND (p_actor IS NULL OR EXISTS(SELECT 1 FROM core.profiles p WHERE p.id=p_actor AND p.whatsapp_verified_at IS NOT NULL)))));
$$;
CREATE FUNCTION content.experience_access(p_experience uuid,p_actor uuid,p_write boolean DEFAULT false) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM content.experiences e JOIN core.organizations o ON o.id=e.organization_id WHERE e.id=p_experience AND o.status='active' AND (EXISTS(SELECT 1 FROM core.organization_members m WHERE m.organization_id=o.id AND m.user_id=p_actor AND m.status='active' AND (NOT p_write OR m.role IN ('owner','admin','editor'))) OR EXISTS(SELECT 1 FROM content.experience_members m WHERE m.experience_id=e.id AND m.user_id=p_actor AND (NOT p_write OR m.role='collaborator')) OR (NOT p_write AND EXISTS(SELECT 1 FROM api.public_experiences x WHERE x.id=e.id))));
$$;
CREATE FUNCTION content.card_public(p_place uuid,p_content uuid,p_experience uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN p_place IS NOT NULL THEN EXISTS(SELECT 1 FROM geo.places WHERE id=p_place AND status='published') WHEN p_content IS NOT NULL THEN EXISTS(SELECT 1 FROM api.public_feed WHERE content_id=p_content) WHEN p_experience IS NOT NULL THEN EXISTS(SELECT 1 FROM api.public_experiences WHERE id=p_experience) ELSE false END;
$$;
-- Sólo tarjetas públicas en listas y círculos del MVP. Evita filtración de experiencias privadas por referencias.
-- Una experiencia privada se comparte por su propia invitación; no copia permisos del círculo.
CREATE FUNCTION content.guard_shared_card() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NOT content.card_public(NEW.place_id,NEW.content_id,NEW.experience_id) THEN RAISE EXCEPTION 'Sólo se guardan tarjetas públicas disponibles'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER d10_collection_card BEFORE INSERT OR UPDATE OF place_id,content_id,experience_id ON content.collection_items FOR EACH ROW EXECUTE FUNCTION content.guard_shared_card();
CREATE TRIGGER d10_circle_card BEFORE INSERT OR UPDATE OF place_id,content_id,experience_id ON content.circle_items FOR EACH ROW EXECUTE FUNCTION content.guard_shared_card();
-- Vistas privadas filtran explícitamente aunque service_role pueda leer tablas; no publicar notas personales.
CREATE VIEW api.my_collections WITH (security_barrier=true) AS SELECT id,title,description,visibility,created_at,updated_at FROM content.collections WHERE owner_id=auth.uid();
CREATE VIEW api.my_collection_items WITH (security_barrier=true) AS SELECT i.id,i.collection_id,i.place_id,i.content_id,i.experience_id,i.personal_note,i.sort_order,i.created_at,content.card_public(i.place_id,i.content_id,i.experience_id) AS available FROM content.collection_items i JOIN content.collections c ON c.id=i.collection_id WHERE c.owner_id=auth.uid();
CREATE VIEW api.shared_collection_items WITH (security_barrier=true) AS SELECT c.id AS collection_id,c.title,c.description,i.id AS item_id,i.place_id,i.content_id,i.experience_id,i.sort_order FROM content.collections c JOIN content.collection_items i ON i.collection_id=c.id WHERE c.visibility='public' AND (auth.uid() IS NULL OR EXISTS(SELECT 1 FROM core.profiles p WHERE p.id=auth.uid() AND p.whatsapp_verified_at IS NOT NULL)) AND content.card_public(i.place_id,i.content_id,i.experience_id);
CREATE VIEW api.visible_circles WITH (security_barrier=true) AS SELECT c.id,c.title,c.description,c.visibility,c.created_at,CASE WHEN core.circle_access(c.id,auth.uid(),true) THEN c.whatsapp_group_url END AS whatsapp_group_url,core.circle_access(c.id,auth.uid(),true) AS is_member FROM core.circles c WHERE core.circle_access(c.id,auth.uid(),false);
CREATE VIEW api.visible_circle_items WITH (security_barrier=true) AS SELECT i.id,i.circle_id,i.place_id,i.content_id,i.experience_id,p.username AS added_by,i.sort_order,i.created_at FROM content.circle_items i LEFT JOIN core.profiles p ON p.id=i.added_by WHERE core.circle_access(i.circle_id,auth.uid(),false) AND content.card_public(i.place_id,i.content_id,i.experience_id);
CREATE VIEW api.visible_context_comments WITH (security_barrier=true) AS SELECT c.id,c.circle_item_id,c.experience_id,p.username AS author_username,c.body,c.created_at FROM content.context_comments c LEFT JOIN core.profiles p ON p.id=c.author_id WHERE c.status='published' AND (EXISTS(SELECT 1 FROM api.visible_circle_items i WHERE i.id=c.circle_item_id) OR content.experience_access(c.experience_id,auth.uid(),false));
CREATE VIEW api.my_experiences WITH (security_barrier=true) AS SELECT e.id,e.organization_id,e.title,e.description,e.kind,e.category,e.visibility,e.status,e.place_id,e.location_label,e.starts_at,e.ends_at,e.timezone,e.capacity,e.created_at,e.published_at FROM content.experiences e WHERE core.is_member(e.organization_id) OR EXISTS(SELECT 1 FROM content.experience_members m WHERE m.experience_id=e.id AND m.user_id=auth.uid());
CREATE VIEW api.my_personal_workspace WITH (security_barrier=true) AS SELECT o.id AS workspace_id,p.code AS plan_code,s.status,s.period_start,s.period_end FROM core.organizations o JOIN commerce.subscriptions s ON s.organization_id=o.id JOIN commerce.plans p ON p.id=s.plan_id WHERE o.personal_owner_id=auth.uid() AND o.status='active';
CREATE OR REPLACE VIEW api.my_organizations WITH (security_barrier=true) AS SELECT o.id,o.name,m.role,o.status FROM core.organizations o JOIN core.organization_members m ON m.organization_id=o.id WHERE m.user_id=auth.uid() AND m.status='active' AND o.status='active' AND o.tenant_kind='business';
CREATE OR REPLACE VIEW api.public_plans WITH (security_barrier=true) AS SELECT p.code,p.name,p.launch_phase,p.available,pr.amount_minor,pr.currency,pr.tax_behavior,(SELECT jsonb_object_agg(l.resource_code,l.quantity) FROM commerce.plan_limits l WHERE l.plan_id=p.id) AS limits FROM commerce.plans p JOIN commerce.plan_prices pr ON pr.plan_id=p.id JOIN commerce.products prod ON prod.id=p.product_id WHERE prod.code='d10_subscription' AND pr.effective_until IS NULL AND pr.effective_from<=now();
CREATE VIEW api.personal_plans WITH (security_barrier=true) AS SELECT p.code,p.name,p.available,pr.amount_minor,pr.currency,(SELECT jsonb_object_agg(l.resource_code,l.quantity) FROM commerce.plan_limits l WHERE l.plan_id=p.id) AS limits FROM commerce.plans p JOIN commerce.products prod ON prod.id=p.product_id LEFT JOIN commerce.plan_prices pr ON pr.plan_id=p.id AND pr.effective_until IS NULL AND pr.effective_from<=now() WHERE prod.code='d10_personal';
-- Basic social operations: authenticated RPCs, no direct table access.
CREATE FUNCTION api.create_collection(p_title text,p_visibility text DEFAULT 'private') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); v uuid; BEGIN
 IF (SELECT count(*) FROM content.collections WHERE owner_id=u)>=100 THEN RAISE EXCEPTION 'Límite de colecciones'; END IF;
 INSERT INTO content.collections(owner_id,title,visibility) VALUES(u,btrim(p_title),p_visibility) RETURNING id INTO v; RETURN v;
END $$;
CREATE FUNCTION api.save_collection_card(p_collection uuid,p_place uuid,p_content uuid,p_experience uuid,p_note text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); v uuid; BEGIN
 PERFORM 1 FROM content.collections WHERE id=p_collection AND owner_id=u FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Colección no autorizada'; END IF;
 IF (SELECT count(*) FROM content.collection_items WHERE collection_id=p_collection)>=500 AND NOT EXISTS(SELECT 1 FROM content.collection_items WHERE collection_id=p_collection AND place_id IS NOT DISTINCT FROM p_place AND content_id IS NOT DISTINCT FROM p_content AND experience_id IS NOT DISTINCT FROM p_experience) THEN RAISE EXCEPTION 'Límite de tarjetas'; END IF;
 INSERT INTO content.collection_items(collection_id,place_id,content_id,experience_id,personal_note) VALUES(p_collection,p_place,p_content,p_experience,p_note)
 ON CONFLICT(collection_id,place_id,content_id,experience_id) DO UPDATE SET personal_note=excluded.personal_note RETURNING id INTO v; RETURN v;
END $$;
CREATE FUNCTION api.update_collection(p_collection uuid,p_title text,p_visibility text,p_description text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); BEGIN UPDATE content.collections SET title=btrim(p_title),visibility=p_visibility,description=p_description,updated_at=now() WHERE id=p_collection AND owner_id=u; IF NOT FOUND THEN RAISE EXCEPTION 'Colección no autorizada'; END IF; END $$;
CREATE FUNCTION api.remove_collection_card(p_item uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); BEGIN DELETE FROM content.collection_items i USING content.collections c WHERE i.id=p_item AND i.collection_id=c.id AND c.owner_id=u; END $$;
CREATE FUNCTION api.reorder_collection_card(p_item uuid,p_position integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); BEGIN UPDATE content.collection_items i SET sort_order=p_position FROM content.collections c WHERE i.id=p_item AND i.collection_id=c.id AND c.owner_id=u; END $$;
CREATE FUNCTION api.delete_collection(p_collection uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); BEGIN DELETE FROM content.collections WHERE id=p_collection AND owner_id=u; END $$;
CREATE FUNCTION api.create_circle(p_title text,p_visibility text DEFAULT 'private',p_description text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); v uuid; BEGIN
 IF (SELECT count(*) FROM core.circles WHERE owner_id=u AND status='active')>=30 THEN RAISE EXCEPTION 'Límite de círculos'; END IF;
 INSERT INTO core.circles(owner_id,title,visibility,description) VALUES(u,btrim(p_title),p_visibility,p_description) RETURNING id INTO v;
 INSERT INTO core.circle_members(circle_id,user_id,role) VALUES(v,u,'admin'); RETURN v;
END $$;
CREATE FUNCTION core.circle_admin(p_circle uuid,p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM core.circles c WHERE c.id=p_circle AND c.status='active' AND (c.owner_id=p_actor OR EXISTS(SELECT 1 FROM core.circle_members m WHERE m.circle_id=c.id AND m.user_id=p_actor AND m.role='admin')));
$$;
CREATE FUNCTION api.update_circle(p_circle uuid,p_title text,p_visibility text,p_description text,p_whatsapp_url text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); BEGIN
 IF NOT core.circle_admin(p_circle,u) THEN RAISE EXCEPTION 'Círculo no autorizado'; END IF;
 UPDATE core.circles SET title=btrim(p_title),visibility=p_visibility,description=p_description,whatsapp_group_url=p_whatsapp_url,updated_at=now() WHERE id=p_circle;
END $$;
CREATE FUNCTION api.join_public_circle(p_circle uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); BEGIN
 PERFORM 1 FROM core.circles WHERE id=p_circle AND visibility='public' AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Círculo no disponible'; END IF;
 IF EXISTS(SELECT 1 FROM core.circle_members WHERE circle_id=p_circle AND user_id=u) THEN RETURN; END IF;
 IF (SELECT count(*) FROM core.circle_members WHERE circle_id=p_circle)>=100 THEN RAISE EXCEPTION 'Límite de miembros'; END IF;
 INSERT INTO core.circle_members(circle_id,user_id) VALUES(p_circle,u) ON CONFLICT DO NOTHING;
END $$;
CREATE FUNCTION api.remove_circle_member(p_circle uuid,p_user uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); BEGIN
 PERFORM 1 FROM core.circles WHERE id=p_circle AND status='active' FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Círculo no disponible'; END IF;
 IF EXISTS(SELECT 1 FROM core.circles WHERE id=p_circle AND owner_id=p_user) OR (u<>p_user AND NOT core.circle_admin(p_circle,u)) THEN RAISE EXCEPTION 'Sin permiso'; END IF;
 DELETE FROM core.circle_members WHERE circle_id=p_circle AND user_id=p_user;
END $$;
CREATE FUNCTION api.add_circle_card(p_circle uuid,p_place uuid,p_content uuid,p_experience uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); v uuid; BEGIN
 PERFORM 1 FROM core.circles WHERE id=p_circle FOR UPDATE;
 IF NOT core.circle_access(p_circle,u,true) THEN RAISE EXCEPTION 'Círculo no autorizado'; END IF;
 SELECT id INTO v FROM content.circle_items WHERE circle_id=p_circle AND place_id IS NOT DISTINCT FROM p_place AND content_id IS NOT DISTINCT FROM p_content AND experience_id IS NOT DISTINCT FROM p_experience;
 IF v IS NOT NULL THEN RETURN v; END IF;
 IF (SELECT count(*) FROM content.circle_items WHERE circle_id=p_circle)>=500 THEN RAISE EXCEPTION 'Límite de tarjetas'; END IF;
 INSERT INTO content.circle_items(circle_id,added_by,place_id,content_id,experience_id) VALUES(p_circle,u,p_place,p_content,p_experience) RETURNING id INTO v; RETURN v;
END $$;
CREATE FUNCTION api.remove_circle_card(p_item uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); BEGIN
 DELETE FROM content.circle_items i WHERE i.id=p_item AND core.circle_access(i.circle_id,u,true) AND (i.added_by=u OR core.circle_admin(i.circle_id,u)); END $$;
CREATE VIEW api.my_circle_members WITH (security_barrier=true) AS SELECT m.circle_id,p.username,p.full_name,m.role,m.created_at FROM core.circle_members m JOIN core.profiles p ON p.id=m.user_id WHERE core.circle_access(m.circle_id,auth.uid(),true);
-- Invitation link is a bearer capability until redeemed; store only SHA256, bind recipient when specified.
CREATE FUNCTION api.create_social_invitation(p_circle uuid,p_experience uuid,p_role text,p_recipient_username text DEFAULT NULL,p_max_uses integer DEFAULT 1,p_days integer DEFAULT 7) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); r uuid; token text; BEGIN
 IF num_nonnulls(p_circle,p_experience)<>1 OR p_days IS NULL OR p_days NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'Invitación inválida'; END IF;
 IF p_circle IS NOT NULL AND NOT core.circle_admin(p_circle,u) THEN RAISE EXCEPTION 'Sin permiso de invitación'; END IF;
 IF p_experience IS NOT NULL AND NOT EXISTS(SELECT 1 FROM content.experiences e WHERE e.id=p_experience AND core.is_member(e.organization_id,ARRAY['owner','admin'])) THEN RAISE EXCEPTION 'Sin permiso de invitación'; END IF;
 IF p_recipient_username IS NOT NULL THEN SELECT id INTO r FROM core.profiles WHERE username=lower(p_recipient_username) AND whatsapp_verified_at IS NOT NULL; IF r IS NULL THEN RAISE EXCEPTION 'Destinatario no disponible'; END IF; END IF;
 IF (SELECT count(*) FROM core.social_invitations WHERE created_by=u AND created_at>now()-interval '1 day')>=30 THEN RAISE EXCEPTION 'Límite diario de invitaciones'; END IF;
 token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 INSERT INTO core.social_invitations(circle_id,experience_id,created_by,recipient_id,token_hash,role,expires_at,max_uses) VALUES(p_circle,p_experience,u,r,encode(sha256(convert_to(token,'UTF8')),'hex'),p_role,now()+make_interval(days=>p_days),CASE WHEN r IS NULL THEN p_max_uses ELSE 1 END);
 RETURN token;
END $$;
CREATE FUNCTION api.redeem_social_invitation(p_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); v core.social_invitations%ROWTYPE; inserted integer; BEGIN
 IF p_token IS NULL OR p_token !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invitación inválida'; END IF;
 SELECT * INTO v FROM core.social_invitations WHERE token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') FOR UPDATE;
 IF NOT FOUND OR v.revoked_at IS NOT NULL OR v.expires_at<=now() OR (v.recipient_id IS NOT NULL AND v.recipient_id<>u) THEN RAISE EXCEPTION 'Invitación inválida o expirada'; END IF;
 IF v.circle_id IS NOT NULL THEN
  PERFORM 1 FROM core.circles WHERE id=v.circle_id AND status='active' FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Invitación no disponible'; END IF;
  IF EXISTS(SELECT 1 FROM core.circle_members WHERE circle_id=v.circle_id AND user_id=u) THEN RETURN jsonb_build_object('kind','circle','id',v.circle_id); END IF;
  IF v.used_count>=v.max_uses OR (SELECT count(*) FROM core.circle_members WHERE circle_id=v.circle_id)>=100 THEN RAISE EXCEPTION 'Invitación agotada'; END IF;
  INSERT INTO core.circle_members(circle_id,user_id) VALUES(v.circle_id,u);
 ELSE
  PERFORM 1 FROM content.experiences e JOIN core.organizations o ON o.id=e.organization_id WHERE e.id=v.experience_id AND e.status IN ('draft','in_review','published') AND o.status='active' AND (e.ends_at IS NULL OR e.ends_at>now()) FOR UPDATE OF e;
  IF NOT FOUND THEN RAISE EXCEPTION 'Experiencia no disponible'; END IF;
  IF EXISTS(SELECT 1 FROM content.experience_members WHERE experience_id=v.experience_id AND user_id=u) THEN RETURN jsonb_build_object('kind','experience','id',v.experience_id); END IF;
  IF v.used_count>=v.max_uses THEN RAISE EXCEPTION 'Invitación agotada'; END IF;
  INSERT INTO content.experience_members(experience_id,user_id,role) VALUES(v.experience_id,u,v.role);
 END IF;
 UPDATE core.social_invitations SET used_count=used_count+1 WHERE id=v.id;
 RETURN jsonb_build_object('kind',CASE WHEN v.circle_id IS NOT NULL THEN 'circle' ELSE 'experience' END,'id',coalesce(v.circle_id,v.experience_id));
END $$;
CREATE VIEW api.my_social_invitations WITH (security_barrier=true) AS SELECT id,circle_id,experience_id,role,expires_at,max_uses,used_count,revoked_at,created_at FROM core.social_invitations WHERE created_by=auth.uid();
CREATE FUNCTION api.revoke_social_invitation(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); BEGIN UPDATE core.social_invitations SET revoked_at=now() WHERE id=p_id AND (created_by=u OR (circle_id IS NOT NULL AND core.circle_admin(circle_id,u)) OR (experience_id IS NOT NULL AND EXISTS(SELECT 1 FROM content.experiences e WHERE e.id=experience_id AND core.is_member(e.organization_id,ARRAY['owner','admin'])))); END $$;
CREATE FUNCTION api.create_context_comment(p_circle_item uuid,p_experience uuid,p_body text,p_request_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); v uuid; allowed boolean; BEGIN
 IF num_nonnulls(p_circle_item,p_experience)<>1 OR p_request_id IS NULL THEN RAISE EXCEPTION 'Destino inválido'; END IF;
 IF p_circle_item IS NOT NULL THEN SELECT EXISTS(SELECT 1 FROM content.circle_items i WHERE i.id=p_circle_item AND core.circle_access(i.circle_id,u,true) AND content.card_public(i.place_id,i.content_id,i.experience_id)) INTO allowed;
 ELSE SELECT content.experience_access(p_experience,u,false) INTO allowed; END IF;
 IF NOT allowed THEN RAISE EXCEPTION 'Destino no autorizado'; END IF;
 SELECT id INTO v FROM content.context_comments WHERE author_id=u AND request_id=p_request_id; IF v IS NOT NULL THEN RETURN v; END IF;
 IF (SELECT count(*) FROM content.context_comments WHERE author_id=u AND created_at>now()-interval '1 day')+(SELECT count(*) FROM content.comments WHERE author_id=u AND created_at>now()-interval '1 day')>=30 THEN RAISE EXCEPTION 'Límite diario de comentarios'; END IF;
 INSERT INTO content.context_comments(circle_item_id,experience_id,author_id,request_id,body) VALUES(p_circle_item,p_experience,u,p_request_id,btrim(p_body)) RETURNING id INTO v; RETURN v;
END $$;
CREATE VIEW api.my_context_comments WITH (security_barrier=true) AS SELECT id,circle_item_id,experience_id,body,status,created_at,updated_at FROM content.context_comments WHERE author_id=auth.uid() AND status<>'deleted' AND (EXISTS(SELECT 1 FROM api.visible_circle_items i WHERE i.id=circle_item_id) OR content.experience_access(experience_id,auth.uid(),false));
CREATE FUNCTION api.delete_context_comment(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); BEGIN UPDATE content.context_comments SET body='[retirado]',status='deleted',updated_at=now() WHERE id=p_id AND author_id=u; END $$;
CREATE FUNCTION api.report_context_comment(p_id uuid,p_reason text,p_details text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); v uuid; BEGIN
 IF NOT EXISTS(SELECT 1 FROM api.visible_context_comments WHERE id=p_id) THEN RAISE EXCEPTION 'Comentario no disponible'; END IF;
 SELECT id INTO v FROM content.context_comment_reports WHERE comment_id=p_id AND reporter_id=u; IF v IS NOT NULL THEN RETURN v; END IF;
 IF (SELECT count(*) FROM content.context_comment_reports WHERE reporter_id=u AND created_at>now()-interval '1 day')>=10 THEN RAISE EXCEPTION 'Límite de denuncias'; END IF;
 INSERT INTO content.context_comment_reports(comment_id,reporter_id,reason,details) VALUES(p_id,u,p_reason,p_details) RETURNING id INTO v; RETURN v;
END $$;
-- Moderate only from operator backend; never send private context to public extraction workflow.
CREATE FUNCTION api.moderate_context_comment(p_id uuid,p_status text) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN IF p_status IS NULL OR p_status NOT IN ('published','hidden') THEN RAISE EXCEPTION 'Estado inválido'; END IF;
 UPDATE content.context_comments SET status=p_status,updated_at=now() WHERE id=p_id AND status IN ('pending','published','hidden'); IF NOT FOUND THEN RAISE EXCEPTION 'Comentario no disponible'; END IF; END $$;
-- Phase 1B: creation stays draft until authorized review; no automatic public approval.
CREATE FUNCTION api.create_experience(p_org uuid,p_title text,p_kind text,p_visibility text,p_place uuid DEFAULT NULL,p_starts timestamptz DEFAULT NULL,p_ends timestamptz DEFAULT NULL,p_description text DEFAULT NULL,p_category text DEFAULT 'other') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); v uuid; BEGIN
 IF NOT core.is_member(p_org,ARRAY['owner','admin','editor']) THEN RAISE EXCEPTION 'Titular no autorizado'; END IF;
 IF (SELECT count(*) FROM content.experiences WHERE organization_id=p_org AND status IN ('draft','in_review','published'))>=50 THEN RAISE EXCEPTION 'Límite de experiencias'; END IF;
 INSERT INTO content.experiences(organization_id,created_by,title,kind,visibility,place_id,starts_at,ends_at,description,category) VALUES(p_org,u,btrim(p_title),p_kind,p_visibility,p_place,p_starts,p_ends,p_description,p_category) RETURNING id INTO v; RETURN v;
END $$;
CREATE FUNCTION api.set_experience_rsvp(p_experience uuid,p_rsvp text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=content.comment_require_user(); e content.experiences%ROWTYPE; BEGIN
 SELECT * INTO e FROM content.experiences WHERE id=p_experience FOR UPDATE;
 IF NOT FOUND OR e.status<>'published' OR (e.ends_at IS NOT NULL AND e.ends_at<=now()) OR NOT content.experience_access(p_experience,u,false) THEN RAISE EXCEPTION 'Experiencia no disponible'; END IF;
 IF p_rsvp='going' AND e.capacity IS NOT NULL AND (SELECT count(*) FROM content.experience_members WHERE experience_id=e.id AND rsvp='going' AND user_id<>u)>=e.capacity THEN RAISE EXCEPTION 'Cupo completo'; END IF;
 INSERT INTO content.experience_members(experience_id,user_id,rsvp) VALUES(e.id,u,p_rsvp) ON CONFLICT(experience_id,user_id) DO UPDATE SET rsvp=excluded.rsvp;
END $$;
-- Invitation is an access mechanism, not automatic consent to marketing. Share via user's WhatsApp only.

-- Acceso anónimo combinado: sesión opaca de servidor, tres tarjetas/videos distintos.
CREATE TABLE analytics.visitor_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),session_hash text NOT NULL UNIQUE CHECK(session_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 CHECK(expires_at>created_at)
);
ALTER TABLE analytics.visitor_sessions ENABLE ROW LEVEL SECURITY;
CREATE INDEX d10_visitor_expiry ON analytics.visitor_sessions(expires_at);
CREATE TABLE analytics.visitor_content_views (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),visitor_id uuid NOT NULL REFERENCES analytics.visitor_sessions(id) ON DELETE CASCADE,
 place_id uuid REFERENCES geo.places(id),content_id uuid REFERENCES content.content_items(id),experience_id uuid REFERENCES content.experiences(id),
 counts_toward_limit boolean NOT NULL DEFAULT true,viewed_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(place_id,content_id,experience_id)=1),UNIQUE NULLS NOT DISTINCT(visitor_id,place_id,content_id,experience_id)
);
ALTER TABLE analytics.visitor_content_views ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION api.consume_visitor_content(p_session_hash text,p_kind text,p_target uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v analytics.visitor_sessions%ROWTYPE; p uuid; c uuid; e uuid; n integer; free_profile boolean:=false; BEGIN
 IF p_session_hash IS NULL OR p_session_hash !~ '^[a-f0-9]{64}$' OR p_target IS NULL THEN RAISE EXCEPTION 'Sesión inválida'; END IF;
 CASE p_kind WHEN 'place' THEN p:=p_target; WHEN 'content' THEN c:=p_target; WHEN 'experience' THEN e:=p_target; ELSE RAISE EXCEPTION 'Tipo inválido'; END CASE;
 IF NOT content.card_public(p,c,e) THEN RETURN jsonb_build_object('allowed',false,'reason','unavailable'); END IF;
 INSERT INTO analytics.visitor_sessions(session_hash) VALUES(p_session_hash) ON CONFLICT(session_hash) DO NOTHING;
 SELECT * INTO v FROM analytics.visitor_sessions WHERE session_hash=p_session_hash FOR UPDATE;
 IF v.expires_at<=now() THEN RETURN jsonb_build_object('allowed',false,'reason','expired'); END IF;
 SELECT count(*)::integer INTO n FROM analytics.visitor_content_views WHERE visitor_id=v.id AND counts_toward_limit;
 IF EXISTS(SELECT 1 FROM analytics.visitor_content_views WHERE visitor_id=v.id AND place_id IS NOT DISTINCT FROM p AND content_id IS NOT DISTINCT FROM c AND experience_id IS NOT DISTINCT FROM e) THEN RETURN jsonb_build_object('allowed',true,'used',n,'remaining',greatest(0,3-n)); END IF;
 IF p IS NOT NULL THEN SELECT EXISTS(SELECT 1 FROM analytics.visitor_content_views x JOIN api.public_feed f ON f.content_id=x.content_id WHERE x.visitor_id=v.id AND f.place_id=p) INTO free_profile; END IF;
 IF n>=3 AND NOT free_profile THEN RETURN jsonb_build_object('allowed',false,'reason','register','used',n,'remaining',0); END IF;
 INSERT INTO analytics.visitor_content_views(visitor_id,place_id,content_id,experience_id,counts_toward_limit) VALUES(v.id,p,c,e,NOT free_profile);
 IF NOT free_profile THEN n:=n+1; END IF;
 RETURN jsonb_build_object('allowed',true,'used',n,'remaining',greatest(0,3-n));
END $$;
-- Mantener resultados agregados sin revelar nombres, círculos ni notas privadas.
CREATE TABLE analytics.social_public_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),request_id uuid NOT NULL UNIQUE, event_code text NOT NULL CHECK(event_code IN ('save','share','circle_add','experience_link')),
 place_id uuid REFERENCES geo.places(id),content_id uuid REFERENCES content.content_items(id),experience_id uuid REFERENCES content.experiences(id),occurred_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(place_id,content_id,experience_id)=1)
);
ALTER TABLE analytics.social_public_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX d10_social_events_aggregate ON analytics.social_public_events(event_code,occurred_at);
-- No se insertan métricas automáticamente desde notas/círculos. Backend sólo registra eventos autorizados/minimizados.

-- Reutilización del motor de cuotas y del RAG existentes; no duplicar servicios.
CREATE OR REPLACE FUNCTION api.reserve_usage(p_org uuid,p_request_key text,p_amounts jsonb) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE pid uuid; pcode text; s commerce.subscriptions%ROWTYPE; ps timestamptz; pe timestamptz; month_start timestamptz;
 x record; q bigint; used bigint; global_q bigint; global_used bigint; existing jsonb; normalized jsonb; free_id uuid; tenant text;
BEGIN
 IF p_request_key IS NULL OR length(p_request_key) NOT BETWEEN 1 AND 200 OR jsonb_typeof(p_amounts) IS DISTINCT FROM 'object' OR p_amounts='{}'::jsonb THEN RAISE EXCEPTION 'Solicitud inválida'; END IF;
 SELECT tenant_kind INTO tenant FROM core.organizations WHERE id=p_org AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Organización no activa'; END IF;
 IF tenant='business' AND NOT EXISTS(SELECT 1 FROM core.business_locations WHERE organization_id=p_org) THEN RAISE EXCEPTION 'Reclamación verificada requerida para consumir'; END IF;
 SELECT * INTO s FROM commerce.subscriptions WHERE organization_id=p_org FOR UPDATE;
 IF tenant='personal' AND NOT EXISTS(SELECT 1 FROM core.organizations o JOIN core.profiles p ON p.id=o.personal_owner_id WHERE o.id=p_org AND p.whatsapp_verified_at IS NOT NULL) THEN RAISE EXCEPTION 'Perfil personal no confirmado'; END IF;
 SELECT id INTO free_id FROM commerce.plans WHERE code=CASE WHEN tenant='personal' THEN 'personal_free' ELSE 'free' END;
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
   IF x.resource='voiceover_seconds' AND (pcode IN ('free','personal_free') OR NOT EXISTS(SELECT 1 FROM commerce.entitlements WHERE plan_id=pid AND feature_code='voiceover' AND enabled)) THEN RAISE EXCEPTION 'Voz en off no habilitada'; END IF;
   IF pcode NOT IN ('free','personal_free') THEN
     SELECT q+coalesce(sum(quantity),0) INTO q FROM commerce.addon_grants WHERE organization_id=p_org AND resource_code=x.resource AND active AND now()>=starts_at AND now()<ends_at;
   END IF;
   SELECT coalesce(sum(amount),0) INTO used FROM commerce.usage_records WHERE organization_id=p_org AND resource_code=x.resource
    AND reserved_at>=ps AND reserved_at<pe AND status IN ('reserved','consumed');
   IF pcode='personal_free' AND x.resource='original_seconds' AND x.amount>60 THEN RAISE EXCEPTION 'Máximo 60 segundos por video'; END IF;
   IF used+x.amount>q THEN RAISE EXCEPTION 'Cuota insuficiente: %',x.resource; END IF;
   IF pcode IN ('free','personal_free') THEN
     SELECT monthly_quantity INTO global_q FROM commerce.free_budget_limits WHERE resource_code=x.resource FOR UPDATE;
     IF global_q IS NULL THEN RAISE EXCEPTION 'Presupuesto gratuito no configurado: %',x.resource; END IF;
     SELECT coalesce(sum(amount),0) INTO global_used FROM commerce.usage_records WHERE plan_id IN (SELECT id FROM commerce.plans WHERE code IN ('free','personal_free')) AND resource_code=x.resource
      AND reserved_at>=month_start AND status IN ('reserved','consumed');
     IF global_used+x.amount>global_q THEN RAISE EXCEPTION 'Presupuesto gratuito agotado: %',x.resource; END IF;
   END IF;
   INSERT INTO commerce.usage_records(organization_id,request_key,resource_code,plan_id,period_start,period_end,amount)
   VALUES(p_org,p_request_key,x.resource,pid,ps,pe,x.amount);
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION api.search_public_knowledge(p_embedding extensions.vector(1536),p_model text,p_place uuid DEFAULT NULL,p_limit integer DEFAULT 8)
RETURNS TABLE(chunk_id uuid,place_id uuid,body text,source_title text,source_url text,verification_status text,observed_at timestamptz,similarity double precision)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT c.id,s.place_id,c.body,s.title,s.source_url,s.verification_status,s.observed_at,1-(c.embedding OPERATOR(extensions.<=>) p_embedding)
 FROM knowledge.chunks c JOIN knowledge.documents d ON d.id=c.document_id JOIN knowledge.sources s ON s.id=d.source_id JOIN geo.places p ON p.id=s.place_id
 WHERE s.visibility='public' AND s.status='approved' AND s.rights_status='authorized' AND 'urban'=ANY(s.purposes)
 AND (s.content_id IS NULL OR content.is_public_item(s.content_id)) AND (s.personal_origin_content_id IS NULL OR (content.is_public_item(s.personal_origin_content_id) AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=s.personal_origin_content_id AND cp.purpose='knowledge' ORDER BY cp.recorded_at DESC,cp.id DESC LIMIT 1),false))) AND p.status='published' AND (s.valid_until IS NULL OR s.valid_until>now()) AND d.status='active' AND (d.retention_until IS NULL OR d.retention_until>now())
 AND c.embedding IS NOT NULL AND c.embedding_model=p_model AND (p_place IS NULL OR s.place_id=p_place)
 ORDER BY c.embedding OPERATOR(extensions.<=>) p_embedding LIMIT greatest(1,least(coalesce(p_limit,8),50));
$$;
CREATE OR REPLACE FUNCTION api.create_organization(p_name text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); o uuid;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM core.profiles WHERE id=u AND whatsapp_verified_at IS NOT NULL) THEN RAISE EXCEPTION 'Completa el registro primero'; END IF;
 IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Nombre inválido'; END IF;
 INSERT INTO core.organizations(name,created_by) VALUES(btrim(p_name),u) RETURNING id INTO o;
 INSERT INTO core.organization_members(organization_id,user_id,role) VALUES(o,u,'owner');
 INSERT INTO core.business_profiles(organization_id,trade_name) VALUES(o,btrim(p_name));
 INSERT INTO commerce.subscriptions(organization_id,plan_id,price_id,status,provider)
 SELECT o,p.id,pr.id,'active','free' FROM commerce.plans p JOIN commerce.plan_prices pr ON pr.plan_id=p.id
 WHERE p.code='free' AND pr.effective_until IS NULL AND pr.currency='MXN';
 RETURN o;
END $$;
CREATE OR REPLACE FUNCTION api.complete_comment_analysis(p_comment uuid,p_revision integer,p_model text,p_insights jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c content.comments%ROWTYPE; item jsonb; pos integer:=0; q text;
BEGIN
 SELECT * INTO c FROM content.comments WHERE id=p_comment FOR UPDATE;
 IF NOT FOUND OR c.place_id IS NULL OR c.revision IS DISTINCT FROM p_revision OR NOT EXISTS(SELECT 1 FROM api.public_comments v WHERE v.id=p_comment) THEN RAISE EXCEPTION 'Comentario o revisión no disponible'; END IF;
 IF c.analysis_status='complete' THEN
   RETURN (SELECT count(*)::integer FROM knowledge.comment_insights WHERE comment_id=c.id AND comment_revision=c.revision AND status<>'superseded');
 END IF;
 IF c.analysis_status<>'pending' OR c.analysis_attempts>=3 THEN RAISE EXCEPTION 'Análisis no habilitado'; END IF;
 IF p_model IS NULL OR length(btrim(p_model)) NOT BETWEEN 1 AND 150 OR p_insights IS NULL OR jsonb_typeof(p_insights)<>'array' THEN RAISE EXCEPTION 'Resultado de análisis inválido'; END IF;
 IF jsonb_array_length(p_insights)>20 OR octet_length(p_insights::text)>60000 THEN RAISE EXCEPTION 'Demasiados hallazgos'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_insights) LOOP
   pos:=pos+1;
   q:=item->>'source_quote';
   IF jsonb_typeof(item)<>'object' OR q IS NULL OR length(btrim(q)) NOT BETWEEN 1 AND 500 OR strpos(c.body,q)=0
     OR NOT (item ? 'fact_value') OR item->'fact_value'='null'::jsonb THEN RAISE EXCEPTION 'Hallazgo sin valor o cita textual válida: %',pos; END IF;
   INSERT INTO knowledge.comment_insights(comment_id,comment_revision,ordinal,kind,topic,fact_code,fact_value,source_quote,criterion_id,model_reference)
   VALUES(c.id,c.revision,pos,item->>'kind',item->>'topic',item->>'fact_code',item->'fact_value',q,
      nullif(item->>'criterion_id','')::uuid,btrim(p_model));
 END LOOP;
 UPDATE content.comments SET analysis_status='complete',analysis_attempts=analysis_attempts+1,updated_at=now() WHERE id=c.id;
 RETURN pos;
END $$;

CREATE FUNCTION api.archive_expired_experiences() RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE n bigint; BEGIN UPDATE content.experiences SET status='archived',updated_at=now() WHERE kind='temporary' AND ends_at<=now() AND status='published'; GET DIAGNOSTICS n=ROW_COUNT; RETURN n; END $$;
-- Publishing experiences is an operator/backend decision. A public listing must be reviewed; private listing can be activated after owner permission check.
CREATE FUNCTION api.set_experience_status(p_id uuid,p_status text) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN IF p_status IS NULL OR p_status NOT IN ('in_review','published','archived','canceled') THEN RAISE EXCEPTION 'Estado inválido'; END IF;
 UPDATE content.experiences SET status=p_status,published_at=CASE WHEN p_status='published' THEN coalesce(published_at,now()) ELSE published_at END,updated_at=now() WHERE id=p_id AND (p_status<>'published' OR ends_at IS NULL OR ends_at>now()); IF NOT FOUND THEN RAISE EXCEPTION 'Experiencia no disponible'; END IF; END $$;
CREATE FUNCTION core.guard_tenant_kind() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN IF NEW.tenant_kind IS DISTINCT FROM OLD.tenant_kind OR NEW.personal_owner_id IS DISTINCT FROM OLD.personal_owner_id THEN RAISE EXCEPTION 'Titular técnico inmutable; migración autorizada requerida'; END IF; RETURN NEW; END $$;
CREATE TRIGGER d10_immutable_tenant BEFORE UPDATE ON core.organizations FOR EACH ROW EXECUTE FUNCTION core.guard_tenant_kind();

-- ACL mínimo. Nuevas tablas privadas al navegador; RPC explícitas.
REVOKE ALL ON TABLE private.whatsapp_auth_challenges FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE private.whatsapp_auth_challenges TO service_role;
REVOKE ALL ON TABLE content.experiences FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE content.experiences TO service_role;
REVOKE ALL ON TABLE content.experience_members FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE content.experience_members TO service_role;
REVOKE ALL ON TABLE content.collections FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE content.collections TO service_role;
REVOKE ALL ON TABLE content.collection_items FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE content.collection_items TO service_role;
REVOKE ALL ON TABLE core.circles FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE core.circles TO service_role;
REVOKE ALL ON TABLE core.circle_members FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE core.circle_members TO service_role;
REVOKE ALL ON TABLE content.circle_items FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE content.circle_items TO service_role;
REVOKE ALL ON TABLE core.social_invitations FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE core.social_invitations TO service_role;
REVOKE ALL ON TABLE content.context_comments FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE content.context_comments TO service_role;
REVOKE ALL ON TABLE content.context_comment_reports FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE content.context_comment_reports TO service_role;
REVOKE ALL ON TABLE analytics.visitor_sessions FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE analytics.visitor_sessions TO service_role;
REVOKE ALL ON TABLE analytics.visitor_content_views FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE analytics.visitor_content_views TO service_role;
REVOKE ALL ON TABLE analytics.social_public_events FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE analytics.social_public_events TO service_role;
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
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT n.nspname||'.'||p.proname AS full_name,p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname||'.'||p.proname=ANY(ARRAY['api.begin_whatsapp_challenge','api.confirm_whatsapp_challenge','api.whatsapp_challenge_status','core.guard_personal_membership','core.guard_business_only','commerce.guard_plan_tenant','core.ensure_personal_workspace','api.complete_whatsapp_identity','api.set_social_privacy','api.find_user_by_phone','api.whatsapp_contact_for_user','content.guard_content_owner','content.is_public_item','content.guard_asset_visibility','content.guard_privacy_change','content.guard_experience_privacy','core.circle_access','content.experience_access','content.card_public','content.guard_shared_card','api.create_collection','api.save_collection_card','api.update_collection','api.remove_collection_card','api.reorder_collection_card','api.delete_collection','api.create_circle','core.circle_admin','api.update_circle','api.join_public_circle','api.remove_circle_member','api.add_circle_card','api.remove_circle_card','api.create_social_invitation','api.redeem_social_invitation','api.revoke_social_invitation','api.create_context_comment','api.delete_context_comment','api.report_context_comment','api.moderate_context_comment','api.create_experience','api.set_experience_rsvp','api.consume_visitor_content','api.archive_expired_experiences','api.set_experience_status','core.guard_tenant_kind','content.comment_target_public']::text[]) LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',f.signature);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.signature);
  IF f.full_name=ANY(ARRAY['api.set_social_privacy','api.create_collection','api.save_collection_card','api.update_collection','api.remove_collection_card','api.reorder_collection_card','api.delete_collection','api.create_circle','api.update_circle','api.join_public_circle','api.remove_circle_member','api.add_circle_card','api.remove_circle_card','api.create_social_invitation','api.redeem_social_invitation','api.revoke_social_invitation','api.create_context_comment','api.delete_context_comment','api.report_context_comment','api.create_experience','api.set_experience_rsvp','content.is_public_item','content.card_public','core.circle_access','content.experience_access','content.comment_target_public']::text[]) THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f.signature); END IF;
 END LOOP;
END $$;
-- Discovery through backend only; old public views retained with same columns for compatibility.
REVOKE SELECT ON api.public_feed,api.public_places,api.public_captions,api.public_audio_descriptions,api.public_accessibility,api.public_evidence,api.public_accessibility_coverage,api.public_badges,api.public_comments FROM PUBLIC,anon,authenticated;
GRANT SELECT ON api.public_feed,api.public_places,api.public_captions,api.public_audio_descriptions,api.public_accessibility,api.public_evidence,api.public_accessibility_coverage,api.public_badges,api.public_comments TO service_role;
REVOKE EXECUTE ON FUNCTION api.nearby_places(double precision,double precision,integer,integer),api.evaluate_compatibility(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION api.nearby_places(double precision,double precision,integer,integer),api.evaluate_compatibility(uuid,jsonb) TO service_role;
-- Defense: block old frontend registration and make contact lookup backend-only.
REVOKE EXECUTE ON FUNCTION api.register_consumer(text) FROM PUBLIC,anon,authenticated;
-- Ensure role can execute original search/usage signatures retained by CREATE OR REPLACE.
-- Service role is trusted backend; all actor arguments must be verified server-side.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['content.comments','content.comment_reactions','content.comment_reports','knowledge.comment_insights','private.whatsapp_auth_challenges','content.experiences','content.experience_members','content.collections','content.collection_items','core.circles','core.circle_members','content.circle_items','core.social_invitations','content.context_comments','content.context_comment_reports','analytics.visitor_sessions','analytics.visitor_content_views','analytics.social_public_events']::text[] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass(t) AND relrowsecurity) THEN RAISE EXCEPTION 'RLS ausente: %',t; END IF;
  IF has_table_privilege('anon',t,'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated',t,'SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Acceso directo no permitido: %',t; END IF;
 END LOOP;
 IF has_function_privilege('authenticated','api.confirm_whatsapp_challenge(text,text,text)','EXECUTE') OR has_function_privilege('anon','api.complete_whatsapp_identity(uuid,text,uuid)','EXECUTE') OR has_table_privilege('anon','api.public_feed','SELECT') OR has_table_privilege('authenticated','api.public_feed','SELECT') THEN RAISE EXCEPTION 'Acceso incorrecto a autenticación o gate'; END IF;
 IF (SELECT count(*) FROM commerce.plans WHERE code IN ('free','essential','business','growth','personal_free','personal_premium'))<>6 THEN RAISE EXCEPTION 'Catálogo incompleto'; END IF;
 IF (SELECT count(*) FROM pg_tables WHERE schemaname IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce'))<>97 THEN RAISE EXCEPTION 'Recuento final inesperado; comprobar migraciones'; END IF;
END $$;

NOTIFY pgrst,'reload schema';
COMMIT;

-- Resultado sin PII
SELECT count(*) AS tablas_d10,count(*) FILTER(WHERE rowsecurity) AS tablas_con_rls FROM pg_tables WHERE schemaname IN ('api','core','geo','content','accessibility','private','knowledge','analytics','commerce');
