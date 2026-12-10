# 12 — Guía de despliegue, PostGIS y pruebas

## Actualización operativa v1.4 (prevalece)
Antes de integrar: commit real, lint/build, preview, POC Auth, tests 2 usuarios/2 organizaciones. No afirmar auditoría móvil física ni producción sin evidencia. Pruebas por INF en 19.


> **Vigencia v1.4 · 9 dic 2026.** Leer primero `00_MASTER.md`, `18_FRONTEND_ESTADO_Y_CONTRATOS.md`, `19_INTEGRACIONES_NOD.md` y `08_ROADMAP.md`. Estas fuentes prevalecen sobre especificaciones históricas contradictorias. SQL 01 y 03+04 instalados según propietario; no reejecutar. Frontend reportado, no auditado aquí. Fase 2: experiencias de creación, preferencias ampliadas, voz en off (30% de originales de pago), publicación automática autorizada, Business/Growth/Personal Premium. Premium = Growth $3,200 MXN. Admin interno, nunca en navegación pública.

## A. Supabase: referencia histórica de instalación 01 (NO REEJECUTAR)

**La instalación 01 ya coincide estructuralmente. El procedimiento de abajo sólo documenta la instalación histórica; para el cambio actual usar sección v1.2 al final.**

1. Confirmar proyecto correcto y respaldo completo; clientes ya respaldados según fundador, pero preservar resto por asistentes web. No ejecutar sobre producción sin revisar dependencias. El archivo de instalación exige `public.clientes` existente y columnas esperadas. Comprobar primero:

```sql
select current_database(), current_user;
select e.extname, n.nspname as esquema, e.extversion
from pg_extension e join pg_namespace n on n.oid=e.extnamespace
where e.extname in ('postgis','vector');
select to_regclass('public.clientes') as clientes;
select column_name,data_type from information_schema.columns
where table_schema='public' and table_name='clientes' order by ordinal_position;
```

2. PostGIS **no requiere instalar un servidor separado**. Supabase ofrece la extensión de PostgreSQL. El SQL ya contiene `CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;` y `vector`. Se activa automáticamente si la extensión está disponible y el rol tiene permiso; si ya existe en otro esquema, `IF NOT EXISTS` no la mueve y el script detiene instalación por preflight. No borrar extensión ni mover a ciegas; revisar dependencias y adaptar migración explícitamente. También se puede habilitar desde Dashboard > Database > Extensions, seleccionando esquema `extensions` cuando esté disponible. [Guía PostGIS de Supabase](https://supabase.com/docs/guides/database/extensions/postgis).

3. Ejecutar una sola vez `SQL/Diezd10_01_instalacion.sql` completo en SQL Editor como rol postgres. Es transaccional; falla si detecta objetos de aplicación previos o falta tabla clientes. No reejecutar si terminó correctamente; utilizar migraciones posteriores. No editar para desactivar seguridad. Si falla, guardar mensaje y línea sin PII; comprobar transacción y corregir de forma controlada. El SQL no está probado en esta instancia.
4. Ejecutar `SQL/Diezd10_02_verificacion.sql`. Confirmar 9 esquemas, 79 tablas nuevas, 4 planes, conteo/igualdad de clientes, extensiones y RLS. Verificar RAG y webs antes/después; permisos clientes/envíos/chats se restringen, puede afectar workflow antiguo con clave pública. No publicar salida con teléfonos/correos. Verificar PostGIS:

```sql
select extensions.postgis_full_version();
select extensions.st_astext(extensions.st_setsrid(extensions.st_makepoint(-101.2574,21.019),4326));
```

Coordenadas ilustrativas; PostGIS recibe longitud, latitud en `ST_MakePoint`. Geografía usa SRID 4326 y consultas de metros con geography; no equivalen a ruta caminando.

5. Configuración Data API: exponer `api` en Settings/Data API (ubicación interfaz puede variar), mantener `public` temporalmente si legado lo requiere, no exponer otros esquemas internos. Verificar grants y test con clave publicable/anon, nunca service_role en navegador. Supabase Auth: Site URL y redirect allowlist exactas, email verificado, configurar SMTP/entrega y límites antes de producción. No OTP WhatsApp ahora. Storage ligero: buckets privados, políticas mínimas o acceso por URLs firmadas; no subir evidencia privada a público.

## B. GitHub + AI Studio + Vercel

1. Crear repo privado inicialmente, copiar exportación aprobada de AI Studio, confirmar `package.json`, lockfile, scripts, framework y estructura. No copiar `.env`, secretos ni datos reales. Commit base y rama feature. Local/CI: instalación reproducible con package manager y lockfile correspondiente, `npm run build` si el proyecto usa npm, typecheck/lint/test según scripts existentes. Si no existen, incorporarlos razonablemente.
2. Importar repo desde Vercel > New Project, seleccionar framework detectado y root directory. Para Vite, build típico `npm run build`, salida `dist`; para Next.js, preset Next.js y output según framework. Verificar `package.json` real. SPA requiere fallback a index para rutas públicas sin capturar rutas API/static. Backend generado de AI Studio puede requerir adaptar rutas a Functions o servidor; no asumir que runtime de Google se ejecuta en Vercel sin cambios. Vercel Hobby es personal/no comercial; para servicio comercial usar plan autorizado Pro/Enterprise y confirmar costos. [Planes](https://vercel.com/docs/plans/hobby), [fair use](https://vercel.com/docs/limits/fair-use-guidelines).
3. Configurar variables por entorno (Preview/Production/Development). Nombres propuestos, ajustar a framework, no incluir valores en documentación:

| Variable | Exposición |
|---|---|
| `VITE_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_URL` | pública según framework |
| `VITE_SUPABASE_ANON_KEY`/`NEXT_PUBLIC_SUPABASE_ANON_KEY` | publicable, con RLS y permisos |
| `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` | sólo servidor si requerido |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_*` | servidor/worker |
| `AI_API_KEY`, `DENUE_TOKEN` | servidor/n8n |
| `N8N_WEBHOOK_URL`, `INTERNAL_WEBHOOK_SECRET`, `FFMPEG_WORKER_URL` | servidor/n8n privado |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | servidor, test/live separados |
| `META_APP_ID`, `META_APP_SECRET`, `TIKTOK_CLIENT_KEY/SECRET`, `GOOGLE_CLIENT_ID/SECRET` | servidor cuando se habilite; IDs no sustituyen secreto |
| `APP_BASE_URL`, `APP_ENV` | configuración de entorno |

Usar `.env.example` sin valores; no usar prefijo público para secreto. Cada proveedor callback/webhook debe usar dominio HTTPS estable y allowlist. R2 CORS con orígenes precisos. Preview no usa claves live ni datos personales de producción salvo control explícito. [Variables Vercel](https://vercel.com/docs/environment-variables).

4. Deploy preview, revisar build logs, rutas directas, auth redirect, API, error states, responsive y accesibilidad. Conectar `diezd10.com` en Domains cuando aprobado, configurar DNS según instrucciones reales de Vercel (no inventar registros), SSL y redirección canónica. Actualizar callback/Auth/Stripe y CORS. Desplegar main sólo tras pruebas y aprobación. Rollback a deployment previo si es necesario; rollback de código no revierte SQL, coordinar migraciones compatibles.
5. Vercel no es worker audiovisual. Functions tienen límites de payload y ejecución; la documentación registra límite base de 4.5 MB y opción beta para entradas mayores, pero no depender de ella. Upload directo R2 firmado; Vercel sólo control/JSON. [Límites](https://vercel.com/docs/functions/limitations), [R2 URLs firmadas](https://developers.cloudflare.com/r2/api/s3/presigned-urls/).

## C. Matriz de pruebas mínimas antes de declarar MVP

| ID | Prueba | Resultado esperado |
|---|---|---|
| DB01 | SQL y verificación | clientes originales igual copia; sin diferencias; esquemas/planes correctos |
| DB02 | anon intenta private/knowledge/commerce y legado clientes | denegado; sólo vistas públicas autorizadas |
| DB03 | usuarios A/B, dos org, IDs cruzados | no leer/modificar datos cruzados ni consultar RAG ajeno |
| DB04 | rol viewer intenta facturar/aprobar | denegado; operador separado |
| AU01 | WhatsApp entrante, nombre, @usuario y sesión Auth real | remitente correcto y sesión legítima; no verificado no obtiene perfil privado |
| AU02 | WhatsApp declarado y duplicado | nunca autentica ni accede a preferencias de otro; captación controlada |
| UX01 | 3 videos propios, repetir, abrir perfil y volver | gate en cuarto distinto, contexto conservado; YouTube no bloqueado |
| UX02 | teclado, lector pantalla, zoom y autoplay off | acciones sin gesto, foco, texto, subtítulos y estado |
| UX03 | ubicación/mic/cámara negados | ruta/búsqueda/texto alternativos, no fallo fatal |
| CT01 | Free >60s, cuota agotada, archivo inválido | rechazo claro, no procesar, sin reserva colgada |
| CT02 | upload grande directo R2 y fallo red | retry seguro, no pasa binario por Vercel/n8n |
| CT03 | dos workers y evento duplicado | un job efectivo, sin doble consumo/publicación |
| CT04 | retención y video YouTube eliminado | oculto, limpieza coherente, fallback válido |
| SP01 | guion 8 piezas y falta precio | sin inventar, bucles cerrados, cuota contabilizada |
| RA01 | requisito indispensable desconocido/negativo | distingue faltante de incompatible, no inventa |
| RA02 | prompt injection en documento | no altera permisos ni instrucciones del sistema |
| AC01 | reportar barrera, evaluación expirada | reporte pendiente, no sello automático; vencido no verificado |
| BI01 | Free sin tarjeta y Essential test | plan no operativo no puede pagar; webhook válido confirma |
| BI02 | firma inválida, evento duplicado/fuera orden y redirect | rechazo, conciliación, sin activación falsa |
| BI03 | cancelación/impago | acceso efectivo correcto y retención/exportación según política |
| SO01 | OAuth revocado/expirado y cuenta cruzada (futuro) | no publicación y reconexión segura |
| WA01 | contacto sin opt-in, baja y webhook duplicado (futuro) | no envío/seguimiento, dedup |
| OPS01 | caída worker, lease vencido, restore | recuperación sin duplicar, logs sin secretos |
| DEP01 | build preview, dominio y callbacks | producción no conectada a sandbox, rutas funcionales |

Registrar fecha, ambiente, entrada de prueba ficticia, esperado/obtenido, resultado y evidencia. No considerar prueba pasada porque existe esta tabla. Para seguridad incluir tests negativos y revisar con roles reales; no copiar datos reales en capturas. Revisión humana antes de cobrar, publicar o evaluar oficialmente.

## Migración v1.2 — procedimiento actual

1. Respaldar DB y verificar proyecto correcto. CSV base muestra 79 tablas, 24 vistas, 22 funciones. No reejecutar 01 ni 03 anterior. Probar en copia con las mismas extensiones/RLS y datos anonimizados. Si no hay copia, no considerar script validado hasta confirmar; la transacción revierte errores.
2. Ejecutar completo `SQL/Diezd10_03_04_actualizacion_v1_2.sql` como postgres. El preflight exige 79 tablas y extensiones en `extensions`, y aborta si hay otra migración. Supabase puede advertir por ALTER/REVOKE y DELETE dentro de funciones; no significa error. RLS se activa explícitamente; no agregar cambios automáticos al código. Si aparece ERROR, guardar código/mensaje, no repetir a ciegas. No hay borrado de clientes o RAG legado.
3. Ejecutar `SQL/Diezd10_03_04_verificacion_v1_2.sql`. Esperado 9 esquemas, 97 tablas con RLS, 44 vistas, 80 funciones, 4 planes comerciales + 2 personales (Premium no disponible/sin precio), sin acceso directo a tablas D10 por frontend. Diferencias de clientes frente a copia original se revisan, no sobrescriben. No exponer PII.
4. Data API: exponer sólo api y public legado si necesario; no private/core/content/knowledge/commerce etc. Backend Vercel usa service_role sólo servidor. Los grants directos de discovery se revocan por diseño: migrar lecturas de feed/perfil/búsqueda a endpoints controlados. Mantener interfaz actual con adaptador/fixtures hasta que backend pase pruebas; no montar service_role en frontend.
5. Vercel preview: no enviar video por funciones serverless; R2 directo y FFmpeg VPS; permisos y plan comercial. GitHub commits, env preview/production distintos, secrets en variables sólo servidor. Revisión de seguridad antes de despliegue real.

| Caso | Prueba exigida | Resultado esperado |
|---|---|---|
| AUTH01 | Token correcto remitente incorrecto, texto falsificado, grupo/fromMe | No confirmar |
| AUTH02 | Token expirado/repetido, otro navegador, evento duplicado, LID sin resolver | Denegar, no crear otra cuenta |
| AUTH03 | Usuario controla número, sesión Auth real y vuelta al link; recuperar mismo usuario | Un UUID/handle/teléfono, cero outbound |
| GATE01 | Abrir 3 contenidos distintos, repetir, perfil vinculado y cuarto; dos tabs | Contador atómico 3, repetición no suma, cuarto registro |
| GATE02 | Acceder directamente a feed con anon y Auth sin confirmar, YouTube seleccionado | Denegado acceso directo; YouTube no condicionado |
| SOCIAL01 | Usuario A guarda en colección privada; B intenta leer/cambiar nota | Denegado; vista pública explícita no incluye notas |
| SOCIAL02 | Círculo privado, invitación caducada/revocada, destinatario equivocado | No acceder ni revelar detalles; sólo canje autorizado |
| SOCIAL03 | B no miembro intenta comentar tarjeta, A miembro comenta y modera backend | Denegado para B, comentario contextual separado |
| SOCIAL04 | Publicar/retirar video privado o experiencia; copiar URL privada | No RAG público; verificar signed URL y revocación R2 |
| SOCIAL05 | Comentario público→candidato; edición/retirada | Revisión invalida hallazgo previo; no promoción automática |
| QUOTA01 | Personal Free 2 videos 60 s, tercero o >60 s; TTS | Rechazo previo a costos; FFprobe valida real |
| QUOTA02 | Free negocio + personal concurrencia | Presupuesto global compartido, no doble cargo |
| BIZ01 | A/B organizaciones, espacio personal no puede claim | Aislamiento; sin sucursal personal ficticia |
| EXP01 | Experiencia privada/pública, temporal vencida, RSVP/cupo | Sólo autorizado, vencida fuera recomendación, límite atómico |
| UI01 | Feed real 16:9, controles YouTube, teclado, guardados, tres entornos | Regresión sin rehacer aplicación; demo etiquetada |

La consulta de verificación no ejecuta estos casos. Son criterios obligatorios para afirmar producción.
