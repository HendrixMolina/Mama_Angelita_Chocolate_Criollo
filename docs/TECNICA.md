# Documentación técnica — Hendrix POS

Esta fase implementa el frontend. La autenticación y los datos son de demostración.

## Modelos

Los importes se guardan en centavos enteros. Las fechas de negocio usan el día civil de `America/Guayaquil` (`YYYY-MM-DD`). Los instantes se guardan en ISO y quedan listos para persistirse en UTC.

| Entidad | Relación |
| --- | --- |
| Usuario | Tiene un rol (`admin` o `seller`), un estado y preferencias. No se elimina si tiene historia. |
| Secreto de demostración | Contraseña local asociada al usuario. No es un hash y no debe llegar a producción. |
| Categoría de producto | Agrupa productos. |
| Producto | Precio y costo vigentes. No guarda stock. |
| Existencia | Cantidad actual por producto, en un inventario general. |
| Movimiento de inventario | Entrada por reposición, salida por venta, entrada por anulación, ajuste positivo o negativo. Conserva stock anterior y posterior. |
| Venta | Vendedor, método de pago, estado e identificador de solicitud para evitar duplicados. |
| Línea de venta | Precio y costo históricos. No cambian si luego se edita el producto. |
| Caja | Una caja general. Guarda el efectivo esperado, contado y la diferencia originales al cerrar. |
| Ajuste de caja | Corre sobre la caja abierta o queda como ajuste histórico si la caja ya cerró. |
| Gasto | Fecha real del gasto, distinta de la fecha de registro. Categoría, método y origen del dinero. |
| Auditoría | Eventos locales de dominio, con un tope en memoria. |

## Reglas de negocio

- No se vende un producto inactivo, un carrito vacío o más unidades que el stock.
- No hay inventario negativo.
- El stock no se edita desde el formulario de producto. Se mueve desde inventario, ventas o anulaciones.
- Una venta en efectivo exige una caja abierta. Una transferencia puede registrarse sin caja y no aumenta el efectivo físico.
- No pueden existir dos cajas abiertas.
- Efectivo esperado = saldo inicial + ventas válidas en efectivo − gastos pagados desde la caja ± ajustes de la caja abierta.
- Los gastos desde cuenta bancaria o dinero personal no reducen la caja.
- Efectivo y cuenta bancaria no se combinan. Transferencia y caja física tampoco.
- Anular una venta conserva el registro, repone el stock y exige un motivo. Si la venta en efectivo pertenece a una caja cerrada, se crea un ajuste histórico y el cierre original no se reescribe.
- Un gasto sobre una caja cerrada exige autorización y también queda como ajuste histórico.
- El último administrador activo no se desactiva ni se convierte en vendedor.
- La importación de Excel no sobrescribe productos existentes, salvo que el administrador lo confirme. Nunca cambia el stock.
- Las reposiciones no son gastos operativos. El saldo inicial de caja no es un ingreso.
- Las ventas anuladas no entran en los resultados.

## Flujos

### Venta

1. Se crea la venta con precios y costos históricos.
2. Se descuenta el inventario y se registra la salida.
3. El historial, el dashboard, las alertas y los resultados se recalculan desde el mismo estado.
4. Si el pago es efectivo, la caja abierta lo incluye en el efectivo esperado. La transferencia se muestra aparte.

### Inventario

La reposición suma unidades y deja un movimiento de entrada. El ajuste exige justificación. Daño y pérdida solo restan. Cada venta y cada anulación generan su movimiento.

### Gasto

La fecha real determina el período de resultados y la caja afectada. Si el origen no es la caja, el resultado cambia y el efectivo no. Si la caja de esa fecha ya cerró, hace falta autorización y el cierre original se conserva junto al valor ajustado.

### Caja

La apertura guarda fecha, saldo y responsable. El cierre compara el efectivo contado con el esperado y clasifica el resultado como cuadrada, faltante o sobrante. Una diferencia puede marcarse como revisada sin alterar las cifras originales.

## Cálculos

```text
Ingresos = ventas válidas del período
Costo de productos vendidos = cantidad × costo histórico
Ganancia bruta = ingresos − costo
Ganancia neta estimada = ganancia bruta − gastos operativos válidos
Margen bruto = ganancia bruta / ingresos × 100
Margen neto estimado = ganancia neta / ingresos × 100
Ticket promedio = ingresos / número de ventas válidas
```

Si los ingresos son cero, los márgenes y el ticket quedan vacíos. El ejemplo de control es ingresos 250, costo 100, ganancia bruta 150, gastos 20, ganancia neta 130 y margen neto 52%. Está cubierto por la prueba unitaria.

Los resultados se identifican como estimados. No son contabilidad formal.

## Estado y eventos

`PosStore` publica un único estado. `PosRepository` es la fachada que los componentes usan. Las operaciones puras devuelven el estado siguiente y eventos:

`sale.created`, `sale.voided`, `inventory.updated`, `product.updated`, `expense.created`, `expense.updated`, `cash.opened`, `cash.closed`, `user.updated`.

`BroadcastChannel` replica el estado entre pestañas. El receptor reemplaza el estado y no vuelve a aplicar los eventos, para no duplicar movimientos. Más adelante, Supabase Realtime puede publicar estos mismos eventos sin cambiar las pantallas.

## Supabase

Sustituir `PosRepository` por una implementación que use Auth, Postgres y Realtime. Los componentes no leen los mocks.

Operaciones que deben ser transaccionales en PostgreSQL:

- Registrar una venta y descontar inventario.
- Anular una venta y reponer inventario.
- Abrir y cerrar caja.
- Ajustar caja.
- Reponer inventario.

Las políticas RLS y funciones seguras deben repetir los permisos de rol. Las validaciones del navegador no bastan. La creación real de usuarios debe hacerse con un mecanismo administrativo, no con la contraseña temporal de esta demostración.

## Decisiones

- Formularios reactivos, como pidió el alcance, en lugar de Signal Forms.
- Tailwind para la rejilla y SCSS centralizado para los tokens visuales.
- Excel mediante `read-excel-file` y `write-excel-file`. Se descartó el paquete `xlsx` por un aviso alto de prototype pollution.
- Un inventario y una caja generales. No hay bodegas ni locales.
- Los productos nuevos empiezan con stock cero.
- La semana empieza el lunes.

## Pendiente de confirmar con el negocio

- La demostración bloquea las ventas en efectivo si no hay caja abierta y permite las transferencias. Hay que confirmar si esa será la política definitiva.
- Se usa una sola caja y un solo inventario hasta definir si habrá más de un local.
- No hay facturación electrónica ni impresión de tickets en esta fase.
