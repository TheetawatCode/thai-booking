import type { PrismaClient } from "@/generated/prisma/client";
import type { OutgoingMessage, SendResult, Sender, Senders } from "@/server/notification";

export interface RecordingSender extends Sender {
  sent: OutgoingMessage[];
}

/** sender สำหรับเทสต์: จดทุกข้อความที่ถูกส่ง หน่วงได้ และกำหนดผลได้ */
export function recordingSender(
  opts: { delayMs?: number; result?: (msg: OutgoingMessage) => SendResult } = {},
): RecordingSender {
  const sent: OutgoingMessage[] = [];
  return {
    sent,
    async send(msg) {
      if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
      sent.push(msg);
      return opts.result ? opts.result(msg) : { ok: true };
    },
  };
}

export function recordingSenders(
  opts: Parameters<typeof recordingSender>[0] = {},
): Senders & { EMAIL: RecordingSender; LINE: RecordingSender; all: () => OutgoingMessage[] } {
  const EMAIL = recordingSender(opts);
  const LINE = recordingSender(opts);
  return { EMAIL, LINE, all: () => [...EMAIL.sent, ...LINE.sent] };
}

export async function jobsOf(prisma: PrismaClient, bookingId: string) {
  return prisma.notificationJob.findMany({
    where: { bookingId },
    orderBy: [{ sendAt: "asc" }, { template: "asc" }, { channel: "asc" }],
  });
}

export const BASE_URL = "http://localhost:3000";
