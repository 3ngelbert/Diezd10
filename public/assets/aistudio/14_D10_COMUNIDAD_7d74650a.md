# 14 — D10 Comunidad: comentarios y enriquecimiento

## Actualización operativa v1.4 (prevalece)
Migración incluida en 03+04 ya instalada según propietario. Comentarios contextuales independientes; menciones a auditar, no notificaciones automáticas.


Versión 1.2 · 8 dic 2026 · Aprobado funcionalmente; SQL consolidado generado, pendiente de ejecución. WF21 y UI pendientes de integración.

## Objetivo

La comunidad aporta información sobre lugares y experiencias. No crear una red social generalista ni calificaciones obligatorias de estrellas. Separar conversación pública, conversación contextual y nota privada. Cada tarjeta sigue apuntando al lugar original; no duplicar perfiles/negocios por comentarios. Usuarios registrados con WhatsApp confirmado y nombre de usuario; visitantes leen dentro del gate.

| Contexto | Fuente | Lectura y uso |
|---|---|---|
| Comentario público a lugar o video | `content.comments` | Después de moderación y siempre que destino siga público. Se muestra @usuario o respuesta identificada de comerciante autorizado; sin teléfono/correo. Puede generar candidato a conocimiento si asociado a lugar. |
| Comentario de tarjeta en círculo | `content.context_comments.circle_item_id` | Sólo miembros si privado; lectura pública si círculo y tarjeta públicos. No se mezcla con comentarios del establecimiento ni WF21 público. |
| Comentario de experiencia independiente | `content.context_comments.experience_id` | Según permisos de experiencia; no extracción pública automática en v1.2. |
| Nota privada de colección | `content.collection_items.personal_note` | Sólo dueño, aun al publicar la lista. No entra al RAG. |

## Interfaz C18 y moderación O04

- Drawer/bottom sheet con título y contexto inequívoco, autor @handle, fecha, cuerpo, responder (un nivel en público), reacción, denunciar, editar/borrar propios. Texto o voz transcrita cuando haya servicio; enviar audio completo al pipeline no es necesario. Contador de publicados, no de borradores. Estado pendiente de moderación visible al autor; no mostrar contenido rechazado a otros. Tocar perfil lleva a perfil público, contacto WhatsApp sólo si opt-in.
- En círculo, conversación bajo la tarjeta compartida; no chat general. Lectura según acceso, escribir requiere miembro; reacción/hilos avanzados no se implementan allí inicialmente. Denuncia contextual, retiro propio, aprobación/ocultamiento desde backend. No mostrar conteo/identidades de círculo privado a negocio.
- Moderador con rol de operador comprobado (no cualquier comerciante ni service_role en frontend). La API de moderación es exclusivamente servidor; comerciante responde como negocio sólo con claim/membresía y puede confirmar/disputar hallazgos, no ocultar críticas ajenas. Registro de decisiones y denuncia, mínima información privada, política de retención y apelación por definir.

## SQL y operaciones

La 03 anterior no se ejecutó y se incorporó íntegramente con adaptaciones a `Diezd10_03_04_actualizacion_v1_2.sql`. No ejecutar 03 suelta. Tablas base de Comunidad: `content.comments`, `comment_reactions`, `comment_reports`, `knowledge.comment_insights`. Contextos nuevos: `content.context_comments`, `context_comment_reports`. `comments.place_id` puede ser nulo cuando hay video público sin lugar; no extraer hechos urbanos sin destino. `api.public_comments` mantiene columnas históricas y autor @usuario; `api.comment_work_queue` excluye extracción de comentarios sin lugar. Leer público por gateway, autenticado para escribir. `api.my_comments`, `my_comment_reactions`, `my_place_comment_insights` son vistas de usuario/membresía. Las funciones exactas están en SQL y diccionario v1.2. Límites iniciales: 2,000 caracteres, 30 comentarios diarios por módulo (se limita suma al crear contextual, revisar unificación de límites en pruebas), 10 denuncias/día por módulo, reacción única, respuesta pública un nivel, máximo 20 hallazgos/revisión y 3 intentos de extracción. No PII, acoso ni spam.

## WF21 y calidad del conocimiento

1. Leer revisión vigente de cola pública, validar destino y permisos, moderar; comentarios nuevos/editados pendientes. No aprobar automáticamente por sentimiento positivo.
2. Sólo comentario publicado sobre lugar puede entrar a extracción. Clasificar fact/opinion/question/suggestion/correction; topic accessibility/commercial/experience/other; código, valor JSON, cita literal; criterio real si accesibilidad. La IA no asigna verificación, no modifica permissions.
3. Guardar candidato en `knowledge.comment_insights` con revisión y referencia de modelo. `[]` significa sin hallazgos. `api.complete_comment_analysis` valida estado/revisión/cita y no repite completados. Edición/ocultación/retirada invalida candidatos anteriores. `review_comment_insight_merchant` confirma, disputa o desconoce; `review_comment_insight` revisión D10. Aceptado no equivale a hecho verificado ni a embedding publicado.
4. Incorporación editorial explícita a fuentes/facts/observaciones según derechos, evidencia y vigencia; mantener trazabilidad y revocación. No extraer opiniones subjetivas como hechos. La transcripción de una opinión no verifica accesibilidad.
5. Contextuales: moderación separada, no extracción urbana. Si un miembro descubre un dato de accesibilidad, pedir aportación pública explícita independiente; nunca copiar notas privadas a una fuente pública por defecto.

## Criterios de aceptación

Usuario sin cuenta no comenta. Revisión vieja no se publica. A no edita/borrra B; comerciante no oculta críticas. Reacción no duplica. Retirar video o lugar oculta comentarios públicos asociados. B no puede leer comentarios del círculo privado de A ni escribir con ID adivinado; revocación de miembro retira acceso. Nota privada no aparece ni en lista compartida ni en RAG. Revisar pruebas de acceso desde API real, no sólo conteo RLS. Admin debe ver estado de cola real y no números demo en producción.
