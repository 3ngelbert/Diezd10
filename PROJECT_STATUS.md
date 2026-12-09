# PROJECT_STATUS — Diezd10

Estado actual: **Bloque 02 completado (Consolidación final del frontend, D10 Business y suscripciones)**.
Fecha de actualización: 2026-12-09.

## Alcance consolidado (Bloques 01 y 02)

1. **Shell público de consumidores (`PublicAppLayout` + menú solo iconos)**:
   - Contenedor común en `src/components/mobile/PublicAppLayout.tsx` con la barra inferior fija (`src/components/mobile/MobileBottomNav.tsx`) visible en feed, búsqueda, perfiles públicos, preferencias, guardados y mi perfil.
   - El menú principal inferior renderiza **únicamente iconos** con `aria-label` accesibles y botón central D10 (toque corto texto, pulsación larga voz).
   - Fondo inerte automático (`backgroundInert`) al abrir hojas modales y sincronización de ruta por hash (`#/?tab=...&place=...&screen=...`).

2. **Navegación del Feed y Reproductor Híbrido (`D10MediaPlayer`)**:
   - Contenedor con CSS Scroll Snap (`snap-y snap-mandatory`), laterals táctiles izquierda/derecha para navegación bidireccional y ayuda visual inicial (~3 s) repetible desde Ayuda.
   - `src/components/media/D10MediaPlayer.tsx` + `src/hooks/useYouTubePlayer.ts`: reproducción real en YouTube IFrame Player API con los 4 perfiles de Guanajuato (`rQE1R1DkdRY`, `3ljvLkql5bM`, `751W7UmLnpc`, `5JMNmQv_oHA`), más reproducción HTML5 local y métricas locales reales de reproducción (`src/services/playbackMetricsService.ts`).

3. **Reacciones separadas, Comentarios con `@usuario`, Guardados y Comunidad**:
   - `src/services/reactionsService.ts` separa `likedPlaceIds`, `likedContentIds` y `savedPlaceIds`, alimentando el carrusel **Videos más populares** en `PublicProfileView` y métricas comerciales.
   - `src/services/mentionsService.ts` + `src/components/common/MentionInput.tsx` habilitan autocompletado de `@usuario` en comentarios y círculos.
   - `src/components/mobile/SaveDestinationSheet.tsx` permite guardar en *Mis guardados*, *Colecciones personales* y *Círculos*, recordando la acción si se dispara el registro por WhatsApp.
   - `Guardados` ordena descendentemente por `savedAt` (`getSavedPlacesPage`) con paginación incremental y enlaces directos a *Colecciones*, *Círculos* y *Evidencias*.

4. **D10 Business modular (`src/components/business/*`)**:
   - Reemplazo del monolito anterior por 9 módulos: `Inicio`, `Mis perfiles`, `Videos`, `Speech`, `Asistente`, `Evidencias`, `Resultados`, `Mi plan` y `Configuración`.
   - Roles implementados: `owner` (Propietario), `publisher` (Publicador) y `lector` (Lector), con selector de rol DEMO para validar permisos en interfaz.
   - Separación estricta de cuotas entre espacio organizacional y espacio personal (`Personal Premium` con paridad exacta respecto a `Growth`).
   - Eliminado todo acceso o botón visible hacia `D10 Admin` desde la app pública y desde `D10 Business` (`?d10_dev_admin=1` exclusivo de desarrollo; `src/components/admin/*` intacto).

5. **Rendimiento y Lazy Loading**:
   - `React.lazy` + `Suspense` en `src/App.tsx` para `BusinessDashboard`, `AdminDashboard`, `VideosStudioSheet`, `D10SpeechSheet`, `SaveDestinationSheet`, `CommunityHubSheet`, `PersonalResultsView`, `PrivateAssistantSheet` y `PlanComparisonSheet`.

## Clasificación transparente de capacidades

- **Datos reales en dispositivo (localStorage / IndexedDB)**: preferencias de interfaz y descubrimiento, perfiles de experiencia, sesión visitante/registro demo por WhatsApp, reacciones (`likedPlaceIds`, `likedContentIds`, `savedPlaceIds`), historial de timestamps en Guardados, comentarios, menciones, colecciones, círculos, evidencias y adjuntos, proyectos/SRT de D10 Videos, conversaciones/guiones de D10 Speech, configuración de asistentes privados, consumo de cuotas mensuales y organizaciones/perfiles comerciales.
- **Datos DEMO simulados (identificados en UI)**: cifras base de catálogo (`views`, `compatibilityAvg`, `baseHearts`), gráfica de tendencia en `D10 Business -> Inicio`, respuestas generativas de D10 Speech y asistente privado, y cambio rápido de plan / rol sin backend ni Stripe.
- **Integraciones intencionalmente pendientes de backend**: Supabase Auth + Postgres + RLS, Evolution API (WhatsApp OTP real y canal WhatsApp comercial), Cloudflare R2 + cola FFmpeg, LLM real y síntesis de voz neuronal (tope 30%), Stripe y OAuth de publicación/métricas para YouTube / Facebook / Instagram / TikTok.
- **Verificación en dispositivos físicos pendiente**: pruebas manuales directas en Chrome Android y Safari iOS sobre scroll-snap táctil, Safe Area y teclado virtual en iOS.
