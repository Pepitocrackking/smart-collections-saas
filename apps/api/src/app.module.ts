import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ScheduleModule } from "@nestjs/schedule";
import { AuthModule } from "./auth/auth.module";
import { DbModule } from "./db/db.module";
import { DunningModule } from "./dunning/dunning.module";
import { ExchangeRatesModule } from "./exchange-rates/exchange-rates.module";
import { HealthController } from "./health/health.controller";
import { ImportsModule } from "./imports/imports.module";
import { PortalModule } from "./portal/portal.module";
import { StorageModule } from "./storage/storage.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    DbModule,
    AuthModule,
    StorageModule,
    ImportsModule,
    ExchangeRatesModule,
    PortalModule,
    DunningModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
