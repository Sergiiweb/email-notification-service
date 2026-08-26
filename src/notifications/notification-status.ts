export const NotificationStatus = {
  pending: "pending",
  processing: "processing",
  sent: "sent",
  failed: "failed",
  cancelled: "cancelled",
} as const;

export type NotificationStatus =
  (typeof NotificationStatus)[keyof typeof NotificationStatus];
