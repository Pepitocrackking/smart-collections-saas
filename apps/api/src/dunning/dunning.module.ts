import { Module } from "@nestjs/common";
import { ThrottlerModule } from "@nestjs/throttler";
import { AuthGuard } from "../auth/auth.guard";
import { ExchangeRatesModule } from "../exchange-rates/exchange-rates.module";
import { MessagingModule } from "../messaging/messaging.module";
import { getThrottlerStorage } from "../portal/redis-throttler-storage";
import { DUNNING_THROTTLING } from "../portal/throttling";
import { DunningController } from "./dunning.controller";
import { DunningScheduler } from "./dunning.scheduler";
import { DunningService } from "./dunning.service";

@Module({
  imports: [
    ExchangeRatesModule,
    MessagingModule,
    ThrottlerModule.forRootAsync({
      useFactory: () => ({ ...DUNNING_THROTTLING, storage: getThrottlerStorage() }),
    }),
  ],
  controllers: [DunningController],
  providers: [AuthGuard, DunningService, DunningScheduler],
  exports: [DunningService],
})
export class DunningModule {}
