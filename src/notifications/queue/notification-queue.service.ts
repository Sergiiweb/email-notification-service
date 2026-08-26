import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";

import {
  NOTIFICATION_QUEUE,
  PROCESS_NOTIFICATION_JOB,
} from "./notification-queue.constants";

type ProcessNotificationJobData = {
  notificationId: string;
};

@Injectable()
export class NotificationQueueService {
  constructor(
    @InjectQueue(NOTIFICATION_QUEUE)
    private readonly notificationQueue: Queue<ProcessNotificationJobData>,
  ) {}

  async enqueueProcessing(notificationId: string): Promise<{ jobId: string }> {
    const job = await this.notificationQueue.add(
      PROCESS_NOTIFICATION_JOB,
      { notificationId },
      {
        jobId: notificationId,
        removeOnComplete: true,
        removeOnFail: 100,
      },
    );

    return { jobId: String(job.id) };
  }
}
