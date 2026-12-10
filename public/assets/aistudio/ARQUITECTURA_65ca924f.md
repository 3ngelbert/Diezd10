# Diezd10 — Arquitectura

> Documento de contexto consolidado. Última actualización: 5 dic 2026.
> Decisiones técnicas e infraestructura. Distingue lo **decidido** de lo **propuesto**.

## Stack acordado

| Capa | Herramienta | Estado |
|---|---|---|
| Diseño | **Google Stitch** | Decidido |
| Generación de la app | **Google AI Studio** (prompt técnico) | Decidido |
| Repositorio | **GitHub** | Decidido |
| Despliegue | **Vercel** | Decidido |
| Datos | **Supabase** (PostgreSQL), cuenta gratuita | Decidido |
| Pagos | **Stripe** (modo prueba) | Decidido |
| Video | **YouTube no listado** para reproducción | Recomendado |
| Automatización | **n8n** (subtítulos y replicación por negocio) | Decidido |

**Reparto de trabajo:** Claude ayuda con la **planeación y los prompts** (no escribe ni ejecuta código); Luis los **pega** en Google AI Studio, publica en GitHub y despliega en Vercel.

## Componentes

1. **Frontend móvil** — tres vistas: inicio tipo Reels, asistente IA, perfil/tienda. Sin fichas ni directorio.
2. **Base de datos** — Supabase/PostgreSQL (esquema abajo).
3. **Video** — YouTube embebido (ID por video). Reproducción adaptativa y sin costo; **no listado no es privado**.
4. **IA** — asistente por voz, texto e imagen; responde sobre los datos del lugar y reconoce cuando no sabe.
5. **Pagos** — Stripe en modo prueba; el webhook se procesa del lado servidor.
6. **Automatización** — n8n genera subtítulos temporizados y publica el video en las cuentas del negocio.

## Esquema de datos (PostgreSQL / Supabase)

Derivado de la prueba local entregada (`Diezd10-piloto.zip`). Son **nombres conceptuales**; no es un contrato definitivo, pero ya pasó la prueba en PostgreSQL embebido (PGlite).

### Entidades y relaciones
- **Negocio** → muchos **videos** → muchos **subtítulos** (con `inicio_ms` y `fin_ms`).
- **Negocio** → **cuentas por red**. Una **publicación** une un video con una cuenta del mismo negocio; **cada destino tiene estado propio**.
- **Negocio** → **catálogo** → **pedidos** de una unidad. Cada pedido **conserva precio y guía al momento de comprar** (no cambia si cambia el catálogo).
- **Pedido** → **eventos de cobro** → **un aviso pendiente al negocio**. Del pedido pagado salen la **liquidación prevista** y, si procede, la **devolución**. La vista calcula el saldo; **no transfiere dinero**.

### Tipos de pedido
- **Reserva:** el negocio confirma el turno por correo.
- **Producto digital:** entrega por correo un enlace privado.
- **Producto físico:** el negocio recibe el aviso, despacha y atiende devoluciones.

### Campos conceptuales mínimos
- **Perfil:** tipo, nombre, avatar, descripción.
- **Lugar:** dirección, coordenadas o ID de Maps, vínculo al perfil.
- **Video:** proveedor, ID, título, carátula, subtítulos/transcripción, estado, fecha de publicación.
- **Evidencia:** criterio, resultado, fecha, responsable, referencia (interno vs. publicable).
- **Tienda/productos:** imagen, texto alternativo, estado, precio/moneda cuando aplique.

## Seguridad y permisos

- **Visitantes sin cuenta:** solo lectura de lo publicado, mediante **políticas RLS** en Supabase.
- **Borradores**, material de revisión y datos internos **no públicos**. Sin escrituras anónimas al catálogo ni secretos en el navegador.
- **Micrófono, ubicación y adjuntos** solo a petición. Para la demo, no conservar audios, fotos ni conversaciones.
- **Credenciales fuera de las tablas.**
- Antes de operar con comercios: autenticar al dueño, validar membresía y aplicar **RLS por negocio** antes de habilitar cargas.

## Integraciones

- **YouTube** — embed con ID. Los botones propios (IA, perfil, sello, ruta) deben ir **fuera** del rectángulo del reproductor por los [requisitos de elementos superpuestos](https://developers.google.com/youtube/terms/required-minimum-functionality#overlays_and_frames). Para el diseño con botones **encima**, usar un original autorizado en un reproductor propio; YouTube puede seguir como destino de publicación.
- **Stripe** — receptor de webhook en servidor: verificar **firma con el cuerpo original**, cuenta destinataria, modo de prueba, moneda **MXN**, estado exitoso, importe y referencia del pedido; solo entonces aplicar el evento y encolar el aviso en una transacción. **Nunca marcar pagado por el regreso del navegador.** Idempotencia comprobada: tres confirmaciones de la misma compra → un solo aviso.
- **n8n** — por negocio y con sus cuentas: subtítulos temporizados + publicación en varias plataformas, con **reintento solo del destino fallido**.
- **Google Maps** — enlace de destino por lugar. El cálculo de ruta lo hace Maps; los metros mostrados son **distancia en línea recta**, no caminando.

## Infraestructura

- **Vercel** Hobby es para uso **personal o no comercial**; no asumirlo para una tienda comercial. Confirmar antes de lanzar.
- **Supabase** gratuito: el proyecto puede **pausarse tras una semana de inactividad**.
- **YouTube** no listado: hasta 15 min por defecto (12 h/256 GB con cuenta verificada) y hay límite diario de subidas.

## Alternativas de video (documentadas)

| Opción | Costo | Cuándo usarla |
|---|---|---|
| YouTube no listado | USD 0 | Primera opción del piloto |
| Supabase Storage | Free 1 GB, 50 MB/archivo | Reproductor propio; no hay transcodificación adaptativa |
| Cloudinary | Free, 25 créditos | Plan B si la marca/limitaciones de YouTube estorban |
| Cloudflare Stream | Desde USD 5/mes | No encaja con costo cero; al crecer |

## Riesgos técnicos conocidos

- **Vibración** no garantizada en todos los navegadores (ver [Vibration API, MDN](https://developer.mozilla.org/en-US/docs/Web/API/Vibration_API)); usar alternativa accesible.
- **Geolocalización** requiere permiso; si falla, «Cómo llegar» sigue funcionando sin distancia.
- **Autoplay** puede bloquearse: ofrecer pausa accesible y botón de reproducir.
- **Capitalización** de criterios de accesibilidad nunca se deduce de una foto.
