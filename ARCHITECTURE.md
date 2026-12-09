# ARCHITECTURE — Diezd10

## 1. Visión general

Diezd10 es una aplicación React 19 + TypeScript + Vite + Tailwind CSS estructurada en dos entornos visibles y un módulo interno aislado de desarrollo:

1. **App Descubrimiento (consumidores)** (`workspace === 'mobile'`): envuelta en `PublicAppLayout` (`460px` máx. centrado en escritorio, full-viewport `100dvh` en móvil) con barra inferior fija solo-iconos (`MobileBottomNav`).
2. **D10 Business (anfitriones y organizaciones)** (`workspace === 'business'`): consola modular de escritorio/responsive con barra lateral de 9 secciones, selector de organización/perfil y control de roles y cuotas.
3. **D10 Admin (desarrollo)** (`workspace === 'admin'`): oculto en toda interfaz pública/comercial; únicamente accesible mediante el parámetro `?d10_dev_admin=1`.

## 2. Capas y módulos principales

### Entrada y enrutamiento ligero (`src/App.tsx`)
- Estado central de consumidor, reacciones, sesión visitante/demo y sincronización bidireccional ligera con hash/query `#/?tab=...&place=...&screen=...` o `#/?workspace=business`.
- Carga diferida (`React.lazy` + `Suspense`) de `BusinessDashboard`, `AdminDashboard`, `VideosStudioSheet`, `D10SpeechSheet`, `SaveDestinationSheet`, `CommunityHubSheet`, `PersonalResultsView`, `PrivateAssistantSheet` y `PlanComparisonSheet`.

### Reproductor híbrido (`src/components/media/*`, `src/hooks/useYouTubePlayer.ts`)
- `D10MediaPlayer`: abstrae `YouTubePlayer` (IFrame Player API para los 4 perfiles de Guanajuato) y `NativeVideoPlayer` (`<video>` HTML5 para piezas locales en IndexedDB/Blob URL).
- `playbackMetricsService`: registra tiempo reproducido, umbral efectivo, completados y tasa de salto localmente en `d10_playback_metrics_v1`.

### Experiencia de consumidor (`src/components/mobile/*`)
- `DiscoveryFeedView`: Scroll Snap vertical (`snap-y snap-mandatory`) con bandas laterales para navegación 4D (arriba/abajo por secuencia, izquierda misma categoría, derecha zona/intereses).
- `SearchResultsView`: búsqueda y filtrado por categoría/compatibilidad.
- `PublicProfileView`: cabecera audiovisual YouTube, anillo de compatibilidad, carrusel **Videos más populares** ordenado por corazones Diezd10 descendentes y fecha de publicación, evidencias y comentarios locales.
- `SaveDestinationSheet`, `CollectionsView`, `CirclesView`, `EvidencesView`, `CommunityHubSheet`: guardado multidimensional, listas privadas, círculos con hilos anidados y evidencias con adjunto en IndexedDB.
- `PersonalResultsView`: resumen local de videos personales, corazones y aportaciones (activo a partir de Essential).

### Estudio audiovisual reutilizable (`src/components/studio/*` y `D10SpeechSheet`)
- Compartido conceptualmente y a nivel de servicios (`videosStudioService`, `speechStudioService`) entre `Mi perfil -> Mi estudio` (consumidor) y `D10 Business -> Videos / Speech`.
- `D10 Videos`: carga IndexedDB con validación MIME/peso/duración/cuota, recorte básico, mezcla de audio, editor/importador/exportador `.srt` y destinos de publicación con YouTube como predeterminado.
- `D10 Speech`: chat abierto, formulario breve opcional en 8 pasos, guiones `borrador`/`aprobado`, teleprompter fullscreen y voz en off condicional (tope 30% de originales mensuales y deshabilitada en Free o sin servicio backend).

### D10 Business modular (`src/components/business/*`)
- `BusinessDashboard` + `BusinessLayout` (`BusinessSidebar` + `BusinessHeader`) orquestan:
  1. `BusinessOverviewView` (`Inicio`)
  2. `BusinessProfilesView` (`Mis perfiles` + sucursales + reclamación + delegación + vista previa en `PublicProfileView`)
  3. `BusinessVideosView` (`Videos`)
  4. `BusinessSpeechView` (`Speech`)
  5. `BusinessAssistantView` (`Asistente`: conversación, documentos IndexedDB, configuración, integraciones y accesos compartidos sincronizados con `Mi perfil -> Mis asistentes`)
  6. `BusinessEvidencesView` (`Evidencias`: estado local `Guardada localmente -> En revisión`, sin auto-verificación)
  7. `BusinessResultsView` (`Resultados`: filtros por periodo, organización, perfil, canal, tipo; corazones Diezd10 y comentarios locales separados de Insights DEMO)
  8. `BusinessPlanView` (`Mi plan`: desglose de cuotas + simulador de plan DEMO)
  9. `BusinessSettingsView` (`Configuración`: organización, notificaciones y delegación por `@usuario`)

## 3. Reglas de seguridad y separación de fronteras (Frontend)

- La lógica de roles (`resolveBusinessRolePermissions`) y planes (`getEffectiveEntitlements`) en cliente gobierna exclusivamente la UX y simulación DEMO; la seguridad definitiva dependerá de Supabase Auth + RLS + RPCs en servidor en la fase de backend.
- Los asistentes privados (`privateAssistantsService`) y su conocimiento documental están aislados del buscador público y del feed de descubrimiento.
- La identidad de visitante permite consultar hasta 3 contenidos distintos de forma invisible (sin contadores numéricos `X/3` en pantalla).
