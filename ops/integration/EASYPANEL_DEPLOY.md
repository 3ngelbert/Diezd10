# Diezd10 — Guía de despliegue dividido (Vercel + EasyPanel + Supabase)

> **Importante:** Actualizar el frontend en **Vercel** NO actualiza automáticamente el Gateway privado en **EasyPanel**. Ambos despliegues deben mantenerse sincronizados desde GitHub.

## 1. Base de datos Supabase (ejecutar primero)

1. Abrir el **SQL Editor** de Supabase del proyecto en producción.
2. Ejecutar el archivo `supabase_pending/10_video_pipeline_rpc.sql`.
3. Verificar que `api.save_video_pipeline_results` tenga `EXECUTE` únicamente para `service_role`.
4. Confirmar que las migraciones previas `05` a `09` siguen intactas (no recrear ni alterar `auth` ni `send-sms-hook`).

## 2. Gateway privado en EasyPanel

1. Apuntar el servicio de EasyPanel al repositorio `3ngelbert/Diezd10` (rama aprobada).
2. Usar compilación por **Dockerfile** (incluye **Node 22** + **FFmpeg** + `npm run build` + `npm start`).
3. Puerto interno: `3000`. Healthcheck HTTP: `GET /api/health`.
4. Configurar todas las variables de entorno privadas en EasyPanel (sin comillas ni espacios):
   - **Core & Auth**: `APP_URL=https://diezd10.com`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SEND_SMS_HOOK_SECRET`, `D10_SESSION_SECRET`, `D10_ALLOWED_ORIGIN=https://diezd10.com,https://www.diezd10.com,https://diezd10.vercel.app`, `D10_WHATSAPP_RECEIVER=524731000399`
   - **Cloudflare R2 (token exclusivo D10 para `d10-media-originals` y `d10-media-processed`)**: `D10_R2_ACCOUNT_ID`, `D10_R2_ACCESS_KEY_ID`, `D10_R2_SECRET_ACCESS_KEY`, `D10_R2_BUCKET_ORIGINALS=d10-media-originals`, `D10_R2_BUCKET_PROCESSED=d10-media-processed`
   - **IA y Audio**: `GROQ_API_KEY`, `D10_GROQ_TRANSCRIPTION_MODEL=whisper-large-v3-turbo`, `OPENROUTER_API_KEY`, `D10_OPENROUTER_MODEL`
   - **Respaldo OpenAI (opcional, apagado por defecto)**: `D10_OPENAI_FALLBACK_ENABLED=false`, `OPENAI_API_KEY`, `D10_OPENAI_MODEL`
   - **Límites de video**: `D10_VIDEO_MAX_UPLOAD_MB=100`, `D10_VIDEO_MAX_DURATION_SEC=180`
5. Validar en vivo:
   - `GET https://<tu-gateway-easypanel>/api/health` -> `readiness.privateProviders` debe reflejar `r2: true`, `groq: true`, `openrouter: true`.

## 3. CORS de Cloudflare R2 (para subida directa desde navegador)

En Cloudflare R2 -> bucket `d10-media-originals` -> Settings -> CORS Policy, permitir `PUT` y `GET` únicamente desde:
- `https://diezd10.com`
- `https://www.diezd10.com`
- `https://diezd10.vercel.app`

*(Si el navegador no puede completar el `PUT` directo a R2 por CORS, el cliente frontend cambia automáticamente a `POST /api/videos/upload-direct` sobre el Gateway de EasyPanel).*

## 4. Frontend en Vercel (`diezd10.com`)

1. En Vercel (Preview primero, antes de producción), configurar:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_API_BASE_URL=https://<tu-dominio-gateway-easypanel>` *(dejar vacío únicamente si Vercel sirve el mismo Gateway sin FFmpeg).*
2. Verificar que n8n (`WF22`) y `https://diezd10.com/api/auth/whatsapp/send-sms-hook` sigan apuntando al Gateway operativo antes de promover a `main`.
