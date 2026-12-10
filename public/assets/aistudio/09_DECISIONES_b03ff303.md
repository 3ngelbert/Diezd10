# 09 — Registro de decisiones vigentes

## Actualización operativa v1.4 (prevalece)
D50: +52 por defecto e internacional E.164; D51: opción A POC, cero envíos; D52: voz 30% floor, 0/2/4/7/7; D53: Personal Premium = Growth $3,200; D54: experiencias, preferencias ampliadas, auto-publicación, Business/Growth/Premium fase 2; D55: colecciones/círculos/contexto fase 1; D56: preservar frontend y Admin interno; D57: iniciar integración por auditoría INF-00.


> **Vigencia v1.4 · 9 dic 2026.** Leer primero `00_MASTER.md`, `18_FRONTEND_ESTADO_Y_CONTRATOS.md`, `19_INTEGRACIONES_NOD.md` y `08_ROADMAP.md`. Estas fuentes prevalecen sobre especificaciones históricas contradictorias. SQL 01 y 03+04 instalados según propietario; no reejecutar. Frontend reportado, no auditado aquí. Fase 2: experiencias de creación, preferencias ampliadas, voz en off (30% de originales de pago), publicación automática autorizada, Business/Growth/Personal Premium. Premium = Growth $3,200 MXN. Admin interno, nunca en navegación pública.

**A = aprobado por fundador (incluye actualización de 23 apartados y confirmaciones posteriores); P = propuesta de implementación, no cerrada; X = anterior sustituida; V = requiere validación.** Fecha consolidación 2026-12-07. No reabrir A salvo conflicto real o instrucción explícita.

| ID | Estado | Decisión y razón |
|---|---|---|
| D01 | A | Compañía de digitalización/consultoría; D10 Business capta y genera recurrencia, D10 descubrimiento/asistente urbano. |
| D02 | A | Free y negocios identificados pueden aportar conocimiento público; no dependencia de audiencia para vender B2B. |
| D03 | A | Viabilidad sin financiación; incubadora es oportunidad, no compromiso. No lanzar primero en Guanajuato capital por desgaste; ventas remotas nacionales. |
| D04 | A | Multiempresa, multiservicio, autoservicio; UUID, roles, membresías, RLS. |
| D05 | A | Suscripciones por organización con bolsas compartidas y complementos; no ilimitadas. |
| D06 | A | Nueve esquemas, Supabase/PostGIS/pgvector; Free desarrollo y Pro comercial a valorar; un núcleo central. |
| D07 | A | Conservar clientes y RAG si posible; autorización transformar base. SQL no destructivo, legado protegido parcialmente. |
| D08 | A | R2 audiovisual, Supabase Storage ligero, worker FFmpeg/FFprobe independiente, 720p inicial; seis meses finales, Free originales 7 días tras éxito, temporales 24–48h. |
| D09 | A | YouTube externo oficial, detección indisponibilidad y fallback R2 propio autorizado, no descargar ajenos. |
| D10 | A | Feed video horizontal 16:9; buscador, voz/texto/imagen, perfil, mapa; no directorio principal. |
| D11 | A | Doce capacidades consumidores confirmadas: feed, perfil, buscador, asistente, mapa, preferencias, perfiles experiencia, compatibilidad, aro, distintivo, aportaciones, demanda. |
| D12 | R | Sustituida por D35/D36: registro WhatsApp entrante y tres contenidos combinados. |
| D13 | R | Sustituida por D35/D36; excepción YouTube se mantiene. |
| D14 | A | No guardar historial completo de conversaciones por defecto; preferencias y contexto mínimo, memoria antigua eliminada según reporte. |
| D15 | A | Controles explícitos, teclado, lectores pantalla, subtítulos/audiodescripción y autoplay configurable. |
| D16 | A | Compatibilidad personal, aro de cobertura, sello D10 separados; no inventar verificación. |
| D17 | A | DENUE referencia geográfica y comercial, fuente/vigencia, reconciliación, no importar/perfilar masivamente sin control. |
| D18 | A | Conocimiento público/privado/explotación comercial separado por org, finalidad y permisos; mismo pgvector, filtros backend. |
| D19 | A | D10 Speech textual desde fase 1, ocho piezas y límites 2/16/32/60; no generación audiovisual compleja. |
| D20 | A | Cuatro planes Free/350/600/3200 MXN mensuales, cuotas configurables; sólo Free habilitado en SQL; Essential después de pruebas. |
| D21 | P | Una sucursal base y presupuesto Free equivalente 50 usos completos (SQL actual); revisar con costos. |
| D22 | A | Descargar y publicar manual al MVP; apps sociales y OAuth paralelos, no vender automático sin autorización. |
| D23 | A | Workflows reutilizables parametrizados, prioridades/reintentos/idempotencia/consumo; revisar licencia n8n. |
| D24 | A | Panel de comerciante autenticado y reclamación; representación no equivale a accesibilidad. |
| D25 | A | Stripe Checkout/Billing/Portal/Webhooks, Free sin tarjeta, confirmar pago por webhook. Contratación estándar y CFDI 4.0 preparados. |
| D26 | A | Business fase 2: WhatsApp compartido interno y conocimiento privado; Growth fase 3: canal propio oficial, web, campañas/recuperación consentida. |
| D27 | A | Evaluación accesibilidad como servicio separado; precio pendiente, pago no garantiza sello. |
| D28 | A | Prioridad ingresos: digitalización, diagnóstico, publicidad, inteligencia, comisiones al final; no venta datos personales. |
| D29 | A | Mockups primero en Stitch, iteración AI Studio, GitHub y Vercel obligatorio; protocolo IA modular. |
| D30 | X | Se sustituye esquema viejo de 3 vistas únicas + tienda/pago consumidor demo como requisito. No marketplace en MVP. |
| D31 | X | Se sustituye administrador único y workflow completo por comercio; ahora autoservicio y workflows compartidos. |
| D32 | X | Se sustituye YouTube como alojamiento único y supuesto de publicación automática inicial; R2 híbrido y manual. |
| D33 | X | No se usa ZIP PGlite ausente como contrato; SQL entregado actual es referencia. |
| D34 | V | IVA, contrato, PAC, costos reales, retención originales pago y documentos privados, límites capacidad y Growth, licencia n8n, permisos sociales, puente Auth entrante, gate y enlace WhatsApp. |

## Formato para registrar decisiones posteriores

`D35 | AAAA-MM-DD | estado | contexto | decisión | alternativa descartada | documentos/SQL/pantallas afectados | prueba requerida | aprobó`.

No borrar historial: marcar reemplazada por ID nuevo. Decisiones técnicas verificadas contra instalación real prevalecen como hechos; si contradicen intención, corregir mediante migración aprobada, no ocultar.

## Decisiones v1.2 (2026-12-08)

| ID | Estado | Decisión |
|---|---|---|
| D35 | A | Alta nombre, @usuario único y WhatsApp confirmado mediante mensaje INICIADO por usuario; cero outbound Evolution; UUID Auth; sin registro por número declarado. |
| D36 | A | Tres videos o tarjetas distintos combinados, volver al mismo no suma; perfil asociado no suma; cuarto solicita alta; link compartido cuenta como contenido; no bloquear YouTube seleccionado. |
| D37 | A | Comentarios públicos, respuestas, reacciones, reportes, moderación y hallazgos revisables; migración 03 suelta no ejecutada. |
| D38 | A | Colecciones personales y círculos desde 1A, tarjetas compartidas y comentarios contextuales; no chat propio ni unificación visible de conceptos. |
| D39 | A | Experiencias independientes permanentes/temporales, públicas/privadas, invitaciones voluntarias por WhatsApp; implementación 1B. No negocios ficticios. |
| D40 | A | Perfil personal crea dos videos de hasta 60 s, 2 guiones, subtítulos y descarga en Free. |
| D41 | A | Voz en off únicamente en planes de pago; no habilitar Free ni clonación de voz. |
| D42 | A | Consumidores potenciales clientes de pago, separar producto personal y organización comercial. |
| D43 | P | Personal Premium 1B, precio y cuotas por validar; deshabilitado, sin precio en catálogo. |
| D44 | A | Conocimiento urbano especializado; datos personales, círculos y profesión no se incorporan automáticamente. |
| D45 | P | RAG profesional por WhatsApp como servicio separado futuro, no MVP personal. |
| D46 | P | Workspace técnico por usuario en organizations con tenant_kind=personal, no sucursal ni claim; reutiliza cuotas/medios, mismo presupuesto global Free. |
| D47 | P | Gate backend Vercel, desafíos token/cookie, búsqueda exacta y opt-in teléfono, enlaces revocables/caducables; límites iniciales ajustables. |
| D48 | V | Puente de sesión Auth por prueba entrante, resolver remitente LID, pruebas de acceso, costos Premium y publicación; no acceso privado hasta POC segura. |
| D49 | A | 01 confirmada por CSV; 03 anterior no ejecutada; aplicar consolidada 03+04 una vez y verificar. No borrar ni reinstalar. Continuar proyecto AI Studio existente; conservar backup/commit. |

A=aprobada, P=propuesta técnica, V=validar, R=reemplazada. D39 fase 1B y D46/D47 son implementación recomendada; no cambiar fases sin autorización. Los SQL generados son propuesta técnica pendiente de ejecución; los permisos reales deben verificarse.
