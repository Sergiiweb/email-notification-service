-- Add updatedAt for recovery of stale processing notifications.
ALTER TABLE "Notification"
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "Notification_status_updatedAt_idx" ON "Notification"("status", "updatedAt");
