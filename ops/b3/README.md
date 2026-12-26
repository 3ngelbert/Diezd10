# B3 de Diezd10: implementación privada en vista previa

Base GitHub `main`: `4dbd657357b99db48279d54ffcb6e35087245bc9`. No es un despliegue. Aplicar el parche en una rama de revisión; si AI Studio ya avanzó `main`, revisar diferencias y revalidar el parche antes de integrarlo. No aplicar B1/B2 de manera implícita.

## Qué trae el parche

| Componente | Funciona localmente | Dependencia antes de instalar |
|---|---|---|
| PUB-03 | Plan modular, metadata SHA/`/probe`, alcance del original, generación por versión; STT, traducción segmentada, SRT/VTT y texto opcional en borrador | Worker privado autorizado, `claim_processing_job_scoped`, reserva y diario duradero, hash persistente y R2 condicional de B1, SQL de persistencia y credencial Groq verificada. El journal del adaptador es una interfaz, no un servicio instalado. |
| PUB-04 | Adaptador TTS, versión aprobada, español/inglés, voces por lista autorizada, WAV binario inspeccionado y duración medida; subtítulos de narración requieren su propia alineación | Disponibilidad real de modelo, voces, formato WAV y presupuesto de OpenRouter; persistencia por idioma; etapa de alineación separada y revisión humana. No se elige una voz por defecto. |
| PUB-05 | Extensión del mismo d10-ffmpeg: `/probe-audio`, `/render`, `/thumbnail`; MP4 H.264/AAC 720×1280 con relleno, audio original/reemplazo/atenuación, subtítulos incrustados sólo si se proporcionan, portada JPEG básica como miniatura | Pruebas privadas con R2 y credencial existente; `logo`, portada compuesta y pantalla final siguen deshabilitados. Faltan retención, persistencia, limpieza y descarga firmada verificada. |
| D10 Speech | Prompt fijo, ocho campos, borrador y metadatos de modelo/prompt; lógica compartida con Publish, sin RAG público ni instrucciones ingresadas desde las fuentes | Lectura de hechos autorizados, guardar en `content.scripts` con actor y versión, reserva sólo para guiones nuevos y aprobación editorial duradera. |
| UI/Gateway | Endpoint nuevo de solo lectura `GET /api/publish/capabilities`; la UI consulta la misma procedencia y se cierra ante faltantes o error. `B3PublishIntent`/`B3JobStatus` son tipos propuestos, no rutas desplegadas. | Integrar handlers visibles sólo tras comprobación del entorno. Se preserva el modo demo local de edición. No expone n8n, R2 ni RPC privilegiadas. |

El paquete de inicio propone Groq `whisper-large-v3-turbo`, OpenRouter `google/gemini-3.5-flash-lite` para texto y `mistralai/voxtral-mini-tts-3-0` para voz. No se llamó a los proveedores ni se verificó costo, voces o modelo en cuenta. Los fixtures no representan credenciales ni voces válidas. El inventario de n8n muestra `OpenRouter account`, no una credencial que coincida por nombre con `Groq`; esto no prueba ausencia de otros nombres. Nunca enviar manuales ajenos, claves ni datos no consentidos al proveedor.

## Persistencia y presupuesto: contratos antes de habilitar

1. Ejecutar `verify-rag10.sql` en solo lectura. Comparar definiciones, grants, índices y catálogo. Las observaciones del ZIP y el SQL de v1.5 son la base del diseño, no una nueva inspección de producción. `PROPOSAL-original-stt.sql` es un candidato no ejecutado: reutiliza tres tablas, agrega identidad por asset/SHA/model y almacena texto y marcas en una transacción con el lease y los derechos del contenido. Requiere confirmar que el hash venga del manifiesto inmutable de B1, que el original pueda quedar `ready`, el orden de locks y permisos de `service_role`; no sirve para consumir o liberar cuotas. Las filas antiguas se dejan intactas. La persistencia de `no_audio` / `no_transcript`, traducciones, Speech y alineación no se incluye en ese candidato.
2. Usar `processing_jobs` con clave determinista por organización, sujeto, acción, idioma, hash, modelo y opciones. `journal.claim` debe revalidar autorización, consentimiento de procesamiento, plan, presupuesto, derechos del activo y exclusividad **antes** de la primera llamada; no debe devolver `claimed` a un segundo worker ni permitir repetir un trabajo de resultado incierto. Los resultados se consultan por estado. Un timeout del proveedor nunca se convierte en un reintento automático; archivar el estado incierto de manera duradera y conciliar API/ledger/R2 antes de liberar.
3. La cuota de originales con voz va en un recurso de período separado (nombre candidato: `voiceover_originals`), 0 / 2 / 4 para Free / Essential / Business. No cambia `original_seconds` ni habilita `voiceover`/ofertas. Una reserva por asset original dentro del período, independiente de la reserva por versión/idioma para síntesis; mantener las reservas de guiones y piezas por separado. Con las RPC del manual, la clave liberada **no** puede reutilizarse; el diseño final requiere un contador de intento controlado por el mismo lock del original, más un registro duradero de la reserva activa/consumida y del período, antes de reconcilación o regeneración. No usar segundos como aproximación al número de originales. La escritura de estas reglas y la política de regeneración no quedan instaladas.
4. R2 siempre privado, claves generadas por el servidor y escritura condicional, comprobación de hash/tamaño al releer, registro de artefactos ligado al lease antes de declarar éxito. No limpiar recursos de resultado incierto. Validar descarga firmada B1, retención Free 7 días / pago hasta 6 meses y la revocación/consentimiento de KNOW por separado.

## Contrato de red y comprobación agrupada

- El frontend debe mantener una sola subida a R2 por el circuito privado B1; no enviar archivos pesados a Vercel, ni llamar a n8n/Supabase privilegiado desde el navegador. Capacidad global no es una autorización: usar sesión Supabase, ID de organización, roles y cuotas verificados en servidor. Ocultar voz, acabado remoto y acciones comerciales no disponibles; no ofertar Growth/Premium. No hacer fallback silencioso a datos mock para una solicitud real.
- `d10-ffmpeg` conserva el token y el protocolo de v0.2.0. Los endpoints añadidos están cerrados por defecto. Sólo tras verificar la red privada del contenedor, usar `D10_B3_PRIVATE_MEDIA=1` en un entorno autorizado; nunca en Vercel pública. Los binarios usan framing acotado con longitudes y hash, sin URLs, rutas ni flags del cliente, sin shell y con temporales/timeout. No se creó otro servicio.
- Tras desplegar AI Studio: verificar commit y endpoint de capacidades; luego sesión y aislamiento cruzado, acceso revocado, cero IA cuando no hay pista, STT única con concurrencia y reuso, draft y aprobación, cuota incremental de dos idiomas, timeout/reconciliación, duración y marcas medidas, salida privada, descarga firmada y regresión de B1. No correr la tanda si falta una credencial, contrato, entorno o barrera. La documentación de catálogo, no una llamada facturable, es la única referencia preliminar de costos. No activar clientes ni publicación automática.

## Reproducir localmente

```sh
# Usar Node 22 y npm 10. No regenerar el lockfile.
npm ci --prefer-offline --no-audit
npm run lint
npm run build
node --test tests/b3-*.test.cjs
node --import tsx --test tests/b3-gateway.test.mts
PYTHONDONTWRITEBYTECODE=1 python3 tests/test_b3_ffmpeg.py
```

La segunda suite sustituye la autenticación externa por ninguna llamada y comprueba sólo el Gateway local y el fallback del cliente. Las pruebas JS de proveedores usan `fetch` simulado. La suite Python usa ffmpeg/ffprobe y medios sintéticos en localhost. No valida la imagen Docker de EasyPanel ni los servicios remotos.

### Conexión OpenRouter → FFmpeg (diagnóstico privado)
El adaptador usa MP3 de Voxtral, normaliza a PCM WAV mono 16 kHz en `/normalize-audio`, mide duración y huella en `/probe-audio` y permite mezclar por `/render`. Los WAV no se guardan en el journal SQL; si sólo queda la metadata, el worker requiere reconciliación y no sintetiza otra vez. La nueva ruta requiere el mismo token privado y `D10_B3_PRIVATE_MEDIA=1`. Desplegar tanto `d10-ffmpeg` como `d10-preview-worker` desde este código antes de verificar.
En consola privada de **d10-preview-worker**: `D10_VOICE_LINK_TEST=1 node ops/integration/check-voice-link.cjs`. Ejecutar una vez: una frase sintética, una llamada TTS con la clave existente, un MP4 negro de 8 segundos y ninguna escritura en R2/SQL. No lee datos de usuario; no equivale a activar la cola de voz. El resultado esperado tiene `status:"ok"`, duración medida y bytes del MP4. No repetir automáticamente en caso de respuesta ambigua.
La cuota se calcula con `voiceOriginalLimit`: floor(original_videos × 0.30), Free/personal_free 0 (2 originales); Essential 2 (8); Business 4 (16); Growth 7 (24). La consulta de Rag 10 mostró que las ofertas de pago no están disponibles, voiceover deshabilitado y el recurso de originales con voz todavía no existe. Antes de encolar TTS de usuario, instalar el recurso `voiceover_originals` y crear una reserva atómica por organización, activo original y período efectivo, con bloqueo de organización en `api.reserve_usage`, rechazo explícito para Free y sin incremento vía addons; almacenar reserva por original única para ES+EN y un presupuesto de síntesis por versión/lengua. Permitir sólo guion revisado e inmutable con SHA y alineación aprobada para subtítulos; no sustituir por transcripción cruda. No aplicar cambios comerciales o habilitar voz sólo por tener las claves. 
