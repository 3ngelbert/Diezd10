# PROJECT_STATUS — Diezd10

Estado actual: **MVP-004 implementado en código — Autenticación real WhatsApp + Supabase Auth endurecida con telemetría de 15 etapas, recuperación post-recarga, control de concurrencia y compatibilidad móvil**.
Fecha de actualización: 2026-12-10.

## 1. Arquitectura implementada

1. **Gateway API y doble runtime (`server.ts` + `/api/index.ts` + `/vercel.json`) — MVP-002**:
   - `server.ts` expone el Gateway Express y monta Vite en desarrollo sobre puerto `3000` (con fallback SPA compatible con Express 5).
   - `api/index.ts` usa importaciones ESM explícitas (`.js`), inicialización perezosa tolerante a errores, normalización de rutas reescritas por Vercel (`__d10_path`) y respuesta JSON estructurada ante fallos inesperados sin provocar `FUNCTION_INVOCATION_FAILED`.
   - `vercel.json` declara explícitamente `functions["api/index.ts"].includeFiles = "server/**"` y preserva la subruta de `/api/(.*)` hacia `/api/index`.
   - `package.json` + `package-lock.json` unificados bajo `npm` (Node.js `22.x`).

2. **Autenticación real (WhatsApp Opción A + Correo electrónico) — actualizado en MVP-004**:
   - **WhatsApp Opción A**: `POST /api/auth/whatsapp/start` -> `wa.me/524731000399?text=...` (`D10` + 64 hex) -> polling estable `GET /api/auth/whatsapp/status` (con `focus`, `visibilitychange`, `pageshow` y recuperación tras recarga móvil) -> `POST /api/auth/whatsapp/send-sms-hook` (sin mensajes salientes) -> `POST /api/auth/whatsapp/complete` (single-flight lock, verificación de `otp_hash` en tiempo constante, verificación obligatoria de `my_profile` + `my_social_profile`) -> sesión Supabase Auth real.
   - **Cookies adaptativas (`server/security.ts`)**: `SameSite=Lax; Secure; HttpOnly` en navegación directa HTTPS (`https://diezd10.vercel.app`) para evitar descartes en Safari iOS / WebViews móviles, conservando `SameSite=None; Partitioned` en iframes cross-site.
   - **Telemetría sanitizada (`server/authTelemetry.ts`)**: trazabilidad completa de las 15 etapas del flujo con `correlationId` (`X-Correlation-Id`) sin registrar teléfonos, OTPs, tokens ni secretos.
   - **Correo electrónico**: `signUpWithEmail`, `signInWithEmail`, `resetPasswordWithEmail`, `resendEmailVerification` con Supabase Auth en `src/lib/supabaseClient.ts` y `POST /api/auth/email/sync-profile`.

3. **Descubrimiento público, compatibilidad, guardados, búsqueda y comunidad**:
   - `/api/feed`, `/api/places/:id`, `/api/search`, `/api/categories`, `/api/criteria`, `/api/places/:id/compatibility` conectados al frontend en `src/services/discoveryApiService.ts` y `src/App.tsx`.
   - Gate real de 3 vistas (`api.consume_visitor_content` + cookie `d10_vs`) con reanudación automática tras registrarse.
   - Rutas personales (`/api/me`, `/api/me/preferences`, `/api/me/collections*`, `/api/comments*`) ejecutadas exclusivamente con Bearer JWT del usuario.

4. **Revisión técnica y editorial de videos (`?test_videos=1`)**:
   - `src/components/review/VideoReviewView.tsx` + `GET /api/review-videos` prueban los 15 videos iniciales en borrador con YouTube IFrame Player API sin publicar nada automáticamente.

5. **Módulos intactos fuera de alcance**:
   - `D10 Business` (`src/components/business/*`) y `D10 Admin` (`src/components/admin/*`, accesible solo con `?d10_dev_admin=1`) conservados intactos.

## 2. Migraciones y configuración en Supabase / Vercel

- `/supabase_pending/05_otp_bridge_y_registro_correo.sql` — ejecutado en producción (según confirmación del propietario).
- `/supabase_pending/07_concurrencia_otp_y_auditoria_auth.sql` — **pendiente de ejecución manual en Supabase SQL Editor** (vincula `ticket_id` y `challenge_id` en `whatsapp_internal_otps`, serializa concurrencia por teléfono y agrega `private.whatsapp_auth_events` + `api.log_whatsapp_auth_event`; el Gateway opera de forma compatible tanto antes como después de aplicarla).
- `/supabase_pending/06_publicar_videos_aprobados_template.sql` — plantilla parametrizada para publicar videos aprobados manualmente.
- `/CONFIGURACION_PENDIENTE.md` y `/MVP-004_INFORME.md` — guía operativa de variables, verificación en producción y pruebas recomendadas.
