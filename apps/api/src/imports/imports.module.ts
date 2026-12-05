import { Module } from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard";
import { ImportsController } from "./imports.controller";

@Module({ controllers: [ImportsController], providers: [AuthGuard] })
export class ImportsModule {}
