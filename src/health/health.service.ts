import { Injectable } from "@nestjs/common";

import { HealthRepository } from "./health.repository";

export type LivenessResponse = {
  status: "ok";
};

export type ReadinessResponse = {
  status: "ok";
  postgres: {
    status: "up";
  };
  redis: {
    status: "up";
  };
};

@Injectable()
export class HealthService {
  constructor(private readonly healthRepository: HealthRepository) {}

  checkLiveness(): LivenessResponse {
    return {
      status: "ok",
    };
  }

  async checkReadiness(): Promise<ReadinessResponse> {
    await Promise.all([
      this.healthRepository.checkPostgresConnection(),
      this.healthRepository.checkRedisConnection(),
    ]);

    return {
      status: "ok",
      postgres: {
        status: "up",
      },
      redis: {
        status: "up",
      },
    };
  }
}
