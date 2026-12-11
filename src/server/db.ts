import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";

export function createPrismaClient(connectionString = process.env["DATABASE_URL"]) {
  if (!connectionString) {
    throw new Error("ยังไม่ได้ตั้งค่า DATABASE_URL ให้คัดลอก .env.example เป็น .env แล้วกรอกค่า");
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export function getPrisma(): PrismaClient {
  globalForPrisma.prisma ??= createPrismaClient();
  return globalForPrisma.prisma;
}
