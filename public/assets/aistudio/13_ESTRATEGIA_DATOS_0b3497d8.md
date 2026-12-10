# 13 — Estrategia de conocimiento, DENUE, accesibilidad e inteligencia urbana

## Actualización operativa v1.4 (prevalece)
RAG público sólo contenido pertinente autorizado y revisado; contextos privados nunca por defecto; Premium profesional separado, datos agregados sin revelar planes personales.


> **Vigencia v1.4 · 9 dic 2026.** Leer primero `00_MASTER.md`, `18_FRONTEND_ESTADO_Y_CONTRATOS.md`, `19_INTEGRACIONES_NOD.md` y `08_ROADMAP.md`. Estas fuentes prevalecen sobre especificaciones históricas contradictorias. SQL 01 y 03+04 instalados según propietario; no reejecutar. Frontend reportado, no auditado aquí. Fase 2: experiencias de creación, preferencias ampliadas, voz en off (30% de originales de pago), publicación automática autorizada, Business/Growth/Personal Premium. Premium = Growth $3,200 MXN. Admin interno, nunca en navegación pública.

## Activo de datos y fuentes

El activo no son videos ni embeddings aislados, sino hechos estructurados y trazables sobre establecimientos y necesidades urbanas. Ciclo: DENUE → enriquecimiento D10 → comerciante → comunidad → revisión y actualización → recomendaciones/contenido → demanda agregada. El conocimiento público está disponible para todos, incluida aportación gratuita. Privado Business/Growth según finalidad; explotación comercial Growth autorizada. Conservar procedencia, fecha, vigencia, derechos, versión de método y estado. Información IA o declarada no es verificación; no inferir barreras/medidas de foto o guion.

## DENUE: procedimiento de implementación

1. Obtener token desde [API DENUE](https://www.inegi.org.mx/servicios/api-denue/), o descargar edición CSV por entidad para carga masiva. Elegir zona piloto según acceso a comunidad y demanda, no cobertura nacional automática. Registrar edición/fecha, fuente, lote y condiciones de uso.
2. Búsqueda por nombre/razón social y entidad con método `BuscarEntidad` (consultar firma vigente), por radio con `Buscar`, por ID mediante `Ficha` según API, por actividad/zona y cuantificación cuando proceda. Ejemplo oficial adaptado: `https://www.inegi.org.mx/app/api/denue/v1/consulta/Buscar/cafeterias/LAT,LON/RADIO/TOKEN`. Codificar parámetros y consultar límites/paginación; nunca exponer token al navegador.
3. Guardar referencia original en `geo.denue_establishments`, `import_batches`. Normalizar nombre comercial y razón social (acentos, espacios y mayúsculas para comparación; conservar original), actividad SCIAN, calle, número, colonia, CP, municipio/estado, teléfonos públicos, web, ID DENUE/CLEE, lat/lon. Actividad económica no equivale a descripción de productos. Validar latitud ±90 y longitud ±180, SRID4326; geometría según DDL. No confundir orden API lat/lon con PostGIS lon/lat.
4. Vincular primero por ID externo exacto, después candidatos por nombre normalizado, domicilio/CP, categoría y distancia PostGIS. Propuesta umbrales a calibrar con muestra: no vincular por similitud sola; dirección y proximidad coherentes; si dos sucursales coinciden o datos inconsistentes, guardar candidato y confirmar manualmente. No asumir propietario por contacto DENUE; reclamación y verificación separadas. Usar UUID interno permanente y external IDs; no crear duplicado al reimportar.
5. Enriquecer ficha pública con campos autorizados de D10, comerciante o comunidad, guardando fuente. Publicar sólo al cumplir revisión mínima; datos DENUE no significan abierto ni accesible. No sobrescribir observación verificada con importación posterior. Control de cierres/cambios, revisión periódica, historia. Distinguir `geo.places` de tabla de referencias y organización dueña.
6. Densidad: por zona/categoría calcular establecimientos DENUE de edición, incorporados, publicados, con video, evaluados, con datos vigentes y consultas. Seleccionar zonas donde exista oferta suficiente. No inventar resultados por cobertura dispersa. Usar atribución INEGI y respetar condiciones; no copiar masivamente Google Maps ni almacenar datos sujetos a restricciones. Abrir ruta externa según permisos proveedor.

## Metodología de accesibilidad y compatibilidad

Cuatro niveles: sin evaluar/referencia, declarado, evidencia revisada, verificado bajo protocolo aprobado. Categoría y criterio versionados, aplicabilidad, tipo boolean/medida/categoría, unidad, observación, fecha, vigencia, evidencia, publicación, evaluación y revisión. No medir diagnóstico del usuario. Cobertura = criterios aplicables con evidencia revisada/verificada / total aplicables; mostrar desconocidos y denominador; no significa porcentaje de inclusión. Distintivo D10 sólo evaluación válida aprobada según método, no venta ni garantía universal/oficial. Evidencia privada por defecto; publicación autorizada y minimizada. Una observación puede cambiar con tiempo; conflictos se revisan. No conceder sello por IA.

Compatibilidad: requisitos indispensables vs deseables; comparar valores/unidades mediante lógica determinista, no LLM. Si indispensable incumplido → no compatible. Si indispensable sin datos → insuficiente. Si sólo declarado → compatible según declaración, no verificado. Si datos suficientes verificados/revisados → compatible según evidencia (explicar nivel). Preferencias deseables ordenan, no compensan requisito indispensable. Usar `api.evaluate_compatibility` y mostrar detalle/fecha. Perfil de experiencia temporal puede ser local; si guardado, acceso privado y consentimiento. Permitir cambiar/retirar preferencias, sin preguntar diagnóstico.

## RAG y derechos

`knowledge.sources` aporta lugar/org, visibilidad, finalidades, procedencia, estado, derechos y vigencia; documents y chunks mantienen contenido/versiones y modelo, embeddings 1536 según DDL. Facts estructurados para afirmaciones; búsqueda SQL exacta + PostGIS + vector. No vectorizar dato personal de cartera en público. Asistente urbano recupera sólo público autorizado; interno Business exige org, membresía, finalidad y plan; comercial Growth usa canal/config y finalidad comercial; privado no significa automáticamente permitido para cliente externo. Reusar embeddings sólo si modelo, dimensiones, fuente y derechos compatibles; comprobar metadatos legados y no mover a público sin revisión. Si se elimina archivo, conservar conocimiento sólo con base válida y derechos, retirar si revocación lo exige. No guardar conversación completa por defecto; minimizar audio/imagen y eliminar temporales.

## Registro de demanda insatisfecha

Ejemplo ficticio: usuario pide cafetería sin escalones, baño adaptado y cerca. Hay 3 resultados: uno falla requisito, otro baño desconocido, otro cerrado. Registrar zona aproximada, categoría, requisitos codificados, candidatos/compatibles y resultado/cause según DDL, no nombre, diagnóstico, teléfono, ubicación exacta ni texto completo. Distinguir sin coincidencia confirmada, barrera comprobada, información insuficiente, falta de cobertura, disponibilidad y error técnico. No concluir que en la ciudad no existe servicio porque DB incompleta. Separar consultas repetidas según método de medición respetuoso de privacidad; no identificadores permanentes innecesarios. Feedback voluntario de experiencia distingue clic/ruta/visita confirmada y satisfacción.

## Clasificación de datos y comercialización

| Clase | Ejemplos | Política |
|---|---|---|
| Público | ficha, video autorizado, observaciones publicables | vistas api filtradas, fuente/fecha, derechos |
| Privado negocio | documentos, contactos, credenciales, métricas | por org/finalidad, no público, secretos fuera |
| Privado usuario | identidad, contacto, preferencias/consentimientos | acceso propio/autorizado, minimización, no venta |
| Operativo verificación | evidencia, reclamación, auditor, notas | acceso restringido, retención, trazabilidad |
| Analítico | eventos minimizados, demanda, cobertura | agregación por zona/periodo, controles de privacidad |

No comercializar expedientes, identidad, contacto, diagnóstico ni trayectorias. Incluso sin nombres, combinaciones raras permiten reidentificar; aplicar mínimo de grupo (umbral a definir tras evaluación), supresión/agrupación, control de consultas y contrato de no reidentificación. Revisar legislación mexicana y aviso/consentimiento para datos sensibles y finalidades; no afirmar cumplimiento sólo por RLS. Derechos de acceso, rectificación, cancelación, oposición y revocación según marco aplicable; asesoría legal antes de operar. Conservar logs de consentimiento/versión sin guardar más de lo necesario. Definir retención y proceso de exportación/eliminación.

Productos futuros: API de características verificadas, API de compatibilidad (entrada mínima), informes de demanda no resuelta, diagnósticos territoriales, seguimiento de mejoras y licencias especializadas para turismo, empresas y gobiernos. Incluir denominador, cobertura, fecha, metodología, sesgos y limitaciones. Ejemplo de informe simulado debe rotularse claramente, nunca venderlo como dato real. Google Maps/otros asistentes pueden ser clientes potenciales, no contratos ni ventaja garantizada. Construir profundidad y vigencia que complementen plataformas generalistas.

## Gobernanza de conocimiento v1.2

Separar contenido público especializado (lugares, accesibilidad, horarios, experiencias pertinentes, servicios), datos personales (notas/recuerdos), colaborativos (círculos/planes), y profesionales/empresariales. El valor comercial de una herramienta no convierte automáticamente datos del cliente en un activo público. No admitir RAG generalista en asistente urbano. SQL primero para listas y círculos; recuperación con permiso por referencia, sin vectorizar contexto privado. `knowledge.sources.personal_origin_content_id` preserva trazabilidad de videos personales públicos sobre un lugar relacionado y requiere permiso de conocimiento; revisión de fuente y hechos antes de ingresar. Los videos personales sin lugar no producen hechos urbanos automáticamente; una experiencia pública sin lugar se recupera desde SQL por vigencia/categoría, no se fuerza al vector store. `knowledge.comment_insights` candidato únicamente de comentario público vinculado a lugar y revisión vigente; no hechos automáticos. WF21 no lee `context_comments` para extracción. Retirar fuentes cuando cesen derechos o visibilidad. No compartir notas privadas ni necesidades sensibles de una persona/grupo con negocio; sólo estadísticas agregadas, minimizar reidentificación, contar interés no ventas.

El futuro RAG profesional independiente exige finalidad/tenant/permiso, contratos y gobernanza propios; no forma parte del MVP personal. La creación de contenido para cualquier usuario puede monetizarse, pero el corpus público conserva alcance urbano.
