import { Module } from "@nestjs/common";
import { ThrottlerModule } from "@nestjs/throttler";
import { ExchangeRatesModule } from "../exchange-rates/exchange-rates.module";
import { PortalController } from "./portal.controller";
import { PortalService } from "./portal.service";
import { PORTAL_THROTTLING } from "./throttling";

@Module({
  imports: [ExchangeRatesModule, ThrottlerModule.forRoot(PORTAL_THROTTLING)],
  controllers: [PortalController],
  providers: [PortalService],
  exports: [PortalService],
})
export class PortalModule {}
