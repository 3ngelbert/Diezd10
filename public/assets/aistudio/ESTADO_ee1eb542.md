# Diezd10 — Estado

> Documento de contexto consolidado. Última actualización: 5 dic 2026, 18:00 (America/Mexico_City).

## Estado actual

- **Etapa:** diseño y planeación. Nada construido ni publicado todavía.
- **MVP definido:** «¿Puedo entrar sin escalones?» con arranque tipo Reels, sin directorio ni fichas.
- **Diseño:** tres vistas aprobadas y corregidas (inicio tipo Reels, asistente, perfil/tienda); PNG en el workspace como bocetos demo.
- **Prompt de Stitch:** entregado y listo para pegar.
- **Base de prueba:** esquema + datos + consultas probados localmente en PGlite (`Diezd10-piloto.zip`). Feed sin repetir, perfil/tienda y idempotencia de pago verificados. **No** se probó app móvil, Stripe ni Supabase alojado.
- **Pagos:** solo simulación local; Stripe en modo prueba **pendiente**.
- **n8n:** sin tocar; flujo de subtítulos/replicación **pendiente**.

## Problemas pendientes

1. **Reproductor vs. diseño.** YouTube no permite botones superpuestos como el diseño aprobado. Hay que elegir: (a) YouTube con botones fuera del reproductor, o (b) video original autorizado con reproductor propio y botones encima.
2. **Datos reales faltantes.** No hay video autorizado, ni descripción, ni destino de Maps confirmado para el caso demo. En el mensaje, Momias de Guanajuato traía dos URLs distintas.
3. **Comisiones sin cerrar.** Falta decidir recargo vs. margen, base del descuento de la guía de regreso, impuestos/comisiones y plazos.
4. **Costo cero no garantizado al lanzar.** Vercel Hobby es no comercial; la cuota de IA tiene límites.
5. **Supabase gratuito** puede pausarse tras una semana de inactividad.

## Riesgos abiertos

- La vibración no está garantizada en todos los navegadores.
- La distancia requiere permiso de ubicación; si falla, mostrar «Distancia no disponible».
- No confundir «no listado» en YouTube con contenido privado.

## Siguiente paso

1. **Decidir el reproductor** (YouTube con botones fuera, o video propio con botones encima).
2. **Elegir un video autorizado**, su descripción y su enlace exacto de Maps (y aclarar el enlace de Momias).
3. **Aprobar el plan detallado de AI Studio + SQL de Supabase**; después generar el prompt técnico y el SQL.
4. Probar el caso real de punta a punta en teléfono.

> Regla vigente: **no ejecutar la implementación** hasta aprobar el plan. Estos documentos solo consolidan lo ya decidido.

## Referencias en el workspace

- Plan de pantallas y alojamiento: `tasks/9b55fc55-e0e9-4654-bd0e-5b811d63021f/outputs/diezd10-plan-mvp.md`
- Base de prueba (esquema y datos): `tasks/3135aa9e-1370-45e8-964a-ba7f26d4efc6/outputs/Diezd10-piloto.zip` y su `LEEME.md`
- Bocetos: `tasks/32c0e6ba-09a6-4e9f-b1a7-b3d3e4ea033f/01-diezd10-inicio-reels.png` (+ asistente y perfil)
- Pitch y guion: `pitch-diezd10-guion-entrega.md`
- Trello: ficha de Diezd10 y tarjeta de app para turistas (tablero **Proyectos**).
