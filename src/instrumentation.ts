/**
 * Next.js เรียกครั้งเดียวตอนเริ่มเซิร์ฟเวอร์
 * ต้องเขียนเงื่อนไขเป็น `process.env.NEXT_RUNTIME === "nodejs"` ตรงตัว และ import แบบ dynamic
 * bundler จึงตัดโค้ด Node-only (process.exit) ออกจาก bundle ของ Edge ได้ ไม่มีคำเตือนตอน build
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
