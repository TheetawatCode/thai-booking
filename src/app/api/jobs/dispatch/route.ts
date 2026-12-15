/**
 * POST /api/jobs/dispatch: ตัวกระตุ้นจาก GitHub Actions ทุก 15 นาที (.github/workflows/notify.yml)
 * หรือ cron ภายนอก ต้องมี Authorization: Bearer $CRON_SECRET (Spec §9.2–9.3)
 */
import { systemClock } from "@/server/clock";
import { getPrisma } from "@/server/db";
import { getServerEnv } from "@/server/env";
import { createSenders, dispatchDueJobs, isCronAuthorized } from "@/server/notification";

/**
 * Vercel Hobby: ค่าเริ่มต้นและค่าสูงสุดคือ 300 วินาที (Fluid compute) ตั้งไว้ให้ชัด
 * งานต่อรอบ (DISPATCH_BATCH_LIMIT × SEND_TIMEOUT_MS = 200 วินาที) จึงจบก่อนถูกตัด
 * และ lease 5 นาทีไม่หมดระหว่างที่ function ยังทำงาน
 */
export const maxDuration = 300;

export async function POST(request: Request): Promise<Response> {
  const env = getServerEnv();
  if (!isCronAuthorized(request.headers.get("authorization"), env.CRON_SECRET)) {
    return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  const prisma = getPrisma();
  const summary = await dispatchDueJobs({
    prisma,
    clock: systemClock,
    senders: createSenders(env, prisma),
    baseUrl: env.APP_BASE_URL,
  });
  // ตอบเฉพาะจำนวนงาน ไม่มีข้อมูลผู้รับหรือ token
  return Response.json(summary);
}
