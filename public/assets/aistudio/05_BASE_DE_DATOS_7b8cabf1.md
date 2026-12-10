# 05 — Base de datos, relaciones y contrato de API

## Actualización operativa v1.4 (prevalece)
SQL 01 y 03+04 instalados según propietario; 97 tablas esperadas. No DDL adicional ahora. Firmas y permisos estáticos en 20; confirmar contra instancia. Catálogo Premium/voz requiere futura migración fase 2.


> **Vigencia v1.4 · 9 dic 2026.** Leer primero `00_MASTER.md`, `18_FRONTEND_ESTADO_Y_CONTRATOS.md`, `19_INTEGRACIONES_NOD.md` y `08_ROADMAP.md`. Estas fuentes prevalecen sobre especificaciones históricas contradictorias. SQL 01 y 03+04 instalados según propietario; no reejecutar. Frontend reportado, no auditado aquí. Fase 2: experiencias de creación, preferencias ampliadas, voz en off (30% de originales de pago), publicación automática autorizada, Business/Growth/Personal Premium. Premium = Growth $3,200 MXN. Admin interno, nunca en navegación pública.

## Fuente real y estado

`SQL/Diezd10_01_instalacion.sql` es el DDL de instalación 01, cuya presencia estructural se confirmó por CSV; no es auditoría funcional ni debe reejecutarse. Declara 79 tablas, 24 vistas y 22 funciones (incluye auxiliares y triggers). `SQL/Diezd10_02_verificacion.sql` consulta el resultado; `SQL/03_DICCIONARIO_GENERADO.md` extrae todas las definiciones de tablas, índices, vistas, firmas y políticas directamente del DDL para que agentes no inventen columnas. `SQL/04_RELACIONES.md` enumera referencias. No editar el DDL original para una base ya instalada; migraciones posteriores separadas.

## Legado y conservación

El inventario anterior contiene tablas propias `public.clientes`, `documents`, `envios`, `negocios_web`, `n8n_chat_histories`; existen RAG anterior y webs conectadas según fundador. Clientes son prioridad y tienen respaldo. La instalación conserva las cinco, restringe acceso anon/authenticated a clientes/envíos/historial, habilita RLS en esas tablas; copia todos los campos de clientes a `private.legacy_clients`, incluidas columnas originales en `original_record` JSONB y `legacy_id` único; compara conteo y contenido. No transforma clientes en usuarios Auth, organizaciones, campañas ni consentimiento. `public.documents`, `match_documents`, `negocios_web` se mantienen sin modificar para no romper webs; revisar permisos y dependencias reales. Memoria de conversación anterior eliminada según reporte: no repoblarla ni reconstruirla. `private.contacts` es cartera de cada comerciante, distinta de prospectos propios de D10. No borrar legado sin copia, revisión y aprobación de corte; aunque se autorizó reconstrucción, no hay necesidad técnica ahora. La instalación exige `public.clientes` y nombres/tipos esperados: si no existe o difiere, se detiene y requiere reconciliación; no borrar para corregir.

## Nueve esquemas de aplicación

| Esquema | Función |
|---|---|
| api | Contrato expuesto: vistas y RPC (no tablas nuevas) |
| core | Usuarios vinculados a Auth, organizaciones, membresías, perfiles, lugares reclamados |
| geo | País, áreas administrativas, zonas, categorías, lugares, ID externos, DENUE/importación |
| content | Contenido, permisos, assets, guiones, transcripción/subtítulos, jobs, cuentas/publicaciones |
| accessibility | Categorías/criterios versionados, aplicabilidad, observaciones, evidencia, evaluación, sello |
| private | Clientes legados, consentimiento, preferencias, contacto/canal/configuración de asistentes |
| knowledge | Fuentes, documentos, chunks vectorizados, hechos |
| analytics | Eventos, demanda, requisitos agregables, feedback, métricas zona |
| commerce | Productos/planes/precios, límites, derechos, suscripción, pagos, contratos, uso, campaña |

Esquemas internos Supabase (`auth`, `storage`, `extensions`, etc.) no cuentan como décimo esquema de aplicación. No crear otro esquema sin justificación. PostGIS y vector deben estar en `extensions`, el script comprueba esa ubicación.

## Relaciones principales

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : identidad
  AUTH_USERS ||--o{ ORGANIZATION_MEMBERS : administra
  ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : miembros
  ORGANIZATIONS ||--|| BUSINESS_PROFILES : perfil_comercial
  ORGANIZATIONS ||--o{ BUSINESS_LOCATIONS : controla
  PLACES ||--o{ BUSINESS_LOCATIONS : vinculo_verificado
  PLACES ||--o{ BUSINESS_CLAIMS : reclamacion
  BUSINESS_CLAIMS ||--o{ CLAIM_EVIDENCE : prueba_privada
  PLACES ||--o{ PLACE_EXTERNAL_IDS : referencia
  PLACES ||--o{ CONTENT_ITEMS : contenido
  CONTENT_ITEMS ||--o{ MEDIA_ASSETS : variantes
  CONTENT_ITEMS ||--o{ CONTENT_PERMISSIONS : autorizacion
  CONTENT_ITEMS ||--o{ CAPTION_TRACKS : subtitulos
  CAPTION_TRACKS ||--o{ CAPTION_SEGMENTS : tiempos
  PLACES ||--o{ OBSERVATIONS : caracteristicas
  CRITERIA ||--o{ OBSERVATIONS : criterio
  ASSESSMENTS ||--o{ OBSERVATIONS : evaluacion
  OBSERVATIONS ||--o{ EVIDENCE : prueba
  SOURCES ||--o{ DOCUMENTS : origen
  DOCUMENTS ||--o{ CHUNKS : fragmentos
  ORGANIZATIONS ||--|| SUBSCRIPTIONS : plan_actual
  PLANS ||--o{ PLAN_LIMITS : cuotas
  PLANS ||--o{ PLAN_PRICES : precio
  ORGANIZATIONS ||--o{ USAGE_RECORDS : consumo
  ORGANIZATIONS ||--o{ CONTACTS : cartera
  COMMUNICATION_CHANNELS ||--o{ ASSISTANT_CONFIGS : canal
  CONVERSATIONS ||--o{ MESSAGES : historial_opcional
```

Diagrama conceptual simplificado: algunas relaciones son opcionales (por ejemplo, lugar sin organización, observación sin evaluación); cardinalidades y nulabilidad exactas están en el diccionario. PK UUID salvo catálogos de código y compuestas. FK compuestas impiden mezclar organización/sucursal, contenido/asset y asociaciones donde se declaran. Campos de propiedad no se reemplazan con el nombre del negocio. `core.profiles.id` = `auth.users.id`; no crear UUID Auth ficticio. La ficha pública nace de `geo.places`; `core.business_profiles` representa organización, no sucursal. `geo.denue_establishments` almacena referencia original; `geo.place_external_ids` conserva identidad externa; `place_match_candidates` para ambigüedad.

## Contratos existentes en api

Públicas: `public_places`, `public_categories`, `public_criteria`, `public_feed`, `public_captions`, `public_audio_descriptions`, `public_accessibility`, `public_evidence`, `public_accessibility_coverage`, `public_badges`, `public_plans`. La vista feed devuelve una fila por asset apto; agrupar por `content_id` en frontend, priorizar formato/reproducción autorizados. Filtra estado publicado, derechos, permiso playback vigente, asset listo/disponible/público, no vencido. No impone registro tras tres videos. No leer tablas base por navegador.

Privadas de sesión: `my_profile`, `my_organizations`, `my_business_locations`, `my_claims`, `my_content`, `my_media`, `my_scripts`, `my_processing_jobs`, `my_subscription`, `my_usage`, `my_experience_profiles`, `my_requirements`, `my_app_settings`. Las vistas de suscripción/uso filtran roles de facturación. `api.nearby_places`, `api.evaluate_compatibility` públicas. RPC autenticadas `register_consumer`, `create_organization`, `request_business_claim`, `record_consent`, `save_experience_profile`, `save_app_settings`, `submit_community_report`. `approve_business_claim`, `resolve_verified_phone`, `reserve_usage`, `finalize_usage`, `claim_processing_job` y las tres funciones de búsqueda de conocimiento se ejecutan desde backend confiable. Ver firmas exactas en diccionario.

Ejemplo cliente (solo después de configurar Data API y auth):

```ts
// Sólo servidor: verificar visitante/usuario y consumir acceso antes de devolver tarjetas.
const { data, error } = await serverSupabase.schema('api').from('public_feed').select('content_id,place_id,title,playback_type,external_video_id,public_url').eq('content_id', authorizedId);
// No usar .from('private.contacts'), ni acceder con service_role desde browser.
```

La consulta es ejemplo de servidor tras autorización, no un contrato frontend. Gate 03+04 exige capa servidor; no restringir YouTube contra sus términos. Para RAG la función de búsqueda pública requiere vector(1536), nombre exacto modelo y filtros; el backend valida y limita. `reserve_usage` bloquea org y presupuesto gratuito, requiere reclamación verificada para negocio o WhatsApp confirmado para espacio personal, calcula periodo UTC Free o periodo Stripe; solo recursos period, enteros positivos. `finalize_usage` transforma reserved a consumed/released. Capacidad (`locations`, `video_storage_bytes`, etc.) necesita lógica adicional; no afirmar que `reserve_usage` la aplica. `claim_processing_job` usa `FOR UPDATE SKIP LOCKED` y lease de 15 min; finalización segura con token/heartbeat todavía necesita backend. Evitar carreras al validar cuota e insertar job (transacción o reconciliación con idempotencia).

## Seguridad y validación

El SQL revoca acceso directo a tablas de nueve esquemas para anon/authenticated y habilita RLS en todas las tablas; añade políticas defensivas select para subconjuntos, sin conceder acceso directo. Vistas de propietario filtran explícitamente; RPC `SECURITY DEFINER` requieren auditoría de autorización y `search_path` seguro. service_role tiene permisos de todos esquemas y puede bypass RLS: no usar en cliente. Para pruebas con dos organizaciones, intentar leer `my_content`, actualizar claim y buscar vectores cruzados; negar. Probar `anon` vs `authenticated` vs backend. Las comprobaciones SQL no equivalen a test funcional de acceso desde API; revisar grants legados (`public.documents`, `match_documents`, `negocios_web`) y secretos. Guardar consentimientos por finalidad/versión y restringir evidencia.

## Pendientes de migración e implementación (no crear hasta validar DDL real)

- Gate combinado e identidad entrante: migración 03+04 agrega challenges y sesiones anónimas; requiere gateway Vercel y POC Auth, ver 16. No simular `phone_confirmed_at`.
- Backend para búsquedas DENUE no publicadas, altas, subir evidencia, editar ficha, crear assets/guiones, publicación, moderación, cola, resultados y operaciones de facturación. No existe RPC para cada pantalla; diseñar endpoint con control de rol o migración pequeña.
- Revisión de límites: duración individual de planes de pago, capacidad audiovisual por seis meses, límites de Growth documentos/bytes, costos reales, bytes e idempotencia. Política de conservación pagada y privada tras impago. No habilitar recurso sin límite.
- Registro de consentimiento, protección de datos, exportación/eliminación, conservación de evidencia, antiabuso, operación y verificación de representación. Roles de operadores y endpoints de rechazo/disputa/transferencia; aprobación requiere autorización y audit trail.
- Modelo comercial actual tiene una fila `subscriptions` por org y `addon_grants`; historial por eventos, no múltiples suscripciones base simultáneas. Contratar complementos se diseña según facturación real. Contratos estándar y PAC pendientes.
- Nuevas funciones de equipos, OAuth, revocación, estadísticas por organización, normalización de cartera y WhatsApp; campañas y tablas fase 3 preparadas, no funcionales automáticamente.
- No existe catálogo/pedidos de consumidores en SQL actual; `commerce.products` son productos/servicios de D10 Business. Marketplace requerirá migraciones específicas de pedidos, reservas, pagos/liquidaciones/devoluciones, inventario y envíos. No usar suscripción como pedido.

## Migración consolidada 03+04 (contrato técnico entregado, no instalado)

El archivo `SQL/Diezd10_03_04_actualizacion_v1_2.sql` reemplaza la 03 suelta no ejecutada. Una sola transacción sobre 79 tablas: 18 nuevas (97 total), 44 vistas y 80 funciones declaradas en total, nueve esquemas, RLS explícito, GRANT/REVOKE selectivo. No altera tablas legadas de clientes/RAG; no reejecutar 01, 03 anterior ni 04 por separado. El script se detiene si no coincide el preflight. Las operaciones DELETE están dentro de RPC invocadas posteriormente, no borran datos al instalar. Ver [SQL/05_DICCIONARIO_MIGRACION_V1_2.md](SQL/05_DICCIONARIO_MIGRACION_V1_2.md) y SQL para tipos/firmas exactos.

| Esquema | Nuevas tablas | Relaciones |
|---|---|---|
| private | whatsapp_auth_challenges | token hash + browser hash + remitente; Auth UUID sólo al consumir; privada |
| core | circles, circle_members, social_invitations | círculo dueño auth.users; miembros N:M; invitación a círculo o experiencia, token hash |
| content | comments, comment_reactions, comment_reports, experiences, experience_members, collections, collection_items, circle_items, context_comments, context_comment_reports | comentarios públicos a lugar/video, reacciones y denuncias; experiencia→tenant y lugar opcional; colección→usuario y referencias; círculo→tarjetas compartidas; comentario contextual→tarjeta círculo o experiencia |
| knowledge | comment_insights | candidato→comentario y revisión; no entra al RAG automáticamente |
| analytics | visitor_sessions, visitor_content_views, social_public_events | sesión sin PII, vistas únicas y métricas minimizadas |

Columnas añadidas: `core.profiles` username, whatsapp_verified_at, discover_by_phone, allow_whatsapp_contact; `core.organizations` tenant_kind/personal_owner_id; `content.content_items` visibility, related_place_id, experience_id (place_id nullable sólo en casos autorizados); `content.comments.place_id` nullable cuando video público independiente; `knowledge.sources.personal_origin_content_id` FK para fuente editorial pública de video personal con lugar asociado y permiso de conocimiento. Ver DDL. Planes nuevos personal_free/personal_premium; `voiceover_seconds` y entitlement voiceover, todos deshabilitados inicialmente. Catálogo Business público mantiene cuatro planes. `reserve_usage` conserva contrato org UUID y aplica presupuesto Free conjunto. Premium sin precio/activación. Las vistas `my_*` preservan las interfaces existentes; `my_organizations` excluye espacio personal. `my_personal_workspace` separa contexto. `api.public_feed` conserva campos y admite lugar relacionado o nulo; actual frontend debe admitir nulos.

**Límites iniciales propuestos:** 5 challenges/hora/número, 10 min de validez, 100 colecciones, 30 círculos, 100 miembros/círculo, 500 tarjetas/lista, 30 invitaciones/día, 1–100 usos, 7 días por defecto (máx 30), 30 comentarios/día por módulo, 2,000 caracteres; 50 experiencias activas por titular. Son límites técnicos provisionales, no cuotas de negocio aprobadas; revisar antiabuso. Los RPC de moderación contextual y de activación de experiencia son servicio privilegiado; no permiten usuario normal publicar directamente. Aprobación editorial para público. Las tarjetas sólo refieren contenido público vigente; experiencia privada se comparte por invitación propia. Acceso a activos privados por backend con permisos, no por URL pública. Las funciones internas no son API de navegador.

**Pendientes:** validar con PostgreSQL/Supabase real, autenticar webhook, rate limit por IP/sesión sin persistir PII innecesaria, emitir sesiones Auth soportadas, recuperación/cambio número, limitar enumeración, migración eventual de favoritos `private.saved_places` a colección “Mis favoritos” bajo opt-in (no borrar datos actuales), endpoint upload y reserva/job atómicos, expiración y purga programadas, autorización de actualizaciones de experiencias y colaboración de medios, registro agregado de eventos, pruebas RLS y revisiones de roles. Ver 16/17.
