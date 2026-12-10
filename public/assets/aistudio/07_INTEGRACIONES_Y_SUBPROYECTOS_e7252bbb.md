# 07 — Integraciones externas y subproyectos

## Actualización operativa v1.4 (prevalece)
Orden y puertas INF-00–12 en 19. OAuth fase 2 en todas cuentas con autorización; Stripe test y Essential fase 1. Voz off 30% originales de pago fase 2.


> **Vigencia v1.4 · 9 dic 2026.** Leer primero `00_MASTER.md`, `18_FRONTEND_ESTADO_Y_CONTRATOS.md`, `19_INTEGRACIONES_NOD.md` y `08_ROADMAP.md`. Estas fuentes prevalecen sobre especificaciones históricas contradictorias. SQL 01 y 03+04 instalados según propietario; no reejecutar. Frontend reportado, no auditado aquí. Fase 2: experiencias de creación, preferencias ampliadas, voz en off (30% de originales de pago), publicación automática autorizada, Business/Growth/Personal Premium. Premium = Growth $3,200 MXN. Admin interno, nunca en navegación pública.

## D10 Speech

Herramienta textual fase 1, no agente complejo ni generación de video/voz. Modelo económico, prompt parametrizado, recuperación de hechos autorizados del negocio. Ocho piezas obligatorias: gancho, introducción, primer cuerpo, primer bucle abierto, segundo cuerpo que resuelve el primero, segundo bucle abierto, último cuerpo que resuelve el segundo, llamada a la acción. Los dos bucles se cierran en el mismo video. Entregar título, objetivo, bloques, discurso continuo, duración estimada, visuales sugeridos, CTA y copy. 110–140 palabras por minuto como guía. Editar/copiar/regenerar según cuota. Relación guion y video posterior, comparación con transcripción opcional. No inventar precios, testimonios, certificaciones o accesibilidad. Ver WF03 y prompt de ejemplo.

## R2, FFmpeg y YouTube

Crear cuenta R2, buckets separados por visibilidad y/o entorno. Propuesta: `d10-originals-private`, `d10-work-private`, `d10-delivery-private`, `d10-public-media`. Nombres orientativos. Tokens de API de mínimo privilegio por servicio/bucket, S3 endpoint, región `auto` si SDK la requiere, CORS restringido a dominios de frontend autorizados, URLs firmadas cortas para originales/descargas. Claves generadas por servidor: org/content/asset UUID, no ruta del usuario. Validar HEAD tras upload y no confiar MIME. Para video público usar URL/servicio de entrega autorizado y Range; no exponer privados. Lifecycle de temporales y originales Free condicionado a resultado exitoso: el reloj de R2 por edad no sabe si procesó correctamente; el job de limpieza usa `retention_until`, lifecycle sólo como respaldo en prefijos seguros, reconciliando DB. Ver WF04–09.

FFmpeg independiente (EasyPanel): servicio privado HTTP autenticado, healthcheck, cola y límites; instalar imagen/preset versionados, no ejecutar desde n8n/Vercel. Medir CPU, RAM y almacenamiento; comenzar concurrencia pequeña; 720p H.264/AAC MP4 faststart, subtítulos y miniatura, sin distorsión. Worker descarga y sube R2. No almacenar binarios en PostgreSQL.

YouTube: conservar ID externo y estado, usar reproductor oficial IFrame, identidad/branding requerido, sin controles D10 encima ni obstrucción. Unlisted no es privado. No condicionar reproducción elegida a registro, encuesta o acción adicional; el gate propio es para navegación/funciones D10 y contenido propio, no para reproducir YouTube. Usar API de estado/embeddable cuando corresponda y capturar errores del reproductor; un resultado API no garantiza reproducción por región/edad. Si retirado/privado/restringido, ocultar en feed, alternativa autorizada R2 si vigente. No descargar/republicar videos ajenos; preservar conocimiento autorizado sólo cuando derechos y términos lo permitan. Referencias: [IFrame API](https://developers.google.com/youtube/iframe_api_reference), [RMF](https://developers.google.com/youtube/terms/required-minimum-functionality), [políticas](https://developers.google.com/youtube/terms/developer-policies), [guía de cumplimiento](https://developers.google.com/youtube/terms/developer-policies-guide).

## Apps propias para conectar redes sociales de comerciantes (proyecto paralelo)

**Objetivo:** autorización delegada y publicación por cuenta del comerciante sin pedir contraseñas ni duplicar el procesamiento. Antes de activar cada integración, consultar documentación vigente y requisitos según tipo de cuenta, región y permisos. No afirmar que las aplicaciones están creadas ni aprobadas. Crear primero dominio HTTPS, política de privacidad, términos, instrucciones de eliminación de datos, contacto soporte, demo de uso real y URLs de callback estables. Entornos de prueba y producción separados. Registrar cuenta desarrollador y aplicación propia por proveedor/producto; usar testers autorizados y cuentas propias durante piloto; solicitar revisión/advanced access/auditoría cuando corresponda.

| Proveedor | Preparación de app | Permisos/capacidad a validar | Bloqueos/alternativa |
|---|---|---|---|
| Facebook | Meta for Developers, aplicación con producto/caso de uso compatible, Facebook Login for Business según flujo, configurar callback, seleccionar página gestionada | Lectura de páginas autorizadas, publicar video/reel en página, métricas sólo si aprobadas; ejemplos `pages_show_list`, `pages_manage_posts`, `pages_read_engagement`, verificar alcance y dependencias | App Review/Advanced Access y verificación empresarial cuando se exijan; no publicar a perfil personal por suposición. Manual al inicio. |
| Instagram | Meta app, escoger Instagram API con Instagram Login o vía Facebook Login según cuenta y funciones | Cuenta profesional compatible; scopes varían: `instagram_business_basic` y `instagram_business_content_publishing` en flujo Instagram Login; ruta Facebook usa permisos distintos. Crear contenedor media, consultar estado, publicar. | Validar formato/duración y permisos, review. No asumir todas cuentas personales. |
| TikTok | TikTok for Developers, Login Kit y Content Posting API, callback y dominio/verificación de URL cuando aplique | `video.publish` (direct post) o `video.upload` según flujo; consultar opciones del creador, consentimiento explícito por publicación, transferencia de archivo o URL validada. | Auditoría para levantar restricciones de visibilidad, no garantizar aprobación; usar publicación asistida/manual cuando no se pueda. |
| YouTube | Google Cloud proyecto, activar YouTube Data API, OAuth consent screen, cliente web y redirect URI | `youtube.upload` cuando sólo sube; scopes adicionales sólo si necesarios; `videos.insert`, resumable upload, estado/ID. | OAuth verification y auditoría de proyecto/API cuando corresponda; proyectos no auditados pueden tener subida privada. Manual/enlace al principio. |
| WhatsApp | Meta Business Platform, Cloud API, WABA, número y webhooks; Embedded Signup para clientes en fase Growth | `whatsapp_business_messaging`, `whatsapp_business_management` y permisos adicionales según onboarding, revisión y caso de uso; plantillas, calidad, opt-in. | Business: número compartido interno. Growth: número propio negocio; costos Meta separados. No usar API no oficial para producto comercial ni OTP nuevo ahora. |

Referencias oficiales: [Meta App Review](https://developers.facebook.com/docs/app-review/), [Instagram API](https://developers.facebook.com/docs/instagram-platform/), [TikTok Direct Post](https://developers.tiktok.com/doc/content-posting-api-get-started/), [YouTube videos.insert](https://developers.google.com/youtube/v3/docs/videos/insert), [WhatsApp Business](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/). Los scopes son candidatos: consultar producto exacto y no pedir permisos excesivos.

### Flujo OAuth y credenciales

1. Comerciante con sesión y rol permitido selecciona organización y red. Backend crea estado aleatorio de un solo uso, TTL, vinculado a sesión/org/proveedor; PKCE cuando el proveedor lo requiera o permita. Guardar estado seguro, no token en URL/log. URL callback HTTPS allowlist y sin redirect arbitrario.
2. Red muestra consentimiento; al volver, backend comprueba state, sesión, código, redirect y proveedor; intercambia token en servidor. Consultar cuentas/páginas/canales realmente autorizados y pedir selección. No aceptar ID de cuenta escrito por usuario sin comprobar permiso.
3. Guardar en `content.social_accounts` metadatos e identificador externo, estado, expiración y **referencia** a secreto según DDL. Tokens/refresh/client_secret sólo en almacén seguro, Vault o credenciales protegidas n8n; no en campos accesibles a cliente. Revisar rotación, expiración y reconexión. No enviar token a frontend, URLs públicas, ni workflows exportados.
4. Crear `content.publications` por contenido y cuenta, con idempotencia y `publication_attempts`. Publicar únicamente tras autorización activa, formatos/privacidad/consentimiento validado y disponibilidad de plan. Cada red tiene estado independiente. Confirmar ID y estado real antes de mostrar éxito, consultar estado asíncrono si aplica, reintentar sólo red fallida; no duplicar posts si timeout ambiguo.
5. Desconexión: revocar cuando API lo permita, eliminar o desactivar secreto, impedir trabajos programados, registrar revocación y borrar datos según política. Reconectar conserva vínculo histórico sin reutilizar token viejo. Configurar callback de eliminación de datos si requerido.

### Checklist de revisión de apps

- [ ] Dominio, privacidad, términos, URLs callback, eliminación, contacto y marca coherentes.
- [ ] Casos de uso y scopes mínimos documentados; permisos y cuentas elegibles probados con testers.
- [ ] Captura/grabación del flujo real autorización → selección → publicar → desconectar; instrucciones reproducibles para revisor.
- [ ] Revisar manejo datos, cuotas, auditoría y límites del proveedor; nunca eludir revisión.
- [ ] Pruebas en cuenta autorizada: token expirado, revocación, timeout, doble callback y dos organizaciones aisladas.
- [ ] Habilitar permiso comercial sólo cuando aprobado, probado y operativo. Antes: descarga manual.

## n8n y licencia

Usar n8n como orquestador interno, no exponer su interfaz al cliente. El uso de credenciales de terceros para un producto comercial puede exigir licencia distinta; consultar [Sustainable Use License](https://docs.n8n.io/sustainable-use-license/) y obtener confirmación de n8n antes de activar integraciones; no asumir que self-hosted gratuito autoriza cualquier SaaS. Si no resulta viable, considerar backend propio de conectores y n8n para tareas internas permitidas, manteniendo contrato compartido. No contratar licencia sin conocer necesidad y costo.

## Stripe y CFDI

Crear productos/precios recurrentes de prueba (MXN centavos) y registrar stripe_price_id, modo, precio y contrato. Checkout en servidor, Billing, Customer Portal, webhook firmado raw body, idempotencia y conciliación con suscripción vigente. Eventos candidatos `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated/deleted`; verificar estado real y eventos relevantes, no depender sólo de uno. Mantener test/live separados. Validar impuestos, contrato electrónico y facturación CFDI 4.0 antes de operación; evaluar Facturapi/PAC y políticas de datos fiscales. Ver 01 y WF11. Referencias: [Stripe Checkout subscriptions](https://docs.stripe.com/payments/checkout/build-subscriptions), [webhooks](https://docs.stripe.com/webhooks), [Portal](https://docs.stripe.com/customer-management).

## Otros subproyectos y límites

- **DENUE + geografía**: inventario inicial por densidad, búsqueda, correspondencia y fuente. Ver 13.
- **RAG público, Business y Growth**: reutilizar modelo/estructura, filtros duros en SQL y permisos; revisar legado antes de migrar. No duplicar embeddings innecesariamente.
- **Accesibilidad**: metodología versionada, observaciones medidas, procedencia y revisión; distintivo no certificación oficial; diagnóstico separado.
- **Chillb0x**: cotización y guías existentes reportadas, futura API/webhook con separación de datos, sin reconstruir logística en MVP.
- **Webs/tiendas y consultoría**: servicios adicionales separados del plan, presupuestos y alcance específico. Integrar asistentes autorizados tras revisión de legado.
- **Inteligencia urbana y API licenciable**: informes agregados, cobertura, demanda y calidad; no monetizar datos personales ni vender base bruta. Ver 13.
- **Internacionalización**: idioma y país previstos; posterior narración multilingüe desde fotos/prompts, derechos y costos; IA generativa no evidencia. No desarrollar avatares/voz generativa comercial inicialmente (TTS del asistente es otro caso).

## Evolution API y voz en off personal (v1.2)

La instancia existente reporta suspensión al superar aproximadamente 30 mensajes salientes/día. No es un límite oficial garantizado; tomarlo como restricción del entorno. Para registro: sólo inbound webhook MESSAGES_UPSERT o evento equivalente de la versión instalada; autenticidad, sender real/LID, dedup, privacidad y token. No utilizar check-number como prueba única. Nada de enviar códigos, invitaciones ni confirmaciones por Evolution. El usuario abre wa.me y envía personalmente. Integración del número compartido Business y Growth oficial sigue separada; no utilizar instancia no oficial para campañas. Revisar licencia/condiciones, continuidad y recuperación de cuenta.

TTS/voz en off: subproyecto de planes de pago; proveedor y voz genérica por elegir según costos, latencia, derechos y español MX; sin clonación. FFmpeg mezcla audio, no requiere editor completo. No habilitar cuota hasta validación. Mantener D10 Speech 8 piezas, texto Free y Premium, guion personal sin inventar hechos. La futura base de conocimiento profesional por WhatsApp sería producto separado de digitalización, no MVP personal ni RAG urbano.
