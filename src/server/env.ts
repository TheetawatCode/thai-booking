/**
 * ตรวจ environment ฝั่งเซิร์ฟเวอร์ด้วย Zod ตอนเริ่มแอป (src/instrumentation.ts)
 * ค่าไม่ครบหรือผิดรูปแบบ แอปจะไม่ยอมเริ่ม ข้อความ error บอกชื่อตัวแปรและวิธีแก้ แต่ไม่แสดงค่า
 */
import { z } from "zod";

const MIN_SECRET_BYTES = 32;

const secret = (name: string) =>
  z
    .string({ error: `ยังไม่ได้ตั้งค่า ${name} ให้สร้างด้วย: openssl rand -base64 32` })
    .refine((v) => Buffer.byteLength(v, "utf8") >= MIN_SECRET_BYTES, {
      error: `${name} ต้องยาวอย่างน้อย ${MIN_SECRET_BYTES} ไบต์ ให้สร้างด้วย: openssl rand -base64 32`,
    });

/** "a, b ,," → ["a", "b"] */
const csv = (lowercase: boolean) =>
  z
    .string()
    .default("")
    .transform((v) =>
      v
        .split(",")
        .map((s) => (lowercase ? s.trim().toLowerCase() : s.trim()))
        .filter(Boolean),
    );

const mode = z.enum(["mock", "live"]).default("mock");

/** ค่าว่าง ("") ถือว่าไม่ได้ตั้ง เพราะ .env.example ปล่อยช่องว่างไว้ */
const optional = z
  .string()
  .optional()
  .transform((v) => (v === "" ? undefined : v));

export const serverEnvSchema = z
  .object({
    DATABASE_URL: z.string({ error: "ยังไม่ได้ตั้งค่า DATABASE_URL ดูตัวอย่างใน .env.example" }),
    MANAGE_TOKEN_SECRET: secret("MANAGE_TOKEN_SECRET"),
    CRON_SECRET: secret("CRON_SECRET"),
    /** เซ็นเซสชันหลังบ้าน (Auth.js) ถ้าเปลี่ยนค่า ทุกคนต้องเข้าสู่ระบบใหม่ */
    AUTH_SECRET: secret("AUTH_SECRET"),
    /** ใช้สร้างลิงก์จัดการนัดในข้อความ */
    APP_BASE_URL: z
      .url({ error: "APP_BASE_URL ต้องเป็น URL เต็ม เช่น https://thai-booking.example.com" })
      .default("http://localhost:3000")
      .transform((v) => v.replace(/\/+$/, "")),
    EMAIL_MODE: mode,
    LINE_MODE: mode,
    /** อีเมลเต็ม หรือทั้งโดเมนแบบ "@example.com" */
    EMAIL_ALLOWLIST: csv(true),
    /** LINE userId */
    LINE_ALLOWLIST: csv(false),
    RESEND_API_KEY: optional,
    EMAIL_FROM: optional,
    LINE_CHANNEL_ACCESS_TOKEN: optional,
  })
  .superRefine((env, ctx) => {
    if (env.EMAIL_MODE === "live") {
      for (const key of ["RESEND_API_KEY", "EMAIL_FROM"] as const) {
        if (!env[key]) {
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: `EMAIL_MODE=live ต้องตั้ง ${key} (หรือเปลี่ยนกลับเป็น EMAIL_MODE=mock)`,
          });
        }
      }
    }
    if (env.LINE_MODE === "live" && !env.LINE_CHANNEL_ACCESS_TOKEN) {
      ctx.addIssue({
        code: "custom",
        path: ["LINE_CHANNEL_ACCESS_TOKEN"],
        message: "LINE_MODE=live ต้องตั้ง LINE_CHANNEL_ACCESS_TOKEN (หรือเปลี่ยนกลับเป็น LINE_MODE=mock)",
      });
    }
  });

export type ServerEnv = z.output<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (result.success) return result.data;
  const lines = result.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`);
  throw new Error(`ค่า environment ไม่ถูกต้อง แอปจึงไม่เริ่มทำงาน:\n${lines.join("\n")}`);
}

let cached: ServerEnv | undefined;

/** อ่านจาก process.env ครั้งแรกแล้วเก็บไว้ */
export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
