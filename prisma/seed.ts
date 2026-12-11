// seed ข้อมูลร้านจริงจะเพิ่มใน M3 ตอนนี้แค่ยืนยันว่าต่อฐานข้อมูลได้
import { createPrismaClient } from "../src/server/db";

async function main() {
  const prisma = createPrismaClient();
  try {
    await prisma.$queryRaw`SELECT 1`;
    console.log("seed: ยังไม่มีข้อมูลให้ seed (จะเพิ่มใน M3)");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
