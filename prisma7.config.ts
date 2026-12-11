import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // ไม่ใช้ env() เพราะ `prisma generate` (postinstall) ต้องรันได้แม้ยังไม่มี DATABASE_URL
    url: process.env["DATABASE_URL"],
  },
});
