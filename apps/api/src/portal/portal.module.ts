import { Module } from "@nestjs/common";
import { ThrottlerModule } from "@nestjs/throttler";
import { ExchangeRatesModule } from "../exchange-rates/exchange-rates.module";
import { PortalController } from "./portal.controller";
import { PortalService } from "./portal.service";
import { PORTAL_THROTTLING } from "./throttling";
import { getThrottlerStorage } from "./redis-throttler-storage";

@Module({
  imports: [
    ExchangeRatesModule,
    ThrottlerModule.forRootAsync({
      // Redis (REDIS_URL) comparte el límite entre réplicas; sin él, memoria del proceso
      useFactory: () => ({ ...PORTAL_THROTTLING, storage: getThrottlerStorage() }),
    }),
  ],
  controllers: [PortalController],
  providers: [PortalService],
  exports: [PortalService],
})
export class PortalModule {}
