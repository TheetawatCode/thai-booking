// pnpm db:seed — ร้านรอบ 1 (lawan-atelier, court-one, puifai-pet) และบัญชี Demo รันซ้ำได้
import { createPrismaClient } from "../src/server/db";
import { seedDemo } from "../src/server/seed";

async function main() {
  const prisma = createPrismaClient();
  try {
    await seedDemo(prisma);
    console.log("seed: เสร็จแล้ว (3 ร้านรอบ 1 + บัญชี Demo)");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
