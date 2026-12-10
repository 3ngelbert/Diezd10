# SQL — orden de ejecución v1.2

**01 ya instalada (79 tablas): no ejecutarla nuevamente.** `Diezd10_01_instalacion.sql` y `Diezd10_02_verificacion.sql` conservados como referencia histórica. 03 anterior de Comunidad no se ejecutó; su código se incorpora dentro de 03+04. No buscar ni ejecutar migración 03 separada.

1. Respaldo y copia de pruebas.
2. Ejecutar **Diezd10_03_04_actualizacion_v1_2.sql** completo sobre 01, como postgres.
3. Ejecutar **Diezd10_03_04_verificacion_v1_2.sql** de solo lectura. Esperado 97 tablas/RLS, 44 vistas, 80 funciones declaradas, 4 planes Business y 2 personales.
4. Si hay ERROR no repetir sin revisar. SQL no probado en motor real, no configura Auth, R2, TTS ni workflows.

03_DICCIONARIO_GENERADO.md y 04_RELACIONES.md describen base 01; conservarlos como referencia y leer 05_DICCIONARIO_MIGRACION_V1_2.md para cambios. Ver manual 05/12/16.
