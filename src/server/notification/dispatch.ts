/**
 * Dispatcher ของ outbox (Spec §9.2)
 * 1. งาน SENDING ที่ lease หมดและลองครบ MAX_ATTEMPTS แล้ว → FAILED (LEASE_EXPIRED)
 * 2. หยิบงาน PENDING ที่ถึงเวลา และงาน SENDING ที่ lease หมด (dispatcher ตัวก่อนตายกลางทาง)
 *    ครั้งละไม่เกิน DISPATCH_BATCH_LIMIT ด้วย FOR UPDATE SKIP LOCKED แล้วตั้ง SENDING,
 *    lockedUntil = now + 5 นาที, attempts + 1 ในคำสั่งเดียว dispatcher ที่ทำงานพร้อมกันจึงไม่หยิบงานเดียวกัน
 * 3. ส่งทีละงานนอก transaction (ไม่ถือ lock ระหว่างรอผู้ให้บริการ)
 * 4. บันทึกผลเฉพาะเมื่องานยังเป็น lease ของเรา (SENDING และ attempts เท่าตอนหยิบ)
 * การส่งใหม่หลัง lease หมดเป็น at-least-once ส่วนผู้ให้บริการกันซ้ำด้วย id ของงาน
 * (LINE: X-Line-Retry-Key, Resend: Idempotency-Key ทั้งคู่เก็บ 24 ชม.)
 */
import {
  DISPATCH_BATCH_LIMIT,
  MAX_ATTEMPTS,
  decideDispatch,
  leaseUntil,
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

/** lease หมดแล้วแต่ลองครบแล้ว ส่งใหม่ไม่ได้ */
async function failExhaustedLeases(prisma: PrismaClient, now: Date): Promise<number> {
  return prisma.$executeRaw`
    UPDATE "NotificationJob"
    SET status = 'FAILED', "lockedUntil" = NULL, "lastError" = 'LEASE_EXPIRED'
    WHERE status = 'SENDING' AND "lockedUntil" < ${now} AND attempts >= ${MAX_ATTEMPTS}`;
}

async function claimDueJobs(prisma: PrismaClient, now: Date, limit: number): Promise<ClaimedJob[]> {
  return prisma.$queryRaw<ClaimedJob[]>`
    WITH due AS (
      SELECT id FROM "NotificationJob"
      WHERE (status = 'PENDING' AND "sendAt" <= ${now})
         OR (status = 'SENDING' AND "lockedUntil" < ${now} AND attempts < ${MAX_ATTEMPTS})
      ORDER BY "sendAt", id
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE "NotificationJob" AS j
    SET status = 'SENDING', "lockedUntil" = ${leaseUntil(now)}, attempts = j.attempts + 1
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

  summary.failed += await failExhaustedLeases(prisma, now);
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

  /**
   * บันทึกผลเฉพาะเมื่อ lease ยังเป็นของเรา (attempts ไม่เปลี่ยนตั้งแต่หยิบ) ถ้าเราช้าจน lease หมด
   * และ dispatcher ตัวอื่นหยิบไปแล้ว ผลของเราจะไม่ทับของเขา คืน true ถ้าบันทึกได้
   */
  const finish = async (
    job: ClaimedJob,
    data: Parameters<PrismaClient["notificationJob"]["updateMany"]>[0]["data"],
  ) => {
    const { count } = await prisma.notificationJob.updateMany({
      where: { id: job.id, status: "SENDING", attempts: job.attempts },
      data: { ...data, lockedUntil: null },
    });
    return count === 1;
  };

  for (const job of jobs) {
    const booking = byId.get(job.bookingId);
    // งานต้องเป็นของร้านเดียวกับนัดเสมอ
    if (!booking || booking.tenantId !== job.tenantId) {
      if (await finish(job, { status: "CANCELLED", lastError: "BOOKING_NOT_FOUND" }))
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
      if (
        await finish(job, {
          status: "CANCELLED",
          lastError: decision.action === "CANCEL" ? decision.reason : "NO_RECIPIENT",
        })
      )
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
      if (await finish(job, { status: "SENT", sentAt: now, lastError: null })) summary.sent++;
    } else if (result.blocked) {
      if (await finish(job, { status: "CANCELLED", lastError: result.error })) summary.cancelled++;
    } else {
      const next = nextAfterFailure({ attempts: job.attempts, retryable: result.retryable, now });
      if (next.status === "PENDING") {
        if (await finish(job, { status: "PENDING", sendAt: next.sendAt, lastError: result.error }))
          summary.retried++;
      } else {
        if (await finish(job, { status: "FAILED", lastError: result.error })) summary.failed++;
      }
    }
  }
  return summary;
}
