import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { LoggerModule } from "nestjs-pino";

import { AppController } from "./app.controller";
import { createPinoLoggerOptions } from "./common/logging/pino-instance";
import { appConfig } from "./config/app.config";
import { validateEnvironment } from "./config/environment.validation";
import { loggingConfig } from "./config/logging.config";
import { redisConfig } from "./config/redis.config";
import { HealthModule } from "./health/health.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { PrismaModule } from "./prisma/prisma.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, loggingConfig, redisConfig],
      validate: validateEnvironment,
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connection: {
          host: configService.getOrThrow<string>("redis.host"),
          port: configService.getOrThrow<number>("redis.port"),
        },
        prefix: configService.getOrThrow<string>("redis.bullmqPrefix"),
      }),
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) =>
        createPinoLoggerOptions({
          level: configService.getOrThrow<string>("logging.level"),
          isProduction: configService.getOrThrow<boolean>(
            "logging.isProduction",
          ),
          isTest: configService.getOrThrow<boolean>("logging.isTest"),
        }),
    }),
    PrismaModule,
    HealthModule,
    NotificationsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
