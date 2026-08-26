import { registerAs } from "@nestjs/config";
import type { ConfigType } from "@nestjs/config";

export const APP_CONFIG_NAMESPACE = "app";

export const appConfig = registerAs(APP_CONFIG_NAMESPACE, () => ({
  port: Number(process.env.PORT ?? 3000),
  nodeEnv: process.env.NODE_ENV ?? "development",
}));

export type AppConfig = ConfigType<typeof appConfig>;
