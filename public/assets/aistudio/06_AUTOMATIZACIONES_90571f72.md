# 06 — Manual de workflows n8n y procesamiento

## Actualización operativa v1.4 (prevalece)
WF22 opción A sin mensajes salientes; WF23 enlaces manuales; WF24 TTS y WF25 experiencias fase 2. WF21 separar comentario público de contextual. Orden INF en 19.


> **Vigencia v1.4 · 9 dic 2026.** Leer primero `00_MASTER.md`, `18_FRONTEND_ESTADO_Y_CONTRATOS.md`, `19_INTEGRACIONES_NOD.md` y `08_ROADMAP.md`. Estas fuentes prevalecen sobre especificaciones históricas contradictorias. SQL 01 y 03+04 instalados según propietario; no reejecutar. Frontend reportado, no auditado aquí. Fase 2: experiencias de creación, preferencias ampliadas, voz en off (30% de originales de pago), publicación automática autorizada, Business/Growth/Personal Premium. Premium = Growth $3,200 MXN. Admin interno, nunca en navegación pública.

**Diseños de implementación, no workflows JSON construidos.** IDs estables y módulos reutilizables. Ejecutar con credenciales de servidor; no dar service_role a navegadores ni enviar secretos como parámetros visibles. Todas las entradas externas se autentican, se validan y se deduplican. No duplicar workflows por cliente; adaptadores pequeños por cuenta son excepción temporal para piloto autorizado. El backend determina organización/plan/canal, no confiar en datos del cliente. Revisar licencia comercial n8n antes de usar credenciales de terceros.

## Convenciones y cola

Envelope propuesto (IDs de DB, sin secretos ni binarios):

```json
{"job_id":"uuid","organization_id":"uuid","content_id":"uuid","asset_id":"uuid","action":"process_video","target_platform":null,"request_key":"uuid-or-deterministic-key","correlation_id":"uuid"}
```

El job referencia objetos relacionados en SQL. No todos los trabajos necesitan todos los IDs. `processing_jobs` tiene estados y `priority`, `attempts`, `max_attempts`, `run_after`, `lease_until`, `worker_token`; consultar DDL para valores válidos. Reclamar mediante `api.claim_processing_job`, validar lease/token al terminar; trabajo largo requiere heartbeat o lease adecuado. Reservar uso antes de IA/CPU, validar capacidad y duración real; si falla antes de generar valor, liberar según política, registrar costo real por intento aunque se libere cuota. Reintento de proveedor con backoff/jitter y máximo; errores de permisos/cuotas/formato no reintentar indefinidamente. Usar `Error Trigger`, correlación, alertas sin PII. Los trabajos de pago tienen prioridad (definir valores); proteger Free con presupuesto global. Procesamiento idempotente por `request_key` y claves deterministas de objetos; si se repite evento no volver a cobrar ni publicar. No usar sleep/Wait prolongado como único estado de job.

## Catálogo

| ID | Fase | Flujo | Activación |
|---|---|---|---|
| WF01 | 1 | Importar/actualizar DENUE | Schedule/manual |
| WF02 | 1 | Reclamación y revisión | Webhook/operador |
| WF03 | 1 | D10 Speech | Webhook/job |
| WF04 | 1 | Preparar carga directa | Backend HTTP |
| WF05 | 1 | Validar archivo y encolar | Confirmación de upload |
| WF06 | 1 | Procesar video y audio | Worker/cola |
| WF07 | 1 | Transcripción, subtítulos y copy | Subworkflow |
| WF08 | 1 | Publicación D10 y conocimiento | Revisión/aprobación |
| WF09 | 1 | Disponibilidad YouTube y retención | Schedule/player error |
| WF10 | 1 | Asistente urbano y demanda | Webhook |
| WF11 | 1 | Stripe / contratos / activación | Webhooks |
| WF12 | 1 | Conciliación, costos, alertas | Schedule/Error Trigger |
| WF13 | 2 | Documentos privados y embeddings | Job |
| WF14 | 2 | Asistente interno compartido WhatsApp | Webhook |
| WF15 | Paralelo | OAuth y publicaciones redes | Callback/job |
| WF16 | 3 | Asistente comercial web/WhatsApp | Webhook |
| WF17 | 3 | Importar cartera y consentimiento | Job |
| WF18 | 3 | Campañas y recuperación de cartera | Schedule/Webhook |
| WF19 | Posterior | Diagnóstico/accesibilidad | Operador |
| WF20 | Posterior | Inteligencia urbana | Schedule |
| WF21 | 1A | Comunidad: moderación, hallazgos públicos | Job/operador |
| WF22 | 1A | WhatsApp entrante: verificar desafío | Webhook |
| WF23 | 1A | Expiración/purga de invitaciones y sesiones | Schedule; sin envío |
| WF24 | 1B pago | Voz en off y mezcla | Job, no activo |
| WF25 | 1B | Vencimiento de experiencias | Schedule |

## WF01 — DENUE, importación y conciliación

Schedule Trigger/manual → HTTP Request API o descarga CSV oficial → Code normalización → Postgres lote `geo.import_batches` + `denue_establishments` → coincidencia por external ID, nombre normalizado, dirección, categoría y proximidad → Switch exacta/ambigua/nueva → insertar relación o candidato → resumen lote. Retener fuente/edición y datos originales; no publicar automáticamente millones ni sobrescribir dato verificado. Reintentos por paginación/lote; token solo credencial; reproducir importación sin duplicado. Ver 13. Aceptación: repetir lote no duplica, ambigüedad no vincula sola, coordenadas correctas.

## WF02 — reclamación

Webhook autenticado → Postgres comprobar perfil/rol → RPC request_claim → obtener evidencia por Storage privado → revisión humana inicial → validar operador y conflicto → RPC approve o procedimiento pendiente de rechazo/disputa → notificación segura. No verificar por teléfono DENUE; no requerir INE/CSF a todos; preservar fecha/razón y política de eliminación. Aceptación: pendiente no puede editar ni consumir, aprobación no otorga sello, org B no puede reclamar usando evidencia de A.

## WF03 — D10 Speech

Webhook → validar titular personal o negocio/sucursal, plan y objetivo → reserve_usage scripts=1 → recuperar conocimiento permitido según visibilidad/finalidad → Basic LLM Chain/Chat Model económico → Structured Output Parser → Code validación de 8 piezas y longitud → guardar `content.scripts` → finalize_usage → respuesta/estado. Prompt en PROMPTS. No inventar hechos; bucles cerrados; regeneración nueva clave y cuota; edición manual no nuevo consumo. Si parser falla un reintento controlado, nunca aceptar campos inventados. Asociar guion a content_id cuando exista. Aceptación: 8 piezas ordenadas y texto continuo, 60 s aproximadamente 110–140 palabras, CTA clara, prohibida promesa falsa.

## WF04/WF05 — recepción de video y validación

Backend sesión → comprobar titular y lugar cuando sea aplicable, derechos, límites individuales, capacidad y estimación cuota → crear draft y asset original privado → firmar URL PUT R2 con vencimiento breve, key generada por servidor → navegador sube directo → confirmación → verificar objeto HEAD, tamaño/tipo, FFprobe real por worker → reservar originales/segundos/piezas con duración redondeada según política definida → encolar. No enviar upload binario por webhook n8n ni función Vercel. Validar archivo real y rechazar malformado, sin confiar extensión. Cancelar/limpiar temporales y reservas huérfanas. Aceptación: Free 60s máximo, 120s total, reintentos no duplican consumo; archivo de otra org no se procesa.

## WF06 — worker FFmpeg

Schedule Trigger/worker → Postgres claim job → HTTP Request privado (job/asset/key autorizada, preset) → worker descarga original directo R2 → FFprobe, extrae audio comprimido, normaliza video H.264/AAC MP4 objetivo 720p, respeta relación de aspecto, faststart, genera miniatura → sube derivados directamente a R2 → JSON resultado con bytes/duración/dimensiones/key → Postgres asset roles y estados → subworkflow WF07. No permitir filtros/comandos FFmpeg arbitrarios; validar tamaño/tiempo, usar temporales aislados, sin URL arbitraria, limitar CPU y concurrencia. Probar calidad a 720p y 1080p antes de definir bitrate. Ejemplo de preset orientativo (worker construye argumentos fijos, no concatena input de usuario): `ffmpeg -i input -vf 'scale=-2:720' -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart output.mp4`; ajustar escala para no ampliar fuentes pequeñas y para conservar relación/aspecto y dimensiones pares; subtítulos como pista WebVTT y/o incrustados en variante de descarga. No ejecutar literalmente sin validar ffprobe y paths. Aceptación: video reproducible móvil, duración y dimensiones correctas, temporal no se publica.

## WF07 — transcripción y entregables

Audio comprimido → OpenAI/HTTP Request proveedor → transcripción con tiempos → validar segmentos ordenados (`start_ms`, `end_ms`) → generar pistas SRT/VTT y copy vía modelo económico → proponer audiodescripción factual si hay visual autorizado (no prueba formal) → FFmpeg incrustar subtítulos/logo según permiso y variante → guardar transcriptions/caption_tracks/segments/audio_descriptions y assets → marcar listo, finalize_usage. Comparar guion/transcripción si asociado; lo generado no es automáticamente conocimiento verificado. Aceptación: subtítulos legibles/sin solape, resultado listo y descargable, original se conserva hasta validación final.

## WF08 — publicación y enriquecimiento

Solicitud autorizada → comprobar contenido y lugar publicado, derechos vigentes por finalidad → revisión contenido → estado published y published_at → asset disponible; retención final 6 meses → extraer hechos candidatos con fuente/fecha → revisar/confirmar → knowledge.sources/documents/chunks/facts → embedding del modelo elegido 1536. No ingerir guiones inventados; datos declarados IA no verificados; respetar revocación y retirar del feed. Descarga manual cuenta como descarga, no publicación social confirmada.

## WF09 — retención y YouTube

Schedule Trigger → consultar activos por retention_until o disponibilidad → verificar API YouTube según cuota (ID, estado, embeddable cuando disponible), también errores IFrame Player → marcar unavailable/restricted/deleted y ocultar; fallback R2 válido/autorizado. Original Free: eliminar 7 días después de procesamiento exitoso validado; temporales 24–48h; finales publicados 6 meses desde publicación. Originales pagados/privados tras cancelación pendientes de política. Eliminar objeto R2 con registro de resultado; sincronizar estado/deleted_at, reconciliar lifecycle y DB; no borrar antes de validar derivado. No descargar/copy YouTube sin derecho, no conservar información cuando política del proveedor o solicitud lo impide. Aceptación: un video borrado no aparece feed, conocimiento autorizado legítimo independiente puede seguir.

## WF10 — asistente urbano

Webhook con sesión/uso permitido → validar modalidad (audio/imagen breve y autorizada) → transcribir/interpretar → Structured Output: categoría/zona/requisitos/tipo de consulta → SQL/PostGIS candidatos → evaluate_compatibility → embedding y search_public_knowledge con modelo correcto → prompt fundamentado → texto/tarjetas/audio opcional → analytics.demand_events/requirements con causa y zona, no raw conversación. No persistir conversación completa por defecto. Si dato crítico desconocido, informar y sugerir alternativa, no inventar. Demanda sin solución ≠ no existe. Aceptación: consulta con requisito obligatorio excluye incompatibles, nunca recupera knowledge private, error controlado.

## WF11 — Stripe

Backend crea checkout desde precio autorizado y contrato aceptado (sin confiar monto cliente) → Stripe webhook firmado raw body → guardar `commerce.webhook_events` único por proveedor ID → reconciliar suscripción y periodo con API Stripe → transacción payment/subscription_events/entitlements efectivos → bienvenida; fallo pago/past_due y cancelación → downgrade según política. No marcar pago al redirect. Procesar eventos fuera de orden y duplicados; modo test antes de real. Portal seguro para dueño/admin/billing. Facturación CFDI separada. Aceptación: duplicado no activa dos veces, evento inválido rechazado, retorno navegador no concede acceso.

## WF12 — reconciliación y costos

Schedule/Error Trigger → revisar jobs lease vencidos/reservas antiguas, activos huérfanos, fallos de webhook, uso vs proveedor y factura → reintentar dentro de límite o revisión humana → alerta costo/saturación y tablero. Medir segundos, bytes, operaciones, tokens y moneda; no almacenar PII. No liberar reserva de job aún ejecutándose; comprobar lease y resultado. Aceptación: caída de worker se recupera sin doble proceso ni consumo.

## WF13/WF14 — Business

WF13: carga documentos privados Storage → validación formato/tamaño/plan/consentimiento → extracción texto, chunks/embeddings → metadatos de fuente y finalidad internal; actualizar versión o retirar. Verificar capacidad de 50 docs/250MB Business y Growth definido antes de activar. WF14: webhook WhatsApp oficial/número compartido → verificar sender y vinculación Auth → consultar membresías y seleccionar organización → comprobar entitlement/200 consultas → search_internal_knowledge → responder/solicitar confirmación para cambios. No crear un número por Business; no tratar teléfono declarado como prueba; enlace de cuenta pendiente. No almacenar historial completo por defecto, guardar solo contexto mínimo y consentido. Aceptación: mismo teléfono con varias org requiere selección; sin vinculación/plan no obtiene datos privados.

## WF15 — conectores sociales

Callback OAuth seguro → state y código/PKCE según proveedor → intercambiar token servidor → listar cuentas y seleccionar autorizada → registrar referencia a secreto → refrescar/reconectar/revocar → crear publicación por destino → job, publicar, consultar estado → external ID y métricas disponibles → reintento solo destino fallido. Durante piloto adaptadores mínimos por cuenta con permiso, no duplicar FFmpeg/transcripción. No solicitar contraseñas. Ver 07 permisos y aprobación. Aceptación: revocar impide publicaciones, éxito solo con confirmación, dos org aisladas.

## WF16/WF17/WF18 — Growth

WF16: WhatsApp oficial/webhook web → canal y org por configuración servidor → identificar contacto, consentimiento y finalidad → consultar search_commercial_knowledge → responder, captar interés, transferir a humano, registrar resultado; memoria opcional por org+channel+contact, no conversaciones privadas cruzadas. WF17: importación CSV/Sheets autorizada, mapa columnas → normalizar teléfonos/correo, dedup por org → comprobar opt-in/exclusión y capacidad 2000 → guardar contacts/contact_consents; dato importado no prueba consentimiento. WF18: crear campaña/segmento → validar plantilla autorizada, opt-in, bajas, ventanas, cuota 500 contactos y 1500 respuestas, presupuesto y reglas proveedor → envíos limitados → webhook entrega/lectura/error → clasificación y seguimiento permitido, handoff, baja detiene nuevos envíos. Caso inicial hipotético gimnasio ~500 exclientes; no enviar a todos si falta consentimiento. Cobrar mensajería Meta según política acordada, sin seguimiento indefinido. Aceptación: opt-out detiene, campañas idempotentes y aisladas, plantilla aprobada no sustituye opt-in.

## WF19/WF20 — futuro

WF19: solicitud de evaluación → alcance/presupuesto → auditor autorizado → criterios versionados y medidas/evidencia → revisión independiente → publicación/validez y posibles mejoras; pago no garantiza sello. WF20: consolidar demanda y cobertura por zona/periodo, suprimir celdas pequeñas, diferenciar sin cobertura vs barrera vs falta de información, publicar informe agregado autorizado; nunca vender expedientes individuales. Aceptación: muestra pequeña no se exporta y cada indicador incluye denominador y fuente.

## WF21–25: nuevos contratos

**WF21 Comunidad.** Cola `api.comment_work_queue` servicio: leer comentario/revisión, moderar según política, publicar sólo tras autorización; extraer de comentario público vigente con lugar (máx 20 hallazgos, cita exacta, clasificación, nunca PII). `api.complete_comment_analysis` idempotente por revisión; `review_comment_insight` editorial, comerciante confirma/disputa; no insertar automáticamente hecho/embedding. Comentarios contextuales se moderan aparte con `moderate_context_comment` y denuncias; no enviar conversaciones privadas al motor público. Para comentarios sin lugar sólo moderación. Ver 14.

**WF22 WhatsApp entrante.** Webhook protegido/red privada y secreto, dedup evento; descartar grupos, mensajes propios, status y no texto; resolver remitente E.164 de forma segura (si LID no resoluble, fallar cerrado), extraer token de texto prellenado, calcular hash, `api.confirm_whatsapp_challenge`. Respuesta HTTP al proveedor, **ningún mensaje WhatsApp saliente**. Backend browser polling/status y puente Auth independiente, no esperar mensaje de vuelta. Tokens redacted en ejecuciones n8n y logs. No reutilizar el RAG de conversación para validar identidad.

**WF23 limpieza.** Schedule: depurar challenges y sesiones anónimas caducadas según retención definida; comprobar invitaciones y expiración/revocación; no mensajes, no spam. El sistema ya valida vencimientos al consultar/redeem. No eliminar membresías automáticamente cuando vence el link. Usuario comparte link mediante Web Share/WhatsApp voluntariamente. CRUD listas/círculos/comentarios directos a RPC/backend, nunca workflow por cada tap.

**WF24 voz en off (1B, pago).** Confirmar plan activo y entitlement voiceover, reservar `voiceover_seconds` antes del proveedor TTS; cuota y precio pendientes, feature false inicialmente. Guion autorizado→TTS voz genérica (sin clonación/impersonación)→audio temporal R2 privado→vista previa→FFmpeg ajustar duración y mezclar original/reducir/silenciar→subtítulos y final optimizado. Validar 16:9 presentación, duración, derechos, idempotencia, expiración. Regeneración consume recursos configurados; registrar costo por intento. No vender antes de probar. Usar `media_assets.asset_role='audio'`, `processing_jobs.action` y reserva existente; no pipeline separado por usuario.

**WF25 experiencias.** `api.archive_expired_experiences` servicio schedule; consultar vigentes mediante `api.public_experiences`; no ofrecer eventos vencidos como futuros; conservar registro según política. Sin mensajes automáticos. Participación y capacidad con RPC; colaboradores no heredan permisos comerciales. No publicar sin revisión aplicable.
