# 11 — Protocolo de trabajo obligatorio para agentes de IA

## Actualización operativa v1.4 (prevalece)
Nod: AGENTS.md, prompt inicial y registro 21. Un bloque por conversación, leer fuentes pertinentes, no duplicar todo el manual en cada prompt, no cambiar producción sin autorización.


> **Vigencia v1.4 · 9 dic 2026.** Leer primero `00_MASTER.md`, `18_FRONTEND_ESTADO_Y_CONTRATOS.md`, `19_INTEGRACIONES_NOD.md` y `08_ROADMAP.md`. Estas fuentes prevalecen sobre especificaciones históricas contradictorias. SQL 01 y 03+04 instalados según propietario; no reejecutar. Frontend reportado, no auditado aquí. Fase 2: experiencias de creación, preferencias ampliadas, voz en off (30% de originales de pago), publicación automática autorizada, Business/Growth/Personal Premium. Premium = Growth $3,200 MXN. Admin interno, nunca en navegación pública.

## Mandato

Construir Diezd10 y D10 Business conforme a decisiones vigentes, sin reabrir estrategia ni inventar tablas, endpoints, resultados o credenciales. Trabajar con el fundador en iteraciones pequeñas, mockups antes de desarrollo. Priorizar una entrega funcional y probada sobre la generación de grandes bloques de código. El manual no autoriza acciones destructivas en producción sin revisión específica. La autorización anterior de reconstruir la base no obliga a borrar legado.

## Entrada de una sesión

1. Leer `00_MASTER.md`, `09_DECISIONES.md` y `10_ESTADO_Y_TAREAS.md`; sólo cargar módulos relevantes al objetivo. Para SQL, consultar DDL/diccionario exactos; para pantalla, leer ID en 03 y diseño aprobado; para workflows, ID en 06 y dependencias.
2. Indicar tarea concreta, fase, fuentes y archivos necesarios. No repetir todo el contexto. Separar hecho, requisito aprobado, recomendación, pendiente y conflicto. Si falta información, realizar trabajo posible y señalar el bloqueo específico, sin volver a preguntar lo resuelto.
3. Proponer cambio mínimo, criterios de aceptación, datos y permisos, impacto, pruebas y rollback. No ejecutar acción irreversible ni publicar/cobrar sin autorización y controles de producción.

## Stitch — diseño

Crear flujo/pantalla por ID, diseño móvil y variante escritorio cuando corresponde; utilizar DESIGN.md y requisitos, no construir backend aquí. Incluir estados de error/vacío/restringido/pendiente. Exportar captura y diseño/código/enlace según capacidad real. Si existe transferencia Stitch → AI Studio, usarla y validar resultado; si no, usar export y captura como referencia. No inventar conexión entre herramientas. Anotar versión y obtener aprobación visual antes de conectar. Generar fixture rotulado demo. Pruebas de UX con teclado, lector pantalla, zoom y permisos; no depender de solo gestos.

## AI Studio — desarrollo incremental

Importar diseño aprobado y repo existente; no regenerar toda la app. Un objetivo/pantalla o componente por prompt. Primero shell/navegación y componentes mock; luego contrato de datos con adaptador tipado; luego integración real, estados y pruebas. Si exporta runtime no compatible Vercel, adaptar capa de servidor de forma explícita sin perder diseño ni introducir otra DB. Usar GitHub como código canónico; AI Studio preview no equivale a producción. No usar datos mock en producción ni esconder fallo real con fallback demo. No crear columnas según imaginación; consultar 05 y SQL. No duplicar lógica de cuotas ni confiar organización del frontend. Mantener secretos server-only; no pedir claves en chat, no loggear tokens. No añadir nuevas dependencias sin razón y revisar licencias/costos.

## Nod u otro agente de código — implementación técnica

Leer árbol Git y archivos existentes; verificar qué se implementó, no deducirlo de documentación. Antes de modificar SQL, revisar versión real, escribir migración numerada y no destructiva, prueba/rollback y autorización si modifica dato existente. Antes de modificar workflow, contrato JSON, IDs y estados, idempotencia, cuota, permisos, errores, pruebas y credenciales separadas. No duplicar workflows por cliente. Para Vercel validar build y runtime; CI, preview, prueba de API y ambiente correcto. No ejecutar comandos destructivos ni exponer datos de clientes. Documentar exactamente archivos cambiados y pruebas reales.

## Criterio de terminado

- Requisitos y estados de pantalla completos; accesibilidad y responsive comprobados en lo posible; errores y permisos cubiertos.
- Contratos con DB/servicios reales, sin secretos en cliente y sin datos ficticios inadvertidos.
- Pruebas unitarias/integración/seguridad aplicables, build correcto y evidencia; reportar las no ejecutadas. Dos organizaciones aisladas, auth y roles validados en cada acceso.
- Migraciones/rollback y docs actualizadas, estado correcto. No afirmar despliegue exitoso sin confirmación.

## Optimizar contexto

Usar una conversación por módulo o tarea (por ejemplo `D10-C01` o `WF03`). Adjuntar master + decisiones/estado + archivo relevante, no toda la carpeta. Adjuntar fragmento SQL exacto si necesario, no inventario entero. Mantener respuestas con: objetivo, cambio, archivos, pruebas, pendientes. Al cierre generar resumen de continuidad en 10 y commit; abrir nueva conversación si contexto crece. No pedir al agente un plan total cada vez. Si el usuario solicita retomar trabajo, primero leer estado actualizado. Si documento y código discrepan, señalarlo y corregir deliberadamente; no esconder discrepancia.

## Restricciones permanentes

No inventar accesibilidad, precios, ventas, permisos, verificación ni resultados. No crear registro Auth falso por teléfono. No vender datos personales. No exponer service_role ni tokens. No publicar en redes sin OAuth/permiso oficial. No modificar funcionalidad fase posterior sin necesidad/autorización. No activar planes no operativos. No reclamar certificación oficial. No procesar binarios grandes en Vercel/n8n. No usar otro proveedor de OTP WhatsApp por ahora. Mantener Vercel como destino y Supabase como fuente de verdad.

## Protocolo obligatorio v1.2: continuidad y control de alcance

1. No reiniciar AI Studio, no sustituir Business/Admin, dependencias ni persistencia de demo sin autorización. Exportar GitHub, commit base y una rama por módulo. Inspeccionar antes de editar; comprobar 16:9 y funcionamiento YouTube. No afirmar conexión real a Supabase cuando es fixture/localStorage.
2. Leer 00, 09, 10, 17; luego 03/14/15/16 sólo según módulo. Usar los contratos exactos del SQL consolidado y verificar si está instalado. Nunca ejecutar 01/03 antigua; no inventar RPC ni columnas.
3. No enviar mensajes salientes Evolution para registro ni invitaciones. No simular JWT, `auth.uid`, `phone_confirmed_at`; el POC es un bloqueo para acceso privado. Backend no confía en actor/tenant de formulario. No exponer service_role.
4. No confundir espacio personal técnico con negocio; sólo compartir referencias a tarjetas públicas en círculos/listas; comentarios contextuales y notas personales nunca van a WF21 público/RAG. Antes de agregar campo o tabla, inspeccionar relación existente. Mantener planes Business y Premium inactivo hasta autorización.
5. Trabajar por pantalla y criterio de aceptación, conservar UX aprobado; incluir estados y regresión en tres entornos; reportar cambios reales, pruebas ejecutadas y limitaciones. Actualizar 09/10 y diccionario sólo con hechos y migraciones versionadas.
