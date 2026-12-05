import { Injectable, InternalServerErrorException } from "@nestjs/common";
import type { ColumnMapping, ImportValidationResponse } from "@smart-collections/shared";
import { SupabaseService } from "../supabase/supabase.service";
import { validateTable, type ValidationOutcome } from "./import-validation";
import type { ParsedTable } from "./file-parser";

const LOOKUP_CHUNK = 200;

@Injectable()
export class ImportsService {
  constructor(private readonly supabase: SupabaseService) {}

  /** Nº de factura que ya existen en la organización (la org siempre sale del guard, no del cliente). */
  private async existingInvoiceNumbers(orgId: string, numbers: string[]): Promise<Set<string>> {
    const found = new Set<string>();
    for (let i = 0; i < numbers.length; i += LOOKUP_CHUNK) {
      const { data, error } = await this.supabase.admin
        .from("invoices")
        .select("invoice_number")
        .eq("org_id", orgId)
        .in("invoice_number", numbers.slice(i, i + LOOKUP_CHUNK));
      if (error)
        throw new InternalServerErrorException("No se pudo comprobar las facturas existentes.");
      for (const r of data ?? []) found.add(r.invoice_number as string);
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
}
