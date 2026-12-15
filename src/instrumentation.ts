/** Next.js เรียกครั้งเดียวตอนเริ่มเซิร์ฟเวอร์: ตรวจ env ถ้าไม่ครบ (เช่น MANAGE_TOKEN_SECRET) แอปไม่เริ่ม */
export async function register() {
  if (process.env["NEXT_RUNTIME"] === "nodejs") {
    const { getServerEnv } = await import("./server/env");
    getServerEnv();
  }
}
