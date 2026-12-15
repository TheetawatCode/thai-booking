/**
 * Dispatcher ของ outbox (Spec §9.2)
 * 1. หยิบงาน PENDING ที่ถึงเวลา ครั้งละไม่เกิน 50 งาน ด้วย FOR UPDATE SKIP LOCKED แล้วเปลี่ยนเป็น SENDING
 *    ในคำสั่งเดียว dispatcher ที่ทำงานพร้อมกันจึงไม่มีทางหยิบงานเดียวกัน
 * 2. ส่งทีละงานนอก transaction (ไม่ถือ lock ระหว่างรอผู้ให้บริการ)
 * 3. บันทึกผล SENT / PENDING (retry แบบ backoff) / FAILED / CANCELLED เฉพาะงานที่ยังเป็น SENDING
 * ถ้า process ตายระหว่างข้อ 2–3 งานจะค้างเป็น SENDING และไม่ถูกส่งซ้ำ (เลือก at-most-once)
 */
import {
  decideDispatch,
  nextAfterFailure,
  renderEmail,
  renderLine,
  type NotificationChannel,
  type NotificationTemplate,
} from "@/domain/notification";
import type { Clock } from "@/domain/time";
import type { PrismaClient } from "@/generated/prisma/client";

import { deriveManageToken } from "../booking/token";
import type { OutgoingMessage, SendResult, Senders } from "./senders";

export const DISPATCH_BATCH_LIMIT = 50;

export interface DispatchDeps {
  prisma: PrismaClient;
  clock: Clock;
  senders: Senders;
  /** APP_BASE_URL ไม่มี / ท้าย */
  baseUrl: string;
}

export interface DispatchSummary {
  claimed: number;
  sent: number;
  retried: number;
  failed: number;
  cancelled: number;
}

interface ClaimedJob {
  id: string;
  tenantId: string;
  bookingId: string;
  channel: NotificationChannel;
  template: NotificationTemplate;
  idempotencyKey: string;
  attempts: number;
}

async function claimDueJobs(prisma: PrismaClient, now: Date, limit: number): Promise<ClaimedJob[]> {
  return prisma.$queryRaw<ClaimedJob[]>`
    WITH due AS (
      SELECT id FROM "NotificationJob"
      WHERE status = 'PENDING' AND "sendAt" <= ${now}
      ORDER BY "sendAt", id
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE "NotificationJob" AS j SET status = 'SENDING', attempts = j.attempts + 1
    FROM due WHERE j.id = due.id
    RETURNING j.id, j."tenantId", j."bookingId", j.channel::text AS channel, j.template,
      j."idempotencyKey", j.attempts`;
}

export async function dispatchDueJobs(
  deps: DispatchDeps,
  opts: { limit?: number } = {},
): Promise<DispatchSummary> {
  const { prisma } = deps;
  const now = deps.clock.now();
  const summary: DispatchSummary = { claimed: 0, sent: 0, retried: 0, failed: 0, cancelled: 0 };

  const jobs = await claimDueJobs(
    prisma,
    now,
    Math.min(opts.limit ?? DISPATCH_BATCH_LIMIT, DISPATCH_BATCH_LIMIT),
  );
  summary.claimed = jobs.length;
  if (jobs.length === 0) return summary;

  const bookings = await prisma.booking.findMany({
    where: { id: { in: [...new Set(jobs.map((j) => j.bookingId))] } },
    include: { tenant: true, service: true, resource: true },
  });
  const byId = new Map(bookings.map((b) => [b.id, b]));

  /** อัปเดตเฉพาะงานที่ยังเป็น SENDING ของเรา */
  const finish = (
    job: ClaimedJob,
    data: Parameters<PrismaClient["notificationJob"]["updateMany"]>[0]["data"],
  ) => prisma.notificationJob.updateMany({ where: { id: job.id, status: "SENDING" }, data });

  for (const job of jobs) {
    const booking = byId.get(job.bookingId);
    // งานต้องเป็นของร้านเดียวกับนัดเสมอ
    if (!booking || booking.tenantId !== job.tenantId) {
      await finish(job, { status: "CANCELLED", lastError: "BOOKING_NOT_FOUND" });
      summary.cancelled++;
      continue;
    }

    const to = job.channel === "EMAIL" ? booking.contactEmail : booking.contactLineUserId;
    const decision = decideDispatch({
      template: job.template,
      bookingStatus: booking.status,
      startsAt: booking.startsAt,
      now,
      hasRecipient: !!to,
    });
    if (decision.action === "CANCEL" || !to) {
      await finish(job, {
        status: "CANCELLED",
        lastError: decision.action === "CANCEL" ? decision.reason : "NO_RECIPIENT",
      });
      summary.cancelled++;
      continue;
    }

    const token = deriveManageToken(booking.id);
    const data = {
      template: job.template,
      tenantName: booking.tenant.name,
      serviceName: booking.service.name,
      resourceLabel: booking.tenant.resourceLabel,
      resourceName: booking.resource.name,
      contactName: booking.contactName,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      timezone: booking.tenant.timezone,
      manageUrl: `${deps.baseUrl}/${booking.tenant.slug}/manage/${token}`,
    };
    const content =
      job.channel === "EMAIL"
        ? renderEmail(data)
        : { ...renderLine(data), subject: undefined, html: undefined };
    const msg: OutgoingMessage = {
      jobId: job.id,
      idempotencyKey: job.idempotencyKey,
      tenantId: job.tenantId,
      bookingId: booking.id,
      channel: job.channel,
      template: job.template,
      to,
      subject: content.subject,
      html: content.html,
      text: content.text,
      redact: [token],
    };

    let result: SendResult;
    try {
      result = await deps.senders[job.channel].send(msg, { now });
    } catch {
      // ไม่เก็บข้อความของ error เพราะอาจมีข้อมูลผู้รับ
      result = { ok: false, retryable: true, error: `${job.channel.toLowerCase()}:EXCEPTION` };
    }

    if (result.ok) {
      await finish(job, { status: "SENT", sentAt: now, lastError: null });
      summary.sent++;
    } else if (result.blocked) {
      await finish(job, { status: "CANCELLED", lastError: result.error });
      summary.cancelled++;
    } else {
      const next = nextAfterFailure({ attempts: job.attempts, retryable: result.retryable, now });
      if (next.status === "PENDING") {
        await finish(job, { status: "PENDING", sendAt: next.sendAt, lastError: result.error });
        summary.retried++;
      } else {
        await finish(job, { status: "FAILED", lastError: result.error });
        summary.failed++;
      }
    }
  }
  return summary;
}
