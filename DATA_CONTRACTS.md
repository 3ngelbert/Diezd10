# DATA_CONTRACTS — Diezd10

Diezd10 combina persistencia real en **Supabase (esquema `api` + `core` + `private`)** a través del **Gateway API** para identidad, descubrimiento y biblioteca personal, junto con almacenes locales del navegador para estado de visitante, preferencias locales y herramientas de estudio aún desacopladas (`?demo=1` o módulos locales).

## 1. Contratos RPC y Vistas (Gateway <-> Supabase)

| Contrato | Esquema / Invocador | Propósito | Estado |
| --- | --- | --- | --- |
| `api.begin_whatsapp_challenge` | `service_role` (`/api/auth/whatsapp/start`) | Crea reto `D10` de registro con hash de token y hash de navegador (`10 min`) | Activo |
| `api.begin_whatsapp_challenge_v2` | `service_role` (`/api/auth/whatsapp/start`) | Crea reto `D10` explícito de `'login'` (sin nombre/`@usuario`) o `'signup'` | Migración `09` |
| `api.get_whatsapp_challenge_meta` | `service_role` (`/complete`) | Consulta `auth_intent` (`'login'` \| `'signup'`) ligado al navegador | Migración `09` |
| `api.close_whatsapp_challenge` | `service_role` (`/complete`) | Cierra desafío confirmado cuando `'login'` rechaza por `ACCOUNT_NOT_FOUND` | Migración `09` |
| `api.confirm_whatsapp_challenge` | `WF22` (`service_role` n8n) | Confirma reto tras recibir mensaje en WhatsApp `524731000399` | Activo (intacto) |
| `api.whatsapp_challenge_status` | `service_role` (`/status` y `/complete`) | Devuelve `pending`, `confirmed`, `consumed`, `expired` o `invalid` | Activo |
| `api.issue_whatsapp_otp_ticket` | `service_role` (`/complete`) | Emite boleto de 120s por teléfono/desafío (serializado en `07`, corrección `08` preservada) | Activo (`08`) |
| `api.store_whatsapp_internal_otp` | `service_role` (`/send-sms-hook`) | Almacena OTP AES-256-GCM + `otp_hash` ligado al boleto activo | Activo (`05`/`07`) |
| `api.consume_whatsapp_internal_otp_for_challenge` | `service_role` (`/complete`) | Consume OTP de un solo uso ligado al `challenge_id` exacto (fallback a `consume_whatsapp_internal_otp`) | Activo (`07`) |
| `api.complete_whatsapp_identity` | `service_role` (`/complete`) | En `'signup'` crea/recupera perfil sin duplicar; en `'login'` exige perfil verificado sin sobrescribir nombre ni `@usuario` | Activo / Actualizado (`09`) |
| `api.log_whatsapp_auth_event` | `service_role` (`authTelemetry.ts`) | Registra eventos sanitizados sin PII/secretos en `private.whatsapp_auth_events` | Activo (`07`) |
| `api.check_username_available` | `service_role` (`/username-available`) | Valida disponibilidad real de `@usuario` en `core.profiles` | Activo (`05`) |
| `api.consume_visitor_content` | `service_role` (`/api/feed`, `/api/places/:id`) | Aplica gate de 3 contenidos distintos para visitantes (`d10_vs`) | Activo |
| `api.my_profile`, `api.my_social_profile`, `api.my_personal_workspace` | `authenticated` (Bearer JWT) | Perfil verificado y workspace personal del usuario | Activo |

## 2. Claves de persistencia en navegador (`localStorage` & `IndexedDB`)

| Clave | Servicio | Propósito | Notas de seguridad |
| --- | --- | --- | --- |
| `d10_visitor_auth_v2` | `visitorAuthService.ts` | Estado de visitante (`viewedContentIds`), estado de flujo y metadatos no sensibles de reto pendiente (`challengeId`, `username`, `normalizedPhoneMasked`, `expiresAt`) | **Nunca** persiste el token `D10...` ni `whatsappUrl` real en `localStorage` |
| `d10_reactions_v2` (+ espejo `d10_liked_ids` / `d10_saved_ids`) | `reactionsService.ts` | Separación de `likedPlaceIds`, `likedContentIds` y `savedPlaceIds` | Local + sincronización nube autenticada |
| `d10_saved_places_meta_v2` | `collectionsCirclesService.ts` | Timestamps `savedAt` para ordenar descendentemente *Guardados recientemente* | Local real |
| `d10_personal_collections_v1` | `collectionsCirclesService.ts` | Colecciones personales privadas y notas privadas | Respaldado por `/api/me/collections` autenticado |
| `d10_discovery_circles_v1` | `collectionsCirclesService.ts` | Círculos, miembros `@usuario`, lugares compartidos y comentarios | Local + semilla demo |
| `d10_accessibility_evidences_v2` | `collectionsCirclesService.ts` | Evidencias aportadas por consumidores | Local real |
| `d10_comments_v1` / `d10_comment_reports_v1` | `commentsService.ts` | Comentarios y reportes | Respaldado por `/api/comments` cuando aplica |
| `d10_interface_preferences_v1` / `d10_discovery_preferences_v1` | `preferencesService.ts` | Preferencias de interfaz (11) y descubrimiento (9 categorías) | Sincronizado con `/api/me/preferences` |
| `d10_experience_profiles_v1` (+ `sessionStorage`) | `experienceProfilesService.ts` | Perfiles de experiencia guardados o temporales | Local real |
| `d10_permissions_quota_v1:<spaceId>` | `permissionsQuotaService.ts` | Consumo mensual idempotente por `spaceId` | Local real |
| `d10_studio_demo_preview_v1` | `permissionsQuotaService.ts` | Simulación DEMO de plan y asistentes compartidos | Solo `?demo=1` |
| `d10_videos_studio_v1:<spaceId>` + `IndexedDB: d10_studio_media_db_v1` | `videosStudioService.ts` | Proyectos de video locales, trim, `.srt` y blobs binarios | Local real (hasta 120 MB) |
| `d10_speech_studio_v1:<spaceId>` | `speechStudioService.ts` | Hilos de conversación, brief en 8 pasos y guiones locales | LLM/audio remotos pendientes |
| `d10_private_assistants_v1` / `d10_private_assistant_conv_v1:*` | `privateAssistantsService.ts` | Asistentes privados y documentos locales | LLM remoto pendiente |
| `d10_business_workspace_v2` | `businessOrganizationsService.ts` | Organizaciones, perfiles comerciales y sucursales B2B | Local real + semilla DEMO |
| `d10_playback_metrics_v1` | `playbackMetricsService.ts` | Watch time, umbral efectivo, completados y tasa de salto | Local real |

## 3. Reglas invariantes de negocio y seguridad

1. **Sin secretos en cliente**: Ninguna variable `VITE_*` contiene `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SEND_SMS_HOOK_SECRET` ni `D10_SESSION_SECRET`.
2. **Idempotencia de autenticación**: Múltiples llamadas simultáneas a `POST /api/auth/whatsapp/complete` para el mismo `(challengeId, browserHash)` se deduplican tanto en cliente como en Gateway y se serializan en SQL (migración `07`).
3. **Separación correo vs WhatsApp**: Las cuentas con correo sin confirmar WhatsApp nunca reciben `whatsapp_verified_at`.
4. **Integraciones externas desacopladas**: Ninguna llamada directa a Stripe, Evolution API, FFmpeg o LLMs se ejecuta desde el cliente.
