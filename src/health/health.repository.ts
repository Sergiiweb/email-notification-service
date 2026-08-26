import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";

import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class HealthRepository implements OnModuleDestroy {
  private readonly redis: Redis;

  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    this.redis = new Redis({
      host: configService.getOrThrow<string>("redis.host"),
      port: configService.getOrThrow<number>("redis.port"),
      lazyConnect: true,
    });
  }

  async checkPostgresConnection(): Promise<void> {
    await this.prisma.$queryRaw`SELECT 1`;
  }

  async checkRedisConnection(): Promise<void> {
    await this.redis.ping();
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}
