# 17 — Continuidad de Google AI Studio sin reiniciar

## Actualización operativa v1.4 (prevalece)
No ejecutar prompt previo ni reiniciar AI Studio. Último frontend reportado consolidado; integración con Nod comienza INF-00. Admin interno no público.


Versión 1.2. No se recibió ni inspeccionó el repositorio en esta sesión. Según reportes de implementación del fundador, el prototipo incluye App Descubrimiento, D10 Business y D10 Admin con persistencia local/fixtures; YouTube IFrame Player API real, cuatro perfiles reales de Guanajuato, navegación y componentes. No se confirmó conexión Supabase. Un reporte mencionó contenedor 9:16; decisión vigente: presentación horizontal 16:9. No afirmar build/test real a partir de reporte. La instalación SQL existe por separado.

## Decisión: conservar proyecto

Exportar código actual a GitHub (privado si contiene contexto), guardar copia y commit base antes de aplicar cambios. No copiar `.env`, credenciales, tokens, registros de clientes ni mensajes. Crear rama feature por módulo. Inspeccionar package.json, scripts, dependencias, estructura, rutas, estado, tipos y persistencia. Ejecutar build/lint/tests disponibles en la base y anotar resultado. Si el proyecto ya tiene `src/data/diezd10Data.ts`, `SmartImage.tsx`, `DiscoveryFeedView.tsx`, `YouTubePlayer` según reporte, inspeccionarlos primero; no asumir rutas ni reescribir por nombre. Conservar componente de reproducción real, eventos, pause/autoplay/mute y control de errores; adaptar aspect ratio 16:9 sin recortar ni overlays prohibidos. No modificar D10 Business/Admin salvo el módulo específico solicitado.

## Iteraciones recomendadas

| Orden | Tarea | Entrega y criterio |
|---|---|---|
| 0 | Exportar, backup GitHub, commit baseline | tres entornos abren, build/lint documentados, sin secretos |
| 1 | Modelos tipados y adaptador | tarjeta referencia `place/content/experience`, nullable place_id, usuario @handle, scope público/privado; datos demo etiquetados; interfaces conservadas |
| 2 | Mockups de registro y navegación | C02, C12–C20 en Stitch; aprobar estados, bottom sheet guardado y comentarios; no reiniciar |
| 3 | Gate UI y registro entrante demo | tres distintos, conservar deep link, pantalla esperando mensaje, no fingir Auth real; YouTube permitido |
| 4 | Perfil/Guardados | notas privadas, CRUD fixtures, guardar por UUID y listas; no duplicar tarjetas |
| 5 | Círculos/Comentarios | público/privado, admin/miembro, tarjetas, comentario contextual, enlaces demo no envían WhatsApp; moderación separada |
| 6 | Estudio personal | reutilizar Business Speech/carga/subtítulos/descarga; cuotas demo separadas; Free sin voz en off |
| 7 | Backend real | después de verificar migración, gateway servidor, POC Auth (16), RPC y RLS, conectar adaptador módulo a módulo; no service_role browser |
| 8 | Vercel Preview | variables servidor, pruebas anon/A/B, R2 directo, FFmpeg/n8n; regresión de tres entornos; no pasar producción hasta pruebas |
| 9 | MVP 1B | experiencias independientes, RSVP, Premium/TTS sólo después de 1A y validación comercial |

## Contrato frontend/backend

No usar fixtures para representar hechos confirmados. Adaptador `DiscoveryRepository` (nombre propuesto) con interfaces tipadas y dos implementaciones: demo y real. No copiar toda base a localStorage ni guardar tokens/PII. En demo, datos rotulados y relaciones persistentes sólo para validar UX; no presentar usuario demo como autenticado. En real, servidor valida cookie/JWT y prueba WhatsApp, gate y permisos; usa servicio sólo en entorno server. RPC listas/círculos con JWT real (`auth.uid()`); views públicas restringidas a gateway. `api.public_feed` conserva columnas pero place_id puede ser nulo; tipar correctamente, fallback accesible sin mapa si no ubicación. Proteger Business/Admin: separación de rutas, tenant y roles. Implementar comentarios D10 Comunidad de migración consolidada, no crear tablas/columnas desde AI Studio. Revisar 05 y diccionario.

## Prompt para la siguiente sesión de AI Studio (primera iteración)

```text
Continúa EXCLUSIVAMENTE sobre el proyecto Diezd10 actual. No lo regeneres ni crees otra app. Antes de editar, identifica framework, package.json, componentes, datos demo, navegación, reproducción YouTube y persistencia. Lee 00_MASTER.md v1.2, 09_DECISIONES.md, 10_ESTADO_Y_TAREAS.md, 17_CONTINUIDAD_AI_STUDIO.md y los requisitos pertinentes de 03/15/16. Mantén App Descubrimiento, D10 Business y D10 Admin, dependencias y comportamiento existente. El objetivo de esta iteración es auditar y preparar el contrato de tarjeta universal (place/content/experience), identidad @usuario y adaptador de datos sin conexión real ni nueva autenticación. Corrige sólo si el contenedor de video no respeta 16:9 aprobado; conserva YouTube IFrame API y controles fuera del reproductor. No agregues aún chat, seguidores, voz en off Free, Stripe Premium ni eventos 1B. No migres Supabase, no uses service_role ni inventes endpoints. Conserva fixtures claramente demo. Reporta estructura real, archivos propuestos y riesgos; ejecuta build/lint disponibles, informa cuáles sí se ejecutaron. Espera aprobación del módulo antes de modificar otras pantallas.
```

En iteración siguiente usar prompt por C02, C12–C20, no copiar todo el manual como prompt único. Para integración real añadir SQL consolidado y verificación de Supabase y definir endpoint exacto. Los nombres de componentes y repositorios deben derivarse del proyecto, no imponerse sin inspección.
