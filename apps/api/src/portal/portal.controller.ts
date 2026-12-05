import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ThrottlerGuard } from "@nestjs/throttler";
import {
  RECEIPT_LIMITS,
  type PaymentReportResponse,
  type PublicInvoiceView,
} from "@smart-collections/shared";
import { PortalService } from "./portal.service";

/** Subconjunto de lo que multer entrega (memoryStorage). */
interface UploadedFileData {
  buffer: Buffer;
  size: number;
}

/** Portal público: sin sesión; el token de 64 hex de la factura es la única credencial. */
@Controller("public")
@UseGuards(ThrottlerGuard)
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  @Get("invoices/:token")
  @Header("Cache-Control", "no-store")
  @Header("X-Robots-Tag", "noindex, nofollow")
  invoice(@Param("token") token: string): Promise<PublicInvoiceView> {
    return this.portal.getView(token);
  }

  /** Reporte de pago (multipart: method, referenceNumber, amountReported, currency, file?). */
  @Post("invoices/:token/reports")
  @Header("Cache-Control", "no-store")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: RECEIPT_LIMITS.maxBytes, files: 1, fields: 10 },
    }),
  )
  report(
    @Param("token") token: string,
    @Body() body: Record<string, unknown>,
    @UploadedFile() file: UploadedFileData | undefined,
  ): Promise<PaymentReportResponse> {
    return this.portal.submitReport(token, body ?? {}, file);
  }
}
