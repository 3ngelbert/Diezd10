# Diezd10 — Despliegue de la rama candidata de integración

El pipeline experimental de AI Studio se conserva para revisión, pero sus rutas de procesamiento están deshabilitadas en esta rama. No aplicar `supabase_pending/10_video_pipeline_rpc.sql`.

## Orden de despliegue privado

1. Revisar el commit candidato y ejecutar `npm ci`, `npm run lint`, `npm run build` y las pruebas locales.
2. Usar `Dockerfile.integration` para el Gateway y el Worker privados, conforme al contrato de la rama de integración B1–B4. Mantener todos los interruptores de preview apagados al desplegar.
3. Configurar las credenciales exclusivamente en las variables privadas de los servicios correspondientes, nunca en el repositorio ni en variables VITE_.
4. Ejecutar `node --import tsx ops/integration/check-readiness.ts` en cada servicio y verificar los permisos mínimos.
5. Ejecutar las pruebas integrales agrupadas con el espacio personal de pruebas autorizado y con control de cuotas y almacenamiento. Verificar que el flujo de autenticación vigente no sufra cambios.
6. Promover a producción únicamente después de superar las pruebas críticas.

El Gateway experimental y sus rutas no se habilitarán hasta integrar la cola, las reservas y la persistencia de borradores privados existentes. No se deben activar publicaciones, envíos de mensajes o cobros en producción como parte de las pruebas.
