# thai-booking

> **⚠️ เว็บไซต์สาธิต (Demo) · งาน Portfolio**
> ทุกธุรกิจ ผู้ให้บริการ ลูกค้า อีเมล และเบอร์โทรในระบบเป็น **ข้อมูลสมมติทั้งหมด** ไม่ใช่ร้านหรือบุคคลจริง และไม่มีการรับชำระเงิน

แพลตฟอร์มจองคิวออนไลน์แบบหลายร้าน (multi-tenant) ที่แต่ละร้านมีธีม บริการ และกฎการจองของตัวเอง
จุดเด่นคือตรรกะเวลา การกันจองซ้อนระดับฐานข้อมูล และการแจ้งเตือนตามเวลา พร้อมเทสต์ครบทุกชั้น

[![CI](https://github.com/TheetawatCode/thai-booking/actions/workflows/ci.yml/badge.svg)](https://github.com/TheetawatCode/thai-booking/actions/workflows/ci.yml)

สถานะ: กำลังพัฒนา ดูลำดับงานใน [`docs/MILESTONES.md`](docs/MILESTONES.md) และความต้องการใน [`docs/SPEC.md`](docs/SPEC.md)

## สแตก

| ส่วน      | เลือกใช้                                                               |
| -------- | -------------------------------------------------------------------- |
| เฟรมเวิร์ก | Next.js (App Router) + TypeScript `strict`                           |
| สไตล์     | Tailwind CSS v4 (CSS variables ต่อร้าน)                                |
| ฐานข้อมูล  | PostgreSQL + Prisma (driver adapter `pg`)                            |
| เวลา     | `date-fns` + `@date-fns/tz` (เขตเวลา `Asia/Bangkok`, แสดงวันเป็น พ.ศ.) |
| เทสต์     | Vitest (unit + integration กับ Postgres จริง), Playwright, axe-core    |
| CI       | GitHub Actions: lint → typecheck → unit → integration → e2e          |
| โฮสต์     | Vercel + Neon                                                        |

## รันในเครื่อง

ต้องมี Node.js 24 ขึ้นไป, pnpm และ Docker

```bash
cp .env.example .env          # ค่าเริ่มต้นชี้ไปที่ Postgres ใน docker compose (พอร์ต 5433)
pnpm install                  # สร้าง Prisma Client ให้อัตโนมัติ
docker compose up -d db       # Postgres 17 พร้อมฐานข้อมูล thai_booking และ thai_booking_test
pnpm db:migrate && pnpm db:seed
pnpm dev                      # http://localhost:3000
```

### คำสั่งตรวจคุณภาพ (ต้องผ่านทั้งหมดก่อนเปิด PR)

```bash
pnpm lint && pnpm typecheck
pnpm test:unit                       # Vitest: src/domain/**
pnpm test:int                        # Vitest + Postgres จริง (DATABASE_URL_TEST)
pnpm exec playwright install chromium webkit   # ครั้งแรกครั้งเดียว
pnpm test:e2e                        # Playwright: Pixel 7, iPhone 14, Desktop Chrome
```

## โครงสร้าง

```
src/domain/        ตรรกะล้วน (เวลา, slot, policy, เครื่องสถานะ)
src/server/        services, repositories, auth, การเชื่อมต่อฐานข้อมูล
src/app/           routes ของ Next.js
prisma/            schema, migrations, seed
tests/integration/ tests/e2e/
docs/              SPEC, MILESTONES, DECISIONS
```
