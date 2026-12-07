import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import helmet from "helmet";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableShutdownHooks(); // cierra el pool de Postgres al terminar
  // La IP real del cliente llega en X-Forwarded-For desde el servidor web (red privada). Solo se
  // confía en ese encabezado si quien conecta es un proxy local/privado: así un atacante que llame
  // al API directamente desde Internet no puede falsear su IP para saltarse el rate limiting.
  // Cabeceras de seguridad estándar (nosniff, HSTS, sin X-Powered-By…). Es una API JSON: no sirve HTML.
  app.use(helmet());
  app.set("trust proxy", process.env.TRUST_PROXY ?? "loopback, linklocal, uniquelocal");
  app.enableCors({ origin: process.env.WEB_ORIGIN ?? "http://localhost:3000" });
  const port = Number(process.env.API_PORT ?? process.env.PORT ?? 4000);
  await app.listen(port);
  console.log(`API escuchando en http://localhost:${port}`);
}

void bootstrap();
