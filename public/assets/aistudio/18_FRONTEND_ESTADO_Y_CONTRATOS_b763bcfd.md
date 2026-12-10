# 18 — Baseline del frontend y contrato de continuidad
Fecha 9 dic 2026. Fuente: recuperación contextual del chat «Preguntas para desarrollar plataforma», último prompt «Prompt maestro final — D10 Business, suscripciones y correcciones del frontend» y reporte posterior. No se recuperó el texto literal completo ni se inspeccionó el repositorio. Lo siguiente es síntesis, no transcripción ni certificación de ejecución.

## Estado reportado
- Frontend público y D10 Business consolidados, nueve vistas Business, roles owner/publisher/lector, motor de cinco planes/cuotas, asistentes compartidos, VIDEOS/SPEECH/RESULTADOS. Se reportaron ARCHITECTURE.md y DATA_CONTRACTS.md y lint/build exitosos. Nod debe localizar esos archivos, rutas, componentes, scripts y commit antes de hacer cambios. No asumir que los nombres de rutas o DTO coinciden con el SQL.
- GitHub 3ngelbert/Diezd10, Vercel diezd10.vercel.app, AI Studio existente. No reiniciar ni sustituir stack. Admin interno; retirado de interfaz pública, conservar operación protegida y verificar autorización real, no sólo ocultar enlaces.
- Integraciones pendientes: Supabase, WhatsApp/Evolution, R2/FFmpeg, LLM/TTS, Stripe, OAuth. No confundir persistencia local, fixtures o métricas demo con producción.

## Requisitos recuperados del último prompt
| Área | Criterio verificable |
|---|---|
| Feed | Scroll Snap centrado después de swipe/rueda; una tarjeta activa; evitar desalineación tras resize y barras móviles; pausar video no activo; controles accesibles. Validar Android/iOS/escritorio real. |
| YouTube | Reducir demora sin descargar video ni saltar restricciones: precargar metadatos/miniaturas y conexión cuando proceda, limitar instancias activas, evaluar siguiente iframe sin autoplay simultáneo; fallback y reintento. Mantener fuente oficial y controles. |
| Perfil del lugar | Título y descripción enlazan a ficha, no añadir enlace redundante; preservar imagen de perfil según diseño actual; carrusel inferior de videos con más corazones, métricas reales cuando disponibles. |
| Guardados | Guardar tarjeta a colección/círculo, referencias no duplicadas, acceso a evidencias desde guardados; comentarios contextuales no públicos. |
| Comunidad | Menciones @usuario, identidad pública mínima, contacto WhatsApp opt-in y enlaces enviados manualmente. Verificar si menciones requieren nueva estructura; no inventar notificaciones. |
| Navegación | Menú inferior fijo, safe-area y teclado, conservar asistente y buscador; Mi perfil funcional. No saturar iconos ni mostrar Admin público. |
| Business | Modularizar vistas existentes; planes y consumo por espacio, perfiles/sucursales, VIDEOS, SPEECH, RESULTADOS, asistentes compartidos. No duplicar páginas que ya existen. |
| Suscripciones | Cinco familias comerciales en UI (Free compartido, Essential, Business, Growth, Personal Premium); catálogo real distingue Free personal/comercial. Mostrar fase 2 como futuro no contratables. |

## Desajustes que Nod debe auditar, no resolver por suposición
- Orientación: 16:9 es requisito histórico aprobado, prototipo previo usó IFrame 9:16. Verificar diseño final y reportar conflicto antes de cambiar encuadre; no recortar ni forzar video original.
- Roles UI owner/publisher/lector frente a SQL owner/admin/editor/viewer/billing: proponer mapping explícito (publisher→editor, lector→viewer como candidato, no otorgar admin); comprobar permisos por acción y organización.
- Cinco planes visibles vs seis códigos potenciales (dos Free); consultar catálogo instalado, no hardcodear UUID/precios/entitlements. Premium inactivo hasta migración fase 2.
- Métricas likes, comentarios y evidencias, menciones, favoritos: identificar fuente real, RPC y permisos; si no existen, registrar brecha y migración propuesta, no simular éxito.
- Preferencias básicas permanecen en fase 1; perfiles contextuales avanzados en fase 2. Experiencias de creación y auto-publicación fase 2, colecciones/círculos fase 1.

## Entregable de auditoría inicial
Commit y rama; inventario de rutas/componentes y dependencias; ARCHITECTURE/DATA_CONTRACTS; tabla pantalla → método actual → fixture/localStorage → DTO → vista/RPC → rol → fase → prueba; lint/build reales; captura o pruebas de viewport si disponibles, no afirmar pruebas de dispositivos físicos sin realizarlas. Señalar conflictos con este documento y proponer cambios mínimos.
