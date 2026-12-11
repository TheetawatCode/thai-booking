# CLAUDE.md — thai-booking

แพลตฟอร์มจองคิวออนไลน์แบบหลายร้าน (งาน Portfolio สาธิต ข้อมูลทั้งหมดเป็นข้อมูลสมมติ)
อ่าน `docs/SPEC.md` (ความต้องการ) และ `docs/MILESTONES.md` (ลำดับงาน + เกณฑ์ผ่าน) ก่อนเริ่มงานทุกครั้ง

## วิธีทำงาน
- ทำทีละ milestone ตาม `docs/MILESTONES.md` และห้ามทำงานของ milestone ถัดไปปนมา
- ทำบน branch `m{n}-{slug}` → commit ย่อยที่มีความหมาย → เปิด PR ที่ระบุว่าผ่านเกณฑ์ข้อไหนพร้อมหลักฐาน → รอ CI เขียว → merge
- อัปเดตตาราง "สถานะ" ใน `docs/MILESTONES.md` (สถานะ + ลิงก์ PR) ใน PR ของ milestone นั้นเองก่อน merge (รวมไว้ใน commit อื่นของ PR ได้) ห้ามแยกไปอัปเดตหลัง merge
- ห้าม push ตรงเข้า `main` ห้าม force-push ห้ามปิดหรือข้ามเทสต์เพื่อให้ CI ผ่าน
- ถ้าต้องตัดสินใจเรื่องที่ Spec ไม่ได้กำหนด ให้เลือกทางที่เรียบง่ายที่สุด แล้วจดลง `docs/DECISIONS.md` (วันที่, เรื่อง, ทางเลือก, เหตุผล)
- ถ้าเรื่องนั้นเปลี่ยนขอบเขต เปลี่ยนโมเดลข้อมูลหลัก หรือมีค่าใช้จ่าย ให้หยุดแล้วถามก่อน

## คำสั่ง
```
pnpm dev            # รันในเครื่อง (ต้องเปิด docker compose up -d db ก่อน)
pnpm lint && pnpm typecheck
pnpm test:unit      # Vitest: src/domain/**
pnpm test:int       # Vitest + Postgres จริง (DATABASE_URL_TEST)
pnpm test:e2e       # Playwright (มือถือ + เดสก์ท็อป)
pnpm db:migrate && pnpm db:seed
```
ก่อนเปิด PR ต้องรันทั้งหมดนี้ให้ผ่านในเครื่องก่อน

## โครงสร้าง
```
src/domain/        ตรรกะล้วน (เวลา, slot, policy, เครื่องสถานะ) ห้าม import Prisma/Next
src/server/        services (booking, notification), repositories, auth
src/app/           routes: /, /about, /[tenant], /[tenant]/book, /[tenant]/manage/[token], /admin, /api/jobs/dispatch
src/components/    UI ที่ใช้ร่วมกัน (ใช้ token เชิงความหมายเท่านั้น)
src/themes/        {key}.css: CSS variables ต่อธีม
prisma/            schema, migrations (มี raw SQL สำหรับ exclusion constraint), seed
tests/integration/ tests/e2e/
```

## กฎที่ห้ามละเมิด
1. **เวลา:** ฐานข้อมูลเก็บ `timestamptz` (UTC) ส่วนตรรกะคิดในเขตเวลา `Asia/Bangkok` ผ่าน `@date-fns/tz` และ UI แสดงวันเป็น พ.ศ. ด้วย `th-TH-u-ca-buddhist` ใน `src/domain` ห้ามเรียก `new Date()` หรือ `Date.now()` ให้รับ `Clock` เข้ามาแทน ช่วงเวลาทั้งหมดเป็นแบบ `[start, end)`
2. **กันจองซ้อน:** แหล่งความจริงคือ exclusion constraint `booking_no_overlap` ห้ามลบหรือแก้ให้อ่อนลง และห้ามแทนด้วยการเช็กในโค้ดอย่างเดียว ถ้าเจอ error `23P01` ให้แปลงเป็น `SLOT_TAKEN`
3. **Tenant:** ทุก query ต้องกรองด้วย `tenantId` ที่ได้จาก slug ฝั่งลูกค้า หรือจาก Membership ฝั่งหลังบ้าน ห้ามเชื่อ `tenantId` จาก client
4. **แจ้งเตือน:** สร้าง `NotificationJob` ใน transaction เดียวกับการเปลี่ยนนัดเท่านั้น ห้ามส่งข้อความตรงจาก request handler ค่าเริ่มต้นของ `EMAIL_MODE` และ `LINE_MODE` คือ `mock` ส่วนโหมด `live` ส่งได้เฉพาะ allowlist และห้ามใช้ LINE Notify (ปิดบริการแล้ว)
5. **ความลับ:** ห้าม commit `.env*` (ยกเว้น `.env.example`) และห้าม log token จัดการนัด เบอร์โทร หรืออีเมลแบบเต็ม
6. **เนื้อหา:** ชื่อคน ร้าน เบอร์ อีเมล เป็นข้อมูลสมมติทั้งหมด (เบอร์ใช้ `08X-555-XXXX`, อีเมลใช้ `@example.com`) ร้านสายสุขภาพห้ามมีคำแนะนำทางการแพทย์ คำอ้างผลลัพธ์ หรือช่องกรอกข้อมูลสุขภาพ และทุกหน้าของร้านต้องมี DemoBanner
7. **ธีม:** คอมโพเนนต์ใช้แต่ token เชิงความหมาย (`bg-surface`, `text-primary`, `bg-brand` …) ห้ามใส่ hex หรือสีของ Tailwind ตรงๆ
8. **UI:** ออกแบบให้มือถือมาก่อน (360px) พื้นที่กด ≥ 44px สถานะต้องมีทั้งไอคอนและคำกำกับ ฟอร์มมี label ข้อความ error เป็นภาษาไทยที่บอกวิธีแก้ และตัวหนังสือเนื้อหา ≥ 16px

## เทสต์
- ลงน้ำหนักที่ unit ของ `src/domain` (coverage บรรทัด ≥ 95% / branch ≥ 90%) และตั้งชื่อเทสต์เป็นภาษาไทยที่อธิบายพฤติกรรม เช่น `it('นัดที่จบ 11:00 ไม่ชนกับนัดที่เริ่ม 11:00')`
- integration ใช้ Postgres จริง ห้าม mock Prisma ในเทสต์เรื่องจองซ้อนและสิทธิ์
- เทสต์ที่เกี่ยวกับเวลาต้องใช้นาฬิกาจำลอง และต้องผลลัพธ์เดิมทุกครั้งที่รัน (ห้ามมีเทสต์ที่บางครั้งผ่านบางครั้งไม่ผ่าน)
- เวลาแก้บั๊ก ให้เขียนเทสต์ที่ทำให้บั๊กเกิดก่อน แล้วค่อยแก้

## รูปแบบ commit
`feat(domain): …`, `fix(booking): …`, `test(int): …`, `chore(ci): …` (ภาษาอังกฤษ สั้น บอกว่าเปลี่ยนอะไร)
