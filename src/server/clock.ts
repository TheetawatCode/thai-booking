import type { Clock } from "@/domain/time";

/** นาฬิกาจริงสำหรับ route handler (domain และเทสต์ใช้ Clock ที่ฉีดเข้าไป) */
export const systemClock: Clock = { now: () => new Date() };
