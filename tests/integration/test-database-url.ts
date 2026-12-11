import "dotenv/config";

/** คืน URL ของฐานข้อมูลสำหรับเทสต์ และกันไม่ให้เผลอชี้ไปที่ฐานข้อมูลหลัก */
export function getTestDatabaseUrl(): string {
  const url = process.env["DATABASE_URL_TEST"];
  if (!url) {
    throw new Error("ยังไม่ได้ตั้งค่า DATABASE_URL_TEST ให้ดูตัวอย่างใน .env.example");
  }
  if (url === process.env["DATABASE_URL"]) {
    throw new Error("DATABASE_URL_TEST ต้องไม่ใช่ฐานข้อมูลเดียวกับ DATABASE_URL");
  }
  return url;
}
