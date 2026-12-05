import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  IMPORT_LIMITS,
  columnMappingSchema,
  type ColumnMapping,
  type ImportPreviewResponse,
  type ImportRunResponse,
  type ImportValidationResponse,
} from "@smart-collections/shared";
import { AuthGuard, type AuthedRequest } from "../auth/auth.guard";
import { parseTabularFile, type ParsedTable } from "./file-parser";
import { ImportsService } from "./imports.service";

/** Subconjunto de lo que multer entrega (memoryStorage). */
interface UploadedFileData {
  originalname: string;
  buffer: Buffer;
}

const upload = () =>
  FileInterceptor("file", { limits: { fileSize: IMPORT_LIMITS.maxFileBytes, files: 1 } });

function assertCanImport(req: AuthedRequest) {
  if (req.auth.role === "viewer") throw new ForbiddenException("Tu rol no permite importar datos.");
}

async function readUpload(file: UploadedFileData | undefined) {
  if (!file) throw new BadRequestException("Adjunta un archivo en el campo `file`.");
  // multer entrega el nombre como latin1; lo pasamos a UTF-8 para tildes y ñ
  const fileName = Buffer.from(file.originalname, "latin1").toString("utf8");
  return { fileName, table: await parseTabularFile(fileName, file.buffer) };
}

function parseMapping(raw: string | undefined, table: ParsedTable): ColumnMapping {
  let json: unknown;
  try {
    json = JSON.parse(raw ?? "");
  } catch {
    throw new BadRequestException("El campo `mapping` debe ser un JSON con el mapeo de columnas.");
  }
  const parsed = columnMappingSchema(table.headers.length).safeParse(json);
  if (!parsed.success) {
    throw new BadRequestException(parsed.error.issues.map((i) => i.message).join(". "));
  }
  return parsed.data;
}

@Controller("imports")
@UseGuards(AuthGuard)
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  /** Lee el archivo y devuelve cabeceras + primeras filas para que la UI arme el mapeo de columnas. */
  @Post("preview")
  @UseInterceptors(upload())
  async preview(
    @Req() req: AuthedRequest,
    @UploadedFile() file: UploadedFileData | undefined,
  ): Promise<ImportPreviewResponse> {
    assertCanImport(req);
    const { fileName, table } = await readUpload(file);
    return {
      fileName,
      format: table.format,
      headers: table.headers,
      totalRows: table.rows.length,
      sampleRows: table.rows.slice(0, IMPORT_LIMITS.previewRows),
    };
  }

  /** Valida cada fila con el mapeo dado (sin escribir nada): errores, duplicados y ya existentes. */
  @Post("validate")
  @UseInterceptors(upload())
  async validate(
    @Req() req: AuthedRequest,
    @UploadedFile() file: UploadedFileData | undefined,
    @Body("mapping") mappingRaw: string | undefined,
  ): Promise<ImportValidationResponse> {
    assertCanImport(req);
    const { table } = await readUpload(file);
    const mapping = parseMapping(mappingRaw, table);
    return this.imports.validateForResponse(req.auth.orgId, table, mapping);
  }

  /** Importa las filas válidas (deudores + facturas) en una transacción. Re-valida en el servidor. */
  @Post("run")
  @UseInterceptors(upload())
  async run(
    @Req() req: AuthedRequest,
    @UploadedFile() file: UploadedFileData | undefined,
    @Body("mapping") mappingRaw: string | undefined,
  ): Promise<ImportRunResponse> {
    assertCanImport(req);
    const { table } = await readUpload(file);
    const mapping = parseMapping(mappingRaw, table);
    return this.imports.run(req.auth.orgId, table, mapping);
  }
}
