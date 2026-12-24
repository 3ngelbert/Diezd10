# Integración privada B1–B4 · 17 diciembre 2026

Código para la rama de revisión. No se ejecutó ninguna migración, proveedor de IA, publicación, cobro, envío de WhatsApp ni trabajo remoto. Sólo se guardaron cambios de seguridad en el borrador WF26 existente en n8n. La base Rag 10 se consultó en modo de lectura para comprobar firmas, columnas y restricciones. El frontend permanece en su rama existente hasta el despliegue agrupado.

## Componentes

| Componente | Conexión implementada | Requisito de instalación |
|---|---|---|
| PUB-02 | Router movido antes del 404, upload y estado privados, cliente para la vista de Business | Gateway en red EasyPanel, credenciales R2 y FFmpeg existentes, invocador PUB-01 privado; habilitar sólo en host que soporte tamaño y duración de la carga |
| RAG Diezd10 | /api/integration/discover usa api.know04_hybrid, identidad real, preferencias consentidas y filtro estricto. Meta comparte el mismo recuperador. Máximo 3 tarjetas por consulta. | Credencial de servidor y conexión DB de lectura para preferencias; revisión editorial de fuentes. Búsqueda léxica de operador; no hay recurso de cuota pública de embeddings de búsqueda instalado. |
| KNOW-03 | /knowledge/prepare usa los RPC instalados know03_prepare y know03_store, leases y un lote de hasta 16 embeddings; no activa contenido | Invocador/credencial OpenAI existente, mapear al entorno de servidor autorizado. Usar un único invocador de KNOW-03, no ejecutar simultáneamente el flujo n8n existente y la ruta para el mismo lote. |
| Activación editorial | /knowledge/activate vuelve a comprobar fuente autorizada, último documento y hash, embeddings completos, y activa/supersede en transacción | Operador editorial autorizado, revisión de la función, rol DB con permisos mínimos y prueba de revocación. No activar sin revisión del documento concreto. |
| Admin | Formulario URL y ciudad, cola idempotente, worker envía candidato a invocador n8n existente y guarda revisión | Contrato WF26 v0.3.1 confirmado en editor n8n; se retiró la credencial incorrecta FFmpeg del nodo Exa y se deshabilitaron ambos formularios sin autenticación en el borrador n8n; falta asignar la credencial Exa correcta y configurar la salida de publicación. Aún no publica ni transforma candidato en fuente. |
| Speech | Reserva scripts, desarrolla una idea en una narración flexible; las ocho piezas son orientativas. RAG opcional, persistencia en content.scripts como draft | Cola SQL, rol DB, proveedor OpenRouter y modelo. Fuentes válidas sólo para enriquecimiento opcional con D10_SPEECH_FACTS_PREVIEW=1 tras autorización separada. No voz en off todavía. |
| Publish | Reserva processed_pieces, comprueba original y manifiesto PUB-02, STT, traducción opcional, FFmpeg render, R2 privado y caption tracks en draft | Cola SQL, worker EasyPanel, FFmpeg v0.3.0, Groq/OpenRouter, R2, capacidad. No voz/TTS, branding, CTA generado ni publicación pública. |
| WhatsApp | GET verificación, HMAC del cuerpo original, WABA y número, confirmación RPC existente, RAG de número verificado opcional | Credenciales Meta y callback HTTPS, validar cuerpo crudo en el host; no enviar mensajes ni retirar Evolution aún. |
| Business | Vista privada de organizaciones, borradores, activos, scripts, suscripciones, consumo y planes bajo JWT real; job actions y checkout test | Habilitar vista sólo para operadores y datos reales disponibles. El resto del frontend comercial, métricas y publicaciones sociales continúa en revisión. |
| Stripe | SDK fijado, firma original y recepción persistente idempotente en commerce.webhook_events, checkout test con precio de servidor | Cuenta/credenciales test, mapa de IDs de precios test y retorno HTTPS. Planes de pago de Rag 10 están deshabilitados; no se modifican. Falta conciliador de suscripción y activación de prestaciones. |

## Configuración (todos los interruptores apagados por defecto)

Usar el entorno de servidor, nunca VITE_, ni dejar valores sensibles en GitHub.

- D10_INTEGRATION_PREVIEW=1 y D10_INTEGRATION_OPERATOR_IDS (UUID separados por coma), D10_INTEGRATION_DATABASE_URL con rol dedicado de permisos mínimos y TLS.
- D10_PUB02_PREVIEW y variables existentes de ops/pub02/README.md. D10_PUB02_BROWSER_PREVIEW sólo en despliegue de gateway privado que pueda recibir MP4/MOV y alcanzar host interno.
- D10_KNOW03_PREVIEW, D10_KNOW03_OPENAI_KEY; D10_EDITORIAL_PREVIEW (interruptor independiente).
- D10_META_PREVIEW, D10_META_VERIFY_TOKEN, D10_META_APP_SECRET, D10_META_PHONE_ID, D10_META_WABA_ID, D10_META_RAG_PREVIEW. Callback /api/providers/meta. No salida de WhatsApp. No habilitar en el número real antes de la prueba agrupada.
- D10_STRIPE_PREVIEW, D10_STRIPE_TEST_SECRET_KEY, D10_STRIPE_TEST_WEBHOOK_SECRET, D10_STRIPE_TEST_PRICE_MAP (JSON de UUID commerce.plan_prices.id a price_ de test), D10_STRIPE_TEST_RETURN_ORIGIN. Callback /api/providers/stripe.
- D10_ADMIN_QUEUE_PREVIEW, D10_SPEECH_QUEUE_PREVIEW, D10_PUBLISH_QUEUE_PREVIEW. Antes de habilitar, revisar e instalar PROPOSAL-preview-queue.sql y crear rol DB no público con permisos y políticas RLS específicos. La propuesta no contiene grants para un rol todavía inexistente. No usar la contraseña administrativa del proyecto como credencial del worker.
- D10_ADMIN_PRIVATE_INVOKER_URL=https://diezd10-n8n.m3mwdo.easypanel.host/webhook/wf26-importar, D10_ADMIN_PRIVATE_INVOKER_HEADER y D10_ADMIN_PRIVATE_INVOKER_TOKEN (nombre y valor completos de Header Auth account 3, sin copiar al repositorio). WF26 existente b9UVPmT0etPLBFUs, POST {url,ciudad}; respuesta estado pendiente_aprobacion, import_id, video, ciudad_referencia, establecimiento y evidencias. El worker valida video/ciudad, conserva import_id y no expone ni invoca aprobacion_url. WF26 quedó sin publicar; ambos formularios fueron deshabilitados y se retiró la autenticación FFmpeg incorrecta de Exa, confirmado al volver al editor. No publicar antes de asignar la credencial Exa y cerrar el endpoint de persistencia y las pruebas agrupadas. No se ejecutó el flujo.
- D10_OPENROUTER_KEY, D10_GROQ_KEY, D10_FFMPEG_SERVER_TOKEN, D10_R2_ACCOUNT_ID, D10_R2_ACCESS_KEY_ID, D10_R2_SECRET_ACCESS_KEY. Reutilizar las credenciales de integraciones existentes a través de configuraciones privadas.

Worker privado en EasyPanel: usar el Dockerfile.integration con contexto raíz del repositorio. Gateway: comando por defecto y puerto 3000; Worker: sin dominio ni puerto público, comando `node --import tsx ops/integration/run-worker.ts` y `D10_INTEGRATION_WORKER_POLL=1` para operación continua. Sin esa variable, ejecución de un trabajo. Con flags apagados permanece en espera sin DB ni llamadas a proveedores. Toma un trabajo a la vez con FOR UPDATE SKIP LOCKED; fallos ambiguos quedan uncertain, sin reintento automático ni liberación de reservas sin conciliación. Configurar por separado las credenciales del rol de gateway y del rol worker. No ejecutar Worker en Vercel. Si falla almacenamiento después de una escritura, result.pendingObjects contiene datos de reconciliación para el operador. Los outputs privados de preview caducan a los 7 días; activar mecanismo de eliminación ya previsto antes de uso continuo.

Diagnóstico estático: `node --import tsx ops/integration/check-readiness.ts` en cada servicio. Sólo informa nombres de variables faltantes o inválidas, nunca secretos ni conectividad real.

Meta y Stripe: APPLIED-provider-preview-inbox.sql crea funciones de invocación con service_role existente, sin privilegios nuevos sobre tablas, ni funciones SECURITY DEFINER. Los recibos se separan de eventos reales por provider stripe_preview/meta_preview y status processed. Stripe almacena exclusivamente el identificador del objeto y tipo de evento; Meta almacena hash de ID y cantidad de resultados, sin mensaje ni teléfono. No activa planes, no envía WhatsApp y no concilia pagos.

## Pruebas locales

Node 22: npm ci; npm run lint; npm run build; npm run test:integration-local (55 pruebas); PYTHONDONTWRITEBYTECODE=1 python3 tests/test_b3_ffmpeg.py (7 pruebas). No se probaron credenciales, workflows remotos, conectividad interna, SQL de escritura ni pagos. Guardar todo en rama privada y realizar la tanda integral agrupada tras AI Studio.
