# PROJECT_STATUS — Diezd10

Estado actual: **MVP-004.1 implementado en código — Inicio de sesión real para usuarios existentes (`Iniciar sesión` / `Registrarse`) vía WhatsApp (`shouldCreateUser: false`) y correo electrónico sobre la infraestructura activa**.
Fecha de actualización: 2026-12-10.

## 1. Arquitectura implementada

1. **Gateway API y doble runtime (`server.ts` + `/api/index.ts` + `/vercel.json`) — MVP-002**:
   - `server.ts` expone el Gateway Express y monta Vite en desarrollo sobre puerto `3000` (con fallback SPA compatible con Express 5).
   - `api/index.ts` usa importaciones ESM explícitas (`.js`), inicialización perezosa tolerante a errores, normalización de rutas reescritas por Vercel (`__d10_path`) y respuesta JSON estructurada ante fallos inesperados sin provocar `FUNCTION_INVOCATION_FAILED`.
   - `vercel.json` declara explícitamente `functions["api/index.ts"].includeFiles = "server/**"` y preserva la subruta de `/api/(.*)` hacia `/api/index`.
   - `package.json` + `package-lock.json` unificados bajo `npm` (Node.js `22.x`).

2. **Autenticación real (WhatsApp Opción A login + registro y Correo electrónico) — actualizado en MVP-004.1**:
   - **WhatsApp Opción A**: `POST /api/auth/whatsapp/start` acepta `intent: 'login' | 'signup'`. En `login` solicita únicamente el teléfono, inicia reto con `api.begin_whatsapp_challenge_v2` sin filtrar existencia previa y abre `wa.me/524731000399` con mensaje compatible con WF22. En `POST /api/auth/whatsapp/complete`, resuelve `auth_intent`, preserva intacto `api.issue_whatsapp_otp_ticket` (corrección `08`), usa `shouldCreateUser: false` en `login`, rechaza teléfonos sin cuenta tras verificar WhatsApp con `404 ACCOUNT_NOT_FOUND` y conserva intactos UUID, nombre y `@usuario` existentes.
   - **Interfaz de acceso (`RegistrationGateSheet`, `UserProfileTabView`, `App.tsx`)**: dos pestañas (`Iniciar sesión` y `Registrarse`) visibles en el gate de 3 contenidos, en Perfil cuando no hay sesión activa y tras cerrar sesión.
   - **Cookies adaptativas (`server/security.ts`)**: `SameSite=Lax; Secure; HttpOnly` en navegación directa HTTPS (`https://diezd10.vercel.app`) para evitar descartes en Safari iOS / WebViews móviles, conservando `SameSite=None; Partitioned` en iframes cross-site.
   - **Telemetría sanitizada (`server/authTelemetry.ts`)**: trazabilidad completa de las 15 etapas del flujo con `correlationId` (`X-Correlation-Id`) sin registrar teléfonos, OTPs, tokens ni secretos.
   - **Correo electrónico**: `signUpWithEmail`, `signInWithEmail`, `resetPasswordWithEmail`, `resendEmailVerification` con Supabase Auth en `src/lib/supabaseClient.ts` y `POST /api/auth/email/sync-profile`.

3. **Descubrimiento público, compatibilidad, guardados, búsqueda y comunidad**:
   - `/api/feed`, `/api/places/:id`, `/api/search`, `/api/categories`, `/api/criteria`, `/api/places/:id/compatibility` conectados al frontend en `src/services/discoveryApiService.ts` y `src/App.tsx`.
   - Gate real de 3 vistas (`api.consume_visitor_content` + cookie `d10_vs`) con reanudación automática tras iniciar sesión o registrarse.
   - Rutas personales (`/api/me`, `/api/me/preferences`, `/api/me/collections*`, `/api/comments*`) ejecutadas exclusivamente con Bearer JWT del usuario.

4. **Revisión técnica y editorial de videos (`?test_videos=1`)**:
   - `src/components/review/VideoReviewView.tsx` + `GET /api/review-videos` prueban los 15 videos iniciales en borrador con YouTube IFrame Player API sin publicar nada automáticamente.

5. **Módulos intactos fuera de alcance**:
   - `D10 Business` (`src/components/business/*`) y `D10 Admin` (`src/components/admin/*`, accesible solo con `?d10_dev_admin=1`) conservados intactos.

## 2. Migraciones y configuración en Supabase / Vercel

- `/supabase_pending/05_otp_bridge_y_registro_correo.sql`, `07_concurrencia_otp_y_auditoria_auth.sql` y corrección `08` — ejecutados en producción (según confirmación del propietario).
- `/supabase_pending/09_inicio_sesion_usuarios_existentes.sql` — **pendiente de ejecución manual en Supabase SQL Editor** (agrega `auth_intent` en `private.whatsapp_auth_challenges`, `api.begin_whatsapp_challenge_v2`, `api.get_whatsapp_challenge_meta`, `api.close_whatsapp_challenge` y soporte de `login` en `api.complete_whatsapp_identity` sin sobrescribir la corrección `08`).
- `/supabase_pending/06_publicar_videos_aprobados_template.sql` — plantilla parametrizada para publicar videos aprobados manualmente.
- `/CONFIGURACION_PENDIENTE.md`, `/MVP-004_INFORME.md` y `/MVP-004_1_INFORME.md` — guía operativa de variables, verificación en producción y reporte MVP-004.1.
