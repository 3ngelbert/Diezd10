# Diezd10 — Decisiones

> Documento de contexto consolidado. Última actualización: 5 dic 2026.
> Cada decisión con su justificación. Marca lo **decidido** frente a lo **propuesto**.

## Producto

**D1. El MVP es «¿Puedo entrar sin escalones?».**
Una web móvil con lugares para decidir adónde ir, no solo un directorio. — *Decidido (5 dic).*

**D2. La app abre con un video horizontal en reproducción automática silenciosa, estilo Reels/TikTok, con los botones superpuestos sobre el video.**
Reemplaza el planteamiento anterior (lista + filtro + ficha). La referencia a Reels es por la experiencia de entrar directo al video y los controles flotantes, no por el formato del video. — *Decidido (5 dic, corrección de Luis).*

**D3. Sin directorio ni fichas.**
Mantener pulsado un botón para escuchar (voz); un toque para escribir o adjuntar imagen. Funciona con IA. El perfil muestra la info del negocio/persona y su tienda. — *Decidido (5 dic).*

**D4. Tres vistas:** inicio tipo Reels, asistente IA y perfil/tienda. — *Decidido (5 dic).*

**D5. El control de voz va en el borde izquierdo, fuera del reproductor.**
Justificación: no tapar los controles del reproductor. — *Propuesto y aplicado en el diseño.*

## Datos y video

**D6. Video de costo cero: YouTube no listado + Supabase.**
YouTube para reproducción, Supabase para catálogo y evidencias. Advertencia: **«no listado» no es privado**; cualquiera con el enlace lo comparte. — *Recomendado (5 dic).*

**D7. Guardar proveedor e ID de video por separado** para poder cambiar de reproductor sin migrar datos. — *Propuesto.*

**D8. El esquema parte de la prueba local ya validada** (negocio → videos → subtítulos; negocio → cuentas por red → publicaciones; negocio → catálogo → pedidos → eventos de cobro → aviso/liquidación/devolución). Los pedidos **conservan precio y guía al comprar**. — *Probado en PGlite; no es contrato definitivo.*

## Accesibilidad

**D9. La IA no inventa accesibilidad.**
Si falta evidencia, responde «No está verificado». Una foto no basta para conceder el sello. — *Decidido.*

**D10. El aro de inclusión mide criterios verificados y aplicables** (entrada sin escalones, paso libre, circulación, menú accesible), mostrando % y cobertura. Sin evidencia: aro neutro. El color nunca es la única señal. — *Propuesto.*

**D11. La insignia D10 significa «Recomendado e inclusivo»** según los criterios revisados; no es certificación ni garantía universal, no se compra ni se concede por el % del aro. — *Propuesto (vigencia sugerida: 90 días).*

## Pagos y negocio

**D12. El dinero se recibe inicialmente en la cuenta de Luis**, que **notifica al negocio** por reservación o venta (físico o digital) para que lo envíe por correo. — *Decidido.*

**D13. Comisiones (supuesto del piloto):** 20% del producto o servicio; guía con 20% de recargo sobre el costo (costo $100 → venta $120 → ganancia $20). La guía de devolución la compra el negocio al 90% del precio de venta de la guía. El negocio atiende devoluciones. — *Supuesto de prueba; falta acordar recargo vs. margen e impuestos.*

**D14. Stripe en modo prueba con webhook de servidor** (firma con cuerpo original, MXN, importe, referencia, idempotencia). **Nunca marcar pagado por el regreso del navegador.** — *Decidido.*

## Operación

**D15. Luis gestiona todo el piloto.**
Busca videos de lugares en YouTube, prepara descripciones, ubica en Maps y genera la base de prueba. No hay panel de administración todavía. — *Decidido.*

**D16. Flujo de publicación:** borrador → en revisión → publicado → retirado. Retirar en Supabase oculta de Diezd10; para dejar de circular una URL de YouTube no listada hay que cambiar la visibilidad **también en YouTube**. — *Propuesto.*

**D17. Para el piloto, una publicación completa de un video autorizado y registrar el ID del proveedor en un borrador.** Un embed de terceros **no autoriza** a descargar ni republicar. — *Propuesto.*

**D18. La automatización de n8n se replica por negocio y con sus cuentas**, con subtítulos temporizados y publicación por red, reintentando solo el destino fallido. — *Decidido.*

## Privacidad

**D19. Lectura pública solo de lo publicado vía RLS; borradores e internos no públicos.** Micrófono, ubicación y adjuntos solo a petición; no conservar audios, fotos ni conversaciones en la demo. — *Propuesto/decidido.*

## Stack

**D20. Stitch → AI Studio → GitHub → Vercel → Supabase**, y Claude ayuda con planeación y prompts (no escribe ni ejecuta código). — *Decidido.*

## Descartado / corregido

- **Arranque con lista + filtro + ficha:** reemplazado por el arranque tipo Reels (D2).
- **Botones propios encima del reproductor de YouTube:** no permitido por sus requisitos; mover fuera o usar reproductor propio (D6).
- **Supabase Storage como canal principal de video:** descartado para el MVP por cuota y falta de transcodificación adaptativa.
- **Cloudflare Stream:** descartado para el MVP por no ser costo cero.
