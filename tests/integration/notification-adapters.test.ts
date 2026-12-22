/**
 * adapter mock / resend / line และ allowlist ของโหมด live (Spec §9.4–9.5)
 * ใช้ fetch จำลอง ไม่ยิงเครือข่ายจริง
 */
import { describe, expect, it, vi } from "vitest";

import { parseServerEnv } from "@/server/env";
import {
  createLineSender,
  createResendSender,
  createSenders,
  withAllowlist,
  type OutgoingMessage,
} from "@/server/notification";

const SECRET = "x".repeat(32);
const BASE_ENV = {
  DATABASE_URL: "postgresql://localhost/db",
  MANAGE_TOKEN_SECRET: SECRET,
  AUTH_SECRET: SECRET,
  CRON_SECRET: SECRET,
};

const email: OutgoingMessage = {
  jobId: "6f1c7c1e-1111-4111-8111-111111111111",
  idempotencyKey: "b:BOOKED:EMAIL:2027-01-11T06:00:00.000Z",
  tenantId: "t",
  bookingId: "b",
  channel: "EMAIL",
  template: "BOOKED",
  to: "allowed@example.com",
  subject: "จองคิวสำเร็จ · ร้านทดสอบ",
  html: "<p>สวัสดี</p>",
  text: "สวัสดี",
  redact: [],
};
const line: OutgoingMessage = {
  ...email,
  channel: "LINE",
  to: "Uallowedallowedallowedallowed0001",
  subject: undefined,
  html: undefined,
};
const NOW = new Date("2027-01-10T03:00:00Z");

function fakeFetch(status = 200, body: unknown = {}) {
  return vi.fn<typeof fetch>(async () => Response.json(body, { status }));
}

describe("parseServerEnv", () => {
  it("ค่าเริ่มต้นของ EMAIL_MODE และ LINE_MODE คือ mock", () => {
    const env = parseServerEnv(BASE_ENV);
    expect(env.EMAIL_MODE).toBe("mock");
    expect(env.LINE_MODE).toBe("mock");
    expect(env.EMAIL_ALLOWLIST).toEqual([]);
    expect(env.APP_BASE_URL).toBe("http://localhost:3000");
  });

  it("ไม่มี MANAGE_TOKEN_SECRET แอปเริ่มไม่ได้", () => {
    expect(() => parseServerEnv({ ...BASE_ENV, MANAGE_TOKEN_SECRET: undefined })).toThrow(
      /MANAGE_TOKEN_SECRET/,
    );
  });

  it("MANAGE_TOKEN_SECRET สั้นกว่า 32 ไบต์ แอปเริ่มไม่ได้ (นับเป็นไบต์ ไม่ใช่ตัวอักษร)", () => {
    expect(() => parseServerEnv({ ...BASE_ENV, MANAGE_TOKEN_SECRET: "x".repeat(31) })).toThrow(
      /MANAGE_TOKEN_SECRET/,
    );
    // "ก" ยาว 3 ไบต์ใน UTF-8: 11 ตัว = 33 ไบต์ ผ่าน
    expect(() =>
      parseServerEnv({ ...BASE_ENV, MANAGE_TOKEN_SECRET: "ก".repeat(11) }),
    ).not.toThrow();
  });

  it("ไม่มี AUTH_SECRET หรือสั้นกว่า 32 ไบต์ แอปเริ่มไม่ได้ (ใช้เซ็นเซสชันหลังบ้าน)", () => {
    expect(() => parseServerEnv({ ...BASE_ENV, AUTH_SECRET: undefined })).toThrow(/AUTH_SECRET/);
    expect(() => parseServerEnv({ ...BASE_ENV, AUTH_SECRET: "x".repeat(31) })).toThrow(
      /AUTH_SECRET/,
    );
  });

  it("โหมด live ต้องมีกุญแจของผู้ให้บริการ", () => {
    expect(() => parseServerEnv({ ...BASE_ENV, EMAIL_MODE: "live" })).toThrow(/RESEND_API_KEY/);
    expect(() => parseServerEnv({ ...BASE_ENV, LINE_MODE: "live" })).toThrow(
      /LINE_CHANNEL_ACCESS_TOKEN/,
    );
  });

  it("อ่าน allowlist แบบคั่นด้วยจุลภาค ตัดช่องว่าง และเป็นตัวพิมพ์เล็ก", () => {
    const env = parseServerEnv({
      ...BASE_ENV,
      EMAIL_ALLOWLIST: " Me@Example.com, @demo.example.com ,",
      LINE_ALLOWLIST: "U1, U2",
    });
    expect(env.EMAIL_ALLOWLIST).toEqual(["me@example.com", "@demo.example.com"]);
    expect(env.LINE_ALLOWLIST).toEqual(["U1", "U2"]);
  });

  it("ข้อความ error ไม่แสดงค่าของ secret", () => {
    try {
      parseServerEnv({ ...BASE_ENV, MANAGE_TOKEN_SECRET: "short-secret-value" });
      expect.unreachable();
    } catch (error) {
      expect(String(error)).not.toContain("short-secret-value");
    }
  });
});

describe("withAllowlist: โหมด live ส่งได้เฉพาะ allowlist", () => {
  it("อีเมลที่ไม่อยู่ใน allowlist ไม่ถูกส่งออกไปเลย", async () => {
    const fetchFn = fakeFetch();
    const sender = withAllowlist(
      createResendSender({ apiKey: "re_test", from: "Demo <demo@example.com>", fetch: fetchFn }),
      ["allowed@example.com"],
      "EMAIL",
    );
    const result = await sender.send({ ...email, to: "stranger@example.org" }, { now: NOW });
    expect(result).toEqual({
      ok: false,
      retryable: false,
      blocked: true,
      error: "NOT_IN_ALLOWLIST",
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("อีเมลใน allowlist (ทั้งที่อยู่เต็มและทั้งโดเมน ไม่สนตัวพิมพ์) ส่งได้", async () => {
    const fetchFn = fakeFetch();
    const sender = withAllowlist(
      createResendSender({ apiKey: "re_test", from: "Demo <demo@example.com>", fetch: fetchFn }),
      ["allowed@example.com", "@demo.example.com"],
      "EMAIL",
    );
    expect(await sender.send({ ...email, to: "Allowed@Example.com" }, { now: NOW })).toEqual({
      ok: true,
    });
    expect(await sender.send({ ...email, to: "x@demo.example.com" }, { now: NOW })).toEqual({
      ok: true,
    });
    // โดเมนที่แค่ลงท้ายเหมือนกันไม่นับ
    expect(
      await sender.send({ ...email, to: "x@evildemo.example.com" }, { now: NOW }),
    ).toMatchObject({
      blocked: true,
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("LINE userId ที่ไม่อยู่ใน allowlist ไม่ถูกส่ง", async () => {
    const fetchFn = fakeFetch();
    const sender = withAllowlist(
      createLineSender({ channelAccessToken: "line_test", fetch: fetchFn }),
      ["Uallowedallowedallowedallowed0001"],
      "LINE",
    );
    expect(await sender.send({ ...line, to: "Ustranger" }, { now: NOW })).toMatchObject({
      blocked: true,
    });
    expect(await sender.send(line, { now: NOW })).toEqual({ ok: true });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("allowlist ว่างในโหมด live ไม่ส่งให้ใครเลย", async () => {
    const fetchFn = fakeFetch();
    const sender = withAllowlist(
      createResendSender({ apiKey: "re_test", from: "Demo <demo@example.com>", fetch: fetchFn }),
      [],
      "EMAIL",
    );
    expect(await sender.send(email, { now: NOW })).toMatchObject({ blocked: true });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("createSenders", () => {
  it("ค่าเริ่มต้น (mock) ไม่เรียก fetch เลย", async () => {
    const fetchFn = fakeFetch();
    const prisma = { mockMessage: { create: vi.fn(async () => ({})) } };
    const senders = createSenders(parseServerEnv(BASE_ENV), prisma as never, fetchFn);
    expect(await senders.EMAIL.send(email, { now: NOW })).toEqual({ ok: true });
    expect(await senders.LINE.send(line, { now: NOW })).toEqual({ ok: true });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(prisma.mockMessage.create).toHaveBeenCalledTimes(2);
  });

  it("โหมด live ห่อด้วย allowlist เสมอ", async () => {
    const fetchFn = fakeFetch();
    const env = parseServerEnv({
      ...BASE_ENV,
      EMAIL_MODE: "live",
      RESEND_API_KEY: "re_test",
      EMAIL_FROM: "Demo <demo@example.com>",
      EMAIL_ALLOWLIST: "allowed@example.com",
      LINE_MODE: "live",
      LINE_CHANNEL_ACCESS_TOKEN: "line_test",
    });
    const senders = createSenders(env, {} as never, fetchFn);
    expect(
      await senders.EMAIL.send({ ...email, to: "other@example.com" }, { now: NOW }),
    ).toMatchObject({
      blocked: true,
    });
    expect(await senders.LINE.send(line, { now: NOW })).toMatchObject({ blocked: true });
    expect(await senders.EMAIL.send(email, { now: NOW })).toEqual({ ok: true });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe("createResendSender", () => {
  it("POST ไปที่ Resend พร้อม Bearer และ Idempotency-Key = id ของงาน", async () => {
    const fetchFn = fakeFetch(200, { id: "email_123" });
    const sender = createResendSender({
      apiKey: "re_test",
      from: "Demo <demo@example.com>",
      fetch: fetchFn,
    });
    expect(await sender.send(email, { now: NOW })).toEqual({ ok: true });

    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(init?.method).toBe("POST");
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBe("Bearer re_test");
    // ใช้ id ของงาน ส่งใหม่หลัง lease หมดจึงได้ key เดิม Resend ไม่ส่งซ้ำภายใน 24 ชม.
    expect(headers.get("idempotency-key")).toBe(email.jobId);
    expect(JSON.parse(String(init?.body))).toEqual({
      from: "Demo <demo@example.com>",
      to: ["allowed@example.com"],
      subject: email.subject,
      html: email.html,
      text: email.text,
    });
  });

  it.each([
    [429, true],
    [500, true],
    [503, true],
    [400, false],
    [403, false],
    [422, false],
  ])("HTTP %i → retryable = %s และ error ไม่มีเนื้อหาจากผู้ให้บริการ", async (status, retryable) => {
    const fetchFn = fakeFetch(status, { message: "allowed@example.com is invalid" });
    const sender = createResendSender({
      apiKey: "re_test",
      from: "Demo <demo@example.com>",
      fetch: fetchFn,
    });
    const result = await sender.send(email, { now: NOW });
    expect(result).toEqual({ ok: false, retryable, error: `resend:HTTP_${status}` });
  });

  it("เครือข่ายล่มถือว่าลองใหม่ได้", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => {
      throw new TypeError("fetch failed");
    });
    const sender = createResendSender({
      apiKey: "re_test",
      from: "Demo <demo@example.com>",
      fetch: fetchFn,
    });
    expect(await sender.send(email, { now: NOW })).toEqual({
      ok: false,
      retryable: true,
      error: "resend:NETWORK",
    });
  });
});

describe("createLineSender", () => {
  it("push ข้อความตัวอักษรผ่าน Messaging API พร้อม X-Line-Retry-Key เป็น id ของงาน", async () => {
    const fetchFn = fakeFetch(200, { sentMessages: [{ id: "1" }] });
    const sender = createLineSender({ channelAccessToken: "line_test", fetch: fetchFn });
    expect(await sender.send(line, { now: NOW })).toEqual({ ok: true });

    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe("https://api.line.me/v2/bot/message/push");
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBe("Bearer line_test");
    expect(headers.get("x-line-retry-key")).toBe(line.jobId);
    expect(JSON.parse(String(init?.body))).toEqual({
      to: line.to,
      messages: [{ type: "text", text: line.text }],
    });
  });

  it("409 (retry key นี้ถูกรับไปแล้ว) ถือว่าส่งสำเร็จ ไม่ส่งซ้ำ", async () => {
    const sender = createLineSender({ channelAccessToken: "line_test", fetch: fakeFetch(409) });
    expect(await sender.send(line, { now: NOW })).toEqual({ ok: true });
  });

  it("429 ลองใหม่ได้ ส่วน 400 ไม่ได้", async () => {
    const s429 = createLineSender({ channelAccessToken: "t", fetch: fakeFetch(429) });
    const s400 = createLineSender({ channelAccessToken: "t", fetch: fakeFetch(400) });
    expect(await s429.send(line, { now: NOW })).toEqual({
      ok: false,
      retryable: true,
      error: "line:HTTP_429",
    });
    expect(await s400.send(line, { now: NOW })).toEqual({
      ok: false,
      retryable: false,
      error: "line:HTTP_400",
    });
  });
});
