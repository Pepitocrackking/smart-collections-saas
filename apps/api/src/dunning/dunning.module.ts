import { Module } from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard";
import { ExchangeRatesModule } from "../exchange-rates/exchange-rates.module";
import { MessagingModule } from "../messaging/messaging.module";
import { DunningController } from "./dunning.controller";
import { DunningScheduler } from "./dunning.scheduler";
import { DunningService } from "./dunning.service";

@Module({
  imports: [ExchangeRatesModule, MessagingModule],
  controllers: [DunningController],
  providers: [AuthGuard, DunningService, DunningScheduler],
  exports: [DunningService],
})
export class DunningModule {}
