import { NotificationStatus, PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";

const prisma = new PrismaClient();

type SeedNotification = {
  recipientEmail: string;
  subject: string;
  scheduledAt: Date;
  status: NotificationStatus;
  attempts: number;
  lastError: string | null;
  idempotencyKey: string;
  updatedAt?: Date;
  deliveredAt: Date | null;
};

const now = new Date();

const notifications: SeedNotification[] = [
  {
    recipientEmail: "pending-due@example.com",
    subject: "Due pending notification",
    scheduledAt: minutesFromNow(-10),
    status: NotificationStatus.pending,
    attempts: 0,
    lastError: null,
    idempotencyKey: "seed-pending-due",
    deliveredAt: null,
  },
  {
    recipientEmail: "future@example.com",
    subject: "Future notification",
    scheduledAt: minutesFromNow(60),
    status: NotificationStatus.pending,
    attempts: 0,
    lastError: null,
    idempotencyKey: "seed-pending-future",
    deliveredAt: null,
  },
  {
    recipientEmail: "retry@fail.test",
    subject: "Retry failure scenario",
    scheduledAt: minutesFromNow(-15),
    status: NotificationStatus.failed,
    attempts: 1,
    lastError: "Seeded provider failure",
    idempotencyKey: "seed-failed-retry",
    deliveredAt: null,
  },
  {
    recipientEmail: "almost-max@fail.test",
    subject: "Almost max attempts scenario",
    scheduledAt: minutesFromNow(-20),
    status: NotificationStatus.failed,
    attempts: 2,
    lastError: "Seeded second provider failure",
    idempotencyKey: "seed-failed-attempt-2",
    deliveredAt: null,
  },
  {
    recipientEmail: "stale-processing@example.com",
    subject: "Stale processing recovery scenario",
    scheduledAt: minutesFromNow(-40),
    status: NotificationStatus.processing,
    attempts: 1,
    lastError: null,
    idempotencyKey: "seed-stale-processing",
    updatedAt: minutesFromNow(-35),
    deliveredAt: null,
  },
  {
    recipientEmail: "sent@example.com",
    subject: "Already delivered notification",
    scheduledAt: minutesFromNow(-30),
    status: NotificationStatus.sent,
    attempts: 1,
    lastError: null,
    idempotencyKey: "seed-sent",
    deliveredAt: minutesFromNow(-25),
  },
  {
    recipientEmail: "cancelled@example.com",
    subject: "Cancelled notification",
    scheduledAt: minutesFromNow(-5),
    status: NotificationStatus.cancelled,
    attempts: 0,
    lastError: null,
    idempotencyKey: "seed-cancelled",
    deliveredAt: null,
  },
];

async function main(): Promise<void> {
  if (process.argv.includes("--clear")) {
    await clearSeedNotifications();
    return;
  }

  for (const notification of notifications) {
    const payloadHash = hashPayload({
      recipientEmail: notification.recipientEmail,
      subject: notification.subject,
      scheduledAt: notification.scheduledAt.toISOString(),
    });

    await prisma.notification.upsert({
      where: { idempotencyKey: notification.idempotencyKey },
      create: {
        ...notification,
        payloadHash,
      },
      update: {
        recipientEmail: notification.recipientEmail,
        subject: notification.subject,
        scheduledAt: notification.scheduledAt,
        status: notification.status,
        attempts: notification.attempts,
        lastError: notification.lastError,
        updatedAt: notification.updatedAt,
        deliveredAt: notification.deliveredAt,
        payloadHash,
      },
    });
  }

  console.log(`Seeded ${notifications.length} notifications.`);
}

async function clearSeedNotifications(): Promise<void> {
  const result = await prisma.notification.deleteMany({
    where: {
      idempotencyKey: {
        in: notifications.map((notification) => notification.idempotencyKey),
      },
    },
  });

  console.log(`Deleted ${result.count} seeded notifications.`);
}

function minutesFromNow(minutes: number): Date {
  return new Date(now.getTime() + minutes * 60_000);
}

function hashPayload(payload: {
  recipientEmail: string;
  subject: string;
  scheduledAt: string;
}): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
