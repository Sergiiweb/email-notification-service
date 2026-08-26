import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { PinoLogger } from "nestjs-pino";

import { logWarn } from "../common/logging/logger-level";
import { toErrorMessage } from "../common/logging/to-log-error";
import {
  DeliveryProvider,
  DELIVERY_PROVIDER,
} from "./delivery/delivery-provider.interface";
import { CreateNotificationDto } from "./dto/create-notification.dto";
import { ListNotificationsQueryDto } from "./dto/list-notifications-query.dto";
import { NotificationResponseDto } from "./dto/notification-response.dto";
import { PaginatedNotificationsResponseDto } from "./dto/paginated-notifications-response.dto";
import { RecoverStaleProcessingDto } from "./dto/recover-stale-processing.dto";
import { RecoverStaleProcessingResponseDto } from "./dto/recover-stale-processing-response.dto";
import { NotificationRecord } from "./notification-record";
import { NotificationStatus } from "./notification-status";
import { NotificationsRepository } from "./notifications.repository";

const MAX_DELIVERY_ATTEMPTS = 3;
const STALE_PROCESSING_LAST_ERROR = "Recovered stale processing notification.";

export type CreateNotificationResult = {
  notification: NotificationResponseDto;
  created: boolean;
};

@Injectable()
export class NotificationsService {
  constructor(
    private readonly notificationsRepository: NotificationsRepository,
    private readonly logger: PinoLogger,
    @Inject(DELIVERY_PROVIDER)
    private readonly deliveryProvider: DeliveryProvider,
  ) {
    this.logger.setContext(NotificationsService.name);
  }

  async create(
    dto: CreateNotificationDto,
    idempotencyKey: string | undefined,
  ): Promise<CreateNotificationResult> {
    const normalizedIdempotencyKey =
      this.normalizeIdempotencyKey(idempotencyKey);
    const scheduledAt = this.parseFutureDate(dto.scheduledAt);
    const payloadHash = this.hashPayload({
      recipientEmail: dto.recipientEmail,
      subject: dto.subject,
      scheduledAt: scheduledAt.toISOString(),
    });

    try {
      const notification = await this.notificationsRepository.create({
        recipientEmail: dto.recipientEmail,
        subject: dto.subject,
        scheduledAt,
        idempotencyKey: normalizedIdempotencyKey,
        payloadHash,
      });

      return {
        notification: this.toResponse(notification),
        created: true,
      };
    } catch (error) {
      if (!this.notificationsRepository.isUniqueConstraintError(error)) {
        throw error;
      }

      const existing = await this.notificationsRepository.findByIdempotencyKey(
        normalizedIdempotencyKey,
      );

      if (!existing) {
        throw error;
      }

      if (existing.payloadHash !== payloadHash) {
        throw new ConflictException(
          "Idempotency-Key was already used with a different payload.",
        );
      }

      return {
        notification: this.toResponse(existing),
        created: false,
      };
    }
  }

  async findOne(id: string): Promise<NotificationResponseDto> {
    const notification = await this.findNotificationOrThrow(id);
    return this.toResponse(notification);
  }

  async findMany(
    query: ListNotificationsQueryDto,
  ): Promise<PaginatedNotificationsResponseDto> {
    const page = query.page;
    const limit = query.limit;
    const skip = (page - 1) * limit;

    const { items, total } =
      await this.notificationsRepository.findManyPaginated({
        skip,
        take: limit,
      });

    return {
      items: items.map((notification) => this.toResponse(notification)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async cancel(id: string): Promise<NotificationResponseDto> {
    const acquired = await this.notificationsRepository.cancelProcessable(id);

    if (acquired) {
      return this.findOne(id);
    }

    const notification = await this.findNotificationOrThrow(id);

    if (notification.status === NotificationStatus.cancelled) {
      return this.toResponse(notification);
    }

    throw new ConflictException(
      `Notification with status ${notification.status} cannot be cancelled.`,
    );
  }

  async process(id: string): Promise<NotificationResponseDto> {
    const now = new Date();
    const acquired = await this.notificationsRepository.acquireForProcessing({
      id,
      now,
      maxAttempts: MAX_DELIVERY_ATTEMPTS,
    });

    if (!acquired) {
      await this.assertProcessableConflict(id, now);
    }

    const processingNotification = await this.findNotificationOrThrow(id);

    try {
      await this.deliveryProvider.send({
        notificationId: processingNotification.id,
        recipientEmail: processingNotification.recipientEmail,
        subject: processingNotification.subject,
        idempotencyKey: processingNotification.idempotencyKey,
      });

      const sent = await this.notificationsRepository.markAsSent(
        id,
        new Date(),
      );

      return this.toResponse(sent);
    } catch (error) {
      logWarn(this.logger, "Notification delivery failed", {
        fields: {
          notificationId: processingNotification.id,
        },
        error,
      });

      const failed = await this.notificationsRepository.markAsFailed(
        id,
        toErrorMessage(error),
      );

      return this.toResponse(failed);
    }
  }

  async assertCanBeQueuedForProcessing(id: string): Promise<void> {
    const notification = await this.findNotificationOrThrow(id);
    this.assertProcessable(notification, new Date());
  }

  async recoverStaleProcessing(
    dto: RecoverStaleProcessingDto,
  ): Promise<RecoverStaleProcessingResponseDto> {
    const staleBefore = new Date(Date.now() - dto.staleAfterSeconds * 1_000);
    const recovered = await this.notificationsRepository.recoverStaleProcessing(
      {
        staleBefore,
        lastError: STALE_PROCESSING_LAST_ERROR,
      },
    );

    return {
      recovered,
      staleBefore,
    };
  }

  private async assertProcessableConflict(
    id: string,
    now: Date,
  ): Promise<never> {
    const notification = await this.findNotificationOrThrow(id);
    this.assertProcessable(notification, now);

    throw new ConflictException(
      `Notification with status ${notification.status} cannot be processed.`,
    );
  }

  private assertProcessable(notification: NotificationRecord, now: Date): void {
    if (notification.attempts >= MAX_DELIVERY_ATTEMPTS) {
      throw new ConflictException(
        "Notification reached the maximum number of delivery attempts.",
      );
    }

    if (notification.scheduledAt > now) {
      throw new ConflictException(
        "Notification cannot be processed before scheduledAt.",
      );
    }

    if (
      notification.status !== NotificationStatus.pending &&
      notification.status !== NotificationStatus.failed
    ) {
      throw new ConflictException(
        `Notification with status ${notification.status} cannot be processed.`,
      );
    }
  }

  private async findNotificationOrThrow(
    id: string,
  ): Promise<NotificationRecord> {
    const notification = await this.notificationsRepository.findById(id);

    if (!notification) {
      throw new NotFoundException("Notification was not found.");
    }

    return notification;
  }

  private normalizeIdempotencyKey(idempotencyKey: string | undefined): string {
    const normalized = idempotencyKey?.trim();

    if (!normalized) {
      throw new BadRequestException("Idempotency-Key header is required.");
    }

    return normalized;
  }

  private parseFutureDate(value: string): Date {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException("scheduledAt must be a valid date.");
    }

    if (date <= new Date()) {
      throw new BadRequestException("scheduledAt must be in the future.");
    }

    return date;
  }

  private hashPayload(payload: {
    recipientEmail: string;
    subject: string;
    scheduledAt: string;
  }): string {
    return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  }

  private toResponse(
    notification: NotificationRecord,
  ): NotificationResponseDto {
    return {
      id: notification.id,
      recipientEmail: notification.recipientEmail,
      subject: notification.subject,
      scheduledAt: notification.scheduledAt,
      status: notification.status,
      attempts: notification.attempts,
      lastError: notification.lastError,
      createdAt: notification.createdAt,
      deliveredAt: notification.deliveredAt,
    };
  }
}
