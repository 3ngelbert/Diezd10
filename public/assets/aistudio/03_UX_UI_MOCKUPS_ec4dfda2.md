# 03 — Manual de pantallas, experiencia de usuario y mockups

## Actualización operativa v1.4 (prevalece)
Aplicar 18 como baseline del frontend reportado: scroll snap, YouTube, carrusel popular, título/descripción enlazados, evidencias desde guardados, menciones, menú inferior fijo, Mi perfil. Admin interno. No rehacer pantallas.


> **Vigencia v1.4 · 9 dic 2026.** Leer primero `00_MASTER.md`, `18_FRONTEND_ESTADO_Y_CONTRATOS.md`, `19_INTEGRACIONES_NOD.md` y `08_ROADMAP.md`. Estas fuentes prevalecen sobre especificaciones históricas contradictorias. SQL 01 y 03+04 instalados según propietario; no reejecutar. Frontend reportado, no auditado aquí. Fase 2: experiencias de creación, preferencias ampliadas, voz en off (30% de originales de pago), publicación automática autorizada, Business/Growth/Personal Premium. Premium = Growth $3,200 MXN. Admin interno, nunca en navegación pública.

**Requisitos funcionales aprobados + recomendaciones de diseño a validar en Stitch.** No se entregan mockups definitivos en esta versión; este es el contrato de requisitos para diseñarlos. Las rutas, layout, iconografía y endpoints propuestos no son contratos ya implementados. Ver `MOCKUPS/DESIGN.md` para reglas reutilizables, `02_PRODUCTO_MVP.md` para reglas de registro, `05_BASE_DE_DATOS.md` para contrato SQL y `11_PROTOCOLO_IA.md` para iteración.

## Recorridos prioritarios

```mermaid
flowchart TD
  A[Inicio video horizontal] --> B[Perfil público]
  A --> C[Buscar o preguntar]
  C --> D[Respuesta con tarjetas y evidencia]
  D --> B
  B --> E[Mapa / ruta externa]
  A --> F{Tres contenidos distintos (video o tarjeta)}
  F --> G[Registro rápido]
  G --> A
  B --> H[Preferencias / reportar]
  H --> I[Registro si requiere persistencia]
  I --> H
```

```mermaid
flowchart TD
  A[Entrada D10 Business] --> B[Autenticación]
  B --> C[Crear o seleccionar organización]
  C --> D[Buscar y reclamar establecimiento]
  D --> E[Revisión de representación]
  E -->|aprobada| F[Panel]
  E -->|pendiente o rechazada| G[Estado / aportar evidencia]
  F --> H[D10 Speech]
  H --> I[Cargar video]
  F --> I
  I --> J[Procesamiento y seguimiento]
  J --> K[Revisar resultados]
  K --> L[Descargar y publicar manualmente]
  F --> M[Planes / cuotas]
  M --> N[Contrato y Stripe]
  N --> F
```

## Reglas globales de interacción

- Móvil primero para consumidores (360–430 px como referencias de diseño, no límites); panel comercial responsive con sidebar en escritorio y navegación compacta en móvil. Usar botones reales, no `div` clicable. Mantener zoom del navegador y reflow; evitar scroll horizontal en contenido. Vídeo 16:9 centrado en móvil, nunca forzar recorte a 9:16. Admitir originales de otras relaciones de aspecto sin distorsión; decidir composición/letterbox en mockup y procesamiento.
- Una acción primaria por contexto. No llenar pantalla de iconos sin etiqueta; icono + texto/`aria-label` y ayudas disponibles. Contraste WCAG 2.2 AA, texto normal 4.5:1, controles/foco 3:1 según criterio aplicable; objetivo táctil recomendado 44×44 px, no confundir con mínimo normativo de 24 px. No depender únicamente de color, vibración o sonido. Respetar movimiento reducido; foco visible, Tab/Shift+Tab en orden lógico, Enter/Espacio para botones, Esc para cerrar diálogo, devolver foco al elemento de origen. No interceptar teclas innecesariamente. Etiquetas de formulario, errores asociados y mensajes de estado anunciables (`aria-live` con moderación).
- Video propio: botón pausa/reproducir, mute, captions, siguiente/anterior y audio descripción si existe; clic/tap para pausa como atajo, no única vía. Autoplay en silencio si navegador lo permite; opción persistente desactivar. No superponer controles propios sobre YouTube ni bloquear su reproductor. No autoplay múltiple; detener cuando desaparece o se abre diálogo/asistente. No hablar automáticamente encima de lector de pantalla; respuesta de audio a elección o preferencia explícita.
- Subtítulos (diálogo y sonidos), transcripción textual, audiodescripción (información visual relevante) y lector de pantalla resuelven necesidades diferentes. No prometer accesibilidad plena sin pruebas con usuarios.
- Solicitar ubicación, cámara o micrófono cuando la acción lo requiere; permitir alternativa sin permisos. Usar textos de estado, no barras con porcentajes simulados. Mantener el dato de procedencia y fecha. Prohibido mostrar sello D10 inventado en producción; fixtures rotulados DEMO.
- Estándar para todos los formularios: campos obligatorios visibles, validación local y servidor, guardar borrador si corresponde, impedir envío duplicado, preservar valores tras error, éxito anunciado y navegación clara. Para cada pantalla preparar 5 estados: normal, cargando, vacío, error/reintento, restringido (rol/plan/permiso). Para acciones críticas añadir confirmación; no exponer IDs/stack/credenciales al usuario.

## Inventario de pantallas y prioridad

C = consumidor, B = comerciante, O = operación, F = fase futura. Los IDs son estables aunque cambie el aspecto. Cada pantalla detalla elementos, interacciones, dependencias y criterios de aceptación. Un diálogo puede implementarse dentro de la pantalla indicada en lugar de ser ruta independiente.

| ID | Pantalla | Fase |
|---|---|---|
| C01 | Inicio / feed de videos | 1 |
| C02 | Registro rápido / continuación | 1 |
| C03 | Buscar / resultados IA | 1 |
| C04 | Asistente multimodal | 1 |
| C05 | Perfil público del lugar | 1 |
| C06 | Mapa / cómo llegar | 1 |
| C07 | Preferencias personales | 1 |
| C08 | Perfiles de experiencia | 1 |
| C09 | Detalle de compatibilidad y evidencia | 1 |
| C10 | Aportación comunitaria | 1 |
| C11 | Configuración y privacidad | 1 |
| B01 | Entrada comercial / planes | 1 |
| B02 | Autenticación comercial | 1 |
| B03 | Organizaciones y miembros | 1 básica; gestión equipo incremental |
| B04 | Buscar y reclamar negocio | 1 |
| B05 | Estado de reclamación | 1 |
| B06 | Panel principal de comerciante | 1 |
| B07 | D10 Speech / formulario | 1 |
| B08 | D10 Speech / resultado | 1 |
| B09 | Carga de video | 1 |
| B10 | Seguimiento de procesamiento | 1 |
| B11 | Revisión / descarga / publicación | 1 |
| B12 | Biblioteca y YouTube | 1 |
| B13 | Editar ficha pública | 1 |
| B14 | Accesibilidad del establecimiento | 1 |
| B15 | Suscripción, cuotas y facturación | 1 |
| B16 | Resultados básicos | 1 |
| O01 | Cola de revisión de reclamaciones | 1 |
| O02 | Moderación de contenido y accesibilidad | 1 |
| O03 | Operaciones técnicas y costos | 1 |
| F01 | Conocimiento privado | 2 |
| F02 | Asistente interno y enlace de WhatsApp | 2 |
| F03 | Conexiones de redes sociales | Paralela; activar tras permisos |
| F04 | Publicar / programar por canal | Posterior |
| F05 | Asistentes comerciales | 3 |
| F06 | Importación de cartera | 3 |
| F07 | Campañas y recuperación de cartera | 3 |
| F08 | Diagnóstico especializado | Posterior/si hay fondos |
| F09 | Inteligencia urbana institucional | Posterior |
| F10 | Marketplace / reservas / logística | Futuro |

## Especificaciones por pantalla

### D10-C01 — Inicio / feed de videos

**Fase:** 1. **Objetivo:** Inspirar y permitir decidir rápido sin directorio.

- **Debe llevar:** Marca compacta; buscador arriba; video 16:9; título y ubicación; avatar del lugar; distancia si disponible; aro, distintivo y compatibilidad con texto; botón rojo de voz; pausa, silencio, subtítulos, siguiente/anterior; enlace mapa/perfil.
- **Interacciones:** Abrir directamente en video; deslizar o usar botones para cambiar; solo un reproductor activo; al pasar tercer video propio abrir registro antes del siguiente; conservar cursor; pausar al abrir asistente.
- **Datos / backend:** api.public_feed, api.public_places, api.public_accessibility_coverage, api.public_badges, api.evaluate_compatibility; futura ruta de feed con gate.
- **Estados particulares:** Video restringido/eliminado, red lenta, autoplay bloqueado, feed vacío, ubicación negada, tercer video.
- **Criterio de aceptación:** No cargar cuarto contenido D10 distinto a visitante según regla; repetir no suma; YouTube no se bloquea; no mostrar dato falso; teclado permite todos los controles.
- **Sugerencia UX/UI (propuesta):** Priorizar video y buscador, no llenar borde de insignias. Controles D10 por fuera de YouTube. Mostrar primero compatibilidad y evidencia, no tres porcentajes competidores.

### D10-C02 — Registro rápido / continuación

**Fase:** 1. **Objetivo:** Captar al usuario sin obligarlo a crear contraseña.

- **Debe llevar:** Nombre; @usuario con disponibilidad; teléfono WhatsApp internacional con +52 editable; aviso de privacidad; CTA Confirmar mi WhatsApp; volver; código/token prellenado en enlace; estado esperando mensaje y confirmado/expirado.
- **Interacciones:** Nombre + usuario + WhatsApp; abrir enlace al número D10, el usuario envía mensaje, volver al navegador y consultar estado; sesión real Auth sólo tras prueba; cero mensajes salientes Evolution; volver al contenido original al concluir/cancelar.
- **Datos / backend:** Backend y `private.whatsapp_auth_challenges`; `api.begin_whatsapp_challenge`, `confirm_whatsapp_challenge`, `whatsapp_challenge_status`, `complete_whatsapp_identity` sólo servidor; Auth real y cookie vinculada; `api.record_consent` autenticado.
- **Estados particulares:** Esperando mensaje, confirmado, sesión pendiente, token expirado, usuario no disponible, teléfono no coincide, sin red, cancelado; no revelar si existe otro número.
- **Criterio de aceptación:** Nunca fingir sesión Auth al escribir teléfono; no leer perfil ajeno; no pedir contraseña, diagnóstico ni ambos contactos; acceso público esencial intacto.
- **Sugerencia UX/UI (propuesta):** Modal o pantalla breve accesible, un CTA de WhatsApp y retorno visible. Mostrar beneficio de continuar, no presión ni consentimiento preseleccionado.

### D10-C03 — Buscar / resultados IA

**Fase:** 1. **Objetivo:** Resolver intención concreta sin navegar videos.

- **Debe llevar:** Campo texto; micrófono; filtros de zona/categoría; chips de requisitos; tarjetas con nombre, distancia, razón, compatibilidad, evidencia/fecha, abrir perfil y mapa.
- **Interacciones:** Interpretar texto, validar filtros duros con SQL/PostGIS; recuperar conocimiento público; no completar ausencias con IA. Pregunta mínima si falta ubicación; actualizar resultados sin perder entrada.
- **Datos / backend:** api.nearby_places, api.public_places, api.evaluate_compatibility, api.search_public_knowledge mediante backend; analytics.demand_events y demand_requirements.
- **Estados particulares:** Sin cobertura, resultados insuficientes, requisito no cumplido, fallo IA, falta de ubicación, búsqueda cancelada.
- **Criterio de aceptación:** La respuesta distingue no verificado de no cumple; enlace de evidencia y procedencia; tarjetas accesibles; registra causa no resuelta sin texto sensible.
- **Sugerencia UX/UI (propuesta):** Respuesta directa en primeras líneas, filtros de requisitos visibles, resultados en tarjetas generadas, no directorio principal.

### D10-C04 — Asistente multimodal

**Fase:** 1. **Objetivo:** Conversar con Diezd10 por texto, voz o imagen.

- **Debe llevar:** Área de respuesta; caja texto; botón rojo grabar; detener/cancelar/enviar; archivo imagen y vista previa; selección respuesta texto/audio; indicadores escuchando y pensando; tarjetas contextuales.
- **Interacciones:** Toque alterna grabación, pulsación larga opcional; evitar doble envío; pedir permisos al activar; transcribir; ejecutar backend de búsqueda; TTS según preferencia; no persistir conversación completa por defecto.
- **Datos / backend:** Backend asistente urbano; conocimiento público y geo; configuración api.my_app_settings; preferencias locales o verificadas.
- **Estados particulares:** Permiso denegado, micrófono ausente, formato inválido, sin red, silencio, IA no disponible, audio no reproducible.
- **Criterio de aceptación:** Texto alternativa siempre; lector de pantalla anuncia estado; no inferir verificación por imagen; controles accesibles sin gestos.
- **Sugerencia UX/UI (propuesta):** Separar respuesta de reproducción de video para no solapar audio; mantener botón en borde izquierdo si mockup aprobado y cómodo; soportar ambas manos.

### D10-C05 — Perfil público del lugar

**Fase:** 1. **Objetivo:** Decidir si el lugar es adecuado y cómo contactarlo.

- **Debe llevar:** Nombre, foto/avatar si autorizado, ubicación y horarios, descripción, videos, contacto web/WhatsApp público, ruta, categorías, evidencia, aro, compatibilidad, distintivo, reportar.
- **Interacciones:** Abrir desde avatar, tarjetas o enlace directo; mostrar datos desconocidos como tales; sin tienda ni pagos integrados; enlaces externos seguros; permitir volver a video.
- **Datos / backend:** api.public_places, public_feed, public_accessibility, public_evidence, public_badges, public_accessibility_coverage.
- **Estados particulares:** Sin videos, sin evidencia, no publicado/retirado, horario no confirmado, contacto ausente.
- **Criterio de aceptación:** Información esencial pública sin registro; no mostrar contactos privados; datos caducados no se anuncian verificados; no vender aquí.
- **Sugerencia UX/UI (propuesta):** Encabezado breve, acciones llegar/contactar arriba; agrupar evidencia por necesidad, no reducirla a una nota.

### D10-C06 — Mapa / cómo llegar

**Fase:** 1. **Objetivo:** Ubicar resultados y facilitar ruta sin prometer accesibilidad vial.

- **Debe llevar:** Mapa o listado alternativo; marcadores; filtro zona; distancia recta etiquetada; ubicación opcional; botón abrir Google Maps u otro proveedor autorizado.
- **Interacciones:** Sin permiso GPS usar ciudad o ubicación manual; seleccionar marcador abre resumen; abrir ruta externa con destino; no inventar trayecto accesible ni duración.
- **Datos / backend:** api.nearby_places, geo.places, PostGIS; proveedor mapas a seleccionar.
- **Estados particulares:** GPS denegado, sin coordenadas, mapa falla, sin cobertura, ruta externa no disponible.
- **Criterio de aceptación:** Alternativa textual operable por teclado; no guardar coordenada personal exacta en analítica; distancia no se confunde con distancia caminando.
- **Sugerencia UX/UI (propuesta):** Mapa auxiliar, no pantalla principal; mantener perfil y mapa sincronizados.

### D10-C07 — Preferencias personales

**Fase:** 1. **Objetivo:** Configurar qué necesita el usuario sin solicitar diagnóstico.

- **Debe llevar:** Grupos movilidad, visual, auditivo, sensorial, familia, idioma; indispensable/deseable; guardar; limpiar; explicación uso y privacidad.
- **Interacciones:** Selección de criterios disponibles; unidades para medidas; guardar local o en perfil verificado con consentimiento adecuado; cambiar o borrar.
- **Datos / backend:** api.public_criteria, api.save_experience_profile, api.my_requirements, private.user_consents.
- **Estados particulares:** Sin criterios, valor inválido, sesión caducada, sin consentimiento, no persistido.
- **Criterio de aceptación:** No exigir discapacidad; no enviar preferencias privadas a estadísticas sin minimización; limpiar funciona; comparar unidades correctamente.
- **Sugerencia UX/UI (propuesta):** Usar lenguaje cotidiano y ejemplos, no test médico; permitir saltar y editar más tarde.

### D10-C08 — Perfiles de experiencia

**Fase:** 1. **Objetivo:** Cambiar de contexto: solo, familia, acompañante, viaje.

- **Debe llevar:** Tarjetas con nombre y requisitos; activo; crear, editar, duplicar/eliminar si se implementa; temporal.
- **Interacciones:** Activar perfil recalcula feed/compatibilidad; temporal no necesita guardarse; no asociar necesidades de tercero a identidad real.
- **Datos / backend:** private.experience_profiles, user_requirements; api.save_experience_profile, my_experience_profiles. Eliminar/duplicar requiere endpoint pendiente.
- **Estados particulares:** Sin perfiles, perfil no encontrado, cambio sin guardar, error.
- **Criterio de aceptación:** Solo perfiles propios; requisito indispensable se mantiene al cambiar; sin obligación de cuenta para perfil temporal.
- **Sugerencia UX/UI (propuesta):** Tarjetas simples y nombre de contexto; estado activo visible por texto y marca.

### D10-C09 — Detalle de compatibilidad y evidencia

**Fase:** 1. **Objetivo:** Explicar por qué coincide o no un lugar.

- **Debe llevar:** Resumen de estado; lista requisito/valor/unidad/estado; fecha; fuente; evidencia publicable; faltantes; aro de cobertura con denominador; distintivo separado.
- **Interacciones:** Solicitar cálculo determinista; requisito indispensable incompatible bloquea coincidencia; desconocido no equivale a negativo; abrir evidencia; reportar discrepancia.
- **Datos / backend:** api.evaluate_compatibility, public_accessibility, public_evidence, public_accessibility_coverage, public_badges.
- **Estados particulares:** Sin perfil, sin criterios aplicables, dato declarado, evidencia caducada, no compatible.
- **Criterio de aceptación:** No convertir porcentaje de cobertura en accesibilidad general; no otorgar sello por compatibilidad; no color solo.
- **Sugerencia UX/UI (propuesta):** Resumen textual con desplegables por criterio; evitar porcentajes sin denominador.

### D10-C10 — Aportación comunitaria

**Fase:** 1. **Objetivo:** Recibir correcciones sin cambiar automáticamente la ficha.

- **Debe llevar:** Lugar, criterio, valor observado, descripción, foto/video opcional futuro según permisos, fecha, consentimiento, enviar.
- **Interacciones:** Verificar cuenta para envío del RPC actual; validar datos; moderación; si archivo adjunto, flujo seguro aparte; reportar abuso y retiro.
- **Datos / backend:** api.submit_community_report, accessibility.community_reports; evidencia de archivo y moderación por backend aún pendientes.
- **Estados particulares:** Requiere autenticación, enviado pendiente, duplicado, rechazado, permiso cámara.
- **Criterio de aceptación:** No editar observación publicada directamente; no publicar rostros/datos privados sin autorización; estado visible.
- **Sugerencia UX/UI (propuesta):** Formulario breve y contextual desde el criterio, no auditoría exhaustiva para público.

### D10-C11 — Configuración y privacidad

**Fase:** 1. **Objetivo:** Controlar reproducción, idioma, voz y datos.

- **Debe llevar:** Autoplay, subtítulos, audio descripción, respuesta texto/audio, idioma, consentimiento, contacto, cerrar sesión, solicitar acceso/eliminación.
- **Interacciones:** Preferencias locales o autenticadas; actualizar settings; no activar micrófono por defecto; retirada consentimiento según finalidad; soporte de derechos por canal seguro.
- **Datos / backend:** api.save_app_settings, api.my_app_settings, api.record_consent; eliminación/exportación pendiente de backend.
- **Estados particulares:** Guardado, fallo, sesión caducada, sin audio descripción.
- **Criterio de aceptación:** Desactivar autoplay también para próximos videos; cambios persisten según contexto; no borrar sin confirmación.
- **Sugerencia UX/UI (propuesta):** Controles etiquetados y explicación breve, con apartado privacidad separado.

### D10-B01 — Entrada comercial / planes

**Fase:** 1. **Objetivo:** Explicar D10 Business y convertir a Free/Essential.

- **Debe llevar:** Promesa funcional, ejemplo de entrega, tabla de planes, cuotas, CTA registro, acceso; Business/Growth próximos.
- **Interacciones:** Leer catálogo real, precio y moneda; no vender plan no disponible; informar descarga manual; Free sin tarjeta.
- **Datos / backend:** api.public_plans; commerce.plans y plan_prices; términos.
- **Estados particulares:** Planes no disponibles, precio fiscal pendiente, conexión fallida.
- **Criterio de aceptación:** No hardcodear precio ni activar checkout de plan no disponible; no prometer ventas/publicación automática.
- **Sugerencia UX/UI (propuesta):** Mostrar resultado descargable y ahorro de trabajo antes de detalles técnicos.

### D10-B02 — Autenticación comercial

**Fase:** 1. **Objetivo:** Crear sesión verificada para gestionar organización.

- **Debe llevar:** Nombre y correo, flujo passwordless, privacidad y términos, reenvío, acceso existente.
- **Interacciones:** Supabase Auth confirma correo; registrar perfil; no duplicar cuenta consumidor; volver a acción solicitada.
- **Datos / backend:** auth.users, api.register_consumer, core.profiles.
- **Estados particulares:** Código/enlace vencido, correo no llega, sesión inválida.
- **Criterio de aceptación:** No crear organización si falta perfil verificado; Confirmar WhatsApp entrante y sesión Auth; representación comercial se verifica por separado.
- **Sugerencia UX/UI (propuesta):** Reutilizar componente C02 pero exigir sesión verificada para operaciones.

### D10-B03 — Organizaciones y miembros

**Fase:** 1 básica; gestión equipo incremental. **Objetivo:** Seleccionar organización activa y crear una nueva.

- **Debe llevar:** Selector, nombre, rol, sucursales, CTA crear, invitaciones cuando se implementen.
- **Interacciones:** api.create_organization asigna propietario y Free; elegir organización desde membresía; backend valida rol para cada acción; invitaciones/transferencia futuras.
- **Datos / backend:** api.my_organizations, api.create_organization, core.organization_members.
- **Estados particulares:** Sin organización, suspendida, sin permiso, invitación pendiente.
- **Criterio de aceptación:** Cambiar contexto no cruza datos; ningún ID de cliente concede acceso; no exponer gestión de equipo antes de backend.
- **Sugerencia UX/UI (propuesta):** Selector siempre visible en panel; separar cuenta personal de negocio.

### D10-B04 — Buscar y reclamar negocio

**Fase:** 1. **Objetivo:** Encontrar registro DENUE o solicitar alta.

- **Debe llevar:** Nombre, municipio/dirección, resultados con dirección/coordenada, confirmar sucursal, no encontrado, tipo evidencia.
- **Interacciones:** Buscar referencias por texto/geografía; escoger UUID de lugar; solicitud; evidencia privada; no otorgar acceso hasta revisión.
- **Datos / backend:** geo.denue_establishments, places, place_match_candidates, api.request_business_claim, private.claim_evidence. Búsqueda de referencias no publicadas necesita endpoint.
- **Estados particulares:** Coincidencia ambigua, ya reclamado, no encontrado, pendiente, disputa.
- **Criterio de aceptación:** No usar correo/teléfono DENUE como prueba exclusiva; no duplicar sucursales automáticamente.
- **Sugerencia UX/UI (propuesta):** Resultados compactos con mapa opcional y confirmación explícita de domicilio.

### D10-B05 — Estado de reclamación

**Fase:** 1. **Objetivo:** Informar situación y permitir corregir evidencias.

- **Debe llevar:** Estado, fecha, requisitos faltantes, carga evidencia privada, contacto soporte, sucursal.
- **Interacciones:** Consultar claim; añadir evidencia permitida vía backend; tras aprobar acceder al panel; rechazo/disputa con razón comunicable.
- **Datos / backend:** api.my_claims, private.claim_evidence, core.business_locations.
- **Estados particulares:** Pendiente, aprobada, rechazada, disputa, transferencia.
- **Criterio de aceptación:** No mostrar material privado a terceros; aprobación solo operador autorizado; reenvío idempotente.
- **Sugerencia UX/UI (propuesta):** Cronología de pasos, sin prometer plazos no definidos.

### D10-B06 — Panel principal de comerciante

**Fase:** 1. **Objetivo:** Dar acceso inmediato a las dos acciones de valor.

- **Debe llevar:** Organización, plan y estado, cuotas utilizadas/restantes, Crear guion, Cargar video, biblioteca, ficha, últimas tareas, plan/portal, alertas.
- **Interacciones:** Navegar según rol y entitlement; mostrar progreso por trabajo, acciones permitidas, descargas; si reclamación no aprobada explicar bloqueo.
- **Datos / backend:** api.my_organizations, my_business_locations, my_usage, my_subscription, my_processing_jobs, my_content; endpoint de límites efectivos pendiente.
- **Estados particulares:** Sin sucursal, sin piezas, cuota agotada, plan pendiente, falta permiso.
- **Criterio de aceptación:** No mostrar métricas inventadas ni habilitar botones de planes no activos; cambio de organización invalida cache anterior.
- **Sugerencia UX/UI (propuesta):** Dos CTA grandes; evitar un CRM complejo. En escritorio navegación lateral, en móvil accesos compactos.

### D10-B07 — D10 Speech / formulario

**Fase:** 1. **Objetivo:** Generar guion útil con mínimo esfuerzo.

- **Debe llevar:** Sucursal, tema/producto, objetivo, audiencia, duración, tono, diferenciador, información adicional, canal, CTA, cuota.
- **Interacciones:** Precargar conocimiento autorizado; generar texto con modelo económico; reservar guion; validar ocho piezas; guardar borrador y mostrar resultado.
- **Datos / backend:** content.scripts, knowledge.sources/facts/chunks, api.reserve_usage/finalize_usage por backend.
- **Estados particulares:** Cuota, falta datos, modelo falla, afirmación no confirmada.
- **Criterio de aceptación:** No inventar precios ni accesibilidad; ocho piezas en orden; 110–140 palabras de referencia por 60s; no usar conocimiento privado fuera de plan.
- **Sugerencia UX/UI (propuesta):** Campos esenciales primero y avanzados desplegables; mostrar ejemplos cortos.

### D10-B08 — D10 Speech / resultado

**Fase:** 1. **Objetivo:** Revisar y utilizar el guion.

- **Debe llevar:** Título, objetivo, ocho bloques, guion continuo, tiempo estimado, visuales, CTA, texto publicación, copiar, editar, regenerar, vincular a video.
- **Interacciones:** Editar sin consumir nuevo guion si edición manual; regenerar con reserva; asociar al video posterior; confirmar hechos nuevos antes de publicar.
- **Datos / backend:** content.scripts, api.my_scripts; mutación segura pendiente.
- **Estados particulares:** Borrador, generado, error, cuota, sin contenido verificable.
- **Criterio de aceptación:** Copiar texto continuo; bucles resueltos; estado no implica hecho verificado; no inventar datos.
- **Sugerencia UX/UI (propuesta):** Vista de lectura a cámara sin distracciones, texto grande opcional; no desarrollar teleprompter complejo ahora.

### D10-B09 — Carga de video

**Fase:** 1. **Objetivo:** Aceptar original autorizado y preparar proceso.

- **Debe llevar:** Sucursal, archivo, título opcional, guion asociado, idioma, confirmación derechos, duración/tamaño, cuotas, cargar/cancelar.
- **Interacciones:** Solicitar URL firmada al backend; subir directo R2; confirmar objeto; FFprobe valida; reservar recursos; job; mostrar error recuperable; nunca enviar binario a n8n/Vercel.
- **Datos / backend:** content.content_items, media_assets, content_permissions, processing_jobs, commerce.usage_records.
- **Estados particulares:** Archivo inválido, cuota, conexión interrumpida, URL vencida, tamaño exceso, no autorizado.
- **Criterio de aceptación:** No procesar antes de validar/reservar; Free ≤60s/archivo; origen no público; no dejar reserva colgada.
- **Sugerencia UX/UI (propuesta):** Drag-drop opcional escritorio; selector nativo móvil, progreso real, explicar qué se conserva y hasta cuándo.

### D10-B10 — Seguimiento de procesamiento

**Fase:** 1. **Objetivo:** Entender avances sin consultar soporte.

- **Debe llevar:** Trabajo, etapas, estado, intento, fecha, acciones reintentar/cancelar según estado, enlace resultado.
- **Interacciones:** Polling moderado o actualización segura; mostrar queued/running/ready/failure según datos reales; reintentar solo etapa/destino; liberar cuota cuando proceda.
- **Datos / backend:** api.my_processing_jobs, my_media; content.processing_jobs, usage_records.
- **Estados particulares:** En cola, en ejecución, fallido, lease vencido, listo, cancelado.
- **Criterio de aceptación:** No duplicar proceso ni consumo por refrescar; mostrar razón útil sin secretos; caducidad visible.
- **Sugerencia UX/UI (propuesta):** Pasos discretos, no % inventado; notificación dentro del panel.

### D10-B11 — Revisión / descarga / publicación

**Fase:** 1. **Objetivo:** Entregar valor inmediato y decidir publicación pública.

- **Debe llevar:** Preview, miniatura, subtítulos/transcripción, copy, descargar MP4, copiar texto, editar metadatos, declarar permisos, publicar en D10/enlazar YouTube, retirar.
- **Interacciones:** Revisar y aprobar; descarga firmada; publicación D10 solo con derechos y revisión; manual redes externas; no decir publicado sin confirmación.
- **Datos / backend:** content.media_assets, caption_tracks, caption_segments, transcriptions, content_permissions, content_items.
- **Estados particulares:** Listo, pendiente revisión, retirado, expirado, no autorizado, descarga vencida.
- **Criterio de aceptación:** Solo asset propio/autorizado; no publicar original privado; conservación de final 6 meses desde publicación; puede retirar.
- **Sugerencia UX/UI (propuesta):** Separar CTA Descargar de Publicar en D10; etiquetas "manual" y "en revisión" claras.

### D10-B12 — Biblioteca y YouTube

**Fase:** 1. **Objetivo:** Gestionar resultados y referencias existentes.

- **Debe llevar:** Lista/tarjetas por fecha/sucursal/estado, miniatura, duración, vencimiento, enlace externo, gestionar/retirar, buscar.
- **Interacciones:** Agregar ID YouTube validado; verificar disponibilidad/embed; fallback autorizado R2; ocultar si eliminado; historial no equivale a copia audiovisual.
- **Datos / backend:** api.my_content, my_media, content.media_assets y content_items.
- **Estados particulares:** Vacío, video privado/restringido, enlace inválido, expirado, retirado.
- **Criterio de aceptación:** No descargar YouTube automáticamente; no exponer URL privada; retirar respeta derechos; preservar conocimiento permitido.
- **Sugerencia UX/UI (propuesta):** Filtro "Listos para descargar" y próximos a vencer; no mostrar vídeos inactivos como reproducibles.

### D10-B13 — Editar ficha pública

**Fase:** 1. **Objetivo:** Actualizar datos comerciales sin pagar.

- **Debe llevar:** Nombre comercial, dirección, horario, contacto público, descripción, productos/servicios como información, sitio web, procedencia, guardar.
- **Interacciones:** Validar control de sucursal; campos relevantes pasan revisión; no sobrescribir fuente DENUE original; vista previa.
- **Datos / backend:** geo.places, core.business_profiles, business_locations, knowledge.facts; endpoints de edición pendientes.
- **Estados particulares:** Pendiente, sin permiso, conflicto, cambio rechazado.
- **Criterio de aceptación:** Datos privados no aparecen; horario declarado etiquetado; sin venta integrada.
- **Sugerencia UX/UI (propuesta):** Edición por secciones y guardado claro; no volver a pedir datos ya disponibles.

### D10-B14 — Accesibilidad del establecimiento

**Fase:** 1. **Objetivo:** Aportar información/evidencia de forma objetiva.

- **Debe llevar:** Criterios aplicables, sí/no/medida/valor, desconocido, evidencia, fecha, estado, solicitud diagnóstico.
- **Interacciones:** Guardar como declarado, revisión por operador; observación con unidad; no garantizar sello por pago; solicitar evaluación separada.
- **Datos / backend:** accessibility.criteria, place_criteria, observations, evidence, assessments, badges; backend pendiente.
- **Estados particulares:** No aplicable, sin evaluar, declarado, evidencia revisada, verificado, discrepancia.
- **Criterio de aceptación:** No permitir comerciante aprobar su evaluación; mediciones válidas y fecha; adjunto privado por defecto.
- **Sugerencia UX/UI (propuesta):** Formulario progresivo por categoría, mostrar faltantes y beneficio, no puntuación universal.

### D10-B15 — Suscripción, cuotas y facturación

**Fase:** 1. **Objetivo:** Consultar plan, contratar o gestionar pago.

- **Debe llevar:** Planes, límites, uso, complementos, contrato vigente, CTA Checkout, portal, pagos, datos fiscales cuando proceda.
- **Interacciones:** Seleccionar precio real; aceptar versión contrato; servidor crea Checkout; webhook confirma; portal para cambios; Free sin Stripe; estado efectivo tras conciliación.
- **Datos / backend:** api.public_plans,my_subscription,my_usage; commerce.plan_prices, contracts, subscriptions, webhook_events, payments, billing_profiles, invoices.
- **Estados particulares:** Pendiente pago, exitoso confirmado, fallido, cancelación, plan no disponible, IVA pendiente.
- **Criterio de aceptación:** No activar por redirect; roles owner/admin/billing; precios fiscales resueltos antes de producción.
- **Sugerencia UX/UI (propuesta):** Mostrar precio total y periodo, qué incluye/no incluye; estado pendiente claro.

### D10-B16 — Resultados básicos

**Fase:** 1. **Objetivo:** Mostrar entregables y valor operativo.

- **Debe llevar:** Guiones, vídeos/minutos, piezas descargadas, publicaciones confirmadas, visitas/consultas si medidas, rango fecha.
- **Interacciones:** Consultar eventos propios; distinguir observaciones y estimaciones; exportación futura.
- **Datos / backend:** analytics.events, publication_metrics, commerce.usage_records; vistas de agregación por org pendientes.
- **Estados particulares:** Sin datos, periodo parcial, métricas externas no conectadas.
- **Criterio de aceptación:** No inventar ventas, no presentar descarga como publicación, no mostrar métricas de otros.
- **Sugerencia UX/UI (propuesta):** Primero entregables verificables, luego alcance cuando exista; no gráfico vacío con números ficticios.

### D10-O01 — Cola de revisión de reclamaciones

**Fase:** 1. **Objetivo:** Operar excepciones sin exponer material privado.

- **Debe llevar:** Solicitudes, organización/sucursal, evidencia privada, estado, notas, aprobar/rechazar/disputa.
- **Interacciones:** Autenticar operador con rol separado; revisar evidencia proporcional; api.approve_business_claim backend; auditar decisión; resolver conflictos.
- **Datos / backend:** core.business_claims, private.claim_evidence, api.approve_business_claim; rol ops externo/endpoint pendiente.
- **Estados particulares:** Conflicto, evidencia vencida, pendiente, rechazada.
- **Criterio de aceptación:** Operador no obtiene poderes por rol comercial; no exponer service_role; registrar revisión.
- **Sugerencia UX/UI (propuesta):** Panel interno mínimo o herramienta operativa protegida; no construir administración compleja.

### D10-O02 — Moderación de contenido y accesibilidad

**Fase:** 1. **Objetivo:** Mantener conocimiento público confiable.

- **Debe llevar:** Cola aportaciones, fuentes, comparación valores, derechos, evidencia, fecha, publicación/retirada, criterio.
- **Interacciones:** Revisar fuente; separar declaración/evidencia/verificación; aprobación formal; resolver disputas, caducidad y revocación.
- **Datos / backend:** content.content_permissions, accessibility.community_reports, verification_reviews, observations, knowledge.sources/facts.
- **Estados particulares:** En revisión, evidencia insuficiente, conflicto, revocada.
- **Criterio de aceptación:** IA no aprueba automáticamente; distintivo solo con evaluación aprobada y vigente.
- **Sugerencia UX/UI (propuesta):** Mostrar diferencias y razón de decisión; acceso mínimo.

### D10-O03 — Operaciones técnicas y costos

**Fase:** 1. **Objetivo:** Detectar saturación, fallos y gastos.

- **Debe llevar:** Jobs, intentos, lease, costos por proveedor, cola por plan, errores webhook, presupuesto Free, enlaces a logs.
- **Interacciones:** Monitorear, reintentar seguro, cancelar, conciliar reservas, alertar, suspender abuso.
- **Datos / backend:** content.processing_jobs, commerce.usage_records/free_budget_limits/webhook_events; métricas de VPS.
- **Estados particulares:** Cola saturada, error repetido, webhook duplicado, cupo agotado.
- **Criterio de aceptación:** No logs con tokens/PII; acciones auditables; no reintento infinito.
- **Sugerencia UX/UI (propuesta):** Tabla operativa simple y filtros por estado; no construir BI completo.

### D10-F01 — Conocimiento privado

**Fase:** 2. **Objetivo:** Administrar documentos privados de Business/Growth.

- **Debe llevar:** Carga, tipo, finalidad, permisos, estado indexación, cuota, versión, retirar/exportar.
- **Interacciones:** Validar plan, antivirus/validación tipo, extraer texto, indexar 1536 según modelo; revocar búsqueda al retirar.
- **Datos / backend:** knowledge.sources/documents/chunks/facts, commerce.entitlements; Supabase Storage privado.
- **Estados particulares:** Cuota, fallo OCR/extracción, revisión, revocado, impago.
- **Criterio de aceptación:** No mezclar urbano/privado; solo miembro autorizado; retirar de búsqueda.
- **Sugerencia UX/UI (propuesta):** Separar visualmente público y privado; explicar quién puede utilizarlo.

### D10-F02 — Asistente interno y enlace de WhatsApp

**Fase:** 2. **Objetivo:** Consultar negocio por canal compartido.

- **Debe llevar:** Estado de enlace, teléfono, organización, permisos, consultas restantes, preguntas sugeridas.
- **Interacciones:** Verificar control mediante mecanismo aprobado; seleccionar organización si múltiple; consultas internas autorizadas; cambios requieren confirmación.
- **Datos / backend:** private.communication_channels/assistant_configs, api.resolve_verified_phone/search_internal_knowledge; enlace pendiente.
- **Estados particulares:** Sin vinculación, varias org, plan inactivo, cuota, acceso negado.
- **Criterio de aceptación:** Número solo declarado no concede acceso; no guardar chat completo por defecto.
- **Sugerencia UX/UI (propuesta):** Interfaz simple, no un bot independiente por cliente.

### D10-F03 — Conexiones de redes sociales

**Fase:** Paralela; activar tras permisos. **Objetivo:** Conectar y seleccionar cuentas por organización.

- **Debe llevar:** Tarjetas Facebook/Instagram/TikTok/YouTube, estado, cuenta, permisos, conectar/reconectar/desconectar, historial.
- **Interacciones:** OAuth oficial, state/PKCE cuando aplica, selección cuenta, secreto servidor, renovar/revocar. Si no aprobado mostrar solo descarga manual.
- **Datos / backend:** content.social_accounts/publications/publication_attempts; Vault/n8n y proveedores.
- **Estados particulares:** No conectado, expirado, permisos faltantes, restringido, revocado.
- **Criterio de aceptación:** No pedir contraseñas; no mostrar token; una org no publica en cuenta de otra.
- **Sugerencia UX/UI (propuesta):** Mostrar qué se autoriza y para qué; CTA disponible únicamente si integración funciona.

### D10-F04 — Publicar / programar por canal

**Fase:** Posterior. **Objetivo:** Automatizar publicación autorizada.

- **Debe llevar:** Selección de destinos y formatos, vista previa/copy por canal, programar, estado y errores por red.
- **Interacciones:** Validar permiso, cuota, políticas, aceptación; publicar job por destino, reintentar solo fallo; guardar ID proveedor.
- **Datos / backend:** content.publications, publication_attempts, publication_metrics.
- **Estados particulares:** Pendiente, enviado, publicado confirmado, fallido, token expirado.
- **Criterio de aceptación:** No duplicar publicaciones; éxito solo tras confirmación; respetar revocación.
- **Sugerencia UX/UI (propuesta):** Una tarjeta por canal y fallback manual.

### D10-F05 — Asistentes comerciales

**Fase:** 3. **Objetivo:** Configurar agente propio WhatsApp y web.

- **Debe llevar:** Canales, objetivos, conocimiento autorizado, tono, horarios, transferencia humana, cuotas, prueba.
- **Interacciones:** Conectar vía WhatsApp oficial; mapear canal/org/contacto, testar aislamiento, activar solo con Growth operativo.
- **Datos / backend:** private.communication_channels, assistant_configs, conversations, messages; search_commercial_knowledge.
- **Estados particulares:** Canal desconectado, sin plan, error, transferencia humana.
- **Criterio de aceptación:** No exponer conocimiento interno no autorizado; no inventar política comercial; evitar persistencia innecesaria.
- **Sugerencia UX/UI (propuesta):** Wizard por pasos y entorno de prueba; no habilitar automatización sin confirmación.

### D10-F06 — Importación de cartera

**Fase:** 3. **Objetivo:** Importar contactos y comprobar consentimiento.

- **Debe llevar:** CSV/Sheets, mapeo columnas, vista previa, duplicados, consentimiento/exclusión, importar.
- **Interacciones:** Normalizar teléfonos, dedup por org, no suponer opt-in; marcar desconocido como no apto para campañas.
- **Datos / backend:** private.contacts, contact_consents; importación backend pendiente.
- **Estados particulares:** Columnas inválidas, duplicados, sin opt-in, cuota excedida.
- **Criterio de aceptación:** No copiar cartera a RAG público ni enviar sin consentimiento; nunca exponer otras org.
- **Sugerencia UX/UI (propuesta):** Vista previa con conteos y errores; no CRM de propósito general.

### D10-F07 — Campañas y recuperación de cartera

**Fase:** 3. **Objetivo:** Enviar mensajes permitidos y registrar resultados.

- **Debe llevar:** Segmento, plantilla aprobada, presupuesto, calendario, contactos elegibles, CTA aprobar, pausa y baja.
- **Interacciones:** Validar consentimiento, plantilla, ventanas, límites, presupuesto; envíos dosificados; webhook, opt-out y handoff.
- **Datos / backend:** commerce.campaigns/campaign_contacts, private.contacts/contact_consents/messages.
- **Estados particulares:** Pendiente, activa, pausa, límite, fallo, finalizada, baja.
- **Criterio de aceptación:** Baja detiene futuros envíos; no seguimientos infinitos; cobros de Meta separados si corresponde.
- **Sugerencia UX/UI (propuesta):** Resumen de destinatarios y costo antes de activar; estado por campaña.

### D10-F08 — Diagnóstico especializado

**Fase:** Posterior/si hay fondos. **Objetivo:** Solicitar y gestionar evaluación profesional.

- **Debe llevar:** Alcance, solicitud, costo por definir, agenda, metodología, informe, acciones correctivas.
- **Interacciones:** Evaluador autorizado independiente; versión metodología; evidencia, revisión, vigencia; distintivo solo si criterio cumplido.
- **Datos / backend:** accessibility.assessments/observations/evidence/badges/place_improvements; commerce.products.
- **Estados particulares:** Solicitado, evaluación, revisado, expirado, disputa.
- **Criterio de aceptación:** Pago no garantiza sello; no afirmar certificación oficial.
- **Sugerencia UX/UI (propuesta):** Informe accionable por criterio y siguiente mejora.

### D10-F09 — Inteligencia urbana institucional

**Fase:** Posterior. **Objetivo:** Consultar datos agregados y cobertura.

- **Debe llevar:** Zona, periodo, cobertura DENUE, establecimientos evaluados, demanda no resuelta por causa, exportaciones autorizadas.
- **Interacciones:** Agregación con tamaño mínimo y supresión; derechos y licencia; nunca filtrar usuario o trayectoria individual.
- **Datos / backend:** analytics.zone_metrics, demand_events/demand_requirements; vistas/productos de datos futuros.
- **Estados particulares:** Muestra insuficiente, sin cobertura, acceso restringido.
- **Criterio de aceptación:** No confundir falta de datos con falta de oferta; no reidentificación.
- **Sugerencia UX/UI (propuesta):** Gráficos con denominadores y fuente/fecha; exportación sujeta a contrato.

### D10-F10 — Marketplace / reservas / logística

**Fase:** Futuro. **Objetivo:** Vender y reservar solo tras validar demanda y operación.

- **Debe llevar:** Catálogo, pedido, checkout, estado, guía, devoluciones, soporte; diseños se definirán posteriormente.
- **Interacciones:** Usar modelo de pedidos/liquidación adecuado, evaluar Stripe Connect e impuestos; integrar Chillb0x por API, no copiar credenciales.
- **Datos / backend:** Nuevas migraciones necesarias: products actual es catálogo de servicios D10, no inventario de comerciantes.
- **Estados particulares:** Sin stock, pago pendiente, devolución, disputa, reserva no confirmada.
- **Criterio de aceptación:** No cobrar antes de implementar fulfillment, conciliación y política; no confundir suscripción con compra.
- **Sugerencia UX/UI (propuesta):** No incluir en mockup funcional fase 1; puede quedar en presentación de visión rotulada.

## Entrega a Stitch y AI Studio

Crear un proyecto visual de D10 y otro conjunto de pantallas B2B bajo mismo sistema de diseño. Por pantalla conservar ID, captura, variante móvil/escritorio, enlace exportado, requisitos, estados, componentes reutilizados y versión. Probar recorridos antes de exportar. Usar `MOCKUPS/DESIGN.md` como propuesta inicial y sustituirla con el diseño aprobado/exportado de Stitch, manteniendo revisión de accesibilidad. Si aparece la opción de enviar a AI Studio, comprobar que el diseño exportado mantiene proporción y estados; si falla, usar PNG/código exportado + especificación, no repetir diseño desde cero. AI Studio no debe inventar endpoints ni afirmar que un mockup está conectado.

Orden de mockups: C01/C02/C03/C04/C05/C09 → C06/C07/C08/C10/C11 → B01/B02/B03/B04/B05 → B06/B07/B08/B09/B10/B11/B12 → B13/B14/B15/B16 → O01–O03. F01–F10 se mantienen como contratos de futuro, no se construyen aún. Revisar en móvil real, teclado, lector de pantalla y modo de alto contraste. Los IDs de pantalla de la tabla son referencia estable, no nombre obligatorio del componente.

## Pantallas adicionales — requisitos v1.2

IDs C12–C23 son nuevos, conservar IDs C01–C11 originales. Sugerencia UI: barra Explorar, Guardados, Crear, Círculos, Perfil; mantener buscador superior y controles actuales; validar en Stitch. Acciones con texto/aria-label, 44 px recomendado, foco visible, navegación por teclado. Estados carga, vacío, error, sin permisos, offline en cada pantalla. No cambiar pantallas Business/Admin aprobadas salvo integración modular.

| ID / fase | Debe contener y comportamiento | Datos / aceptación |
|---|---|---|
| C12 · 1A Perfil personal | Avatar inicial, nombre, @handle, botón configuración; Mis colecciones, círculos, estudio, mis experiencias (1B); selector D10 Business sólo si procede | `my_social_profile`, `my_personal_workspace`; teléfono nunca público; no mostrar sello de accesibilidad por verificar WhatsApp |
| C13 · 1A Guardar tarjeta | Bottom sheet con listas, crear colección, selección, nota opcional; cerrar devuelve foco; mostrar éxito | `my_collections`, `save_collection_card`; guardar por UUID, no duplicar datos |
| C14 · 1A Mis colecciones | Lista de títulos y cantidad; crear/editar/privacidad; filtros básicos | `create_collection`, `update_collection`, `delete_collection`; privado por defecto |
| C15 · 1A Detalle colección | Tarjetas, ordenar, quitar, notas personales; compartir enlace sólo si pública, compartir tarjeta a círculo | `my_collection_items`, `shared_collection_items`, `reorder_collection_card`; ocultar notas en enlace público; marcar retirada sin mostrar contenido revocado |
| C16 · 1A Mis círculos | Listado propios/miembro, crear, perfil público/privado, buscar por nombre; no feed infinito | `visible_circles`, `create_circle`; público se puede explorar; privado sólo autorizado |
| C17 · 1A Círculo/tablero | Nombre, descripción, miembros, tarjetas, añadir, quitar, comentarios de cada tarjeta, compartir grupo WhatsApp opcional | `visible_circle_items`, `my_circle_members`, `add_circle_card`, `remove_circle_card`; miembro puede contribuir, admin invita/modifica; no chat |
| C18 · 1A Comentarios | Drawer de comentarios públicos en video/perfil; respuestas, me gusta, denuncia, estados pendiente/moderado; variante conversación contextual de tarjeta | `public_comments` vía backend, RPC Comunidad; `visible_context_comments`, `create_context_comment`; ningún comentario privado visible en ficha pública |
| C19 · 1A Invitación | Crear link temporal, copiar o compartir manualmente por WhatsApp; buscar @usuario; aceptar tras registro; caducidad/uso agotado | `create_social_invitation`, `redeem_social_invitation`, `revoke_social_invitation`; ningún envío por Evolution; invitación no es marketing |
| C20 · 1A Estudio personal | Dos créditos disponibles/consumidos; subir video de hasta 60s; D10 Speech, revisar subtítulos, estado job y descargar; visibilidad por defecto privada; elegir publicar explícitamente | Reutilizar B07–B12 y content/media/scripts/jobs; workspace técnico personal; quota y FFprobe servidor; no voz en off Free |
| C21 · 1B Crear experiencia | Tipo permanente/temporal, título, descripción, fecha/zona horaria y fin si temporal, lugar vinculado opcional o independiente, público/privado, cupo opcional, borrador | `create_experience`; no crear negocio/sucursal ficticia; revisión antes de publicar; fechas coherentes |
| C22 · 1B Experiencia | Tarjeta universal 16:9; organizador, descripción, horario/ubicación según permiso, guardar, comentarios, asistir, invitar/colaborar | `public_experiences`, `my_experiences`, `set_experience_rsvp`; vencida no recomendar como próxima; privado no aparece en feed |
| C23 · 1B Premium creativo | Comparar Free/Premium con cuotas configurables; voz en off guion→voz→preescucha→mezcla; precio no definido; descarga y consentimiento | `personal_plans` y entitlements; no activar checkout ni IA de voz hasta precio, cuotas, costo y prueba |

### Administración adicional

O04 · Moderación Comunidad: cola pública por revisión, denuncias, acciones public/hidden/rejected, hallazgos pendientes de revisión editorial; moderación contextual separada y mínimo acceso a conversaciones privadas reportadas. O05 · Operación identidad: estado de challenges, caducidad, fallos LID, recuperación, sin mostrar tokens ni mensajes completos. O06 · Operación personal: cuotas, jobs, presupuesto Free compartido y Personal Premium no disponible. No hacer públicas métricas demo.

**UI de seguridad:** pantalla de invitación privada no muestra título/ubicación/asistentes hasta redimir permiso; una lista pública no muestra notas privadas; los comentarios contextuales se etiquetan “En este círculo”. Control de voz/subtítulos no sustituye audiodescripción.

**Navegación inicial:** conservar layout actual App Descubrimiento y reproductor; añadir botón Guardar y selector C13 antes de introducir pestañas completas. Validar navegación sin reescribir Business/Admin.
