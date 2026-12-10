# 15 — Perfil personal, experiencias, colecciones y círculos

## Actualización operativa v1.4 (prevalece)
Colecciones y círculos fase 1 con tarjetas y comentarios contextuales. Creación de experiencias, RSVP y caducidad fase 2. Invitaciones manuales WhatsApp; no chat interno.


Versión 1.2 · Decisiones D35–D49. Requisitos aprobados y propuesta de implementación. SQL preparado, UI y servicios pendientes. No convertir Diezd10 en red social generalista.

## Modelo de producto

Una cuenta Auth/UUID + @handle único + WhatsApp confirmado. Cualquier usuario puede descubrir, guardar, colaborar y crear; el rol comercial es adicional y no obliga a otro registro. No crear D10 Espacios como quinto concepto visible. La unidad visual es una tarjeta universal que referencia un lugar, contenido o experiencia. Los lugares DENUE y sucursales siguen siendo `geo.places`/`core.business_locations`, no se duplican como experiencia. Independiente = una actividad que no necesita negocio.

| Función | MVP | Definición |
|---|---|---|
| Perfil | 1A | Identidad pública mínima, configuración de privacidad, accesos a Guardados/Círculos/Estudio; negocio si tiene roles |
| Colección | 1A | Lista personal de referencias, orden y nota privada; lista explícitamente pública compartible sin notas |
| Círculo | 1A | Tablero público/privado; administrador/miembro; tarjetas y comentarios contextuales, invitación por enlace, no chat |
| Experiencia permanente independiente | 1B | Ruta, museo/actividad no comercial si no existe perfil apropiado, recorrido sin fecha de fin; lugar asociado opcional |
| Experiencia temporal | 1B | Cumpleaños, voluntariado, viaje, festival; inicio/fin y zona horaria, cupo/RSVP, pública/privada; vencida no se recomienda como próxima |
| Estudio personal | 1A | Dos originales de hasta 60 s/mes, 120 s, 2 piezas y 2 guiones; subtítulos, descarga; reutiliza FFmpeg/R2 |
| Premium personal | 1B | Propuesta de pago para ampliar recursos y habilitar voz en off; precio/cuota pendientes, inactivo |

## Recorrido y UI

Feed/buscador de arriba y video horizontal 16:9 se conservan. Propuesta inferior Explorar/Guardados/Crear/Círculos/Perfil, adaptar al mockup actual sin rehacer navegación. Crear abre video/experiencia/círculo según fase. Guardar abre selector de colecciones. Tarjeta muestra tipo, título, imagen/video, lugar/fecha, autor cuando aplica, evidencia/compatibilidad sólo si hay datos, Comentar/Guardar/Compartir/Participar según contexto. El distintivo D10 no se concede a perfiles personales por teléfono. No solicitar datos sensibles de grupo para guardar una tarjeta. Consultar IA sobre lista/círculo es recuperación SQL autorizada, no necesariamente RAG ni itinerario avanzado. Ver especificaciones C12–C23 en 03.

### Ejemplo 1A: planificar viaje

1. Usuario descubre lugar y pulsa Guardar; selecciona o crea colección “Viaje a Oaxaca”. Guarda UUID de lugar; nota privada «preguntar por acceso».
2. Crea círculo privado “Viaje con amigos”; añade tarjeta pública desde Guardados o Explorar. Se crea referencia a lugar, no copia de nota. Si ya existe no duplica.
3. Crea invitación con duración y uso limitado; copia enlace y lo envía desde su propio WhatsApp. Destinatario registra/ingresa y canjea link; el servidor comprueba token, expiración, destinatario, revocación y cupo. No se manda ningún mensaje mediante Evolution.
4. Cada miembro añade tarjetas, comenta la tarjeta contextual. Admin puede cambiar título/visibilidad, eliminar miembro, retirar tarjetas; propietario no se elimina accidentalmente. Público permite ver, pero añadir/comentar requiere unirse. Un grupo WhatsApp existente puede enlazarse voluntariamente sólo visible a miembros. No chat interno.
5. Si el lugar deja de estar público, lista/círculo no lo muestra como disponible. Puede conservarse una referencia inerte para el propietario; no revelar detalles revocados.

### Ejemplo 1B: cumpleaños o voluntariado

Usuario crea experiencia independiente, elige temporal, fecha inicio/fin, zona horaria, título, descripción, ubicación existente o independiente, cupo opcional y visibilidad. Privada por defecto. Guardar borrador; publicar o activar tras permiso y moderación aplicable. Compartir por link WhatsApp. Sólo destinatarios autorizados ven datos privados, incluso ubicación/asistentes. Invitación puede permitir participante o colaborador. Revocar link impide nuevos canjes; para quitar acceso ya concedido se revoca membresía. No confundir visualización pública con permiso de edición. Cupo sólo cuenta asistentes “going”; registrar asistencia no significa visita verificada. Al vencer, archivar y excluir de búsquedas futuras, mantener recuerdo autorizado según retención. Círculo opcional si se quiere planificar juntos; no obligar a crear uno. No vender tickets ni integrar pagos de eventos en MVP.

## Relaciones y permisos

```mermaid
erDiagram
 AUTH_USER ||--o| PERSONAL_TENANT : owns
 AUTH_USER ||--o{ ORGANIZATION_MEMBERS : participates
 AUTH_USER ||--o{ COLLECTION : owns
 COLLECTION ||--o{ COLLECTION_ITEM : references
 AUTH_USER ||--o{ CIRCLE_MEMBERS : participates
 CIRCLE ||--o{ CIRCLE_MEMBERS : includes
 CIRCLE ||--o{ CIRCLE_ITEM : references
 CIRCLE_ITEM ||--o{ CONTEXT_COMMENT : discussion
 TENANT ||--o{ EXPERIENCE : owns
 EXPERIENCE ||--o{ EXPERIENCE_MEMBER : permits
 EXPERIENCE ||--o{ CONTENT_ITEM : relates
 CONTENT_ITEM ||--o{ MEDIA_ASSET : holds
 TENANT ||--o| SUBSCRIPTION : pays
 SUBSCRIPTION ||--o{ USAGE_RECORD : meters
```

Diagrama conceptual; nombres SQL en diccionario. `core.organizations.tenant_kind` separa business/personal. `personal_owner_id` único, un miembro owner; sin business_profiles, claims ni locations. Se usa el mismo FK organization_id para media/jobs/scripts, consumo/pago; no duplicar infraestructura. Experiencias personales/empresariales poseen organization_id y `created_by`; miembros no son miembros del tenant comercial. `place_id` de experiencia opcional, sin reclamarlo. `content.content_items.place_id` mantiene sentido comercial; `related_place_id` referencia lugar de terceros sin propiedad; `experience_id` pertenece al mismo tenant. Visibilidad privada por defecto para nuevos contenidos, links R2 privados firmados por backend. Contenido/experiencia privados nunca públicos por pertenecer a colección/círculo público. Para v1.2, tarjetas de colección/círculo sólo referencian destinos públicos; una experiencia privada se accede por su invitación propia. Esta restricción técnica inicial evita duplicar ACL; futura referencia privada exige nueva autorización por destino y pruebas.

## Recursos, pago y retención

2 videos × 60 s, 120 s total y 2 guiones/piezas para Personal Free. Originales se eliminan siete días después de procesamiento validado; finales seis meses desde publicación, retención de borradores/privados y capacidad pendiente. No eliminar evidencia legítima sin política. Los recursos personales y comerciales son separados por tenant y agregados al mismo presupuesto global Free. `voiceover_seconds=0` Free; Premium no disponible hasta definir precio, cuota, costos, entitlements y Stripe. Voz en off en pago con TTS genérico, preview y FFmpeg mezcla con original, sin clonación. Seis planes sembrados: cuatro comerciales y dos personales; precios comerciales intactos, Premium no tiene precio. No activar un plan por éxito de frontend. Usuarios de pago no necesariamente negocios. Planes de pago no amplían acceso a información privada de otros.

## Alcance técnico e implementación

1A: Auth real (16), gateway, `api.my_social_profile`, `my_personal_workspace`, listas `create_collection/save_collection_card/update_collection/reorder_collection_card/remove_collection_card/delete_collection`, círculos `create_circle/update_circle/add_circle_card/remove_circle_card/join_public_circle/remove_circle_member`, lecturas filtradas, invitaciones `create_social_invitation/redeem_social_invitation/revoke_social_invitation`, comentarios `create_context_comment/report_context_comment/delete_context_comment`, moderación servicio. Editar/reordenar círculos y operaciones de admin avanzadas quedan como endpoint autorizado a desarrollar, sin inventar RPC. Links expiran/pueden revocarse; proteger tokens de logs/analytics, no publicar detalles en previews. `private.saved_places` permanece; migrar favoritos existentes sólo tras revisar datos y sin pérdida.

1B: `create_experience`, `my_experiences`, `public_experiences`, `set_experience_rsvp`, `set_experience_status` y `archive_expired_experiences`. Crear devuelve borrador; backend implementa edición, ubicación, colaborador/miembros y acceso a media con verificación explícita y prueba. Las tablas no crean automáticamente funcionalidades de interfaz. No usar LLM para decidir permisos. Probar A/B, roles, acceso a links, privacidad, fechas, cuota y R2. No implementar suscripción Premium antes de 1B. Propuestas de límites técnicos no son decisión comercial irrevocable.
