import { ValidationPipe } from "@nestjs/common";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { getQueueToken } from "@nestjs/bullmq";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "@jest/globals";
import { NotificationStatus } from "@prisma/client";
import request from "supertest";
import type { Response } from "supertest";
import type { Queue } from "bullmq";

import { DELIVERY_PROVIDER } from "../src/notifications/delivery/delivery-provider.interface";
import type { DeliveryProvider } from "../src/notifications/delivery/delivery-provider.interface";
import { NOTIFICATION_QUEUE } from "../src/notifications/queue/notification-queue.constants";
import { NotificationProcessor } from "../src/notifications/queue/notification.processor";
import { PrismaService } from "../src/prisma/prisma.service";

class TestDeliveryProvider implements DeliveryProvider {
  calls: Array<{
    notificationId: string;
    recipientEmail: string;
    subject: string;
    idempotencyKey: string;
  }> = [];
  private deferred: Promise<void> | null = null;
  private resolveDeferred: (() => void) | null = null;

  async send(input: {
    notificationId: string;
    recipientEmail: string;
    subject: string;
    idempotencyKey: string;
  }): Promise<void> {
    this.calls.push(input);

    if (this.deferred) {
      await this.deferred;
    }

    if (input.recipientEmail.endsWith("@fail.test")) {
      throw new Error("Controlled provider failure");
    }
  }

  hold(): void {
    this.deferred = new Promise((resolve) => {
      this.resolveDeferred = resolve;
    });
  }

  release(): void {
    this.resolveDeferred?.();
    this.deferred = null;
    this.resolveDeferred = null;
  }
}

describe("Notifications API (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let provider: TestDeliveryProvider;
  let notificationQueue: Queue;

  beforeAll(async () => {
    provider = new TestDeliveryProvider();
    if (process.env.DATABASE_URL_TEST) {
      process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
    }
    const { AppModule } = await import("../src/app.module");

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DELIVERY_PROVIDER)
      .useValue(provider)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    prisma = app.get(PrismaService);
    notificationQueue = app.get<Queue>(getQueueToken(NOTIFICATION_QUEUE));
    await app.init();
    await app.get(NotificationProcessor).worker.waitUntilReady();
  });

  beforeEach(async () => {
    provider.calls = [];
    provider.release();
    await notificationQueue.obliterate({ force: true });
    await prisma.notification.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns API metadata from the root endpoint", async () => {
    const response = await request(app.getHttpServer()).get("/").expect(200);

    expect(response.body).toMatchObject({
      name: "Email Notification Service",
      status: "ok",
      links: {
        health: "/health",
        readiness: "/ready",
        swagger: "/docs",
        notifications: "/notifications",
      },
    });
  });

  it("returns liveness and readiness status", async () => {
    await request(app.getHttpServer())
      .get("/health")
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ status: "ok" });
        expect(body.postgres).toBeUndefined();
        expect(body.redis).toBeUndefined();
      });

    await request(app.getHttpServer())
      .get("/ready")
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          status: "ok",
          postgres: { status: "up" },
          redis: { status: "up" },
        });
      });
  });

  it("creates a pending notification from a valid request", async () => {
    const response = await createNotification("create-valid-1", {
      recipientEmail: "User@Example.com",
      subject: "  Your weekly report  ",
      scheduledAt: futureDate(),
    }).expect(201);

    expect(response.body).toMatchObject({
      recipientEmail: "user@example.com",
      subject: "Your weekly report",
      status: NotificationStatus.pending,
      attempts: 0,
      lastError: null,
      deliveredAt: null,
    });
    expect(response.body.idempotencyKey).toBeUndefined();
  });

  it("lists notifications with pagination", async () => {
    await seedNotification({
      idempotencyKey: "list-1",
      recipientEmail: "first@example.com",
      scheduledAt: pastDate(),
    });
    await seedNotification({
      idempotencyKey: "list-2",
      recipientEmail: "second@example.com",
      scheduledAt: pastDate(),
    });
    await seedNotification({
      idempotencyKey: "list-3",
      recipientEmail: "third@example.com",
      scheduledAt: pastDate(),
    });

    const response = await request(app.getHttpServer())
      .get("/notifications?page=1&limit=2")
      .expect(200);

    expect(response.body.items).toHaveLength(2);
    expect(response.body.meta).toMatchObject({
      total: 3,
      page: 1,
      limit: 2,
      totalPages: 2,
    });
    expect(response.body.items[0].idempotencyKey).toBeUndefined();
  });

  it("rejects invalid pagination query", async () => {
    await request(app.getHttpServer())
      .get("/notifications?page=0&limit=101")
      .expect(400);
  });

  it("does not duplicate the same idempotency key and rejects a different payload", async () => {
    const payload = {
      recipientEmail: "user@example.com",
      subject: "Your weekly report",
      scheduledAt: futureDate(),
    };

    const first = await createNotification("same-key-1", payload).expect(201);
    const second = await createNotification("same-key-1", payload).expect(200);

    expect(second.body.id).toBe(first.body.id);
    await expect(prisma.notification.count()).resolves.toBe(1);

    await createNotification("same-key-1", {
      ...payload,
      subject: "Different subject",
    }).expect(409);
  });

  it("successfully processes a due notification through processing into sent", async () => {
    provider.hold();
    const notification = await seedNotification({
      idempotencyKey: "process-success-1",
      scheduledAt: pastDate(),
    });

    const processPromise = startProcessRequest(notification.id, 200);
    await waitUntil(() => provider.calls.length === 1);

    const processing = await prisma.notification.findUniqueOrThrow({
      where: { id: notification.id },
    });
    expect(processing.status).toBe(NotificationStatus.processing);
    expect(processing.attempts).toBe(1);

    provider.release();
    const response = await processPromise;

    expect(response.body.status).toBe(NotificationStatus.sent);
    expect(response.body.deliveredAt).toBeTruthy();
  });

  it("marks provider errors as failed and allows no more than three attempts", async () => {
    const notification = await seedNotification({
      idempotencyKey: "process-fail-1",
      recipientEmail: "user@fail.test",
      scheduledAt: pastDate(),
    });

    await request(app.getHttpServer())
      .post(`/notifications/${notification.id}/process`)
      .expect(200);
    await request(app.getHttpServer())
      .post(`/notifications/${notification.id}/process`)
      .expect(200);
    const third = await request(app.getHttpServer())
      .post(`/notifications/${notification.id}/process`)
      .expect(200);

    expect(third.body).toMatchObject({
      status: NotificationStatus.failed,
      attempts: 3,
      lastError: "Controlled provider failure",
    });

    await request(app.getHttpServer())
      .post(`/notifications/${notification.id}/process`)
      .expect(409);
    expect(provider.calls).toHaveLength(3);
  });

  it("allows only one concurrent process request to call the provider", async () => {
    provider.hold();
    const notification = await seedNotification({
      idempotencyKey: "process-concurrent-1",
      scheduledAt: pastDate(),
    });

    const first = startProcessRequest(notification.id, 200);
    await waitUntil(() => provider.calls.length === 1);
    const second = request(app.getHttpServer()).post(
      `/notifications/${notification.id}/process`,
    );

    await second.expect(409);
    expect(provider.calls).toHaveLength(1);

    provider.release();
    await first;

    const stored = await prisma.notification.findUniqueOrThrow({
      where: { id: notification.id },
    });
    expect(stored.status).toBe(NotificationStatus.sent);
    expect(stored.attempts).toBe(1);
  });

  it("rejects processing before scheduledAt", async () => {
    const notification = await seedNotification({
      idempotencyKey: "future-process-1",
      scheduledAt: futureDate(),
    });

    await request(app.getHttpServer())
      .post(`/notifications/${notification.id}/process`)
      .expect(409);
    expect(provider.calls).toHaveLength(0);
  });

  it("enqueues a BullMQ processing job and the processor sends the notification", async () => {
    const notification = await seedNotification({
      idempotencyKey: "queue-process-1",
      scheduledAt: pastDate(),
    });

    const response = await request(app.getHttpServer())
      .post(`/notifications/${notification.id}/enqueue`)
      .expect(202);

    expect(response.body.jobId).toBe(notification.id);

    await waitUntil(async () => {
      const stored = await prisma.notification.findUniqueOrThrow({
        where: { id: notification.id },
      });

      return (
        stored.status === NotificationStatus.sent &&
        stored.attempts === 1 &&
        stored.deliveredAt !== null
      );
    });
    await waitUntil(async () => {
      const job = await notificationQueue.getJob(notification.id);
      return !job;
    });
  }, 10_000);

  it("rejects enqueue for cancelled notifications", async () => {
    const notification = await seedNotification({
      idempotencyKey: "queue-cancelled-1",
      scheduledAt: pastDate(),
      status: NotificationStatus.cancelled,
    });

    await request(app.getHttpServer())
      .post(`/notifications/${notification.id}/enqueue`)
      .expect(409);

    expect(provider.calls).toHaveLength(0);
  });

  it("recovers stale processing notifications without touching fresh processing notifications", async () => {
    const stale = await seedNotification({
      idempotencyKey: "recover-stale-processing-1",
      scheduledAt: pastDate(),
      status: NotificationStatus.processing,
      updatedAt: pastDate(10),
    });
    const fresh = await seedNotification({
      idempotencyKey: "recover-fresh-processing-1",
      scheduledAt: pastDate(),
      status: NotificationStatus.processing,
      updatedAt: new Date().toISOString(),
    });

    const response = await request(app.getHttpServer())
      .post("/notifications/recover-stale-processing")
      .send({ staleAfterSeconds: 300 })
      .expect(200);

    expect(response.body.recovered).toBe(1);

    const staleStored = await prisma.notification.findUniqueOrThrow({
      where: { id: stale.id },
    });
    const freshStored = await prisma.notification.findUniqueOrThrow({
      where: { id: fresh.id },
    });

    expect(staleStored.status).toBe(NotificationStatus.failed);
    expect(staleStored.lastError).toBe(
      "Recovered stale processing notification.",
    );
    expect(freshStored.status).toBe(NotificationStatus.processing);
  });

  it("cancels pending notifications idempotently and rejects cancelling sent notifications", async () => {
    const pending = await seedNotification({
      idempotencyKey: "cancel-pending-1",
      scheduledAt: futureDate(),
    });

    const firstCancel = await request(app.getHttpServer())
      .post(`/notifications/${pending.id}/cancel`)
      .expect(200);
    const secondCancel = await request(app.getHttpServer())
      .post(`/notifications/${pending.id}/cancel`)
      .expect(200);

    expect(firstCancel.body.status).toBe(NotificationStatus.cancelled);
    expect(secondCancel.body.status).toBe(NotificationStatus.cancelled);

    const sent = await seedNotification({
      idempotencyKey: "cancel-sent-1",
      scheduledAt: pastDate(),
      status: NotificationStatus.sent,
    });

    await request(app.getHttpServer())
      .post(`/notifications/${sent.id}/cancel`)
      .expect(409);
  });

  it("returns 404 for an unknown notification ID", async () => {
    const unknownId = "00000000-0000-4000-8000-000000000000";

    await request(app.getHttpServer())
      .get(`/notifications/${unknownId}`)
      .expect(404);
    await request(app.getHttpServer())
      .post(`/notifications/${unknownId}/cancel`)
      .expect(404);
    await request(app.getHttpServer())
      .post(`/notifications/${unknownId}/process`)
      .expect(404);
    await request(app.getHttpServer())
      .post(`/notifications/${unknownId}/enqueue`)
      .expect(404);
  });

  it("rejects invalid create requests", async () => {
    await request(app.getHttpServer())
      .post("/notifications")
      .send({
        recipientEmail: "user@example.com",
        subject: "Valid subject",
        scheduledAt: futureDate(),
      })
      .expect(400);

    await createNotification("invalid-create-1", {
      recipientEmail: "not-an-email",
      subject: "",
      scheduledAt: pastDate(),
    }).expect(400);
  });

  function createNotification(
    idempotencyKey: string,
    payload: { recipientEmail: string; subject: string; scheduledAt: string },
  ): request.Test {
    return request(app.getHttpServer())
      .post("/notifications")
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);
  }

  async function seedNotification(input: {
    idempotencyKey: string;
    recipientEmail?: string;
    subject?: string;
    scheduledAt: string;
    status?: NotificationStatus;
    updatedAt?: string;
  }) {
    return prisma.notification.create({
      data: {
        recipientEmail: input.recipientEmail ?? "user@example.com",
        subject: input.subject ?? "Scheduled message",
        scheduledAt: new Date(input.scheduledAt),
        status: input.status,
        idempotencyKey: input.idempotencyKey,
        payloadHash: input.idempotencyKey,
        updatedAt: input.updatedAt ? new Date(input.updatedAt) : undefined,
      },
    });
  }

  function startProcessRequest(
    id: string,
    expectedStatus: number,
  ): Promise<Response> {
    return new Promise((resolve, reject) => {
      request(app.getHttpServer())
        .post(`/notifications/${id}/process`)
        .expect(expectedStatus)
        .end((error, response) => {
          if (error) {
            reject(error);
            return;
          }

          resolve(response);
        });
    });
  }
});

function futureDate(): string {
  return new Date(Date.now() + 60_000).toISOString();
}

function pastDate(minutesAgo = 1): string {
  return new Date(Date.now() - minutesAgo * 60_000).toISOString();
}

async function waitUntil(
  predicate: () => boolean | Promise<boolean>,
): Promise<void> {
  const deadline = Date.now() + 5_000;

  while (Date.now() < deadline) {
    if (await predicate()) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 10));
  }

  throw new Error("Condition was not met before timeout.");
}
