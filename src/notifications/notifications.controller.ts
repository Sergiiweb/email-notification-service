import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
} from "@nestjs/common";
import {
  ApiAcceptedResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import type { Response } from "express";

import { CreateNotificationDto } from "./dto/create-notification.dto";
import { EnqueueNotificationResponseDto } from "./dto/enqueue-notification-response.dto";
import { ListNotificationsQueryDto } from "./dto/list-notifications-query.dto";
import { NotificationResponseDto } from "./dto/notification-response.dto";
import { PaginatedNotificationsResponseDto } from "./dto/paginated-notifications-response.dto";
import { RecoverStaleProcessingDto } from "./dto/recover-stale-processing.dto";
import { RecoverStaleProcessingResponseDto } from "./dto/recover-stale-processing-response.dto";
import { NotificationsService } from "./notifications.service";
import { NotificationQueueService } from "./queue/notification-queue.service";

@ApiTags("notifications")
@Controller("notifications")
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly notificationQueueService: NotificationQueueService,
  ) {}

  @Get()
  @ApiOperation({ summary: "List notifications with pagination" })
  @ApiOkResponse({ type: PaginatedNotificationsResponseDto })
  findMany(
    @Query() query: ListNotificationsQueryDto,
  ): Promise<PaginatedNotificationsResponseDto> {
    return this.notificationsService.findMany(query);
  }

  @Post()
  @ApiOperation({ summary: "Create a scheduled notification" })
  @ApiHeader({ name: "Idempotency-Key", required: true })
  @ApiCreatedResponse({ type: NotificationResponseDto })
  @ApiOkResponse({
    type: NotificationResponseDto,
    description:
      "Existing notification returned for an idempotent replay with the same payload.",
  })
  @ApiConflictResponse({
    description: "The same idempotency key was used with a different payload.",
  })
  async create(
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body() dto: CreateNotificationDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<NotificationResponseDto> {
    const result = await this.notificationsService.create(dto, idempotencyKey);

    response.status(result.created ? HttpStatus.CREATED : HttpStatus.OK);

    return result.notification;
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a notification by ID" })
  @ApiOkResponse({ type: NotificationResponseDto })
  @ApiNotFoundResponse({ description: "Notification was not found." })
  findOne(@Param("id") id: string): Promise<NotificationResponseDto> {
    return this.notificationsService.findOne(id);
  }

  @Post(":id/cancel")
  @HttpCode(200)
  @ApiOperation({ summary: "Cancel a pending or failed notification" })
  @ApiOkResponse({ type: NotificationResponseDto })
  @ApiConflictResponse({
    description: "Processing or sent notification cannot be cancelled.",
  })
  @ApiNotFoundResponse({ description: "Notification was not found." })
  cancel(@Param("id") id: string): Promise<NotificationResponseDto> {
    return this.notificationsService.cancel(id);
  }

  @Post(":id/process")
  @HttpCode(200)
  @ApiOperation({ summary: "Process a due pending or failed notification" })
  @ApiOkResponse({ type: NotificationResponseDto })
  @ApiConflictResponse({
    description:
      "Notification is not processable, is scheduled for the future, is already processing, or reached max attempts.",
  })
  @ApiNotFoundResponse({ description: "Notification was not found." })
  process(@Param("id") id: string): Promise<NotificationResponseDto> {
    return this.notificationsService.process(id);
  }

  @Post(":id/enqueue")
  @HttpCode(202)
  @ApiOperation({ summary: "Enqueue a notification processing job" })
  @ApiAcceptedResponse({ type: EnqueueNotificationResponseDto })
  @ApiConflictResponse({
    description:
      "Notification is not processable, is scheduled for the future, or reached max attempts.",
  })
  @ApiNotFoundResponse({ description: "Notification was not found." })
  async enqueue(
    @Param("id") id: string,
  ): Promise<EnqueueNotificationResponseDto> {
    await this.notificationsService.assertCanBeQueuedForProcessing(id);
    return this.notificationQueueService.enqueueProcessing(id);
  }

  @Post("recover-stale-processing")
  @HttpCode(200)
  @ApiOperation({ summary: "Recover stale processing notifications" })
  @ApiOkResponse({ type: RecoverStaleProcessingResponseDto })
  recoverStaleProcessing(
    @Body() dto: RecoverStaleProcessingDto,
  ): Promise<RecoverStaleProcessingResponseDto> {
    return this.notificationsService.recoverStaleProcessing(dto);
  }
}
