import { Controller, Get } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";

import {
  HealthService,
  LivenessResponse,
  ReadinessResponse,
} from "./health.service";

@ApiTags("health")
@Controller()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get("health")
  @ApiOperation({ summary: "Liveness check" })
  @ApiOkResponse({
    description: "Application process is alive.",
    schema: {
      example: {
        status: "ok",
      },
    },
  })
  checkLiveness(): LivenessResponse {
    return this.healthService.checkLiveness();
  }

  @Get("ready")
  @ApiOperation({ summary: "Readiness check" })
  @ApiOkResponse({
    description: "Application, PostgreSQL, and Redis are ready.",
    schema: {
      example: {
        status: "ok",
        postgres: {
          status: "up",
        },
        redis: {
          status: "up",
        },
      },
    },
  })
  async checkReadiness(): Promise<ReadinessResponse> {
    return this.healthService.checkReadiness();
  }
}
