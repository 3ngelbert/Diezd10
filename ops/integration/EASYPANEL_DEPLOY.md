# Diezd10 — Guía definitiva de integración y despliegue MVP

## 1. Arquitectura de producción

| Capa | Plataforma / Servicio | URL / Identificador |
|---|---|---|
| Frontend Web (SPA Vite) | Vercel | `https://diezd10.vercel.app` (y `diezd10.com` / `www.diezd10.com` tras recuperación DNS) |
| Gateway API & Workers | EasyPanel | `https://diezd10-d10-gateway.m3mwdo.easypanel.host` |
| Servicio FFmpeg interno | EasyPanel (v0.5.2) | `http://diezd10_d10-ffmpeg:8000` |
| Base de datos, Auth y Vector | Supabase Rag 10 | `https://pcdlacldxbfgmqblgnbh.supabase.co` |
| Almacenamiento privado | Cloudflare R2 | `d10-media-originals`, `d10-media-processed` |
| Transcripción | Groq | `whisper-large-v3-turbo` (`D10_GROQ_KEY` / `GROQ_API_KEY`) |
| LLM, traducción y voz TTS | OpenRouter | `D10_OPENROUTER_KEY` / `OPENROUTER_API_KEY` |
| Embeddings RAG (1536 dims) | OpenAI | `text-embedding-3-small` (`D10_KNOW03_OPENAI_KEY` / `OPENAI_API_KEY`) |
| Automatizaciones | n8n (`WF22` + `WF26`) | `https://diezd10-n8n.m3mwdo.easypanel.host/webhook/wf26-importar` |
| Pagos (Modo Test) | Stripe Test | Llaves `sk_test_`/`rk_test_`, webhook `whsec_`, `D10_STRIPE_TEST_PRICE_MAP` |

---

## 2. Migraciones SQL pendientes (Supabase SQL Editor)

Preservar intactos `WF22`, `send-sms-hook`, y migraciones `05`, `07` y `09` ya aplicadas.
Ejecutar manualmente en orden:
1. `supabase_pending/10_video_pipeline_rpc.sql` (guardado transaccional del pipeline de video en PostgreSQL).
2. `supabase_pending/11_production_mvp_enablement.sql` (crea `private.d10_superadmins`, `api.is_superadmin(uuid)`, `api.admin_review_content(...)` y alinea `commerce.plan_limits` / `commerce.entitlements`).
3. Insertar el/los `user_id` reales del equipo en `private.d10_superadmins` y/o configurarlos en `D10_SUPERADMIN_USER_IDS`.
4. Verificar en Supabase si `api.consume_visitor_content` tenía límite `10` y ajustarlo a `3` para coincidir con Gateway y frontend.

---

## 3. Variables de entorno por servicio

### A. Vercel (Frontend)
Configurar **únicamente** variables públicas (`VITE_*`):
- `VITE_SUPABASE_URL="https://pcdlacldxbfgmqblgnbh.supabase.co"`
- `VITE_SUPABASE_ANON_KEY="<anon-key>"`
- `VITE_API_BASE_URL="https://diezd10-d10-gateway.m3mwdo.easypanel.host"`

Nunca colocar `SUPABASE_SERVICE_ROLE_KEY`, llaves de R2, Groq, OpenRouter, OpenAI, n8n o Stripe en Vercel `VITE_*`.

### B. EasyPanel — Gateway y Workers (`Dockerfile.integration`)
Configurar variables privadas en EasyPanel (referencia completa en `.env.example`):
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `D10_INTEGRATION_DATABASE_URL` (`sslmode=verify-full`), `D10_PUB02_READONLY_DATABASE_URL`
- `D10_ALLOWED_ORIGIN="https://diezd10.com,https://www.diezd10.com,https://diezd10.vercel.app"`
- `D10_SESSION_SECRET`, `SUPABASE_SEND_SMS_HOOK_SECRET`, `D10_WHATSAPP_RECEIVER="524731000399"`
- `D10_SUPERADMIN_USER_IDS`, `D10_SUPERADMIN_EMAILS`
- `D10_R2_ACCOUNT_ID`, `D10_R2_ACCESS_KEY_ID`, `D10_R2_SECRET_ACCESS_KEY`, `D10_R2_BUCKET_ORIGINALS`, `D10_R2_BUCKET_PROCESSED`
- `D10_GROQ_KEY`, `D10_OPENROUTER_KEY`, `D10_KNOW03_OPENAI_KEY`
- `D10_FFMPEG_PRIVATE_URL="http://diezd10_d10-ffmpeg:8000/"`, `D10_FFMPEG_SERVER_TOKEN`
- `D10_ADMIN_PRIVATE_INVOKER_URL="https://diezd10-n8n.m3mwdo.easypanel.host/webhook/wf26-importar"`, `D10_ADMIN_PRIVATE_INVOKER_HEADER`, `D10_ADMIN_PRIVATE_INVOKER_TOKEN`
- `D10_STRIPE_TEST_SECRET_KEY`, `D10_STRIPE_TEST_WEBHOOK_SECRET`, `D10_STRIPE_TEST_PRICE_MAP`, `D10_STRIPE_TEST_RETURN_ORIGIN="https://diezd10.vercel.app"`

---

## 4. Validación previa al despliegue

1. `npm ci && npm run lint && npm run build`
2. `npm run test:integration-local`
3. `npm run test:integration`
4. `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -p 'test_*.py'`
5. En el contenedor EasyPanel: `node --import tsx ops/integration/check-readiness.ts`
6. Promover la rama consolidada a `main` tras aprobar los checks críticos.

---

## 5. Recuperación de dominio `diezd10.com` y `www.diezd10.com` (Namecheap → Vercel)

Diagnóstico observado en DNS/HTTP:
- `diezd10.com` actualmente resuelve a `198.54.117.242` con aviso `failed-whois-verification.namecheap.com.` (suspensión temporal por verificación WHOIS de Namecheap).
- Mientras tanto, `https://diezd10.vercel.app` opera como origen web principal de Vercel.

Pasos exactos para restaurar `diezd10.com`:
1. Abrir el correo del titular del dominio en Namecheap y completar el enlace de verificación de contacto ICANN / WHOIS (o reenviarlo desde Domain List → Manage en Namecheap).
2. Esperar de 15 a 60 minutos tras validar WHOIS hasta que `failed-whois-verification.namecheap.com` desaparezca de `dig diezd10.com`.
3. Verificar registros DNS en Namecheap Advanced DNS apuntando a Vercel:
   - Tipo `A` | Host `@` | Valor `76.76.21.21`
   - Tipo `CNAME` | Host `www` | Valor `cname.vercel-dns.com.`
4. En Vercel → Project Settings → Domains, confirmar `diezd10.com` y `www.diezd10.com` en estado `Valid Configuration` con certificado SSL emitido.
