# CONFIGURACION_PENDIENTE — Diezd10 MVP

Lista operativa de pasos manuales necesarios en **Vercel**, **Supabase** y **n8n (WF22)** para activar la operación completa en producción (`https://diezd10.vercel.app/`).

---

## 1. Variables de entorno en Vercel

Configurar en **Vercel -> Project Settings -> Environment Variables** (sin exponer secretos en `VITE_*`):

### Variables públicas (Frontend / Vite — incluidas en el bundle del navegador)
- `VITE_SUPABASE_URL` — URL del proyecto Supabase (ej. `https://<project-ref>.supabase.co`).
- `VITE_SUPABASE_ANON_KEY` — Clave pública `anon` de Supabase.
- `VITE_API_BASE_URL` — Opcional si el Gateway corre en el mismo dominio Vercel; dejar vacío para usar rutas relativas `/api/*`.

### Secretos y configuración exclusiva del servidor (Gateway API / Vercel Functions — NUNCA usar prefijo `VITE_`)
- `SUPABASE_URL` — URL del proyecto Supabase.
- `SUPABASE_ANON_KEY` — Clave pública `anon` para instanciar clientes por usuario / Auth OTP.
- `SUPABASE_SERVICE_ROLE_KEY` — Clave privada `service_role` (obligatoria para `api.public_feed`, `api.consume_visitor_content`, `api.begin_whatsapp_challenge` y puente Send SMS Hook).
- `SUPABASE_SEND_SMS_HOOK_SECRET` — Secreto generado por Supabase Auth en el Send SMS Hook (formato `v1,whsec_<base64>`).
- `D10_SESSION_SECRET` — Secreto aleatorio largo (>= 32 bytes hex/base64) usado para cifrar OTPs temporales con AES-256-GCM.
- `D10_WHATSAPP_RECEIVER` — Número oficial de WhatsApp receptor sin `+` (por defecto `524731000399`).
- `D10_ALLOWED_ORIGIN` — Origen permitido adicional separado por coma si aplica (ej. `https://diezd10.vercel.app`).
- `D10_REVIEW_ACCESS_KEY` — Opcional: clave privada para proteger `/?test_videos=1` (`GET /api/review-videos?key=...`).

### Configuración recomendada en Vercel Build & Runtime
- **Node.js Version**: `22.x` (fijado en `package.json` `engines.node` y `.nvmrc`).
- **Package Manager / Lockfile**: `npm` con `package-lock.json` único (`bun.lock` eliminado para evitar desincronización).
- **Install Command**: dejar predeterminado (`npm install` / `npm ci`).
- **Redespliegue tras MVP-002**: en Vercel -> **Deployments -> Redeploy**, marcar **Clear Build Cache** si existía caché previo del lockfile desactualizado.

---

## 2. Scripts SQL pendientes en Supabase

Ejecutar manualmente en **Supabase SQL Editor** en orden:

1. `/supabase_pending/05_otp_bridge_y_registro_correo.sql`
   - Crea `private.whatsapp_otp_tickets` y `private.whatsapp_internal_otps` con RLS estricto (`service_role` únicamente).
   - Crea `api.issue_whatsapp_otp_ticket`, `api.store_whatsapp_internal_otp`, `api.consume_whatsapp_internal_otp`, `api.check_username_available` y `api.register_email_profile`.
2. Revisar videos en `https://<tu-dominio>/?test_videos=1` antes de publicar nada.
3. Aplicar `/supabase_pending/06_publicar_videos_aprobados_template.sql` **únicamente** para los videos cuya reproducción en iframe y derechos editoriales hayan sido aprobados.

---

## 3. Configuración de Supabase Auth (WhatsApp Opción A + Correo)

1. **Phone Auth**:
   - En **Supabase Dashboard -> Authentication -> Providers -> Phone**, habilitar **Enable Phone provider** (requerido para `signInWithOtp({ phone })` / `verifyOtp({ type: 'sms' })`).
   - En **Authentication -> Hooks**, activar **Send SMS Hook**:
     - Tipo: **HTTPS**
     - URL: `https://diezd10.vercel.app/api/auth/whatsapp/send-sms-hook`
     - Copiar el **Hook Secret** (`v1,whsec_...`) y guardarlo en Vercel como `SUPABASE_SEND_SMS_HOOK_SECRET`.
   - Este hook NO envía SMS ni mensajes salientes de WhatsApp: intercepta el OTP en `api.store_whatsapp_internal_otp` únicamente si existe un reto confirmado con `WF22`, y responde `{}` HTTP 200.
2. **Email Auth**:
   - En **Authentication -> URL Configuration**:
     - **Site URL**: `https://diezd10.vercel.app`
     - **Redirect URLs**: añadir `https://diezd10.vercel.app/**` y `http://localhost:3000/**`.
   - Verificar plantilla de confirmación y recuperación de contraseña en **Authentication -> Email Templates**.

---

## 4. Verificación de WF22 (n8n + Evolution API)

Confirmar en el flujo `Diezd10 - Recepción de verificación WhatsApp` (`WF22`):
- El webhook escucha mensajes entrantes de texto desde Evolution API hacia `524731000399`.
- Extrae exactamente el token `D10` + 64 hex (`D10[0-9a-f]{64}`) con `sha256` en lowercase.
- Llama a `api.confirm_whatsapp_challenge(p_token_hash, p_sender, p_event_id)` con el número remitente real (`sender`) entregado por WhatsApp y un `event_id` único para idempotencia.
- Nunca confía en un número escrito manualmente dentro del texto del mensaje.

---

## 5. Checklist de pruebas post-configuración

1. `GET https://diezd10.vercel.app/api/health` responde `{ ok: true, data: { status: "ready" } }`.
2. Abrir `/?test_videos=1`, probar los 15 videos de YouTube, anotar códigos de error (`101`, `150`, `153`, etc.) y ejecutar `06_publicar_videos_aprobados_template.sql` solo para los autorizados.
3. Navegar en modo visitante en `https://diezd10.vercel.app/`: comprobar 3 contenidos gratuitos y bloqueo del 4.º con ventana de registro.
4. Registrar cuenta por **WhatsApp Opción A**: abrir `wa.me`, enviar mensaje generado y confirmar redirección automática a sesión Supabase Auth real con insignia `WhatsApp verificado`.
5. Registrar cuenta por **Correo electrónico**: confirmar correo en bandeja, iniciar sesión y comprobar insignia `Correo activo · WhatsApp pendiente`.
