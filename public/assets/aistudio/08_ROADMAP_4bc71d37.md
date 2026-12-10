# Diezd10 — Plan de desarrollo v1.3

**Fecha:** 9 de diciembre de 2026. **Base:** Manual Maestro v1.2 y decisiones aprobadas en la conversación del 9 de diciembre. Este documento sustituye `08_ROADMAP.md` y prevalece sobre las indicaciones anteriores de alcance, fase, autenticación y cuotas en los otros documentos del Manual Maestro. El resto del manual permanece vigente. No es una migración SQL ni una confirmación de implementación.

## 0. Situación y continuidad

- Supabase: instalación inicial y actualización 03+04 v1.2 ejecutadas con éxito según el propietario. Se esperan nueve esquemas y 97 tablas de aplicación; comprobar resultados de verificación, RLS y aislamiento antes de producción. No repetir los SQL instalados.
- AI Studio: continuar sobre el prototipo existente; conservar App Descubrimiento, D10 Business, D10 Admin, reproductor YouTube y componentes útiles. No reiniciar, ni generar otro stack. El último reporte recuperado indica consolidación del frontend público y Business; verificar el código y sus contratos antes de integrar. Admin permanece interno, fuera de navegación pública.
- GitHub `3ngelbert/Diezd10` y Vercel `diezd10.vercel.app`: conservar. Confirmar que el último commit representa el estado actual de AI Studio antes de cada cambio mayor. Si falta sincronización, usar Push. Tag de referencia opcional, útil antes de una integración importante. Probar en preview antes de producción.
- Datos y servicios: Supabase Auth/Postgres/PostGIS/pgvector, R2, FFmpeg privado en EasyPanel, n8n, Evolution API, Stripe y Vercel. Mantener 9 esquemas, identidad UUID y separación personal/comercial. No afectar clientes ni RAG anterior. Los cambios funcionales no implican que se necesite ejecutar DDL inmediatamente.

## 1. Decisiones aprobadas

### Identidad y registro

Formulario: nombre, @usuario único (normalizado, sin distinguir mayúsculas) y WhatsApp. Selector de país/prefijo internacional, México +52 por defecto. Aceptar longitudes nacionales válidas por país, normalizar a E.164 y verificar el número completo. En México comparar los diez dígitos nacionales dentro del prefijo +52, reconociendo el 521 legado. La unicidad del teléfono y del @usuario se exige por separado. No confiar en el texto escrito ni tratar un LID como teléfono; si existe un mapeo confiable al número confirmado, utilizarlo. Si no, no confirmar y permitir reintento. No ampliar al usuario detalles técnicos innecesarios.

Visitante: tres contenidos D10 distintos en total, videos o tarjetas; volver al mismo contenido o ficha asociada no consume otro acceso; cuarto contenido nuevo requiere registro. Guardar, comentar y colaborar requieren identidad. No condicionar la reproducción del video YouTube ya seleccionado; aplicar límite a descubrimiento propio. Gate de backend y cookie anónima con privacidad, no sólo almacenamiento local.

**Opción A aprobada (pendiente de POC):** usuario envía mensaje preescrito con desafío aleatorio, de un solo uso, temporal y ligado a navegador. Evolution API webhook autenticado → n8n comprueba remitente real y desafío → backend verifica solicitud confirmada → Supabase Auth emite OTP mediante Send SMS Hook interno → backend verifica OTP → sesión nativa de Supabase y finalización de identidad usando las RPC instaladas. Cero mensajes salientes Evolution para registro, recuperación e invitaciones. El usuario comparte enlaces manualmente.

El hook interno es una adaptación que se debe probar, no un flujo certificado listo para producción. Aceptar OTP sólo para desafío confirmado, del mismo número, propósito y sesión; autenticar hook y servicios, impedir que cualquiera solicite o recupere OTP, controlar concurrencia, caducidad y replay. No guardar OTP/tokens en logs de n8n, ni en el frontend, ni exponer service_role. Limitar rate y proteger otras rutas Auth/MFA/cambio de teléfono. Verificar sesión, refresh/logout/revocación, recuperación y acceso con RLS usando dos usuarios, números de distintos países y dos organizaciones. Si falla la POC, mantener registro real deshabilitado hasta corregirlo; no inventar JWT ni sustituir Auth con UUID local. La validación de representación comercial y las verificaciones documentales son independientes de la suscripción personal.

### Planes y voz en off

Cuota aprobada: `floor(videos_originales_del_plan * 0.30)` para planes de pago; 0 para Free. Es un límite de originales distintos, no de piezas derivadas ni de regeneraciones. No utilizar voz gratuita aunque el plan permita publicar automáticamente.

| Recurso mensual | Personal Free / Business Free | Essential | Business | Growth / Personal Premium |
|---|---:|---:|---:|---:|
| Precio MXN | 0 | 350 | 600 | 3,200 |
| Originales | 2 | 8 | 16 | 24 |
| Minutos originales | 2 | 20 | 45 | 90 |
| Piezas procesadas | 2 | 16 | 32 | 48 |
| Guiones | 2 | 16 | 32 | 60 |
| Originales con voz en off | 0 | 2 | 4 | 7 |

Personal Premium tendrá el mismo precio y recursos que Growth, aplicados al espacio personal y sin exigir ser negocio. Paridad funcional: conocimiento privado, 200 consultas internas iniciales (ampliables), un asistente WhatsApp propio y uno web, 2,000 contactos, 500 contactos de campaña al mes, 1,500 respuestas comerciales/mes, más los recursos audiovisuales anteriores y seis meses de videos finales publicados. Mantener iguales los límites todavía no definidos de Growth (documentos/almacenamiento y duración individual); no prometer ilimitados. Las funciones de representación, DENUE, sucursales y roles empresariales siguen siendo propias de una organización comercial; no crear negocios ficticios. Las obligaciones de privacidad y uso autorizado de contactos son iguales. Las suscripciones y cuotas por persona/organización son independientes; el presupuesto Free global continúa compartido.

Activación de voz en off y Personal Premium en fase 2, no en fase 1. Antes de ofrecer: fijar segundos totales de voz y número de regeneraciones por periodo, reservar cuota atómicamente, medir TTS/FFmpeg/R2/IA/soporte con trabajos reales, gestionar errores/reintentos y revisar margen. La regla del 30% determina el número de videos, pero no define automáticamente minutos TTS ni precio del proveedor. En v1.2 existen `voiceover_seconds` y `voiceover` deshabilitado; evaluar migración de catálogo y control por original distinto, precios Stripe y entitlements antes de activar. No editar la migración ya aplicada.

**Marketing:** priorizar conversión a Business ($600) utilizando Growth ($3,200) como opción superior de comparación; Personal Premium es una línea equivalente a Growth para usuarios particulares. Mostrar servicios y precios reales; no presentar características futuras como disponibles. No activar Premium hasta que la paridad de servicios con Growth esté probada. La estrategia comercial no altera la clasificación ni visibilidad del conocimiento. RAG profesional generalista independiente fuera del MVP; sólo información pública pertinente, autorizada y revisada enriquece conocimiento urbano.

## 2. Fase 1 — Descubrir, guardar y colaborar (MVP 1A)

Objetivo: lanzar una versión útil sin introducir todas las extensiones de fase 2. Secuencia incremental (no plazos comprometidos).

| Bloque | Entrega / criterio de aceptación |
|---|---|
| 1. Fundaciones y mockups | Commit de referencia, entorno preview, verificar SQL 01 y 03+04, diseños accesibles; continuar el prototipo y mantener Business/Admin. |
| 2. Identidad y gate | Selector de país +52, @usuario único, challenge WhatsApp entrante, sesión Auth legítima, tres contenidos, recuperación y pruebas de aislamiento. |
| 3. Descubrimiento | Feed, perfiles de lugares/negocios y sucursales, buscador superior, mapa/cómo llegar, video horizontal 16:9 conforme diseño aprobado (validar con prototipo), reproducción YouTube y R2 autorizada. Tarjeta reutilizable, guardado y comentarios. |
| 4. Preferencias básicas | Mantener configuración accesible existente y criterios indispensables/deseables; compatibilidad personalizada, estado desconocido, evidencias y distintivo D10 separados. No eliminar requisitos indispensables ni rediseñar todavía todos los perfiles contextuales. |
| 5. Comunidad | Comentarios públicos, respuestas, reacciones, denuncias y moderación (WF21); sólo hallazgos públicos pertinentes candidatos a conocimiento, con revisión y trazabilidad. |
| 6. Colecciones y círculos | Colecciones personales, tarjetas guardadas, notas privadas; círculos públicos/privados, admin/miembro, tarjetas compartidas, comentarios contextuales e invitaciones manuales WhatsApp. Sólo referencias a tarjetas públicas en esta fase. Probar que los comentarios contextuales no se publican en el perfil de un lugar ni entran al RAG público. |
| 7. Estudio personal y comercial | Dos originales Free de 1 minuto/mes, dos guiones, subtítulos y descarga. Speech de ocho piezas, R2/FFmpeg, transcripción, revisión y publicación manual. Sin voz sintética ni publicación automática. |
| 8. Asistente urbano | Búsqueda híbrida, texto/voz/imagen según disponibilidad, evidencias, compatibilidad, demanda no resuelta y permisos. Mantener diseño de interacción y navegación ya aprobado. |
| 9. D10 Business | Free y Essential; reclamación, representación y sucursales, panel, cuotas y trabajos. Essential sólo al probar cobro Stripe, contrato, fiscal y capacidad. |
| 10. Operación | D10 Admin, costos, métricas reales, moderación, recuperación y piloto controlado; pruebas con dos usuarios y dos organizaciones, accesibilidad, concurrencia, cuota global y seguridad. |

**Puerta de salida:** recorrido completo de visitante a usuario, sesión legítima, descubrimiento, guardado/colaboración, comentario moderado, producción audiovisual básica, flujo comercial Free/Essential y seguridad verificada. Prototipo con fixtures no equivale a integración. Publicación manual suficiente; no esperar permisos de todas las redes para lanzar fase 1.

## 3. Fase 2 — Experiencias, preferencias avanzadas y monetización

Sustituye la antigua extensión social MVP 1B; agrupa sus capacidades con el siguiente lanzamiento comercial. Mantener la arquitectura común y activar servicios por etapas verificadas, sin prometerlos simultáneamente.

| Bloque | Alcance y dependencias |
|---|---|
| Experiencias | Creación personal/comercial permanente o temporal, pública/privada, invitaciones y colaboración, ubicación, RSVP/cupo, vigencia y archivado (WF25). No duplicar establecimientos. |
| Preferencias ampliadas | Interfaz: subtítulos, audiodescripción disponible, lectura/respuesta de voz o texto, tamaño, contraste, controles, movimiento y navegación accesible. Descubrimiento: movilidad, visual, auditiva, sensorial, familia, alimentación, servicios, intereses, presupuesto y desplazamiento. Indiferente/deseable/indispensable cuando aplique. Perfiles guardados o temporales: solo, amigos, pareja, familia, adulto mayor, mascota, viaje, personalizado. No inferir necesidades por categoría ni borrar las indispensables al cambiar. Actualizar compatibilidad y persistencia sin duplicar el sistema existente. |
| Voz en off | WF24, voces genéricas, guion, síntesis, preview, mezcla FFmpeg, cuota 30% y topes de segundos/reintentos. Planes de pago únicamente. |
| Publicación automática en todas las cuentas | Personal y D10 Business, incluso Free dentro de sus recursos. OAuth/autorización explícita por cuenta social, revisión/aprobación del contenido, posibilidad de revocar, idempotencia, estados reales, manejo de errores y auditoría. Implementar por redes con APIs y permisos disponibles (Meta, TikTok, YouTube); conservar alternativa manual si no hay autorización. No usar Evolution API para difusión saliente ni prometer auto-publicación universal sin aprobación del proveedor. |
| Business | Documentos/conocimiento privado y asistente interno WhatsApp compartido, selección de organización, 200 consultas, cuotas y aislamiento. Activar plan $600 sólo tras pruebas; eventual precio $800 sigue como evaluación no aprobada. |
| Growth y Personal Premium | Misma capacidad de $3,200 en ambos. Para lanzar Premium en fase 2 se deben adelantar y completar las capacidades compartidas de Growth originalmente previstas para fase 3 (canal oficial propio, web, contactos/campañas consentidas, presupuesto, baja, handoff, resultados). Si dependen de autorización o no pasan pruebas, mantener venta/activación de ambos servicios completos pendiente; no reducir Premium sin decisión expresa. |
| Planificación inteligente | Ampliar consultas IA sobre colecciones/círculos si la capacidad lo permite, con contexto autorizado. No chat interno, seguidores, historias ni RAG profesional generalista en este alcance. |

**Puerta de salida:** privacidad de experiencias, perfiles y círculos comprobada; proveedor TTS y cuotas efectivas; Stripe y entitlements de pago; publicación automática por conector autorizado; Business privado aislado; Growth/Premium con paridad real antes de venta completa. La priorización interna de los conectores y el límite de segundos de voz quedan por confirmar tras pruebas.

## 4. Fase 3 y expansión posterior

Optimización y escalado de automatizaciones Growth/Premium, informes de intención de visita agregados, planificación grupal avanzada, cobertura territorial, auditorías profesionales independientes, publicidad etiquetada sin alterar evidencia, inteligencia urbana e informes/API/licencias; finalmente comisiones, reservas, marketplace, Chillb0x/logística y liquidaciones sólo tras validar demanda, margen y cumplimiento. No fijar fechas ficticias ni comprometer financiación. Internacionalización de la interfaz/contenido es posterior; el selector telefónico internacional es requisito fase 1.

## 5. Próximas acciones y documentación

1. Confirmar commit actual de GitHub; continuar AI Studio sin reinicio. La siguiente etapa es auditoría de contratos y conexión incremental de integraciones, según 19 y 20; no repetir el prompt de frontend ni construir fase 2 todavía.
2. POC aislada de opción A (WF22 + backend + Send SMS Hook) y pruebas de seguridad antes de conectar operaciones privadas. No solicitar al agente que modifique Supabase sin revisión. No enviar mensajes automatizados.
3. Verificar la migración 03+04 instalada. Revisar futuros cambios de catálogo y cuotas en una nueva migración versionada, con pruebas; no ejecutar otra ahora sólo por esta actualización del plan.
4. Incorporar las decisiones de este documento al Manual Maestro (01 modelo, 02 MVP, 03 UX, 04 arquitectura, 05 BD, 06 workflows, 07 integraciones, 09 decisiones, 10 tareas, 15 social, 16 identidad, 17 continuidad y prompts). Este roadmap es la actualización documental prioritaria; no se han reescrito los demás archivos del ZIP ni realizado cambios de código o configuración externa.

**Fuentes técnicas consultadas:**
- Google AI Studio Build / GitHub: https://ai.google.dev/gemini-api/docs/aistudio-build-mode
- Supabase Send SMS Hook: https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook
- Supabase Phone sign-in: https://supabase.com/docs/guides/auth/phone-login

**Pendientes explícitos:** verificación real de SQL y RLS, POC de Auth y LID fiable, parámetros de cuota TTS y límites pendientes de Growth, catálogo y Stripe Premium, impuestos/contrato, permisos y licencia de integraciones, capacidad de procesamiento. No se han inspeccionado ni modificado los proyectos en GitHub, AI Studio, Supabase o Vercel en esta actualización.
