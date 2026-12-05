# Archivos de ejemplo para la importación masiva

Sirven para probar `/dashboard/importar` (y se usan en los tests de `apps/api` y en el e2e de la web).
Todos traen **filas inválidas o duplicadas a propósito** para ver el reporte de errores por fila.

| Archivo                        | Estilo                                                                | Filas | Válidas | Con error | Duplicadas |
| ------------------------------ | --------------------------------------------------------------------- | ----- | ------- | --------- | ---------- |
| `saint-cuentas-por-cobrar.csv` | Saint: separador `;`, BOM, fechas `DD/MM/AAAA`, montos `1.250,00`     | 11    | 7       | 3         | 1          |
| `odoo-invoices.csv`            | Odoo: cabeceras en inglés, fechas ISO, montos `"1,250.00"`            | 8     | 5       | 2         | 1          |
| `facturas-excel.xlsx`          | Excel hecho a mano: fechas y números reales, columna de observaciones | 8     | 5       | 2         | 1          |

## Cómo usarlos

1. Inicia sesión con el usuario demo (`demo@smartcollections.test` / `Demo1234!`) o con tu propia organización.
2. Ve a **Importar**, sube un archivo y revisa que el mapeo de columnas se autodetecte.
3. Pulsa **Validar datos** para ver errores, duplicados y facturas que ya existen.
4. Pulsa **Importar N facturas**: se crean deudores y facturas en una sola transacción.

> Si importas dos veces el mismo archivo, la segunda vez todas las filas aparecen como "Ya existe (se omite)".

## Regenerar el Excel

```
pnpm --filter @smart-collections/api examples:xlsx
```
