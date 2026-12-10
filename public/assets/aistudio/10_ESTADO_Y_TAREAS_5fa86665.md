# 10 — Estado real, tareas y bloqueos

## Actualización operativa v1.4 (prevalece)
Estado vigente: SQL 01 y 03+04 instalados según propietario; verificación integral pendiente. Frontend consolidado reportado, no comprobado; GitHub/Vercel existentes. Sustituir priorización histórica T por INF-00–12 (19) y registrar avance en 21.


> **Vigencia v1.4 · 9 dic 2026.** Leer primero `00_MASTER.md`, `18_FRONTEND_ESTADO_Y_CONTRATOS.md`, `19_INTEGRACIONES_NOD.md` y `08_ROADMAP.md`. Estas fuentes prevalecen sobre especificaciones históricas contradictorias. SQL 01 y 03+04 instalados según propietario; no reejecutar. Frontend reportado, no auditado aquí. Fase 2: experiencias de creación, preferencias ampliadas, voz en off (30% de originales de pago), publicación automática autorizada, Business/Growth/Personal Premium. Premium = Growth $3,200 MXN. Admin interno, nunca en navegación pública.

Actualizado 2026-12-08. No asumir ejecución ni resultados de pruebas no recibidos. Estados: PENDIENTE, DISEÑADO, GENERADO, INSTALADO, PROBADO, PRODUCCIÓN, BLOQUEADO. Cada tarea debe tener evidencia (commit, captura, resultado SQL sin PII, prueba).

| ID | Estado | Tarea | Evidencia / salida |
|---|---|---|---|
| T01 | INSTALADO ESTRUCTURAL | SQL 01: 79 tablas, 24 vistas, 22 funciones | CSV diagnóstico recibido, todos COINCIDE, 79 RLS |
| T02 | INSTALADO ESTRUCTURAL | No reejecutar 01; preservar respaldo y revisar extensiones/clientes | CSV conteos, verificación funcional pendiente |
| T03 | PENDIENTE P0 | Ejecutar verificación, comparar clientes, RLS, permisos, funciones y planes | Salida sin PII, revisar diferencias |
| T04 | PENDIENTE P0 | Revisar RAG legado y webs, grants `public.*` y credenciales | Dependencias documentadas; prueba antes/después |
| T05 | DISEÑADO P0 | Mockups consumidores C01–C11 | 03, DESIGN propuesta, exportaciones pendientes |
| T06 | DISEÑADO P0 | Mockups B01–B16 y operación O01–O03 | 03; estados y flujos aprobados pendientes |
| T07 | PENDIENTE P0 | GitHub, framework exportable, preview Vercel | repo/commit/build, plan comercial compatible |
| T08 | PENDIENTE P0 | Contrato registro WhatsApp entrante y puente Auth, gate tres contenidos | endpoints/migración, privacidad, prueba YouTube |
| T09 | PENDIENTE P1 | Supabase Auth, exposición api, sesiones y aislamiento | pruebas anon/A/B/operador |
| T10 | PENDIENTE P1 | DENUE y búsqueda por zona, claim | lote dedup, perfiles, evidencia privada |
| T11 | PENDIENTE P1 | R2 y worker FFmpeg | upload directo, FFprobe, video móvil, eliminación segura |
| T12 | PENDIENTE P1 | n8n WF03–09 y cola/cuotas | guion/video, resultados, retención, retry idempotente |
| T13 | PENDIENTE P1 | feed, perfil, mapa, preferencias y asistente | recorrido funcional, no datos privados, demanda |
| T14 | PENDIENTE P1 | accesibilidad y moderación | criterios, observaciones, cobertura, reporte, distintivo válido |
| T15 | PENDIENTE P2 | Stripe test, contrato, IVA y PAC | pago test, webhook, cancelación, fallo, reconciliación |
| T16 | PENDIENTE P2 | límites pendientes de capacidad y costos reales | pruebas minutos/bytes/tokens; presupuesto Free |
| T17 | PENDIENTE PARALELO | Meta/TikTok/Google apps, revisión/licencia n8n | apps testers, aprobaciones y permisos, no prometer automático |
| T18 | PENDIENTE P3 | Business privado y WhatsApp compartido | tests de identidad, finalidad, cuotas |
| T19 | PENDIENTE P3 | Growth canales, cartera y campañas | opt-in, plantillas, baja, dedup y handoff |
| T20 | PENDIENTE P4 | Diagnósticos y productos datos, marketplace/logística | validación comercial y gobernanza antes de activar |

## Activos previos según fundador

RAG WhatsApp y webs funciona, sin clientes pagando; historial de conversación eliminado; automatizaciones previas n8n/EasyPanel; paquetería Chillb0x detenida pero conocimiento/proveedores y generación guías; clientes respaldados. No inspeccionado código de workflows, credenciales ni infraestructura en ejecución. No incluir secretos ni export de clientes en manual. ZIP PGlite no disponible. Fuentes históricas archivadas, no instrucciones actuales.

## Bloqueos reales

Instalación 01 confirmada estructuralmente; migración 03+04 instalada según propietario; verificación completa pendiente; extensión ubicación y tipo columnas clientes deben coincidir; RAG previo podría depender de permisos antiguos. La nueva prueba entrante no crea una sesión Auth por sí sola; implementar puente soportado y probar. Gate 03+04 generado, requiere gateway y cookies. Límites de capacidad audiovisual y Growth/documentos no definidos. Para cobrar: IVA, términos, facturación y Stripe. Para publicar redes: apps y autorizaciones, licencia n8n. Para Vercel comercial: plan permitido. Ninguno impide elaborar mockups ahora.

## Plantilla de cierre de sesión de trabajo

```text
Fecha / tarea / objetivo:
Archivos y commit:
Decisiones nuevas (IDs):
Qué cambió, qué no cambió:
Estado anterior -> nuevo (evidencia):
Pruebas ejecutadas y resultado:
Pendientes/bloqueos y workaround:
Siguiente acción única:
Archivos a cargar en próxima conversación:
```

Mantener sólo el último estado consolidado aquí; conservar historial en Git. No cambiar GENERADO a PROBADO sin prueba reproducible.

## Nuevas tareas y evidencia

| ID | Estado | Entrega |
|---|---|---|
| T21 | GENERADO | Migración 03+04 consolidada, 97 tablas/44 vistas/80 funciones esperadas; no ejecutar 03 anterior. |
| T22 | PENDIENTE P0 | Ejecutar preflight/migración en copia y Supabase, verificar clientes/RLS y permisos. |
| T23 | PENDIENTE P0 | POC Auth real después de inbound, resolver LID, recuperación, rate limit, webhook protegido y cero outbound. |
| T24 | PENDIENTE P1 | Gateway visita combinada; probar cuarto, repetición, perfil vinculado, deep link y excepción YouTube. |
| T25 | PENDIENTE P1 | Mockups C12–C20, integrar listas, círculos, invitaciones, comentarios contextuales, pruebas usuario A/B. |
| T26 | PENDIENTE P1 | Moderación WF21 y extracción pública; contextual separado. |
| T27 | PENDIENTE P1 | Workspace personal, cuotas, R2/FFmpeg/Speech/subtítulos y descarga. |
| T28 | PENDIENTE 1B | Crear experiencias y privacidad, RSVP, media y caducidad. |
| T29 | PENDIENTE 1B | Precio/cuotas Premium, TTS, Stripe, habilitación pago. |
| T30 | PENDIENTE P0 | Exportar AI Studio actual, commit baseline, build/regresión; integrar sin reiniciar. |

**Hecho reportado del prototipo:** App Descubrimiento, Business y Admin con datos demo/localStorage; reproductor YouTube IFrame API con cuatro perfiles reales reportados; no conexión inicial Supabase. No se recibió repositorio/código en esta sesión ni se verificó build directamente. El reporte mencionó 9:16: corregir presentación a 16:9 aprobada sin dañar reproductor. El CSV del diagnóstico es evidencia de instalación 01, no prueba de seguridad ni integración. Script nuevo revisado estáticamente, no ejecutado en motor PostgreSQL; no confundir con instalación. `03` anterior no ejecutado según fundador.
