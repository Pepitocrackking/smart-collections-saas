import { Controller, Get, Header, Param } from "@nestjs/common";
import type { PublicInvoiceView } from "@smart-collections/shared";
import { PortalService } from "./portal.service";

/** Portal público: sin sesión; el token de 64 hex de la factura es la única credencial. */
@Controller("public")
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  @Get("invoices/:token")
  @Header("Cache-Control", "no-store")
  @Header("X-Robots-Tag", "noindex, nofollow")
  invoice(@Param("token") token: string): Promise<PublicInvoiceView> {
    return this.portal.getView(token);
  }
}
