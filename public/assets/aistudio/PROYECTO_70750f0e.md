# Diezd10 — Proyecto

> Documento de contexto consolidado. Última actualización: 5 dic 2026.
> Recupera decisiones ya tomadas en la conversación; no las reinicia ni las reinventa.

## Qué es

**Diez de 10 (Diezd10)**, dominio `diezd10.com`. Plataforma de **accesibilidad urbana**: ayuda a las personas a saber si un lugar realmente se ajusta a sus necesidades antes de ir, y ayuda a los negocios a ser encontrados, digitalizarse y vender en línea.

Tiene dos caras en un solo producto:

- **Cara A — usuario final:** personas con discapacidad y turistas que hoy no saben si pueden entrar a un lugar.
- **Cara B — negocio:** el comerciante que busca resolver contenido, presencia web, ventas y venta en línea en una sola plataforma.

## Historia y contexto

- Lleva **4 años iterando**. Nació de una mala experiencia: hace ~5 años, caminando por una ciudad que no conocía con su hija, un guía les vendió un bufet que resultó ser muy malo. Ese día entendió que el problema no era el restaurante, sino que millones de personas salen a la calle sin saber si el lugar es para ellas. Ese relato es el corazón del pitch.
- Empezó como **blog SEO** (más de 1,000,000 de visitas y ~1,000 seguidores en Instagram).
- Operó un **MVP ~6 meses** en el centro de Guanajuato con **~70 lugares documentados**, vendiendo blog y contenido para redes a comercios. Los dueños sí compraban, pero no lo sostuvo; lo pausó al conseguir un buen empleo.
- Estuvo en el programa **ACCEDE de Impact Hub CDMX** (termina en noviembre de 2026); quiere seguir con el proyecto. El coach se comprometió a compartirle contactos, fondos y un espacio para ofrecer el servicio a sus compañeros de la cohorte.
- Busca **apoyos a fondo perdido** apalancándose en ACCEDE y en los gobiernos de CDMX y Guanajuato, con proyección a **vender datos**.
- **Alianza piloto buscada:** un municipio o secretaría de turismo. Auditores con discapacidad (pagados) auditan lugares del centro histórico; se entrega un mapa público y acciones inclusivas que suman puntos (menú en braille, alianzas para rampas, etc.).

## Propuesta de valor

- **Para el usuario:** un videoblog de experiencias reales, un mapa interactivo y un planificador con IA que considera gustos, necesidades y ubicación.
- **Para el negocio:** la plataforma que lo digitaliza, lo vuelve inclusivo y lo conecta con clientes que hoy no lo encuentran, pasando de meses de trabajo a unas horas.
- **Frase de cierre del pitch:** «Del otro lado del mostrador hay una persona que no entra porque no sabe si puede. Un posible cliente que no compra porque no te encuentra. Nosotros hacemos que se encuentren.»

## MVP funcional actual

**«¿Puedo entrar sin escalones?»** — web móvil para descubrir lugares por video y decidir con evidencia.

- La app **abre directamente en un video horizontal 16:9** reproduciéndose automáticamente y en silencio, **estilo Reels/TikTok**, con los botones **superpuestos sobre el video**. No hay directorio ni fichas.
- **Interacción sin fichas:** mantener pulsado para escuchar (voz); un toque para escribir o adjuntar imagen. Funciona con IA.
- El **avatar** del negocio o persona abre su **perfil y su tienda**.
- El **aro de inclusión** muestra qué se ha verificado; la **insignia D10** significa «Recomendado e inclusivo» según los criterios revisados.
- Botón de **distancia / «Cómo llegar»** que funciona aunque la persona no comparta su ubicación.
- **Tres vistas aprobadas:** (1) inicio tipo Reels, (2) asistente IA, (3) perfil/tienda.

Nota: el MVP anterior (lista + filtro «Solo entradas sin escalones» + ficha) quedó **reemplazado** por el arranque tipo Reels.

## Alcance

### Dentro (piloto)
- Carga y navegación de videos desde YouTube con datos de prueba.
- Perfil de negocio y su tienda.
- Distintivo/aro de inclusión (demo: algunos lugares con D10, otros sin).
- Tienda con tres tipos de pedido: **reserva**, **producto físico** y **producto digital**.
- Cobro en **modo prueba** con Stripe; el dinero llega inicialmente a la cuenta de Luis, que **notifica al negocio** para que envíe el producto o confirme la reserva.
- Automatización en n8n que, por negocio y con sus cuentas, **genera subtítulos y replica el video** en varias plataformas.

### Fuera (por ahora)
- Panel de administración propio (Luis gestiona todo desde los paneles de video y Supabase).
- Autogestión del comercio (autenticación, edición y cargas por negocio).
- Directorio tradicional con fichas.
- Pagos reales en producción (solo prueba hasta validar).

## Requisitos

- **Costo cero** en la medida de lo posible (cuentas gratuitas).
- **Móvil primero.**
- Accesible: texto legible, alto contraste, zonas táctiles amplias, foco visible, etiquetas para lector de pantalla; ningún estado se comunica solo con color, sonido o vibración.
- La IA **no inventa** accesibilidad: si falta evidencia, responde «No está verificado». Una foto no basta para conceder el sello.
- Datos sensibles (micrófono, ubicación, adjuntos) solo con permiso, sin conservarlos en la demo.

## Estilos y referencias

- Pitch completo y guion de entrega: ver `pitch-diezd10-guion-entrega.md` en el workspace.
- Pantallas en PNG: `01-diezd10-inicio-reels.png`, `02-diezd10-asistente.png`, `03-diezd10-perfil.png` (bocetos demo).
- Tarjetas de Trello: ficha de Diezd10 y tarjeta de app para turistas en el tablero **Proyectos**.
