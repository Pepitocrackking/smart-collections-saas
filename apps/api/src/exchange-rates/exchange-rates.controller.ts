import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import { rateOverrideSchema, type CurrentRate } from "@smart-collections/shared";
import { AuthGuard, type AuthedRequest } from "../auth/auth.guard";
import { ExchangeRatesService } from "./exchange-rates.service";

function assertCanEdit(req: AuthedRequest) {
  if (req.auth.role === "viewer")
    throw new ForbiddenException("Tu rol no permite cambiar la tasa.");
}

@Controller("exchange-rates")
@UseGuards(AuthGuard)
export class ExchangeRatesController {
  constructor(private readonly rates: ExchangeRatesService) {}

  /** Tasa vigente para tu organización (override > BCV de hoy > última conocida). */
  @Get("current")
  current(@Req() req: AuthedRequest): Promise<CurrentRate> {
    return this.rates.getCurrent(req.auth.orgId);
  }

  /** Fija la tasa manual de hoy (owner/admin). */
  @Put("override")
  override(@Req() req: AuthedRequest, @Body() body: unknown): Promise<CurrentRate> {
    assertCanEdit(req);
    const parsed = rateOverrideSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((i) => i.message).join(". "));
    }
    return this.rates.setOverride(req.auth.orgId, parsed.data.rateBs);
  }

  /** Quita la tasa manual de hoy y vuelve a la tasa BCV (owner/admin). */
  @Delete("override")
  clear(@Req() req: AuthedRequest): Promise<CurrentRate> {
    assertCanEdit(req);
    return this.rates.clearOverride(req.auth.orgId);
  }
}
