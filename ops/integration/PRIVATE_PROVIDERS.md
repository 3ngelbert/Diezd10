# Diezd10 — Integración de proveedores privados y pipeline de video

Este documento describe la integración de servicios privados del **Gateway privado de Diezd10** (`server/privateProviders.ts` y `server/videoPipeline.ts`).

## 1. Arquitectura y separación de entornos

- **Frontend web (Vercel / `diezd10.com`)**: React + Vite + Tailwind. Nunca contiene secretos de R2, Groq, OpenRouter, OpenAI ni `SUPABASE_SERVICE_ROLE_KEY`.
- **Gateway privado (EasyPanel / Node 22 + FFmpeg)**: Ejecuta `server.ts` -> `server/gatewayApp.ts`. Atiende `/api/auth/*`, `/api/feed`, `/api/me/*` y el pipeline audiovisual `/api/videos/*`.
- **Supabase**: Autenticación (WhatsApp + correo/contraseña) y persistencia mediante RPC `api.save_video_pipeline_results(...)` (migración `supabase_pending/10_video_pipeline_rpc.sql`, exclusiva para `service_role`).
- **n8n**: Mantiene intactos WF22 y el canal oficial de WhatsApp (`524731000399`).

## 2. Proveedores configurados

| Servicio | Variables de entorno | Uso |
|---|---|---|
| **Cloudflare R2** | `D10_R2_ACCOUNT_ID`, `D10_R2_ACCESS_KEY_ID`, `D10_R2_SECRET_ACCESS_KEY`, `D10_R2_BUCKET_ORIGINALS` (`d10-media-originals`), `D10_R2_BUCKET_PROCESSED` (`d10-media-processed`) | Almacenamiento privado con firma AWS Signature V4 y URLs firmadas temporales (30–900s). Usar token exclusivo con permisos **Object Read & Write** únicamente sobre ambos buckets D10. |
| **Groq** | `GROQ_API_KEY`, `D10_GROQ_TRANSCRIPTION_MODEL` (`whisper-large-v3-turbo`), `D10_GROQ_MAX_AUDIO_BYTES` | Transcripción de audio extraído por FFmpeg (`verbose_json` con segmentos y marcas de tiempo). Límite duro 25 MB. |
| **OpenRouter** | `OPENROUTER_API_KEY`, `D10_OPENROUTER_MODEL`, `D10_OPENROUTER_MAX_TOKENS` | Análisis estructurado en JSON del transcript hacia ficha de lugar, accesibilidad, etiquetas y borrador editorial. |
| **OpenAI (respaldo)** | `D10_OPENAI_FALLBACK_ENABLED` (`false` por defecto), `OPENAI_API_KEY`, `D10_OPENAI_MODEL` | Respaldo opcional desactivado por defecto; sólo actúa si `D10_OPENAI_FALLBACK_ENABLED=true` y el job lo autoriza explícitamente. |

## 3. Flujo de 11 etapas (`/api/videos/*`)

1. Recibir video subido (`POST /api/videos/upload-url` + `PUT` a R2, o `POST /api/videos/upload-direct`) o enlace HTTPS seguro (`POST /api/videos/jobs` con protección SSRF).
2. Registrar trabajo con aislamiento por propietario (`user-{uuid}` o `org-{uuid}` verificada).
3. Almacenar archivo original en bucket privado `d10-media-originals`.
4. Inspeccionar y transcodificar con **FFmpeg / FFprobe** (`libx264`, `yuv420p`, `-movflags +faststart`, escala máx. `1280px`).
5. Extraer pista de audio MP3 mono 16 kHz / 64 kbps.
6. Transcribir mediante **Groq** con segmentos de tiempo.
7. Analizar transcripción mediante **OpenRouter** (con defensa contra inyección de instrucciones).
8. Generar objeto JSON estructurado validado.
9. Guardar resultados en **Supabase** (`content.content_items`, `content.media_assets` privados, `content.processing_jobs`, `content.transcriptions`, `content.caption_tracks`, `content.caption_segments`).
10. Almacenar video procesado en bucket privado `d10-media-processed` y firmar URL temporal `GET`.
11. Entregar estado, transcripción, subtítulos y URL temporal al estudio de Diezd10.

## 4. Pruebas locales

```bash
npm run test:integration
```
