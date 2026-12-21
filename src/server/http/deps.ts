import type { Clock } from "@/domain/time";
import type { PrismaClient } from "@/generated/prisma/client";

import type { Limiters } from "./limits";

export interface HttpDeps {
  prisma: PrismaClient;
  clock: Clock;
  limiters: Limiters;
  /** โหมด LINE ของแอป (ผูก LINE จำลองใช้ได้เฉพาะ mock) */
  lineMode: "mock" | "live";
}
