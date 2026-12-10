# ARCHITECTURE — Diezd10

## 1. Visión general

Diezd10 es una aplicación React 19 + TypeScript + Vite + Tailwind CSS + Express Gateway API estructurada en dos entornos visibles y un módulo interno aislado de desarrollo:

1. **App Descubrimiento (consumidores)** (`workspace === 'mobile'`): envuelta en `PublicAppLayout` (`460px` máx. centrado en escritorio, full-viewport `100dvh` en móvil) con barra inferior fija solo-iconos (`MobileBottomNav`).
2. **D10 Business (anfitriones y organizaciones)** (`workspace === 'business'`): consola modular de escritorio/responsive con barra lateral de 9 secciones, selector de organización/perfil y control de roles y cuotas.
3. **D10 Admin (desarrollo)** (`workspace === 'admin'`): oculto en toda interfaz pública/comercial; únicamente accesible mediante `?d10_dev_admin=1`.

## 2. Arquitectura Frontend + Gateway API + Supabase

### Gateway API (`server.ts`, `api/index.ts`, `server/*`)
- **Doble runtime**: `server.ts` monta Express + Vite en desarrollo local (puerto `3000`); `api/index.ts` expone el Gateway como Vercel Function ESM (`includeFiles: "server/**"`).
- **Clientes Supabase separados (`server/supabaseAdmin.ts`)**:
  - `getSupabaseAdmin()`: utiliza `SUPABASE_SERVICE_ROLE_KEY` exclusivamente en servidor (`schema: 'api'`).
  - `createUserSupabaseClient(jwt)`: utiliza `SUPABASE_ANON_KEY` + Bearer JWT del usuario para respetar RLS en `my_*` y RPCs autenticados.
- **Autenticación WhatsApp Opción A (`/api/auth/whatsapp/*`)**:
  - `POST /api/auth/whatsapp/start`: soporta `intent: 'login' | 'signup'`. En `'login'` valida únicamente el teléfono (sin nombre ni `@usuario` ni filtración previa de existencia), genera reto `D10` + 64 hex (`sha256` en DB vía `api.begin_whatsapp_challenge_v2`), cookie `HttpOnly` `d10_wa_browser` (`SameSite=Lax` en top-level HTTPS, `SameSite=None; Partitioned` en iframe cross-site) y enlace `wa.me/524731000399`.
  - `GET /api/auth/whatsapp/status`: verifica estado del reto ligado a `d10_wa_browser`.
  - `POST /api/auth/whatsapp/send-sms-hook`: recibe el hook estándar de Supabase Auth, verifica firma `Standard Webhooks` sobre `rawBody`, cifra OTP con AES-256-GCM y calcula `otp_hash` SHA-256 sin enviar mensajes salientes.
  - `POST /api/auth/whatsapp/complete`: serializado con bloqueo single-flight por `(challengeId, browserHash)`, consulta `auth_intent`, emite boleto OTP (`api.issue_whatsapp_otp_ticket` intacto), ejecuta `signInWithOtp` (`shouldCreateUser: false` en `'login'`, rechazando cuentas inexistentes con `404 ACCOUNT_NOT_FOUND` tras validar WhatsApp), consume y verifica hash/descifrado del OTP interno, ejecuta `verifyOtp`, vincula o recupera identidad (`api.complete_whatsapp_identity`) y valida `my_profile` + `my_social_profile` antes de responder sesión.
- **Telemetría (`server/authTelemetry.ts`)**: registra las 15 etapas del flujo con `correlationId` sin PII ni secretos (en logs y opcionalmente en `private.whatsapp_auth_events` tras aplicar migración `07`).

### Frontend de consumidores (`src/App.tsx`, `src/components/mobile/*`, `src/services/visitorAuthService.ts`)
- **Recuperación tras recarga y cambio de app**: `visitorAuthService` guarda únicamente metadatos no sensibles en `d10_visitor_auth_v2` (el `whatsappUrl` con token permanece solo en memoria) y `App.tsx` + `RegistrationGateSheet.tsx` reanudan automáticamente desafíos activos al volver de WhatsApp (`focus`, `visibilitychange`, `pageshow`, `setInterval`) o recargar la pestaña.
- **Reproductor híbrido (`src/components/media/*`, `src/hooks/useYouTubePlayer.ts`)**: `D10MediaPlayer` abstrae `YouTubePlayer` (IFrame Player API) y `NativeVideoPlayer` (`<video>` HTML5).
- **Estudio audiovisual reutilizable (`src/components/studio/*` y `D10SpeechSheet`)** y **D10 Business (`src/components/business/*`)**: módulos locales/demo desacoplados mantenidos intactos.

## 3. Reglas de seguridad y separación de fronteras

- Ningún secreto (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SEND_SMS_HOOK_SECRET`, `D10_SESSION_SECRET`) ni `rawBody`/OTP/teléfono/token se expone al cliente ni en logs.
- WF22 en n8n confirma retos exclusivamente llamando a `api.confirm_whatsapp_challenge(p_token_hash, p_sender, p_event_id)`.
- El gate de 3 vistas (`api.consume_visitor_content` + cookie `d10_vs`) se aplica en el Gateway antes de entregar catálogo completo a visitantes no autenticados.
