import { Injectable } from "@nestjs/common";
import { Notification as PrismaNotification, Prisma } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import {
  CreateNotificationRecordData,
  NotificationRecord,
} from "./notification-record";
import { NotificationStatus } from "./notification-status";

@Injectable()
export class NotificationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    data: CreateNotificationRecordData,
  ): Promise<NotificationRecord> {
    const notification = await this.prisma.notification.create({ data });
    return this.toRecord(notification);
  }

  async findById(id: string): Promise<NotificationRecord | null> {
    const notification = await this.prisma.notification.findUnique({
      where: { id },
    });

    return notification ? this.toRecord(notification) : null;
  }

  async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<NotificationRecord | null> {
    const notification = await this.prisma.notification.findUnique({
      where: { idempotencyKey },
    });

    return notification ? this.toRecord(notification) : null;
  }

  async findManyPaginated(input: {
    skip: number;
    take: number;
  }): Promise<{ items: NotificationRecord[]; total: number }> {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        orderBy: { createdAt: "desc" },
        skip: input.skip,
        take: input.take,
      }),
      this.prisma.notification.count(),
    ]);

    return {
      items: items.map((notification) => this.toRecord(notification)),
      total,
    };
  }

  async cancelProcessable(id: string): Promise<boolean> {
    const result = await this.prisma.notification.updateMany({
      where: {
        id,
        status: { in: [NotificationStatus.pending, NotificationStatus.failed] },
      },
      data: {
        status: NotificationStatus.cancelled,
      },
    });

    return result.count === 1;
  }

  async acquireForProcessing(input: {
    id: string;
    now: Date;
    maxAttempts: number;
  }): Promise<boolean> {
    const result = await this.prisma.notification.updateMany({
      where: {
        id: input.id,
        status: { in: [NotificationStatus.pending, NotificationStatus.failed] },
        scheduledAt: { lte: input.now },
        attempts: { lt: input.maxAttempts },
      },
      data: {
        status: NotificationStatus.processing,
        attempts: { increment: 1 },
        lastError: null,
      },
    });

    return result.count === 1;
  }

  async markAsSent(id: string, deliveredAt: Date): Promise<NotificationRecord> {
    const notification = await this.prisma.notification.update({
      where: { id },
      data: {
        status: NotificationStatus.sent,
        deliveredAt,
        lastError: null,
      },
    });

    return this.toRecord(notification);
  }

  async markAsFailed(
    id: string,
    lastError: string,
  ): Promise<NotificationRecord> {
    const notification = await this.prisma.notification.update({
      where: { id },
      data: {
        status: NotificationStatus.failed,
        lastError,
      },
    });

    return this.toRecord(notification);
  }

  async recoverStaleProcessing(input: {
    staleBefore: Date;
    lastError: string;
  }): Promise<number> {
    const result = await this.prisma.notification.updateMany({
      where: {
        status: NotificationStatus.processing,
        updatedAt: { lt: input.staleBefore },
      },
      data: {
        status: NotificationStatus.failed,
        lastError: input.lastError,
      },
    });

    return result.count;
  }

  isUniqueConstraintError(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    );
  }

  private toRecord(notification: PrismaNotification): NotificationRecord {
    return {
      id: notification.id,
      recipientEmail: notification.recipientEmail,
      subject: notification.subject,
      scheduledAt: notification.scheduledAt,
      status: notification.status,
      attempts: notification.attempts,
      lastError: notification.lastError,
      idempotencyKey: notification.idempotencyKey,
      payloadHash: notification.payloadHash,
      createdAt: notification.createdAt,
      updatedAt: notification.updatedAt,
      deliveredAt: notification.deliveredAt,
    };
  }
}
