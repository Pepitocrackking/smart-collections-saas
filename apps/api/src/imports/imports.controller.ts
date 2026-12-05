import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { IMPORT_LIMITS, type ImportPreviewResponse } from "@smart-collections/shared";
import { AuthGuard, type AuthedRequest } from "../auth/auth.guard";
import { parseTabularFile } from "./file-parser";

/** Subconjunto de lo que multer entrega (memoryStorage). */
interface UploadedFileData {
  originalname: string;
  buffer: Buffer;
}

@Controller("imports")
@UseGuards(AuthGuard)
export class ImportsController {
  /** Lee el archivo y devuelve cabeceras + primeras filas para que la UI arme el mapeo de columnas. */
  @Post("preview")
  @UseInterceptors(
    FileInterceptor("file", { limits: { fileSize: IMPORT_LIMITS.maxFileBytes, files: 1 } }),
  )
  async preview(
    @Req() req: AuthedRequest,
    @UploadedFile() file: UploadedFileData | undefined,
  ): Promise<ImportPreviewResponse> {
    if (req.auth.role === "viewer")
      throw new ForbiddenException("Tu rol no permite importar datos.");
    if (!file) throw new BadRequestException("Adjunta un archivo en el campo `file`.");

    const fileName = Buffer.from(file.originalname, "latin1").toString("utf8");
    const table = await parseTabularFile(fileName, file.buffer);
    return {
      fileName,
      format: table.format,
      headers: table.headers,
      totalRows: table.rows.length,
      sampleRows: table.rows.slice(0, IMPORT_LIMITS.previewRows),
    };
  }
}
