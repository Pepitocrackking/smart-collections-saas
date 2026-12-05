import { Module } from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard";
import { ExchangeRatesController } from "./exchange-rates.controller";
import { ExchangeRatesService } from "./exchange-rates.service";

@Module({
  controllers: [ExchangeRatesController],
  providers: [AuthGuard, ExchangeRatesService],
  exports: [ExchangeRatesService],
})
export class ExchangeRatesModule {}
