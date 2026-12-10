# Diezd10 — Documento maestro del proyecto

## Inicio rápido para Nod — v1.4
1. Leer AGENTS.md, 18 (estado frontend), 19 (orden INF), 20 (contratos SQL), 08 (roadmap) y 21 (avance).
2. Ejecutar solamente PROMPTS/INICIO_NOD.md en la primera conversación.
3. Los documentos anteriores conservan detalle histórico; si hay discrepancia, prevalecen las actualizaciones operativas v1.4 y el roadmap v1.3 incorporado.
4. SQL 01 y 03+04 instalados según propietario. No repetir. Frontend consolidado reportado; falta inspección de código.
5. Fuente del último prompt: síntesis contextual recuperada, no texto literal completo. No se han conectado servicios ni ejecutado pruebas externas al generar este paquete.


> **Vigencia v1.4 · 9 dic 2026.** Leer primero `00_MASTER.md`, `18_FRONTEND_ESTADO_Y_CONTRATOS.md`, `19_INTEGRACIONES_NOD.md` y `08_ROADMAP.md`. Estas fuentes prevalecen sobre especificaciones históricas contradictorias. SQL 01 y 03+04 instalados según propietario; no reejecutar. Frontend reportado, no auditado aquí. Fase 2: experiencias de creación, preferencias ampliadas, voz en off (30% de originales de pago), publicación automática autorizada, Business/Growth/Personal Premium. Premium = Growth $3,200 MXN. Admin interno, nunca en navegación pública.

**Versión 1.4 · 9 de diciembre de 2026 · Instalación 01 confirmada estructuralmente; migración 03+04 instalada según propietario; pruebas pendientes.**

Este archivo es el punto de entrada para personas y agentes de IA. Los documentos numerados constituyen el manual vivo. No es una descripción de una aplicación ya terminada. Los requisitos se distinguen de las recomendaciones y de los hechos comprobados.

## 1. Propósito y alcance

Diezd10 nace para que cualquier persona pueda decidir dónde ir y qué comprar con información fiable y ajustada a sus necesidades. D10 Business es el producto que permite a comerciantes digitalizarse, producir contenido, organizar su conocimiento y automatizar procesos. Ambos son parte de una compañía de digitalización y consultoría; el negocio B2B debe poder sostenerse aunque la aplicación de consumo aún tenga poca audiencia. Dominio del proyecto: `diezd10.com`.

La visión no es un directorio tradicional ni una red social exclusiva para personas con discapacidad. Es una plataforma social especializada en descubrir, guardar, organizar, crear y compartir experiencias, con un asistente personal para interactuar con la ciudad, con descubrimiento por videos, búsqueda y evidencia de accesibilidad; en paralelo, una herramienta práctica para negocios. El activo estratégico es la información urbana estructurada, con procedencia, vigencia, derechos de uso y evidencia. La futura inteligencia urbana se venderá agregada, no como expedientes de personas.

## 2. Antecedentes y aprendizaje

El proyecto iteró durante años: un blog SEO superó un millón de visitas según el fundador; una prueba de unos seis meses documentó cerca de 70 negocios en Guanajuato capital. El servicio anterior dependía de SEO, producción manual y promesas de difusión difíciles de medir; se perdían aproximadamente la mitad de clientes en la primera renovación según el fundador. No reutilizar esa promesa. La herramienta debe entregar utilidad inmediata y medible: guiones, subtítulos, contenido descargable y conocimiento organizado, sin garantizar ventas.

La incubadora ACCEDE, Banamex y posibles vínculos con gobiernos de CDMX y Guanajuato son oportunidades de financiación y captación, no financiación confirmada. El proyecto debe sobrevivir sin ella. Priorizar la cohorte emprendedora y ventas remotas nacionales. No asumir Guanajuato capital como primer mercado; existe desgaste de confianza de experiencias anteriores. León/CDMX/Querétaro y otros corredores son hipótesis de expansión, no decisiones cerradas. La densidad local del asistente se trabaja por zonas, independientemente de las ventas B2B.

## 3. Principios vinculantes

- Multiempresa: UUID, múltiples organizaciones por usuario, múltiples miembros/sucursales, roles y aislamiento.
- Multiservicio: planes, permisos, cuotas y complementos configurables. Una organización paga; sus sucursales comparten bolsa. No duplicar workflows por cliente.
- Autoservicio: registro, reclamación, contratación, pagos, cargas, seguimiento y descarga. Intervención humana para excepciones y verificaciones.
- Conocimiento público gratuito, incluso para establecimientos identificados sin propietario registrado. Conocimiento privado desde Business; explotación comercial autorizada desde Growth. Nunca usar información privada en el asistente urbano.
- Descubrimiento móvil en videos horizontales 16:9; buscador superior y asistente de voz/texto/imagen. No directorio tradicional como pantalla principal.
- Visitante: tres contenidos distintos combinados (videos/tarjetas); repetición y perfil del video ya visto no suman. Registro: nombre, @usuario único, WhatsApp confirmado mediante mensaje iniciado por el propio usuario con token de un solo uso; cero mensajes salientes Evolution. La prueba de posesión no crea sesión Auth por sí sola. Ver 02, 14–16. No bloquear la reproducción YouTube ya seleccionada.
- Accesibilidad desde diseño: controles explícitos, navegación por teclado, lectores de pantalla, subtítulos y audiodescripción, reproducción automática configurable. Separar cobertura de evidencia, compatibilidad personal y distintivo D10. No inventar accesibilidad.
- R2 para archivos audiovisuales, Supabase Storage para archivos ligeros; FFmpeg/FFprobe independientes en VPS/EasyPanel. No procesar videos pesados en Vercel ni transportar binarios completos en n8n.
- MVP comercial no depende de OAuth social: descarga manual; publicación automática futura, únicamente con autorización.
- GitHub como fuente versionada, Vercel para despliegue, Google Stitch primero y AI Studio después. Desarrollar de forma incremental a partir de mockups aprobados.

## 4. Modelo comercial a la fecha

| Plan | MXN/mes (IVA por resolver) | Originales/minutos/piezas/guiones | Valor principal | Fase |
|---|---:|---|---|---|
| Free | 0 | 2/2/2/2 | Perfil público y creación básica | 1 |
| Essential | 350 | 8/20/16/16 | Mayor capacidad audiovisual | 1 |
| Business | 600 | 16/45/32/32 | Documentos privados y asistente interno | 2 |
| Growth | 3,200 | 24/90/48/60 | Asistentes comerciales y recuperación de cartera | 3 |

Los precios están aprobados como hipótesis iniciales; los costos y márgenes se validarán. Free no requiere tarjeta. Essential, Business y Growth están sembrados en SQL pero `available=false`; no vender antes de probar y autorizar sus servicios. Publicidad, inteligencia urbana y comisiones son líneas posteriores; evaluación de accesibilidad y consultoría se venden como servicios separados cuando exista capacidad.

## 5. Estado de implementación real

Existe un RAG anterior conectado a WhatsApp y algunas webs según el fundador; no tiene clientes pagando actualmente. Se eliminó la memoria conversacional según su reporte. La base previa incluye clientes y tablas legadas. El SQL de instalación conserva las tablas originales, copia `public.clientes` a `private.legacy_clients` y crea nueve esquemas con 79 tablas, 24 vistas y 22 funciones declaradas directamente en el archivo. El CSV diagnóstico del fundador confirma 79 tablas, 24 vistas, 22 funciones y RLS en las 79 tablas. No prueba aislamiento, extensiones ni conciliación de clientes. La migración 03 anterior NO fue ejecutada según fundador. La consolidada 03+04 prevé 97 tablas, 44 vistas, 80 funciones; pendiente de ejecución y validación. No volver a ejecutar 01. El ZIP de prueba PGlite ya no está disponible; no reconstruirlo por suposiciones.

## 6. Cómo usar la carpeta sin consumir contexto innecesario

| Si vas a trabajar en… | Cargar después de este archivo |
|---|---|
| Venta, costos, presentación | [01_MODELO_NEGOCIO.md](01_MODELO_NEGOCIO.md) |
| Alcance y recorridos | [02_PRODUCTO_MVP.md](02_PRODUCTO_MVP.md) |
| Mockups y componentes | [03_UX_UI_MOCKUPS.md](03_UX_UI_MOCKUPS.md), [MOCKUPS/DESIGN.md](MOCKUPS/DESIGN.md) |
| Stack, Vercel y despliegue | [04_ARQUITECTURA.md](04_ARQUITECTURA.md), [12_DESPLIEGUE_Y_PRUEBAS.md](12_DESPLIEGUE_Y_PRUEBAS.md) |
| SQL, tablas, relaciones, API | [05_BASE_DE_DATOS.md](05_BASE_DE_DATOS.md), [SQL/03_DICCIONARIO_GENERADO.md](SQL/03_DICCIONARIO_GENERADO.md) y SQL específico |
| Workflows n8n y APIs externas | [06_AUTOMATIZACIONES.md](06_AUTOMATIZACIONES.md), [07_INTEGRACIONES_Y_SUBPROYECTOS.md](07_INTEGRACIONES_Y_SUBPROYECTOS.md) |
| Fases y priorización | [08_ROADMAP.md](08_ROADMAP.md) |
| Decisiones, estado y tareas | [09_DECISIONES.md](09_DECISIONES.md), [10_ESTADO_Y_TAREAS.md](10_ESTADO_Y_TAREAS.md) |
| Agentes de IA | [11_PROTOCOLO_IA.md](11_PROTOCOLO_IA.md), [PROMPTS/PLANTILLAS.md](PROMPTS/PLANTILLAS.md) |
| Gobernanza de datos | [13_ESTRATEGIA_DATOS.md](13_ESTRATEGIA_DATOS.md) |
| Comentarios y moderación | [14_D10_COMUNIDAD.md](14_D10_COMUNIDAD.md) |
| Perfil, círculos y colecciones | [15_EXPERIENCIAS_Y_COLECCIONES.md](15_EXPERIENCIAS_Y_COLECCIONES.md) |
| Identidad y gate | [16_IDENTIDAD_Y_ACCESO.md](16_IDENTIDAD_Y_ACCESO.md) |
| Continuar AI Studio | [17_CONTINUIDAD_AI_STUDIO.md](17_CONTINUIDAD_AI_STUDIO.md) |

## 7. Precedencia y control de cambios

1. Instrucción explícita más reciente del fundador.
2. Decisiones aprobadas de este manual (09), en lo relativo al producto.
3. Migraciones ejecutadas y esquema inspeccionado, en lo relativo al contrato técnico real; nunca afirmar que la intención modifica la base automáticamente.
4. Manual funcional y técnico, que debe reconciliarse con el SQL.
5. Referencias históricas en `REFERENCIAS/`; no reintroducir sus decisiones sustituidas.

Cada cambio requiere fecha, ID, justificación, dependencias, estado y pruebas; editar solamente módulos afectados. Las propuestas de diseño se etiquetan PROPUESTA hasta aprobar mockup. El SQL no se modifica silenciosamente; una vez instalado, cambios por migraciones numeradas. Al iniciar nueva conversación, adjuntar solo documentos pertinentes y el estado vigente. Antes de cerrar, actualizar 09 y 10 si cambió una decisión o estado.

## 8. Próximo paso

Continuar el prototipo existente de AI Studio; no reiniciar. Según reporte del desarrollador, hay App Descubrimiento, D10 Business y D10 Admin, reproducción real YouTube y datos locales, sin integración Supabase confirmada. Exportar/respaldar GitHub, conservar un commit, corregir contenedor 9:16 a 16:9 donde proceda y trabajar mockups de C02, C12–C23 por módulo. Probar en paralelo el SQL con copia/entorno adecuado, sin bloquear diseño por autorizaciones sociales. Aprobar diseño y contratos de comportamiento antes de generar el código de cada módulo. No pedir a AI Studio que construya todo en un solo prompt.

## 9. Glosario

MVP: producto mínimo funcional; mockup: representación visual no conectada; RAG: recuperación de información fundamentada; DENUE: directorio de establecimientos del INEGI; PostGIS: extensión geoespacial de PostgreSQL; pgvector: búsqueda vectorial; RLS: seguridad por filas; OAuth: autorización delegada a apps externas; RPC: función de base de datos invocada por API; entitlement: derecho de uso comercial; idempotencia: misma solicitud no duplica efectos; cuota: recurso medido; evidencia: prueba documentada, no necesariamente verificación formal; D10: distintivo propio, no certificación oficial; ambiente preview: despliegue de prueba independiente de producción.

## 10. Alcance ampliado (v1.2)

**MVP 1A:** lo anterior más identidad WhatsApp entrante, perfil @usuario, comentarios públicos, colecciones personales (notas privadas), círculos públicos/privados con tarjetas compartidas y comentarios contextuales, estudio personal (2 videos de 60 s, 2 guiones, subtítulos y descarga). Mantener D10 Business Free/Essential. **MVP 1B:** experiencias permanentes independientes y temporales, invitaciones y asistencia, Personal Premium con voz en off (precio/cuotas por definir). No chat propio, seguidores, historias, ni RAG generalista. Navegación sugerida Explorar / Guardados / Crear / Círculos / Perfil. La IA no consulta información privada sin autorización y no convierte automáticamente comentarios en hechos.

Dos líneas de pago: D10 Business (4 planes intactos) y Diezd10 Personal (Free y futuro Premium). Una identidad puede tener un espacio personal técnico y participar en varias organizaciones; nunca registrar el cumpleaños como negocio. El plan Premium está sembrado no disponible/sin precio; no vender todavía. Voz en off no incluida en Free.

**Instalación:** ejecutar exclusivamente `SQL/Diezd10_03_04_actualizacion_v1_2.sql` sobre 01 ya instalada, después `SQL/Diezd10_03_04_verificacion_v1_2.sql`. Los SQL 01/02 son referencias de la base anterior. Ver [SQL/README.md](SQL/README.md).
