import { Module } from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard";
import { ImportsController } from "./imports.controller";
import { ImportsService } from "./imports.service";

@Module({ controllers: [ImportsController], providers: [AuthGuard, ImportsService] })
export class ImportsModule {}
