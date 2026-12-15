/**
 * Next.js เรียกครั้งเดียวตอนเริ่มเซิร์ฟเวอร์: ตรวจ env ด้วย Zod (src/server/env.ts)
 * ถ้าไม่ครบหรือผิด (เช่น MANAGE_TOKEN_SECRET สั้นกว่า 32 ไบต์) ให้ปิด process ทันที
 * แทนที่จะปล่อยเซิร์ฟเวอร์ค้างไว้แล้วตอบ 500 ทุกคำขอ
 */
export async function register() {
  if (process.env["NEXT_RUNTIME"] !== "nodejs") return;
  const { getServerEnv } = await import("./server/env");
  try {
    getServerEnv();
  } catch (error) {
    // ข้อความมีแค่ชื่อตัวแปรและวิธีแก้ ไม่มีค่าของ secret
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
