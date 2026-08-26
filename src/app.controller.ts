import { Controller, Get } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";

@ApiTags("app")
@Controller()
export class AppController {
  @Get()
  @ApiOperation({ summary: "API entrypoint" })
  @ApiOkResponse({ description: "Basic API metadata and useful links." })
  getRoot() {
    return {
      name: "Email Notification Service",
      status: "ok",
      links: {
        health: "/health",
        readiness: "/ready",
        swagger: "/docs",
        notifications: "/notifications",
      },
    };
  }
}
