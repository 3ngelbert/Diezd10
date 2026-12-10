# 02 — Alcance funcional y reglas de producto

## Actualización operativa v1.4 (prevalece)
Fase 1: colecciones, círculos y comentarios contextuales; experiencias de creación y preferencias ampliadas pasan a fase 2. Tres contenidos combinados; WhatsApp entrante; voz off no disponible Free.


> **Vigencia v1.4 · 9 dic 2026.** Leer primero `00_MASTER.md`, `18_FRONTEND_ESTADO_Y_CONTRATOS.md`, `19_INTEGRACIONES_NOD.md` y `08_ROADMAP.md`. Estas fuentes prevalecen sobre especificaciones históricas contradictorias. SQL 01 y 03+04 instalados según propietario; no reejecutar. Frontend reportado, no auditado aquí. Fase 2: experiencias de creación, preferencias ampliadas, voz en off (30% de originales de pago), publicación automática autorizada, Business/Growth/Personal Premium. Premium = Growth $3,200 MXN. Admin interno, nunca en navegación pública.

## Personas, permisos y superficies

Visitante anónimo (lectura pública limitada por experiencia), consumidor registrado (preferencias, aportaciones, consultas), comerciante solicitante (reclamación pendiente), propietario/admin/editor/viewer/billing de organización, operador D10 de revisión, auditor autorizado y worker/backend. Un mismo usuario Auth puede ser consumidor y comerciante. No utilizar perfil cliente antiguo como cuenta ni como consentimiento comercial. Un negocio puede existir desde DENUE sin organización propietaria.

Rutas propuestas: `/` (feed), `/lugar/:id`, `/buscar`, `/asistente`, `/mapa`, `/registro`, `/preferencias`, `/reportar`; `/business/*` para comerciante; `/ops/*` restringido para operación. URLs no definitivas hasta mockup; conservar deep links y volver al lugar/video tras registro. Identificador de lugar UUID, no nombre; evitar IDs personales en URLs públicas.

## MVP consumidores — doce capacidades confirmadas + registro posterior aprobado

| ID | Capacidad | Regla mínima de aceptación |
|---|---|---|
| C01 | Feed de videos 16:9 | Abre directamente, silencio inicial si permitido, controles explícitos, solo publicado y reproducible. |
| C02 | Perfil público | Acceso desde avatar y enlace; información disponible, evidencia, contacto y dirección. Sin tienda integrada. |
| C03 | Buscador superior IA | Respuesta directa en texto/tarjetas, no obliga a ver videos. |
| C04 | Asistente voz/texto/imagen | Pulsación larga o toque para grabar, cancelar/enviar, respuesta textual y audio opcional. Permisos contextualizados. |
| C05 | Mapa/cómo llegar | Muestra lugares pertinentes, abre rutas externas; no exige GPS. |
| C06 | Preferencias | Requisitos indispensables y deseables; no exige diagnóstico. |
| C07 | Perfiles de experiencia | Temporal o persistente, personal/familia/acompañante/viaje. |
| C08 | Compatibilidad personalizada | Distingue compatible con evidencia, declarado, insuficiente, no compatible. |
| C09 | Aro de información verificada | Cobertura y denominador, desconocido neutro; no puntuación universal. |
| C10 | Distintivo D10 | Solo evaluación válida aprobada, no comprado ni garantía oficial. |
| C11 | Aportaciones | Reportar barrera/error/evidencia, pendiente de revisión, no cambia datos automáticamente. |
| C12 | Demanda insatisfecha | Registrar resultados y causas minimizadas; diferenciar falta de información y oferta. |
| C13 | Registro rápido | Nombre + @usuario único + WhatsApp confirmado; tres contenidos combinados. |

Fuera: pagos de consumidores, pedidos, reservas con pago integrado, logística, publicidad automatizada, red social con chat entre usuarios, ranking de negocios de pago. Contacto externo simple es válido; no registrar venta sin confirmación.

## Regla de acceso (última decisión)

Aprobado: permitir tres contenidos distintos combinados (video o tarjeta de lugar/experiencia); repetición no suma y el perfil del video ya consultado no suma. Mantener cursor y URL. Al cuarto nuevo contenido, solicitar registro; guardar/comentar/colaborar exige registro desde la primera acción. Link compartido permite ver el contenido como parte de los tres accesos. No bloquear información esencial de accesibilidad ni enlaces de contacto/ruta. Si cancela, puede regresar a lo ya visitado. Evitar bloqueos agresivos de pantalla o temporizadores. No contabilizar un simple precargado como vista. Contador local es UX, no seguridad ni antiabuso. Migración 03+04 retira lectura directa a roles frontend y agrega `api.consume_visitor_content` (backend). El servidor debe llamar antes de entregar cada contenido y validar sesión/identidad. Gate no es DRM y no está desplegado hasta integrar la app. Definir medición de conversión respetando privacidad.

Excepción externa importante: las políticas de YouTube restringen condicionar la reproducción de un video elegido a otra acción. No bloquear un embed de YouTube con un registro, ni poner botones propios encima del reproductor. Limitar descubrimiento de videos propios y funciones D10, mantener alternativa de acceso permitido a YouTube. Validar flujo final según términos. Ver 07.

## Identidad: WhatsApp entrante, sin mensajes salientes

Nombre, @usuario único y WhatsApp internacional. Token aleatorio ligado al navegador, mensaje enviado voluntariamente por el usuario, webhook autenticado Evolution/n8n y confirmación del remitente real. Sin respuesta automática ni OTP saliente. Sólo habilitar acceso privado tras sesión Auth real; puente de autenticación requiere POC. Ver 16. No usar registro ligero declarado ni email como alta principal.

## D10 Business — fase 1

1. Registro, selección/creación de organización, búsqueda de negocio por nombre/dirección y elección de sucursal; alta no encontrada con revisión.
2. Reclamación con evidencia mínima proporcional, verificación humana inicial, estados pendiente/aprobada/rechazada/disputa/transferencia. No dar acceso automáticamente. Identidad de representante y características de accesibilidad son verificaciones distintas.
3. Panel móvil y escritorio: plan, cuotas, trabajos, acciones guion/cargar, ficha pública, accesibilidad, biblioteca, resultados, suscripción.
4. D10 Speech: formulario corto con datos recuperados; 8 piezas y texto continuo, revisión/edición/copia/regen conforme cuota, asociar video.
5. Carga original: derechos, formato, duración, tamaño, reserva; upload directo R2; estados claros; procesamiento FFmpeg, transcripción, subtítulos, título/texto y miniatura; aprobar resultado, descargar, publicar manualmente. Permitir enlazar YouTube autorizado.
6. Edición pública y aportación de evidencia sin suscripción pagada; moderación previa a cambios importantes. No hacer pasar un video generado por IA por prueba física.
7. Free sin pago; Essential contrato y Stripe recurrente al activar. Gestión de plan y consumo; portal de cliente. Facturación fiscal preparada; no activar hasta resolver impuestos y contratos.

## Fases posteriores funcionales

Fase 2: documentos privados y asistente interno compartido WhatsApp (identidad, selección organización, permisos), consultas y sugerencias; ningún contenido privado se publica por defecto. Fase 3: asistentes comerciales de canal propio y web, importación y campañas con opt-in, seguimiento, baja y transferencia humana. Paralelo: conectores OAuth sociales y metodología de auditoría. Más adelante: internacionalización, videos generativos/multilingües, marketplace/reservas, Chillb0x, publicidad e informes/API institucional.

## Estados esenciales

Usar estados reales de la base, no etiquetas nuevas en código sin migración. Cada acción muestra loading/éxito/error, permisos faltantes, cuota agotada, sin red, sin datos y operación pendiente. No hacer optimismo sobre cobro, reclamación, verificación o publicación. Mostrar progreso real por etapas (no % inventado). Mantener reintento seguro y contexto al volver. Todos los errores de red traducidos a mensajes útiles sin exponer detalles internos.

## Extensión MVP 1A y 1B (aprobaciones de diciembre 8)

| Módulo | 1A | 1B |
|---|---|---|
| Comunidad | Comentarios públicos, respuestas, reacciones, denuncias, moderación | Evolución según uso; no chat |
| Colecciones | Guardar referencias de tarjetas, orden, notas privadas, compartir lista pública explícita | Mejoras de planificación IA |
| Círculos | Privado/público, admin/miembro, añadir tarjetas, comentarios contextuales, invitación compartida manualmente | Planificación avanzada futura |
| Identidad | @usuario, UUID, teléfono confirmado, búsqueda por handle; teléfono opt-in y exacto desde backend | Recuperación y ajustes robustos |
| Estudio personal | Dos videos originales de 60 s, 120 s total, 2 piezas, 2 guiones, transcribir/subtitular/descargar | Premium y voz sintética sólo en pago; precio, cuotas y regeneraciones pendientes |
| Experiencias | Ver lugares/perfiles comerciales existentes como experiencias permanentes | Crear actividad independiente permanente o temporal, pública/privada, fecha de fin, RSVP, invitaciones y colaboración |

Un círculo es un tablero, no chat. No unificar conceptos visibles: una colección es personal, un círculo colaborativo, una experiencia una actividad. Una tarjeta de lugar sigue apuntando al mismo UUID. Guardar/compartir no publica datos privados; en 1A sólo referencias a tarjetas públicas vigentes, y una experiencia privada futura se comparte por invitación propia. D10 Business mantiene sus planes y sucursales. Ver 14–16. La denominación de fases 1A/1B consumidor no reemplaza los paquetes de ejecución comercial de 08.
