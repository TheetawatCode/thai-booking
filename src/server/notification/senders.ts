/**
 * adapter การส่งข้อความ: mock (บันทึกลงตาราง MockMessage) / resend (อีเมล) / line (Messaging API push)
 * โหมด live ห่อด้วย allowlist เสมอ ห้ามใช้ LINE Notify (ปิดบริการ 31 มี.ค. 2568)
 * error ที่คืนเป็นรหัสสั้นๆ เท่านั้น ไม่มีเนื้อหาจากผู้ให้บริการ (อาจมีอีเมลหรือเบอร์ของลูกค้า)
 */
import {
  SEND_TIMEOUT_MS,
  maskEmail,
  maskLineUserId,
  type NotificationChannel,
  type NotificationTemplate,
} from "@/domain/notification";
import type { PrismaClient } from "@/generated/prisma/client";

import type { ServerEnv } from "../env";

export interface OutgoingMessage {
  jobId: string;
  idempotencyKey: string;
  tenantId: string;
  bookingId: string;
  channel: NotificationChannel;
  template: NotificationTemplate;
  /** อีเมล หรือ LINE userId */
  to: string;
  subject?: string | undefined;
  html?: string | undefined;
  text: string;
  /** ค่าที่ต้องซ่อนก่อนบันทึก (manage token) */
  redact: string[];
}

export type SendResult =
  { ok: true } | { ok: false; retryable: boolean; error: string; blocked?: true };

export interface Sender {
  send(msg: OutgoingMessage, ctx: { now: Date }): Promise<SendResult>;
}

export type Senders = Record<NotificationChannel, Sender>;

type FetchFn = typeof fetch;

const REDACTED = "[ซ่อนไว้]";

function redact(value: string | undefined, secrets: string[]): string | undefined {
  if (value === undefined) return undefined;
  return secrets.reduce((acc, s) => (s ? acc.replaceAll(s, REDACTED) : acc), value);
}

/** โหมด mock: ไม่ส่งออกนอกระบบ บันทึกลง MockMessage โดยซ่อนผู้รับและ token */
export function createMockSender(prisma: Pick<PrismaClient, "mockMessage">): Sender {
  return {
    async send(msg, { now }) {
      await prisma.mockMessage.create({
        data: {
          tenantId: msg.tenantId,
          bookingId: msg.bookingId,
          jobId: msg.jobId,
          channel: msg.channel,
          template: msg.template,
          to: msg.channel === "EMAIL" ? maskEmail(msg.to) : maskLineUserId(msg.to),
          subject: redact(msg.subject, msg.redact) ?? null,
          html: redact(msg.html, msg.redact) ?? null,
          text: redact(msg.text, msg.redact) ?? msg.text,
          createdAt: now,
        },
      });
      return { ok: true };
    },
  };
}

function httpFailure(provider: string, status: number): SendResult {
  // 429 และ 5xx ลองใหม่ได้ ส่วน 4xx อื่นๆ (ข้อมูลผิด ไม่มีสิทธิ์) ลองใหม่ก็ไม่หาย
  const retryable = status === 429 || status >= 500;
  return { ok: false, retryable, error: `${provider}:HTTP_${status}` };
}

async function post(
  provider: string,
  fetchFn: FetchFn,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  treatAsSuccess: number[] = [],
): Promise<SendResult> {
  let res: Response;
  try {
    res = await fetchFn(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, retryable: true, error: `${provider}:NETWORK` };
  }
  if (res.ok || treatAsSuccess.includes(res.status)) return { ok: true };
  return httpFailure(provider, res.status);
}

/**
 * Resend: POST /emails พร้อม Idempotency-Key = id ของงาน (Resend เก็บ key 24 ชม.)
 * ส่งใหม่หลัง lease หมดหรือ retry จึงไม่ได้อีเมลซ้ำ ถ้าคำขอแรกไปถึง Resend แล้ว
 */
export function createResendSender(opts: {
  apiKey: string;
  from: string;
  fetch?: FetchFn;
}): Sender {
  const fetchFn = opts.fetch ?? fetch;
  return {
    send: (msg) =>
      post(
        "resend",
        fetchFn,
        "https://api.resend.com/emails",
        { authorization: `Bearer ${opts.apiKey}`, "idempotency-key": msg.jobId },
        { from: opts.from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text },
      ),
  };
}

/**
 * LINE Messaging API push พร้อม X-Line-Retry-Key = id ของงาน (UUID) กันส่งซ้ำเมื่อ retry
 * 409 แปลว่า retry key นี้ถูกรับไปแล้ว คือข้อความเคยส่งสำเร็จ จึงถือว่าสำเร็จ
 */
export function createLineSender(opts: { channelAccessToken: string; fetch?: FetchFn }): Sender {
  const fetchFn = opts.fetch ?? fetch;
  return {
    send: (msg) =>
      post(
        "line",
        fetchFn,
        "https://api.line.me/v2/bot/message/push",
        { authorization: `Bearer ${opts.channelAccessToken}`, "x-line-retry-key": msg.jobId },
        { to: msg.to, messages: [{ type: "text", text: msg.text }] },
        [409],
      ),
  };
}

function isAllowed(channel: NotificationChannel, to: string, allowlist: string[]): boolean {
  if (channel === "LINE") return allowlist.includes(to);
  const email = to.trim().toLowerCase();
  const domain = email.slice(email.lastIndexOf("@"));
  return allowlist.some((entry) => (entry.startsWith("@") ? entry === domain : entry === email));
}

/** โหมด live ส่งได้เฉพาะผู้รับใน allowlist (allowlist ว่าง = ไม่ส่งให้ใครเลย) */
export function withAllowlist(
  sender: Sender,
  allowlist: string[],
  channel: NotificationChannel,
): Sender {
  return {
    async send(msg, ctx) {
      if (!isAllowed(channel, msg.to, allowlist)) {
        return { ok: false, retryable: false, blocked: true, error: "NOT_IN_ALLOWLIST" };
      }
      return sender.send(msg, ctx);
    },
  };
}

export function createSenders(
  env: ServerEnv,
  prisma: Pick<PrismaClient, "mockMessage">,
  fetchFn: FetchFn = fetch,
): Senders {
  const mock = createMockSender(prisma);
  const EMAIL =
    env.EMAIL_MODE === "live"
      ? withAllowlist(
          createResendSender({
            apiKey: env.RESEND_API_KEY!,
            from: env.EMAIL_FROM!,
            fetch: fetchFn,
          }),
          env.EMAIL_ALLOWLIST,
          "EMAIL",
        )
      : mock;
  const LINE =
    env.LINE_MODE === "live"
      ? withAllowlist(
          createLineSender({ channelAccessToken: env.LINE_CHANNEL_ACCESS_TOKEN!, fetch: fetchFn }),
          env.LINE_ALLOWLIST,
          "LINE",
        )
      : mock;
  return { EMAIL, LINE };
}
