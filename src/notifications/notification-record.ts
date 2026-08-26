import type { NotificationStatus } from "./notification-status";

export type NotificationRecord = {
  id: string;
  recipientEmail: string;
  subject: string;
  scheduledAt: Date;
  status: NotificationStatus;
  attempts: number;
  lastError: string | null;
  idempotencyKey: string;
  payloadHash: string;
  createdAt: Date;
  updatedAt: Date;
  deliveredAt: Date | null;
};

export type CreateNotificationRecordData = {
  recipientEmail: string;
  subject: string;
  scheduledAt: Date;
  idempotencyKey: string;
  payloadHash: string;
};
