import { getTestDatabaseUrl } from "./test-database-url";

process.env["DATABASE_URL"] = getTestDatabaseUrl();

// ค่าคงที่สำหรับเทสต์เท่านั้น (ไม่ใช่ secret จริง) เขียนทับค่าในเครื่องเพื่อให้ผลเหมือนกันทุกครั้ง
// และกันไม่ให้เทสต์ไปเรียกผู้ให้บริการจริงถ้าเครื่องตั้งโหมด live ไว้
process.env["MANAGE_TOKEN_SECRET"] = "test-only-manage-token-secret-0123456789abcdef";
process.env["CRON_SECRET"] = "test-only-cron-secret-0123456789abcdef";
process.env["APP_BASE_URL"] = "http://localhost:3000";
process.env["EMAIL_MODE"] = "mock";
process.env["LINE_MODE"] = "mock";
