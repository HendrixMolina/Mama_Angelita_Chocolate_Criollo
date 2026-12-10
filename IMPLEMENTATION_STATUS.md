# Seguimiento de implementación

## Completado

- Identidad visual provisional, tokens y layout responsive para administrador y vendedor.
- Login, recuperación simulada, sesión de demostración, guards y páginas 403 y 404.
- Ocho módulos funcionales con datos relacionados, más el perfil.
- Ventas, inventario, caja, gastos y resultados actualizados desde el mismo estado.
- Importación y exportación Excel.
- Gráficos, filtros, modales, toasts y confirmaciones propias.
- Semilla de 15 productos, 4 usuarios, ventas de 90 días, caja abierta, faltantes, sobrantes, stock bajo, agotados y anulaciones.
- Preparación de Netlify y variables vacías para Supabase.
- Pruebas unitarias de las fórmulas y reglas, y pruebas Playwright del acceso.

## Pendiente para una fase posterior

- Conectar Supabase Auth, Postgres, RLS y Realtime.
- Reemplazar `PosRepository` sin cambiar las pantallas.
- Confirmar la política de ventas sin caja y la cantidad de locales.
- Desplegar en Netlify cuando se autorice.

## Decisiones

Quedaron registradas en `docs/TECNICA.md`. La compilación de producción sigue en modo demostración.

## Pruebas

Última ejecución local, 10 de diciembre de 2026:

- `npx ng test --watch=false`: 2 archivos, 15 pruebas, todas correctas.
- `npx ng build`: compilación de producción correcta. El paquete inicial quedó cerca de 400 kB.
- `playwright test`: 4 pruebas de acceso, todas correctas.

## Problemas conocidos

- `npm audit` puede reportar avisos moderados transitivos de `write-excel-file` a través de `minimatch`. La exportación usa la API de navegador. No se usa el paquete `xlsx`.
- La sesión y las contraseñas de demostración están en el almacenamiento local. No son un control de seguridad.
