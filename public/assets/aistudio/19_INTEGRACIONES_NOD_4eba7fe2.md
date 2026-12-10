# 19 — Plan ejecutable de integraciones para Nod
**Orden obligatorio por dependencias, no ejecutar todo en un turno.** Cada bloque termina con diff, pruebas, evidencia, riesgos y siguiente tarea. No usar producción como entorno de prueba; no ejecutar DDL, enviar mensajes ni cobrar sin autorización expresa. El código real, contratos SQL y decisiones vigentes prevalecen sobre nombres de endpoints propuestos.

| ID | Bloque / fase | Entrega y puerta de salida |
|---|---|---|
| INF-00 | Auditoría / 1 | Revisar repo, git status/log, ARCHITECTURE.md/DATA_CONTRACTS.md, package scripts; matriz de contratos (18 y 20); build/lint; no editar todavía. |
| INF-01 | Supabase / 1 | Clientes server/browser separados; schema api, tipos, variables .env.example sin valores; comprobar SQL de verificación en entorno autorizado, 97 tablas esperadas y RLS. Gateway de lectura público y privado; no exponer service_role. |
| INF-02 | Auth / 1 | POC opción A con entorno aislado: desafío, webhook entrante, OTP interno y sesión legítima. No activar registro real hasta pasar pruebas de abuso, replay, teléfono equivocado, expiración, recuperación y dos identidades. |
| INF-03 | Descubrimiento / 1 | Gateway feed/perfil/evidencias/compatibilidad, contador combinado 3, cookie anónima firmada y hash, estados loading/error/empty. Pruebas repetición y cuarto contenido, links compartidos, no bloquear player YouTube. |
| INF-04 | Social / 1 | Colecciones, círculos, invitaciones manuales, comentarios públicos/contextuales, notas; probar usuario A/B, revocación y separación del RAG. |
| INF-05 | R2 y worker / 1 | URLs presignadas, subida directa, objetos privados, validación FFprobe y FFmpeg, cola y retención. Procesar vídeo prueba de 60 s; no binarios por n8n/Vercel; pruebas retry, tamaño, MIME, expiración y acceso cruzado. |
| INF-06 | Speech/LLM/STT / 1 | Guion 8 piezas, transcripción y subtítulos, revisión/descarga, costes, idempotencia; asistente urbano con búsqueda híbrida, evidencia y abstención. TTS voz en off desactivado hasta fase 2. |
| INF-07 | Planes/cuotas / 1 | Adaptar motor UI al catálogo y consumo real; reservar y finalizar cuotas atómicas por workspace/request key; Free/Essential únicamente activos tras verificar requisitos. Ensayar concurrencia y fallos; cuota personal y comercial separadas. |
| INF-08 | Moderación/Admin / 1 | WF21 cola revisión pública, hallazgos versionados; moderación contextual separada; Admin autorización servidor y auditoría. Ninguna aprobación automática por IA. |
| INF-09 | Business y sucursales / 1 | Claims, roles, organización activa, panel real, VIDEOS/SPEECH/RESULTADOS, no métricas falsas; pruebas dos organizaciones, múltiples sucursales, propietario/editor/lector. |
| INF-10 | Stripe / 1 | Test mode, checkout server, contrato, webhook firma/idempotencia, reconciliación, portal y cancelación; no dar permisos por redirect; activar Essential sólo tras aprobación fiscal y pruebas. |
| INF-11 | Fase 2 | Experiencias, preferencias ampliadas, voz off 30%, OAuth/publicación, Business privado, Growth y Personal Premium paridad; migración nueva revisada, no modificar scripts instalados. |
| INF-12 | Piloto / 1 y 2 | Preview y regresión, aislamiento, accesibilidad, costes, monitorización y rollback; checklist por fase antes de habilitar producción. |

## Contrato de implementación transversal
- Usar adaptadores/servicios y conservar componentes. Feature flags server-side y estado explícito `demo`, `loading`, `ready`, `unavailable`, `error`; no fallback a fixtures para operaciones reales fallidas.
- Configuración propuesta (adaptar prefijos al framework existente): SUPABASE_URL, SUPABASE_ANON_KEY (o publishable), SUPABASE_SERVICE_ROLE_KEY sólo server, EVOLUTION_URL/API_KEY/INSTANCE, WA_WEBHOOK_SECRET, AUTH_HOOK_SECRET, N8N_BASE_URL/WEBHOOK_SECRET, R2_ACCOUNT_ID/BUCKET/ACCESS_KEY_ID/SECRET_ACCESS_KEY, WORKER_URL/SECRET, LLM/STT/TTS_API_KEY, STRIPE_SECRET_KEY/WEBHOOK_SECRET, PUBLIC_APP_URL. No imprimir valores ni usar prefijos VITE/NEXT_PUBLIC para secretos. Registrar nombres, propietario, entorno y rotación; no pedir al usuario pegar claves en chat.
- Operaciones privadas con JWT real del usuario para preservar auth.uid(); service_role sólo tareas privilegiadas y gateway público con autorización explícita. No consultar vista `my_*` con service_role esperando identidad de usuario. No abrir grants globales para resolver 403.
- CORS origen permitido, cookies HttpOnly/Secure/SameSite apropiado, CSRF en mutaciones, rate limits, validación de entradas, logs sin tokens/PII, idempotencia, auditoría y errores sin revelar detalles.
- n8n orquesta trabajos y callbacks autenticados, no cada click. No exponer editor n8n ni webhooks privilegiados; cola reintentos limitados y reconciliación. R2 no es acceso público por defecto.

## POC Auth — condiciones de seguridad
Desafío criptográficamente aleatorio y hash, navegador ligado, expiración, sólo mensajes entrantes directos; autenticar origen de webhook por mecanismo disponible (si falta firma, gateway privado con secreto y controles adicionales). Descartar fromMe/grupos/eventos repetidos. Extraer remitente real, normalizar E.164, México +52/521; LID únicamente con mapeo confiable. El texto no prueba identidad. Hook interno sólo acepta solicitud servidor autorizada correlacionada con desafío confirmado, número, finalidad y usuario; impedir capturar OTP de otras rutas, carreras y replay. OTP nunca en logs, navegador ni respuesta pública. Confirmar sesión con verifyOtp y finalizar identidad con RPC; entregar sesión únicamente al navegador vinculado. No usar UUID local como autenticación. Si falla POC, deshabilitar acceso privado real y documentar bloqueo; no activar contraseña técnica u otro proveedor sin decisión. No enviar mensajes salientes Evolution.

## Cierre por bloque
Registrar ID, commit, archivos, configuración sin valores, contratos reales, pruebas ejecutadas/salidas, pruebas no realizadas, estado, riesgos, rollback y siguiente bloque. Pedir autorización sólo para acciones externas o destructivas. No prometer background work.
