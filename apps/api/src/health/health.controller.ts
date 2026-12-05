import { Controller, Get } from "@nestjs/common";
import type { HealthResponse } from "@smart-collections/shared";

@Controller("health")
export class HealthController {
  @Get()
  check(): HealthResponse {
    return { status: "ok", service: "smart-collections-api", time: new Date().toISOString() };
  }
}
