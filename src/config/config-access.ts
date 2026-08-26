import type { ConfigService } from "@nestjs/config";

import { APP_CONFIG_NAMESPACE } from "./app.config";
import type { AppConfig } from "./app.config";

export function getAppConfig(configService: ConfigService): AppConfig {
  return configService.getOrThrow<AppConfig>(APP_CONFIG_NAMESPACE);
}
