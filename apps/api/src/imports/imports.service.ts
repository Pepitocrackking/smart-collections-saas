import { Injectable, InternalServerErrorException } from "@nestjs/common";
import type {
  ColumnMapping,
  ImportRunResponse,
  ImportValidationResponse,
} from "@smart-collections/shared";
import { and, eq, inArray, invoices, sql } from "@smart-collections/db";
import { DbService } from "../db/db.service";
import { validateTable, type ValidationOutcome } from "./import-validation";
import type { ParsedTable } from "./file-parser";

const LOOKUP_CHUNK = 200;

@Injectable()
export class ImportsService {
  constructor(private readonly dbs: DbService) {}

  /** Nº de factura que ya existen en la organización (la org siempre sale del guard, no del cliente). */
  private async existingInvoiceNumbers(orgId: string, numbers: string[]): Promise<Set<string>> {
    const found = new Set<string>();
    for (let i = 0; i < numbers.length; i += LOOKUP_CHUNK) {
      let data: { invoice_number: string }[];
      try {
        data = await this.dbs.db.admin
          .select({ invoice_number: invoices.invoice_number })
          .from(invoices)
          .where(
            and(
              eq(invoices.org_id, orgId),
              inArray(invoices.invoice_number, numbers.slice(i, i + LOOKUP_CHUNK)),
            ),
          );
      } catch {
        throw new InternalServerErrorException("No se pudo comprobar las facturas existentes.");
      }
      for (const r of data) found.add(r.invoice_number);
    }
    return found;
  }

  validate(orgId: string, table: ParsedTable, mapping: ColumnMapping): Promise<ValidationOutcome> {
    return validateTable(table.rows, mapping, (numbers) =>
      this.existingInvoiceNumbers(orgId, numbers),
    );
  }

  async validateForResponse(
    orgId: string,
    table: ParsedTable,
    mapping: ColumnMapping,
  ): Promise<ImportValidationResponse> {
    return (await this.validate(orgId, table, mapping)).response;
  }

  /**
   * Re-valida en el servidor (no se confía en la validación previa del cliente) e importa en una
   * sola transacción SQL las filas válidas. Si el lote falla, no entra nada.
   */
  async run(orgId: string, table: ParsedTable, mapping: ColumnMapping): Promise<ImportRunResponse> {
    const { valid, response } = await this.validate(orgId, table, mapping);
    const { summary } = response;

    let invoices = 0;
    let debtorsCreated = 0;
    let debtorsReused = 0;
    let raceSkipped = 0;
    if (valid.length > 0) {
      let result: {
        invoices_created: number;
        invoices_skipped: number;
        debtors_created: number;
        debtors_reused: number;
      };
      try {
        const res = await this.dbs.db.admin.execute(
          sql`select public.import_invoices(${orgId}::uuid, ${JSON.stringify(valid.map((v) => v.data))}::jsonb) as result`,
        );
        result = res.rows[0]?.result as typeof result;
      } catch {
        throw new InternalServerErrorException(
          "No se pudo completar la importación; no se guardó nada.",
        );
      }
      invoices = result.invoices_created;
      raceSkipped = result.invoices_skipped; // otra importación creó el mismo nº entre medio
      debtorsCreated = result.debtors_created;
      debtorsReused = result.debtors_reused;
    }

    return {
      created: { invoices, debtorsCreated, debtorsReused },
      skipped: {
        errors: summary.errors,
        duplicatesInFile: summary.duplicatesInFile,
        alreadyExist: summary.alreadyExist + raceSkipped,
      },
      issues: response.issues,
    };
  }
}
