// Genera examples/facturas-excel.xlsx (ejemplo de un Excel "hecho a mano").
// Uso: pnpm --filter @smart-collections/api examples:xlsx
import ExcelJS from "exceljs";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../../../examples/facturas-excel.xlsx", import.meta.url));
const d = (iso) => new Date(`${iso}T00:00:00Z`);

const wb = new ExcelJS.Workbook();
const ws = wb.addWorksheet("Cuentas por cobrar");
ws.addRow([
  "Cliente",
  "RIF / Cédula",
  "WhatsApp",
  "Correo",
  "Factura",
  "Saldo USD",
  "Vencimiento",
  "Observaciones",
]);
const rows = [
  [
    "Importadora Sol y Mar",
    "J-30111222-3",
    "0412-5550301",
    "contacto@solymar.example",
    "A-2001",
    1850,
    d("2027-01-10"),
    "Pago a 30 días",
  ],
  [
    "Importadora Sol y Mar",
    "J-30111222-3",
    "0412-5550301",
    "contacto@solymar.example",
    "A-2002",
    640.25,
    d("2027-02-10"),
    "",
  ],
  [
    "Lácteos El Valle",
    "J-29333444-5",
    "0414-5550302",
    "",
    "A-2003",
    975,
    d("2026-12-20"),
    "Cliente frecuente",
  ],
  [
    "Constructora Horizonte",
    "J-31444555-6",
    "0416-5550303",
    "obras@horizonte.example",
    "A-2004",
    7200,
    d("2027-03-01"),
    "",
  ],
  [
    "Farmacia Salud Total",
    "J-30666777-8",
    "0424-5550304",
    "",
    "A-2005",
    133.4,
    d("2027-01-25"),
    "",
  ],
  [
    "Farmacia Salud Total",
    "J-30666777-8",
    "0424-5550304",
    "",
    "A-2005",
    133.4,
    d("2027-01-25"),
    "Fila repetida a propósito",
  ],
  [
    "Papelería Universal",
    "J-30888999-0",
    "sin teléfono",
    "",
    "A-2006",
    58,
    d("2027-01-30"),
    "Teléfono inválido a propósito",
  ],
  [
    "Gráficas Express",
    "J-31000222-1",
    "0412-5550307",
    "",
    "A-2007",
    0,
    d("2027-02-15"),
    "Monto 0 inválido a propósito",
  ],
];
rows.forEach((r) => ws.addRow(r));
ws.getColumn(6).numFmt = "#,##0.00";
ws.getColumn(7).numFmt = "dd/mm/yyyy";
ws.columns.forEach((c) => (c.width = 22));
await wb.xlsx.writeFile(out);
console.log(`Generado ${out}`);
