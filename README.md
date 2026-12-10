# Hendrix POS

Aplicación web para administrar las ventas, el inventario, la caja y los resultados de un negocio de chocolates. Esta fase entrega el frontend completo en modo demostración: los datos viven en el navegador y todavía no hay conexión con Supabase.

## Tecnologías

- Angular 22 y TypeScript, con componentes standalone y signals.
- Angular Router, formularios reactivos y RxJS.
- Tailwind CSS 4 y SCSS para los design tokens.
- Chart.js para gráficos.
- Lucide para iconos.
- `read-excel-file` y `write-excel-file` para Excel.
- Vitest para pruebas unitarias y Playwright para el flujo de acceso.
- Región: Ecuador, USD, zona `America/Guayaquil`, fechas `DD/MM/YYYY`.

## Requisitos

- Node.js compatible con Angular 22.
- npm 11.

## Ejecución

```bash
npm install
npm start
```

La aplicación queda en `http://localhost:4200/`.

## Arquitectura

```text
src/app/
  core/        modelos, reglas de negocio, guards, repositorio y servicios
  layouts/     shell de administrador y vendedor
  shared/      iconos, gráficos, modales, tablas y utilidades visuales
  features/    login y los ocho módulos, más el perfil
  data/mocks/  semilla coherente de demostración
```

Los componentes hablan con `PosRepository`. Las reglas viven en funciones puras dentro de `core/domain`. El estado se guarda en `localStorage` y se comparte entre pestañas del mismo navegador. Esa sincronización no es tiempo real entre dispositivos.

## Módulos

1. Dashboard
2. Productos
3. Inventario
4. Ventas
5. Caja
6. Gastos
7. Resultados del negocio
8. Usuarios

El perfil está en el menú de usuario y no cuenta como noveno módulo.

## Roles

El administrador ve los ocho módulos. El vendedor solo registra ventas, consulta las suyas y su perfil. La interfaz del vendedor no muestra costos, ganancias, gastos, caja ni resultados. Estas restricciones son de demostración: un usuario que inspeccione el navegador puede ver el estado local. En Supabase deberán aplicarse políticas RLS.

## Cuentas de demostración

Estas claves no son credenciales reales y no deben usarse en producción.

| Persona | Correo | Contraseña | Rol |
| --- | --- | --- | --- |
| Andrés Hendrix | `admin@hendrix.demo` | `AdminDemo123!` | Administrador |
| María Hendrix | `maria@hendrix.demo` | `MariaDemo123!` | Administrador |
| Carlos Mendoza | `vendedor@hendrix.demo` | `VendedorDemo123!` | Vendedor |
| Ana Salazar | `ana@hendrix.demo` | `AnaDemo123!` | Vendedor |

Para volver al conjunto inicial, el administrador usa **Restablecer demostración** en el menú de usuario o en el perfil. La acción pide confirmación y solo afecta este navegador.

## Pruebas

```bash
npm run test:ci
npm run e2e
```

`e2e` instala el servidor en `http://localhost:4300` y necesita Chromium de Playwright (`npx playwright install chromium` la primera vez).

## Compilación

```bash
npm run build
```

La salida de publicación es `dist/hendrix-pos/browser`. La compilación de producción mantiene `demoMode: true`.

## Netlify

`netlify.toml` publica `dist/hendrix-pos/browser` y redirige las rutas de la SPA a `index.html`. No se ha desplegado.

## Supabase

Los contratos y el repositorio están preparados para sustituir la implementación local. `environment.ts` reserva `supabaseUrl` y `supabaseAnonKey`, ambos vacíos. No hay clave `service_role` en el repositorio.

La documentación de modelos, fórmulas y la estrategia de integración está en `docs/TECNICA.md`. El seguimiento de esta fase está en `IMPLEMENTATION_STATUS.md`.

## Limitaciones del modo demostración

- La autenticación, los permisos y la persistencia no son seguridad real.
- No hay facturación electrónica, tickets, clientes, proveedores ni contabilidad formal.
- Los resultados son estimados.
- No hay sincronización entre dispositivos ni respaldos reales.
- El monitor de almacenamiento compara el JSON local con una capacidad de referencia de 500 MB.
