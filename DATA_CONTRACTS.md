# DATA_CONTRACTS — Diezd10

Todos los contratos descritos a continuación operan actualmente sobre `localStorage` e `IndexedDB` del navegador y están tipados para su posterior migración a Postgres / Supabase / Cloudflare R2.

## 1. Claves de persistencia local (`localStorage` & `IndexedDB`)

| Clave | Servicio | Propósito | Estado / Límite |
| --- | --- | --- | --- |
| `d10_visitor_auth_demo_v1` | `visitorAuthService.ts` | Estado de visitante (`viewedContentIds`), perfil demo registrado por WhatsApp (`fullName`, `username`, `whatsappNumber`, `avatarUrl`) | Demo local; límite 3 vistas gratuito |
| `d10_reactions_v2` (+ espejo `d10_liked_ids` / `d10_saved_ids`) | `reactionsService.ts` | Separación de `likedPlaceIds`, `likedContentIds` y `savedPlaceIds` | Local real en sesión |
| `d10_saved_places_meta_v2` | `collectionsCirclesService.ts` | Timestamps `savedAt` para ordenar descendentemente *Guardados recientemente* | Local real |
| `d10_personal_collections_v1` | `collectionsCirclesService.ts` | Colecciones personales privadas y notas privadas por lugar | Local real |
| `d10_discovery_circles_v1` | `collectionsCirclesService.ts` | Círculos, miembros `@usuario`, lugares compartidos y comentarios con respuestas | Local real + semilla demo |
| `d10_accessibility_evidences_v2` | `collectionsCirclesService.ts` | Evidencias aportadas por consumidores | Local real |
| `d10_comments_v1` / `d10_comment_reports_v1` | `commentsService.ts` | Comentarios tipados, respuestas, votos útiles, menciones y reportes | Local real |
| `d10_interface_preferences_v1` / `d10_discovery_preferences_v1` | `preferencesService.ts` | Preferencias de accesibilidad/interfaz (11) y descubrimiento (9 categorías) | Local real |
| `d10_experience_profiles_v1` (+ `sessionStorage`) | `experienceProfilesService.ts` | Perfiles de experiencia guardados o temporales | Local real |
| `d10_permissions_quota_v1:<spaceId>` | `permissionsQuotaService.ts` | Consumo mensual idempotente (`counted*DraftIds`, `reserved*`) por `spaceId` | Local real con reinicio por mes |
| `d10_studio_demo_preview_v1` | `permissionsQuotaService.ts` | Simulación DEMO de plan y asistentes compartidos | Solo DEMO |
| `d10_videos_studio_v1:<spaceId>` + `IndexedDB: d10_studio_media_db_v1` | `videosStudioService.ts` | Proyectos de video, trim, mezcla, segmentos `.srt` y blobs binarios (videos/adjuntos) | Local real (hasta 120 MB por archivo en navegador) |
| `d10_speech_studio_v1:<spaceId>` | `speechStudioService.ts` | Hilos de conversación, brief en 8 pasos, guiones y trabajos de voz en off | Hilos/guiones locales; LLM y audio pendientes de API |
| `d10_private_assistants_v1` / `d10_private_assistant_conv_v1:*` | `privateAssistantsService.ts` | Catálogo de asistentes privados, documentos y accesos compartidos `@usuario` | Conocimiento local; LLM remoto pendiente |
| `d10_business_workspace_v2` | `businessOrganizationsService.ts` | Organizaciones, perfiles comerciales, sucursales, colaboradores y evidencias B2B | Local real + semilla DEMO |
| `d10_playback_metrics_v1` | `playbackMetricsService.ts` | Watch time, umbral efectivo, completados y tasa de salto por contenido | Local real |

## 2. Planes y cuotas (`permissionsQuotaService.ts`)

| Plan | Precio MXN/mes | Videos orig./mes | Máx. seg/video | Min totales/mes | Procesadas/mes | Guiones/mes | Voz en off (máx. 30%) | Asistentes privados / Bot | Retención |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| `free` | $0 | 2 | 60 s | 2 min | 2 | 2 | 0 (no incluido) | Solo compartidos autorizados | 1 mes |
| `essential` | $350 | 8 | 180 s | 20 min | 16 | 16 | 2 (6 min) | Solo compartidos autorizados | 3 meses |
| `business` | $600 | 16 | 180 s | 45 min | 32 | 32 | 4 (14 min) | Multiperfil + roles + Evidencias | 6 meses |
| `growth` | $3,200 | 24 | 180 s | 90 min | 48 | 60 | 7 (27 min) | 3 asistentes · 200 cons./mes · 2,000 cont. · 500 camp. · 1,500 resp. | 6 meses |
| `personal_premium` | $3,200 | 24 | 180 s | 90 min | 48 | 60 | 7 (27 min) | Paridad exacta con `growth` para espacio personal | 6 meses |

## 3. Reglas invariantes de negocio implementadas

1. **Idempotencia de cuotas**: Reabrir un borrador existente en `VIDEOS` o `SPEECH` no vuelve a consumir cuota (`countedOriginalDraftIds`, `countedProcessedDraftIds`, `countedScriptIds`, `countedVoiceoverScriptIds`).
2. **Separación cuenta personal vs organización**: Cada espacio utiliza su propio `spaceId` (`personal-<userId>` vs `org-<orgId>`).
3. **Destinos independientes al guardar**: Marcar o desmarcar una colección privada en `SaveDestinationSheet` no modifica los círculos, y viceversa.
4. **Reclamo sin duplicación**: Reclamar un perfil del catálogo en `BusinessProfilesView` enlaza `linkedCatalogPlaceId` sobre el registro administrado sin duplicar identidad en catálogo.
5. **Integraciones externas explícitamente desacopladas**: Ninguna clave privada ni llamada directa a Stripe, Evolution API, FFmpeg, LLM ni OAuth YouTube/Meta/TikTok se ejecuta desde el cliente.
