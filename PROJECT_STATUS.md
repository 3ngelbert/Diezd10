# PROJECT_STATUS — Diezd10

Estado actual: **Fase de Integración del Backend y Lanzamiento del MVP implementada en código (Gateway API + Supabase Auth + Descubrimiento real + Revisión `?test_videos=1`)**.
Fecha de actualización: 2026-12-10.

## 1. Arquitectura implementada en esta iteración

1. **Gateway API y doble runtime (`server.ts` + `/api/index.ts` + `/vercel.json`)**:
   - `server.ts` expone el Gateway Express y monta Vite en desarrollo sobre puerto `3000`.
   - `api/index.ts` exporta `createGatewayApp()` para funciones serverless de Vercel bajo `/api/*` con reescrituras en `vercel.json` y `Referrer-Policy: strict-origin-when-cross-origin`.
   - `server/gatewayApp.ts` implementa validación de `Origin`, limitación de tasa en memoria, cookies `HttpOnly; Secure; SameSite=None; Partitioned`, cifrado AES-256-GCM para el puente OTP, verificación Standard Webhooks y manejo limpio de errores en español.

2. **Autenticación real (WhatsApp Opción A + Correo electrónico)**:
   - **WhatsApp Opción A**: `POST /api/auth/whatsapp/start` -> `wa.me/524731000399?text=...` (`D10` + 64 hex) -> polling `GET /api/auth/whatsapp/status` -> `POST /api/auth/whatsapp/send-sms-hook` (sin mensajes salientes) -> `POST /api/auth/whatsapp/complete` -> sesión Supabase Auth real.
   - **Correo electrónico**: `signUpWithEmail`, `signInWithEmail`, `resetPasswordWithEmail`, `resendEmailVerification` con Supabase Auth en `src/lib/supabaseClient.ts` y `POST /api/auth/email/sync-profile` separando honestamente cuentas de correo (`WhatsApp pendiente`) frente a identidad verificada por WhatsApp.

3. **Descubrimiento público, compatibilidad, guardados, búsqueda y comunidad**:
   - `/api/feed`, `/api/places/:id`, `/api/search`, `/api/categories`, `/api/criteria`, `/api/places/:id/compatibility` conectados al frontend en `src/services/discoveryApiService.ts` y `src/App.tsx`.
   - Gate real de 3 vistas (`api.consume_visitor_content` + cookie `d10_vs`) con reanudación del contenido tras registrarse.
   - Rutas personales (`/api/me`, `/api/me/preferences`, `/api/me/collections*`, `/api/comments*`) ejecutadas exclusivamente con Bearer JWT del usuario.
   - Sin fallback silencioso a fixtures locales en producción: si falta configuración o `api.public_feed` tiene 0 registros publicados, la interfaz muestra un estado claro de configuración o catálogo vacío con botón de reintento (`?demo=1` permanece aislado para demostración local).

4. **Revisión técnica y editorial de videos (`?test_videos=1`)**:
   - `src/components/review/VideoReviewView.tsx` + `GET /api/review-videos` prueban los 15 videos iniciales en borrador con YouTube IFrame Player API, registran códigos reales de error (`100`, `101`, `150`, `153`, etc.) y separan la aprobación editorial manual de la disponibilidad técnica sin publicar nada automáticamente.

5. **Módulos intactos fuera de alcance**:
   - `D10 Business` (`src/components/business/*`) y `D10 Admin` (`src/components/admin/*`, accesible solo con `?d10_dev_admin=1`) conservados intactos.
   - Subsistemas fuera de alcance (WF26 DENUE, FFmpeg/R2 worker, TTS neuronal, asistentes RAG, Stripe, OAuth social) mantenidos sin cambios ni simulaciones ocultas.

## 2. Migraciones y configuración pendientes de ejecución manual

- `/supabase_pending/05_otp_bridge_y_registro_correo.sql` — listo para revisar y ejecutar en Supabase SQL Editor.
- `/supabase_pending/06_publicar_videos_aprobados_template.sql` — plantilla parametrizada para publicar únicamente videos aprobados tras revisar `?test_videos=1`.
- `/CONFIGURACION_PENDIENTE.md` — lista de variables de entorno en Vercel, Phone Auth + Send SMS Hook en Supabase y verificación de `WF22`.
