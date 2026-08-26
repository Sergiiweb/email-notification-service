import { ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { Logger } from "nestjs-pino";
import "reflect-metadata";

import { AppModule } from "./app.module";
import { getAppConfig } from "./config/config-access";
import { PrismaService } from "./prisma/prisma.service";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    logger: false,
  });
  app.useLogger(app.get(Logger));
  const configService = app.get(ConfigService);
  const prismaService = app.get(PrismaService);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle("Email Notification API")
    .setDescription(
      "API for scheduling, cancelling, and processing email notifications.",
    )
    .setVersion("1.0")
    .addApiKey(
      { type: "apiKey", name: "Idempotency-Key", in: "header" },
      "idempotency-key",
    )
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("docs", app, document);

  const { port } = getAppConfig(configService);
  prismaService.enableShutdownHooks(app);
  await app.listen(port);
}

void bootstrap();
