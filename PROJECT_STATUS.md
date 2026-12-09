# PROJECT_STATUS — Diezd10

Estado actual: **Bloque 01 completado (Consolidación del frontend de consumidores y estudio de creación)**.
Fecha de actualización: 2026-12-09.

## Alcance implementado en Bloque 01

1. **Navegación del Feed (P0)**:
   - Contenedor común con **CSS Scroll Snap (`snap-y snap-mandatory`)** en `src/components/mobile/DiscoveryFeedView.tsx`.
   - Laterales izquierdo y derecho alrededor del reproductor 9:16 habilitados para desplazamiento vertical bidireccional (arriba = siguiente, abajo = anterior) y horizontal (izquierda = misma categoría, derecha = zona e intereses), sin bloquear controles oficiales del reproductor.
   - Ayuda visual inicial no bloqueante (~3 s) al entrar por primera vez al feed (`d10_feed_visual_intro_seen_v1`), con resaltado de franjas laterales, indicador `"Desliza para descubrir más"`, micro-nudge CSS (~16 px) sin cambiar de publicación, soporte de `reduceMotion` y botón de repetición desde `Mi perfil -> Ayuda`.

2. **Reproductor híbrido (`D10MediaPlayer`)**:
   - `src/components/media/D10MediaPlayer.tsx` + `src/components/media/NativeVideoPlayer.tsx` + `YouTubePlayer`.
   - Conserva intactos los 4 perfiles de Guanajuato en YouTube mediante IFrame Player API.
   - Añade soporte real HTML5 (`playsInline`, progreso y duración reales, buffering, pausa, carga diferida, manejo de errores) y contrato extensible para `facebook` / `tiktok` en etapas posteriores.

3. **Visitantes, Registro, Colecciones y Círculos**:
   - Eliminado todo contador numérico visible de vistas gratuitas (`1/3`, `2/3`, `3/3`, `X de 3 contenidos`) en UI; el límite de 3 contenidos distintos se conserva internamente en `src/services/visitorAuthService.ts`.
   - Registro por WhatsApp con selector internacional de prefijo telefónico en `src/components/mobile/RegistrationGateSheet.tsx`.
   - `Colecciones` y `Círculos` completos en local (`src/services/collectionsCirclesService.ts` + `src/components/mobile/CommunityHubSheet.tsx`).

4. **Permisos provisionales, Cuotas y Estudio reutilizable (`VIDEOS` & `SPEECH`)**:
   - `src/services/permissionsQuotaService.ts`: resolución centralizada para contextos `personal | organization | authorized_profile`, límites gratuitos (2 videos originales/mes, máx. 60 s c/u, 120 s totales, 2 piezas procesadas, 2 guiones) sin doble cobro al reabrir borradores, comparación de planes y `Modo DEMO de desarrollo`.
   - `src/components/studio/VideosStudioSheet.tsx` + `src/services/videosStudioService.ts`: biblioteca, carga local en IndexedDB + ObjectURL (validación de MIME, tamaño, duración real y cuota + prueba directa en el feed HTML5), editor básico (recorte, proporción, mezcla local), subtítulos SRT reales (importar/exportar/editar) y resumen de publicación con YouTube como destino predeterminado.
   - `src/components/mobile/D10SpeechSheet.tsx` + `src/services/speechStudioService.ts`: chat abierto principal, formulario breve opcional conmutado, sistema de prompts en 8 pasos adaptables sin inventar datos, gestión de guiones `borrador` vs `aprobado`, teleprompter en pantalla completa sin permiso de cámara y pestaña de voz en off condicional por plan/fase/servicio.

5. **Nuevo `Mi perfil` y `Mis asistentes`**:
   - `UserProfileTabView` en `src/components/mobile/MobileSecondaryViews.tsx`: botón principal **SUBIR UN VIDEO**, `Mi estudio` (`VIDEOS`, `SPEECH` y `RESULTADOS personales` solo cuando aplica), `Comparar planes`, `Mis asistentes` condicional (`src/services/privateAssistantsService.ts` + `src/components/mobile/PrivateAssistantSheet.tsx`) y `Modo DEMO de desarrollo` separado.

## Integraciones intencionalmente pendientes (Bloque 02)

- Conexión real con Supabase Auth, base de datos Postgres, almacenamiento en Cloudflare R2 y cola de transcodificación FFmpeg.
- Proveedores de IA reales (D10 Speech LLM, transcripción automática de subtítulos y voz en off neuronal).
- WhatsApp OTP mediante Evolution API + flujos n8n, Stripe y publicación OAuth en YouTube / Facebook / Instagram / TikTok.
- Reconexión de `VIDEOS` y `SPEECH` dentro de `D10 Business` (`src/components/business/*` sin reconstruir en Bloque 01).
