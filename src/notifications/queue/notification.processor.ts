import { Processor, WorkerHost } from "@nestjs/bullmq";
import type { Job } from "bullmq";

import { NotificationsService } from "../notifications.service";
import {
  NOTIFICATION_QUEUE,
  PROCESS_NOTIFICATION_JOB,
} from "./notification-queue.constants";

type ProcessNotificationJobData = {
  notificationId: string;
};

@Processor(NOTIFICATION_QUEUE)
export class NotificationProcessor extends WorkerHost {
  constructor(private readonly notificationsService: NotificationsService) {
    super();
  }

  async process(job: Job<ProcessNotificationJobData>): Promise<void> {
    if (job.name !== PROCESS_NOTIFICATION_JOB) {
      return;
    }

    await this.notificationsService.process(job.data.notificationId);
  }
}
