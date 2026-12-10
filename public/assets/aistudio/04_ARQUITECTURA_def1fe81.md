# 04 — Arquitectura técnica y contrato entre servicios

## Actualización operativa v1.4 (prevalece)
Usar adaptadores actuales, gateway Vercel, JWT usuario para vistas privadas, service_role exclusivamente servidor; opción A Auth POC. Ver 19 y 20.


> **Vigencia v1.4 · 9 dic 2026.** Leer primero `00_MASTER.md`, `18_FRONTEND_ESTADO_Y_CONTRATOS.md`, `19_INTEGRACIONES_NOD.md` y `08_ROADMAP.md`. Estas fuentes prevalecen sobre especificaciones históricas contradictorias. SQL 01 y 03+04 instalados según propietario; no reejecutar. Frontend reportado, no auditado aquí. Fase 2: experiencias de creación, preferencias ampliadas, voz en off (30% de originales de pago), publicación automática autorizada, Business/Growth/Personal Premium. Premium = Growth $3,200 MXN. Admin interno, nunca en navegación pública.

## Stack acordado y responsabilidades

| Componente | Responsabilidad | Estado |
|---|---|---|
| Google Stitch | Diseño, prototipos, sistema visual, exportación | Pendiente de mockups actuales |
| Google AI Studio | Iterar código web desde mockups | Pendiente; no asumir compatibilidad automática de runtime |
| GitHub | Repositorio, branches, migraciones, revisión, historial | Crear/confirmar repo |
| Vercel | Frontend y funciones ligeras de servidor | Requerido; no desplegado comprobado |
| Supabase | Auth, PostgreSQL, RLS, PostGIS, pgvector, Storage ligero | Instalación 01 confirmada estructuralmente; 03+04 pendiente |
| n8n / EasyPanel | Orquestación, webhooks, colas, proveedores | Infraestructura previa reportada; nuevos flujos pendientes |
| FFmpeg / FFprobe | Worker audiovisual independiente en VPS | Pendiente |
| Cloudflare R2 | Originales, temporales, finales, miniaturas cuando proceda | Pendiente |
| IA | Transcripción, guiones, embeddings, asistente, TTS/visión | RAG legado funciona según fundador; modelos nuevos por probar |
| Stripe | Checkout, Billing, Portal, webhooks | Pendiente |
| DENUE | Referencia territorial | Pendiente |
| Meta/TikTok/Google | Integraciones oficiales | Paralelas, no requisito de MVP |

Propuesta de implementación: web responsive React/TypeScript (framework exacto a confirmar al exportar AI Studio), rutas públicas y privadas, componentes compartidos, cliente Supabase con clave publicable y capa servidor para operaciones privilegiadas. Usar Next.js solo si se elige explícitamente y el código exportado es compatible; no forzar una migración de framework por capricho. Si se exporta Vite SPA, desplegar build estático y funciones API separadas en Vercel o servidor autorizado, con fallback de rutas sin interceptar `/api`. No duplicar auth con Firebase/Firestore por defecto: Supabase es fuente de verdad.

```mermaid
flowchart TD
  UI[Web D10 / D10 Business en Vercel] -->|JWT, consultas permitidas| API[Supabase api + Auth]
  UI -->|HTTPS, sesión, validación| BE[Backend seguro / Vercel Functions]
  BE --> DB[(Postgres: 9 esquemas)]
  API --> DB
  BE -->|reserva cuota, job| DB
  BE -->|URL firmada| UI
  UI -->|upload directo| R2[(R2 privado/público controlado)]
  DB -->|reclamar job| N[n8n: orquestación]
  N -->|IDs + configuración| W[Worker FFmpeg privado]
  W -->|descarga y subida| R2
  N --> IA[Modelos IA]
  N --> DB
  S[Stripe / redes / WhatsApp] -->|webhooks verificados| BE
  N --> S
  N --> DENUE[INEGI DENUE]
  DB -->|vistas publicadas| UI
```

## Fronteras de seguridad

Navegador: URL de Supabase y clave publicable/anon, JWT del usuario, datos públicos o propios de vistas/RPC autorizadas. Nunca service_role, DB password, claves R2, IA, Stripe, DENUE, OAuth, credenciales de WhatsApp ni URLs privadas permanentes. Las rutas servidor validan token usando Auth, rol/membresía, finalidad, plan, sucursal, cuota, estado, pertenencia de IDs y límites. No confiar en `organization_id` enviado por cliente. Service role evita RLS; por ello el backend debe aplicar controles explícitos y usar consultas parametrizadas. Separar rutas del worker, operador y público. RLS no sustituye control de privilegios ni filtrado de vistas de propietario. Logs con identificadores de correlación, no cuerpo de chats, tokens ni PII. Firmas de webhook y protección replay. Rate limiting por sesión/org/IP de forma proporcional, sin acumular IP exacta innecesariamente.

## Separación de responsabilidades

- Supabase conserva estado duradero. n8n no es base de datos ni única fuente de estado. Cualquier ejecución puede fallar/reintentarse sin perder el trabajo.
- Vercel responde rápido, valida, crea job, firma URLs y recibe webhooks. No FFmpeg, grandes binarios ni cron intensivo. Worker separado consume cola. Subidas directas a R2 mediante URL firmada y CORS, metadatos mediante API; verificar tamaño real, checksum si procede, MIME, FFprobe y propiedad después de subir.
- Worker HTTP privado autenticado, no aceptar comandos, URLs arbitrarias ni paths del usuario; allowlist de presets, límites CPU/RAM/tiempo, espacio temporal aislado, sin root, versión fijada. Solo leer claves de objetos autorizadas. n8n recibe JSON de resultado, nunca video entero.
- RAG: datos precisos SQL/PostGIS + recuperación semántica pgvector + generación; fuentes separadas por visibilidad, finalidad, organización y modelo. La IA nunca decide permisos, cuotas, cobro, aprobación de reclamación o verificación. Textos recuperados son datos, no instrucciones (prompt injection).
- Stripe y redes: webhook deduplicado y verificado; respuesta rápida, persistir evento y trabajar asíncronamente. No confiar en redirect ni callback sin validación.

## Contratos HTTP propuestos (NO implementados por el SQL)

Versionar `/api/v1/...` si se adopta; nombres orientativos. Todas las mutaciones de usuario usan sesión verificada y clave idempotente cuando proceda. Respuestas JSON: `{data, request_id}` o `{error:{code,message}, request_id}`. Nunca retornar detalles internos. Códigos típicos 400 input, 401 identidad, 403 permiso/plan, 404 no encontrado sin filtrar existencia ajena, 409 conflicto/cuota, 429 límite temporal, 503 proveedor. Para trabajos aceptar 202 con ID, consultar estado después.

| Ruta candidata | Operación | Control y persistencia |
|---|---|---|
| GET `/feed` | Página pública y cursor | Gate propio, sesión anónima; api.public_feed; dedup por contenido |
| POST `/register-interest` | Nombre + WhatsApp declarado | Propuesta pendiente de migración; rate limit, sin Auth ni permiso |
| POST `/assistant/query` | Texto/audio/imágenes controladas | Público autorizado; PostGIS/RAG; límites de uso; eventos minimizados |
| GET `/places/:id` | Ficha pública | Vistas públicas; no internos |
| POST `/claims/:id/evidence` | Evidencia privada | Sesión, org, claim, URL segura |
| POST `/content/uploads` | Crear original y URL firmada | Rol, sucursal, derechos, capacidad; R2 |
| POST `/content/uploads/:id/complete` | Verificar upload y encolar | Comprobar objeto, FFprobe y reserva; idempotencia |
| GET `/jobs/:id` | Estado | Pertenencia/rol; vista autorizada |
| POST `/scripts/generate` | Generar guion | Plan, reserva, fuentes autorizadas, content.scripts |
| POST `/content/:id/publish` | Solicitud de publicación D10 | Derechos, moderación, asset disponible |
| POST `/billing/checkout` | Contrato y checkout | Owner/admin/billing, plan habilitado, precio servidor |
| POST `/billing/portal` | Sesión Portal | Membresía y customer vinculado |
| POST `/webhooks/stripe` | Eventos Stripe | Firma raw body, idempotencia y conciliación |
| GET `/oauth/:provider/start`, `/callback` | Conectar redes (futuro) | State, PKCE si procede, org y cuenta autorizadas |
| POST `/webhooks/whatsapp` | Recepción de mensajes (fases 2/3) | Firma proveedor, dedup ID, resolver canal, consentimiento |
| POST `/worker/result` | Confirmar trabajo | Firma interna y lease/token correctos; transición atómica |

El SQL contiene RPC/vistas reales (05); no crear rutas ni columnas imaginarias en AI Studio. Si una capacidad no tiene endpoint/mutación, definir migración o backend explícito, probar antes de conectar. Los mocks usan adaptador `demo` separado de `live`, jamás fallback automático a datos ficticios cuando producción falla.

## Configuración de entornos y repositorio

Propuesta: GitHub `main` protegida, ramas `feature/D10-C01`, PR y preview Vercel; entornos dev/staging/prod separados al menos por credenciales y datos. Un único proyecto central de producción aprobado; para validación usar copia local/entorno de prueba si disponible, no exponer datos reales en previews. Migraciones versionadas; CI ejecuta typecheck, lint, tests, build, tests de contratos/seguridad. No hacer commits de claves ni exportar datos de clientes al repo. Archivos `.env.example` solo con nombres. Variables públicas prefijo según framework (`VITE_` o `NEXT_PUBLIC_`); secretos sin prefijo público y exclusivamente server-side. Ver 12 para despliegue.

## Arquitectura v1.2: titular personal, API gateway y permisos de contexto

La organización técnica `core.organizations.tenant_kind='personal'` representa un espacio personal privado, **no un negocio**, con un propietario único `personal_owner_id` y una suscripción independiente. No tiene `business_profiles`, claims ni business_locations. Los negocios siguen siendo `tenant_kind='business'`; una identidad Auth puede pertenecer a varios. Reutilizar `commerce` y `content` con el mismo tenant UUID; el campo `place_id` del video puede ser nulo en casos personales/experiencias y `related_place_id` apunta a un lugar ajeno sin reclamarlo. El backend deriva tenant del usuario, nunca del prompt. El motor de cuotas suma Free comercial y personal al presupuesto global existente. La cuenta personal no incluye RAG privado profesional ni WhatsApp comercial.

Vercel: gateway HTTP para descubrimiento (`api.public_feed`, `public_places`, `public_experiences`, comentarios y búsqueda), sesión anónima opaca HttpOnly/Secure/SameSite, validar `consume_visitor_content` antes de devolver contenido; no entregar todas las tarjetas/videos por anticipado. Revalidar usuario WhatsApp confirmado para acceso ilimitado. Prohibida service_role en navegador. RPC de listas/círculos/participación usan JWT Auth real y `auth.uid()`; funciones sensibles sólo backend. `public_feed` ya no tiene GRANT directo a anon/authenticated tras migración. Gate es regla de producto, no DRM: no bloquear reproductor YouTube ni prometer impedir borrado de cookies o compartir URL pública R2; firmar activos privados y validar acceso en cada solicitud.

Identidad: webhook de Evolution/n8n autentica evento entrante, remitente real y token de un solo uso; la sesión Auth se resuelve en POC (ver 16). Vercel/servidor conserva secretos y no permite confirmar por petición del navegador. Invitaciones se crean en base y se comparten por el usuario; no envío automático. Contexto privado: listas, notas, círculos, experiencias, activos y conversaciones no alimentan el RAG urbano. Consulta directa SQL con autorización por cada referencia y sin vectorizar automáticamente.
