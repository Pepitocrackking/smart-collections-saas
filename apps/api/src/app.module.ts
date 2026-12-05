import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ScheduleModule } from "@nestjs/schedule";
import { DunningModule } from "./dunning/dunning.module";
import { ExchangeRatesModule } from "./exchange-rates/exchange-rates.module";
import { HealthController } from "./health/health.controller";
import { ImportsModule } from "./imports/imports.module";
import { PortalModule } from "./portal/portal.module";
import { SupabaseModule } from "./supabase/supabase.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    SupabaseModule,
    ImportsModule,
    ExchangeRatesModule,
    PortalModule,
    DunningModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
