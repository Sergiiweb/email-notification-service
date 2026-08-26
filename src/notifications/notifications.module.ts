import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";

import { PrismaModule } from "../prisma/prisma.module";
import { DELIVERY_PROVIDER } from "./delivery/delivery-provider.interface";
import { FakeDeliveryProvider } from "./delivery/fake-delivery.provider";
import { NotificationsController } from "./notifications.controller";
import { NotificationsRepository } from "./notifications.repository";
import { NotificationsService } from "./notifications.service";
import { NOTIFICATION_QUEUE } from "./queue/notification-queue.constants";
import { NotificationQueueService } from "./queue/notification-queue.service";
import { NotificationProcessor } from "./queue/notification.processor";

@Module({
  imports: [
    PrismaModule,
    BullModule.registerQueue({ name: NOTIFICATION_QUEUE }),
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationsRepository,
    NotificationsService,
    NotificationQueueService,
    NotificationProcessor,
    {
      provide: DELIVERY_PROVIDER,
      useClass: FakeDeliveryProvider,
    },
  ],
})
export class NotificationsModule {}
