# MVP-004 — Informe técnico de corrección definitiva de autenticación WhatsApp + Supabase Auth

Fecha: 2026-12-10  
Proyecto: Diezd10 (`https://diezd10.vercel.app/`)

---

## 1. Diagnóstico de causa raíz (por qué hubo 9 desafíos, 2 confirmados y 0 boletos OTP)

La auditoría integral del flujo entre navegador, Gateway Express (`/api/auth/whatsapp/*`), Supabase (`05_otp_bridge_y_registro_correo.sql`), WF22 y Send SMS Hook reveló cinco causas convergentes que impedían llegar a `POST /api/auth/whatsapp/complete` y a `api.issue_whatsapp_otp_ticket`:

1. **Reinicio continuo del polling y closures obsoletas en `RegistrationGateSheet.tsx` + `App.tsx`**:
   - En `src/App.tsx`, las props `onUpdateSession` y `onClose` pasadas a `RegistrationGateSheet` eran funciones inline recreadas en cada renderizado.
   - En `src/components/mobile/RegistrationGateSheet.tsx`, `useEffect` de polling dependía de `checkPendingStatusOnce`, la cual dependía de `session` y `onUpdateSession`, destruyendo y recreando `setInterval(..., 3000)` en cada actualización de estado del padre. Además, el temporizador `establishingTimer` capturaba una referencia obsoleta de `session`.
2. **Pérdida de continuidad tras volver de WhatsApp o recargar la pestaña móvil**:
   - Al abrir `wa.me` en móvil, muchos navegadores suspenden o recargan la pestaña al regresar. Aunque `localStorage` (`d10_visitor_auth_v2`) restauraba `authState: 'awaiting-whatsapp'` y `pending.challengeId`, en `src/App.tsx` el modal `registrationGate.open` inicializaba siempre en `false`. Sin modal abierto, `RegistrationGateSheet` devolvía `null` y jamás consultaba `/api/auth/whatsapp/status` ni invocaba `/api/auth/whatsapp/complete`.
3. **Ocultamiento silencioso de errores de polling y falta de evento `pageshow`**:
   - `checkPendingStatusOnce` ejecutaba `if (!statusRes.ok || !statusRes.data) return;`, dejando la pantalla congelada en espera ante errores `4xx/5xx`, y no escuchaba `pageshow` (bfcache en Safari iOS y Android).
4. **Política rígida de cookie `d10_wa_browser`**:
   - `appendSetCookie` emitía siempre `SameSite=None; Partitioned` en HTTPS incluso en navegación directa (`https://diezd10.vercel.app/`), provocando rechazos o pérdida de `d10_wa_browser` en ciertos WebViews/Safari móviles.
5. **Ausencia de trazabilidad de etapas y bloqueo single-flight**:
   - No existía telemetría estructurada por etapa ni bloqueo single-flight en `/api/auth/whatsapp/complete` o control de concurrencia en `whatsapp_internal_otps` por `challenge_id`.

---

## 2. Archivos modificados y creados

| Archivo | Propósito |
| --- | --- |
| `/supabase_pending/07_concurrencia_otp_y_auditoria_auth.sql` | **Nuevo (pendiente de ejecución manual)**: agrega `ticket_id` y `challenge_id` en `private.whatsapp_internal_otps`, serializa `issue_whatsapp_otp_ticket` y `store_whatsapp_internal_otp` con `pg_advisory_xact_lock`, crea `api.consume_whatsapp_internal_otp_for_challenge` y la tabla/RPC sanitizada `private.whatsapp_auth_events` + `api.log_whatsapp_auth_event`. Mantiene intacto el contrato de WF22 (`api.confirm_whatsapp_challenge`). |
| `/server/authTelemetry.ts` | **Nuevo**: `getCorrelationId` y `recordAuthStageEvent` con registro JSON sanitizado para las 15 etapas (`whatsapp_start_success` .. `whatsapp_auth_error`) sin teléfonos, OTPs, tokens, cookies, JWTs ni secretos. |
| `/server/security.ts` | Agrega `isCrossSiteIframeRequest(req)`, adapta `appendSetCookie` a `SameSite=Lax; Secure; HttpOnly` en navegación directa HTTPS (manteniendo `SameSite=None; Partitioned` solo en iframes cross-site), agrega `constantTimeStringEqual` y exige versión `v1` en `verifyStandardWebhookSignature`. |
| `/server/gatewayApp.ts` | Agrega bloqueo single-flight por `(challengeId, browserHash)` en `/api/auth/whatsapp/complete`, verificación obligatoria en tiempo constante de `otp_hash` tras descifrar OTP, uso de `consume_whatsapp_internal_otp_for_challenge` con fallback transparente a `consume_whatsapp_internal_otp` (migración `05`), verificación obligatoria de `my_profile` + `my_social_profile` antes de responder sesión, cookie adaptativa y telemetría de las 15 etapas. |
| `/src/services/visitorAuthService.ts` | Agrega estado `'creating-profile'`, mantiene el `whatsappUrl` con token únicamente en memoria (saneando `d10_visitor_auth_v2` en `localStorage`), deduplica `completeWhatsAppAuth` en cliente, valida errores de `client.auth.setSession` y confirma sesión + perfil contra `/api/auth/session` y `/api/me`. |
| `/src/components/mobile/RegistrationGateSheet.tsx` | Estabiliza refs para eliminar reinicios de polling, escucha `focus`, `visibilitychange` y `pageshow`, consulta de inmediato al abrir/volver, expone errores de polling y permite reintentar cierre de sesión sin regenerar el desafío cuando ya fue confirmado, mostrando los 7 estados solicitados. |
| `/src/App.tsx` | Recupera automáticamente desafíos `awaiting-whatsapp` al iniciar tras recarga móvil (completando de inmediato si ya está `confirmed`, o reabriendo el flujo si sigue `pending`/`error`), deduplica `hydrateCloudAccountState` con `hydratePromiseRef`, protege estado de error ante rollback `SIGNED_OUT` y memoriza callbacks pasados a `RegistrationGateSheet`. |
| `/PROJECT_STATUS.md`, `/ARCHITECTURE.md`, `/DATA_CONTRACTS.md` | Documentación actualizada al estado real del Gateway, autenticación WhatsApp y migración incremental `07`. |

---

## 3. Contratos RPC preservados y endurecidos

- **WF22 intacto**: `api.confirm_whatsapp_challenge(p_token_hash, p_sender, p_event_id)` no fue alterado.
- **Compatibilidad dual `05` / `07`**:
  - `POST /api/auth/whatsapp/complete` intenta `api.consume_whatsapp_internal_otp_for_challenge(p_challenge, p_phone)` (migración `07`) y cae de forma automática a `api.consume_whatsapp_internal_otp(p_phone)` (migración `05`) si la función `07` aún no está instalada.
  - `authTelemetry.ts` invoca `api.log_whatsapp_auth_event` como mejor esfuerzo sin bloquear ni interrumpir el login si la migración `07` aún no se ejecuta.

---

## 4. Pruebas ejecutadas en este entorno (y separación frente a producción)

### Ejecutadas y aprobadas en el entorno local de trabajo:
1. **Compilación y tipos**:
   - `tsc --noEmit` (`lint_applet`): **aprobado** (0 errores).
   - `compile_applet` + `npm run build`: **aprobado** (bundle Vite generado limpiamente).
2. **Escaneo de secretos en bundle cliente (`dist/assets/*.js`)**:
   - Confirmado `CLEAN_JS_BUNDLE` (cero referencias a `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SEND_SMS_HOOK_SECRET`, `D10_SESSION_SECRET`, `service_role` o `whsec_`).
3. **Suite automatizada de Gateway, criptografía, webhook, cookies y concurrencia** (ejecutada con `npx tsx` contra `createGatewayApp()` en servidor HTTP efímero local con respuestas simuladas de Supabase en memoria):
   - Formato de token `D10` + 64 hex (`67` chars) y normalización E.164 (`521...` -> `+52...`).
   - Cifrado/descifrado AES-256-GCM de OTP y rechazo de payload alterado.
   - Verificación HMAC `Standard Webhooks`: firma válida aceptada; cuerpo alterado, timestamp expirado (`>300s`) y versión no `v1` rechazados con `401`.
   - Política de cookies: `SameSite=Lax` para host directo (`diezd10.vercel.app`) y `SameSite=None; Partitioned` para iframes cross-site.
   - Rutas Gateway sin configuración: `GET /api/health` -> `200`, `GET /api/me` -> `401`, `GET /api/feed` -> `503`.
   - Flujo E2E simulado: dos llamadas concurrentes simultáneas a `POST /api/auth/whatsapp/complete` se consolidaron vía single-flight llamando a `issue_whatsapp_otp_ticket` **una sola vez** y devolviendo `200`; una llamada posterior devolvió `409 CHALLENGE_CONSUMED`; desafío expirado devolvió `410 CHALLENGE_EXPIRED`; `otp_hash` corrupto fue rechazado con `502 OTP_INTEGRITY_FAILED`.
4. **Verificación del servidor de desarrollo (`127.0.0.1:3000`)**:
   - `GET /api/health` -> `HTTP 200` (`status: pending_configuration`).
   - `GET /api/feed` -> `HTTP 503` (`SERVICE_UNAVAILABLE`).

### No ejecutadas en este entorno (requieren despliegue real y credenciales de producción):
- Prueba en vivo sobre `https://diezd10.vercel.app/` contra Supabase Auth real, WF22 en n8n y Evolution API con el teléfono receptor `524731000399`.

---

## 5. Riesgos remanentes y acciones recomendadas para producción

1. **Aplicar manualmente `/supabase_pending/07_concurrencia_otp_y_auditoria_auth.sql`**:
   - Copiar y ejecutar el archivo en Supabase **SQL Editor** y correr la consulta de verificación incluida al final del archivo.
2. **Verificar resolución de remitente en WF22 (Evolution API)**:
   - Confirmar en ejecuciones reales de n8n que WF22 resuelve correctamente `@lid` o números mexicanos (`521` vs `52`) hacia `p_sender` E.164 al llamar a `api.confirm_whatsapp_challenge`.
3. **Redesplegar en Vercel con caché limpia**:
   - Subir los cambios a `main` y ejecutar un redeploy en Vercel (con **Redeploy** limpiando build cache).
   - Comprobar en **Vercel Environment Variables** que existan sin espacios extra: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SEND_SMS_HOOK_SECRET`, `D10_SESSION_SECRET`, `D10_WHATSAPP_RECEIVER=524731000399`, `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
4. **Verificación paso a paso en producción (`https://diezd10.vercel.app/`)**:
   - Abrir en navegador móvil/escritorio normal (sin `?demo=1`), consumir 3 videos o abrir **Continuar con WhatsApp**, iniciar registro y enviar el mensaje preparado a `524731000399` sin alterar el código `D10...`.
   - Volver a la pestaña de Diezd10 (con o sin recarga): comprobar que avanza por `WhatsApp confirmado -> Completando autenticación -> Creando perfil -> Sesión iniciada`.
   - Verificar en Supabase SQL Editor que existan registros en `private.whatsapp_otp_tickets`, `private.whatsapp_internal_otps` (`consumed_at IS NOT NULL`), `private.whatsapp_auth_challenges` (`consumed_at IS NOT NULL`), `auth.users`, `core.profiles` (`whatsapp_verified_at IS NOT NULL`) y `private.whatsapp_auth_events`, y confirmar en Vercel Logs la traza `[d10-auth-event]` con `X-Correlation-Id`.
