# thai-booking — Milestones

ทุก milestone ทำบน branch `m{n}-{slug}` → เปิด PR → อัปเดตตาราง "สถานะ" ท้ายไฟล์นี้ใน PR เดียวกัน → **CI เขียวทั้งหมด** → merge
ใน PR แต่ละอันต้องเขียนว่าผ่านเกณฑ์ข้อไหนแล้ว และแนบหลักฐาน (ผลเทสต์ ภาพหน้าจอ คะแนน Lighthouse)

โมเดลที่แนะนำ: **Opus** สำหรับ M1a, M1b, M2 และ M4 ซึ่งเป็นตรรกะเวลา การกันจองซ้อน และการแจ้งเตือน ส่วน **Sonnet** ใช้กับที่เหลือ
เวลาที่ประเมิน **เป็นแค่การประมาณคร่าวๆ ยังไม่ได้วัดจริง** และรวมเวลาตรวจงานแล้ว

```
งานออกแบบ (ทำคู่ขนาน): D1 Design System → D2 แคนวาสรอบ 1 → D3 รูปภาพรอบ 1
โค้ด:  M0 → M1a → M1b → M2 → M4 → M3 → M5a → M5b → M6a → M6b → M7 (จบรอบ 1 · Demo ออนไลน์) → M7b (LINE จริง) → M8 → M9
                               ▲ M4 ทำก่อน M3 (M3 รอ token จาก D1)  ▲ ต้องมี D2 ก่อนเริ่ม M5a
```

---

## M0 · Scaffold และ CI (Sonnet · 2–3 ชม.)
**ทำ:** สร้างโปรเจกต์ Next.js + TS strict, Tailwind v4, ESLint + Prettier, Prisma + Postgres ในเครื่อง (docker compose), Vitest (โปรเจกต์ `unit` และ `integration`), Playwright (Pixel 7, iPhone 14, Desktop Chrome), GitHub Actions (lint → typecheck → unit → integration ที่ใช้ Postgres service → e2e), `.env.example` และ README ที่ประกาศว่าเป็นงานสาธิต
**เกณฑ์ผ่าน**
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:int` และ `pnpm test:e2e` ผ่านในเครื่องและบน CI
- [ ] มีเทสต์ตัวอย่างอย่างน้อยหนึ่งตัวในแต่ละชั้น (integration ต้องต่อ Postgres จริง)
- [ ] ตั้ง branch protection ของ `main` ให้บังคับ CI เขียว
- [ ] README มีป้ายงานสาธิต วิธีรันในเครื่อง และสแตก

## M1a · Time Engine: พื้นฐานเวลา (Opus · 2–3 ชม.)
**ทำ:** `src/domain/time/` ส่วนแรก ได้แก่ `Clock` (+ นาฬิกาจำลอง), ตัวช่วยเขตเวลา `Asia/Bangkok`, การ format วันเป็น พ.ศ. (ชื่อวันย่อใช้ตารางของเรา), `overlaps` และการคำนวณช่วงเวลา (`intersect`/`subtract`), การรวมเวลาทำการของร้านกับ resource ช่วงพัก วันหยุด และร้านที่ปิดข้ามเที่ยงคืน ทั้งหมดเป็นโค้ดล้วน ห้าม import Prisma
**เกณฑ์ผ่าน**
- [x] เทสต์ครอบกรณีขอบ Spec §6.4 ที่เกี่ยวกับส่วนนี้: ช่วงพักกลางวัน, วันหยุดทั้งวันและครึ่งวัน, ข้ามเดือน/ปี, ร้านปิดหลังเที่ยงคืน (16:00–01:00), การแปลง พ.ศ./ค.ศ., `now` เป็น UTC ของวันก่อนหน้า (23:30 UTC = 06:30 วันถัดไป) และ `[start, end)` (ตั้งชื่อเทสต์เป็นภาษาไทย)
- [x] โค้ด domain ไม่เรียก `new Date()` หรือ `Date.now()` เลย (มีกฎ ESLint กันไว้)

## M1b · Time Engine: slot และสถานะ (Opus · 2–3 ชม.)
**ต้องมีก่อน:** M1a
**ทำ:** `getAvailableSlots` (FIXED, ตัวเลือกที่เปลี่ยนระยะเวลา, MULTI_SLOT, ANY), `canCancel`/`canReschedule` และเครื่องสถานะ
**เกณฑ์ผ่าน**
- [x] เทสต์ครอบกรณีขอบ Spec §6.4 ที่เหลือ: นัดสุดท้ายของวันพอดีเวลาปิด, buffer ที่เลยเวลาปิด, `now` อยู่กลางวัน (จุดที่ผ่านไปแล้วหายไป), ขอบพอดีของ `minLeadMin`
- [x] coverage ของ `src/domain/**` ได้บรรทัด ≥ 95% และ branch ≥ 90% โดย CI ต้องบังคับเกณฑ์นี้
- [x] มี property-based test (fast-check) ว่า slot ที่คืนมาไม่ชนกับนัดเดิมและอยู่ในเวลาทำการเสมอ

## M2 · ข้อมูลและการกันจองซ้อน (Opus · 4–6 ชม.)
**ทำ:** Prisma schema ตาม Spec §5, migration แบบ raw SQL สำหรับ `btree_gist` + `booking_no_overlap`, `createBooking` / `rescheduleBooking` / `transitionStatus` / `cancelBooking` ที่บันทึก `BookingEvent`, การเลือก resource อัตโนมัติเมื่อเลือก ANY, manage token (เก็บ hash) และ optimistic locking ด้วย `version`
**เกณฑ์ผ่าน**
- [x] Integration: ยิง `createBooking` ช่วงเวลาและ resource เดียวกันพร้อมกัน 20 คำขอ แล้วสำเร็จได้ **1 คำขอพอดี** ส่วนอีก 19 ได้ `SLOT_TAKEN` (รัน 10 รอบติดกันต้องผ่านทุกรอบ)
- [x] Integration: กรณี ANY ที่มี resource ว่าง 2 ตัว ยิงพร้อมกัน 3 คำขอ แล้วสำเร็จ 2 ถูกปฏิเสธ 1
- [x] Integration: เลื่อนนัดไปทับนัดอื่นต้องถูกปฏิเสธ และนัดที่ CANCELLED ต้องไม่บังช่วงเวลา
- [x] Integration: ทุกการเปลี่ยนสถานะที่ไม่อยู่ในเครื่องสถานะต้องถูกปฏิเสธ
- [x] `SLOT_TAKEN` คืนเวลาว่างใกล้เคียงกลับมา 3 ช่วง

## M3 · Tenancy, ธีม และ Seed รอบ 1 (Sonnet · 3–4 ชม.)
**ทำ:** route `/[tenant]`, โหลดร้านด้วย slug, `data-theme`, ไฟล์ `src/themes/{admin,salon,court,pet}.css` สำหรับธีม A, B, P, H (token จาก D1: `docs/design/tokens.json`), คอมโพเนนต์พื้นฐาน (Button, Card, StatusBadge ที่มีไอคอนพร้อมคำกำกับ, DemoBanner), หน้า `/` สำหรับเลือกร้าน, หน้า `/about` และ seed ภาษาไทยของ 3 ร้านในรอบ 1 (`lawan-atelier`, `court-one`, `puifai-pet`) พร้อมบัญชี Demo
**เกณฑ์ผ่าน**
- [ ] สลับร้านแล้วธีมเปลี่ยนจริง โดยไม่มีสีตรงๆ ในคอมโพเนนต์ (มีกฎ lint หรือ grep ใน CI)
- [ ] Integration: query ของร้าน A ต้องไม่เห็นข้อมูลของร้าน B
- [ ] `pnpm db:seed` รันซ้ำได้โดยข้อมูลไม่ซ้อน (idempotent)
- [ ] E2E smoke: เปิดหน้าแรกของทั้ง 3 ร้านได้ เห็น DemoBanner และ axe ไม่พบ violation ระดับ serious

## M4 · ระบบแจ้งเตือน (Opus · 4–6 ชม.)
**ทำ:** ตาราง `NotificationJob` ที่สร้างใน transaction เดียวกับนัด, เทมเพลตไทย (อีเมล HTML + LINE Flex/ข้อความ), adapter `mock`/`resend`/`line`, allowlist, `POST /api/jobs/dispatch` (Bearer secret + `SKIP LOCKED` + retry), การยกเลิกงานเดิมและสร้างใหม่เมื่อเลื่อนนัด, workflow `notify.yml` (GitHub Actions ทุก 15 นาที) และฟังก์ชันอ่านข้อความในโหมด mock (`listMockMessages`) ส่วนหน้ากล่องข้อความจำลองย้ายไปทำใน M6a
**ต้องมีก่อน:** M2 (ทำก่อน M3 ได้ ดู `docs/DECISIONS.md` 2569-12-15)
**เกณฑ์ผ่าน**
- [x] Integration ด้วยนาฬิกาจำลอง: จองแล้วได้งานครบตาม Spec §9.1 โดย `sendAt` ถูกต้องตามเวลาไทย
- [x] ถ้าเรียก dispatch ซ้ำ หรือเรียกพร้อมกัน 2 ตัว แต่ละงานต้องถูกส่ง **ครั้งเดียว**
- [x] เลื่อนนัดแล้วงานเตือนเดิมต้องเป็น CANCELLED และงานใหม่มีเวลาตามนัดใหม่ ส่วนการยกเลิกนัดต้องยกเลิกงานเตือนที่ค้างอยู่
- [x] เนื้อหาข้อความมีชื่อร้าน บริการ วันที่ พ.ศ. เวลา และลิงก์จัดการนัด (snapshot test)
- [x] ไม่มี secret ใน repo และโหมด live ส่งได้เฉพาะ allowlist (มีเทสต์ยืนยัน)
- [x] ตรวจโควตาฟรีของ Resend และหน้า pricing ของ LINE อีกครั้ง แล้วจดลง `docs/DECISIONS.md`

## M5a · Flow การจองฝั่งลูกค้า ส่วนแรก (Sonnet · 3–4 ชม.)
**ต้องมีก่อน:** แคนวาส D2 ของรอบ 1 ได้รับอนุมัติแล้ว
**ทำ:** หน้าร้านตามแบบที่เลือก (`docs/design/screens/`: lawan-atelier = L1, court-one = C1, puifai-pet = P1), stepper การจอง (Spec §10 ขั้น 1–5) จนกดยืนยันแล้วเกิดนัดจริงผ่าน `createBooking`, snapshot ราคารวม/ระยะเวลา/ตัวเลือกใน Booking, state ครบ (loading, empty, error, `SLOT_TAKEN`) และหน้าสรุปหลังจองแบบง่าย (`/{tenant}/manage/{token}` อ่านอย่างเดียว)
**เกณฑ์ผ่าน**
- [x] E2E บนมือถือ (Pixel 7 + iPhone 14): จองจนสำเร็จได้ทั้ง 3 ร้าน ได้แก่ซาลอนทั้งแบบเลือกสไตลิสต์เองและ "ไม่ระบุ", คอร์ต 2 ชั่วโมงติดกัน และกรูมมิ่งไซส์ L
- [x] E2E: เคส `SLOT_TAKEN` (มีคนจองตัดหน้าระหว่างกรอกฟอร์ม) แสดงเวลาว่างใกล้เคียง 3 ช่วงและข้อมูลที่กรอกไว้ไม่หาย
- [x] E2E: state ครบ ได้แก่ loading (skeleton), empty (วันที่ไม่มีเวลาว่าง + ปุ่มไปวันว่างถัดไป) และ error (เครือข่ายล่ม ลองอีกครั้งได้)
- [x] Integration: Booking เก็บราคารวมและระยะเวลาตอนจอง (snapshot) ตรงกับ `totalPriceSatang` ของ domain และไม่เปลี่ยนเมื่อแก้ราคาบริการภายหลัง
- [x] ฟอร์มผู้จองทุกช่องมี label และข้อความ error เป็นภาษาไทยที่บอกวิธีแก้ (E2E)
- [x] axe ไม่พบ violation ระดับ serious/critical ในหน้าร้านทั้ง 3 ร้าน ทุกขั้นของ flow และหน้าสรุป

## M5b · Flow การจองฝั่งลูกค้า ส่วนที่สอง (Sonnet · 2–3 ชม.)
**ต้องมีก่อน:** M5a
**ทำ:** ช่อง "หมายเหตุ" ในฟอร์มจอง (`Booking.customerNote` ยาวไม่เกิน 300 ตัวอักษร มี migration และ Zod ตรวจความยาว ใต้ช่องมีข้อความ "ไม่ต้องระบุข้อมูลสุขภาพหรือข้อมูลส่วนตัวที่อ่อนไหว" และแสดงในหลังบ้านใน M6), rate limit ของ endpoint จองและหน้าจัดการนัดต่อ IP (Spec §8), คำนวณข้อความ "เปิดถึง HH:MM" ของหน้าร้านคอร์ตจากเวลาทำการจริงในฐานข้อมูล (ตอนนี้เขียนตรงๆ ในหน้า), ข้อความแจ้ง PDPA ใต้ฟอร์มจองพร้อมลิงก์หน้า `/privacy` (นโยบายความเป็นส่วนตัวของเว็บไซต์สาธิต), หน้ายืนยันเต็มรูปแบบ (.ics + ผูก LINE แบบจำลอง) และหน้า `/{tenant}/manage/{token}` สำหรับดู ยกเลิก และเลื่อนนัด
**เกณฑ์ผ่าน**
- [x] E2E: ลูกค้าเปิดลิงก์จัดการนัดแล้วเลื่อนและยกเลิกได้ ส่วนนัดที่เลย cutoff ต้องเห็นข้อความอธิบายว่าทำไมทำไม่ได้
- [x] ใช้คีย์บอร์ดกรอกฟอร์มจองได้ครบทุกขั้น (E2E)
- [x] หมายเหตุ: กรอกได้ไม่เกิน 300 ตัวอักษร (เกินแล้วเห็นข้อความไทยบอกวิธีแก้), เก็บใน `Booking.customerNote`, มีข้อความเตือนไม่ให้ใส่ข้อมูลสุขภาพ/อ่อนไหวใต้ช่อง (Integration + E2E) และไม่ log ค่านี้
- [x] Rate limit: ยิง `POST /api/bookings` และหน้าจัดการนัดเกินเพดานต่อ IP แล้วได้ 429 พร้อมข้อความไทย (Integration, ใช้นาฬิกาจำลอง)
- [x] "เปิดถึง HH:MM" ในหน้าร้านคอร์ตคำนวณจากเวลาทำการใน DB (เทสต์ unit ของฟังก์ชันคำนวณ รวมกรณีปิดข้ามเที่ยงคืน 16:00–01:00)
- [x] ฟอร์มจองมีข้อความแจ้ง PDPA (ข้อมูลที่เก็บ วัตถุประสงค์ ระยะเวลาเก็บ ช่องทางติดต่อ) และลิงก์ "นโยบายความเป็นส่วนตัว" ที่เปิด `/privacy` ได้โดยข้อมูลที่กรอกไม่หาย (E2E)
- [x] หน้ายืนยันมีปุ่ม "เพิ่มลงปฏิทิน" (.ics) และปุ่มผูก LINE แบบจำลอง
- [x] axe ไม่พบ violation ระดับ serious/critical ในหน้าใหม่ทุกหน้า

## M6a · หลังบ้าน แกนหลัก (Sonnet · 4–5 ชม.)
**ทำ:** Auth.js (Credentials) + Membership/role, หน้า login พร้อมปุ่ม Demo และตัวสลับร้าน, ปฏิทินรายวัน/รายสัปดาห์ (มือถือเป็นรายการ), รายละเอียดนัดพร้อม action ตามเครื่องสถานะ + เลื่อนนัด + BookingEvent, สร้างนัดแทนลูกค้า (walk-in), กล่องข้อความจำลอง (`listMockMessages`) และงานแจ้งเตือนที่ `FAILED` ของร้าน
**เกณฑ์ผ่าน**
- [x] Integration: STAFF และ OWNER ทำ action ได้ตามสิทธิ์ และผู้ใช้ของร้าน A ใช้ action กับร้าน B ไม่ได้ ทั้งผ่าน UI และเรียก action ตรงๆ
- [x] Integration: เลื่อนนัดจากหลังบ้านไปทับนัดอื่นได้ `SLOT_TAKEN`
- [x] E2E: ลูกค้าจองแล้วนัดขึ้นในปฏิทินหลังบ้าน OWNER ยืนยันนัด PENDING ได้ และลูกค้าได้งานแจ้งเตือน "ยืนยันแล้ว" (CONFIRMED)
- [x] E2E: STAFF สร้างนัด walk-in ได้
- [x] ปฏิทินบนมือถือใช้งานได้ (แสดงแบบรายการ)
- [x] หลังบ้านแสดงงานแจ้งเตือนที่ `FAILED` ของร้าน (ช่องทาง เทมเพลต attempts `lastError`) และ Integration: ผู้ใช้ร้าน A ไม่เห็นงาน FAILED/ข้อความของร้าน B
- [x] axe ไม่พบ violation ระดับ serious/critical ในหน้าใหม่ทุกหน้า

## M6b · หลังบ้าน ตั้งค่าร้าน (Sonnet · 3–4 ชม.)
**ทำ:** CRUD บริการ/ตัวเลือก/resource/เวลาทำการ/วันหยุด/policy (Spec §11) ใช้สิทธิ์ `settings.manage` (OWNER เท่านั้น)
**เกณฑ์ผ่าน**
- [ ] Integration: STAFF แก้การตั้งค่าร้านไม่ได้ และผู้ใช้ของร้าน A แก้การตั้งค่าร้าน B ไม่ได้ ทั้งผ่าน UI และเรียก action ตรงๆ
- [ ] E2E: เพิ่มวันหยุดแล้วเวลาว่างฝั่งลูกค้าในวันนั้นหายไป
- [ ] axe ไม่พบ violation ระดับ serious/critical ในหน้าใหม่ทุกหน้า

## M7 · Polish และเปิด Demo รอบ 1 (Sonnet · 4–6 ชม.)
**ต้องมีก่อน:** รูปภาพ D3
**ทำ:** ใส่รูปและ Hero ตามแคนวาส, ไล่ loading/empty/error ให้ครบ, ตั้ง Lighthouse CI, deploy ขึ้น Vercel + Neon, cron รีเซ็ต Demo รายวัน, ตั้ง secret ของ GitHub Actions dispatch, ทำ README ฉบับเต็ม (ภาพหน้าจอ สถาปัตยกรรม วิธีทดสอบ) และ `ASSETS.md`
**เกณฑ์ผ่าน**
- [ ] ผ่านเกณฑ์ Lighthouse และ a11y ตาม Spec §13
- [ ] ลิงก์ Demo สาธารณะเปิดได้ และลูกค้ากับหลังบ้านใช้บัญชี Demo ได้
- [ ] การเตือนนัดทำงานจริงบน Demo ในโหมด mock ภายใน 15–30 นาทีหลังถึงเวลา
- [ ] ใส่ bullet ใน Portfolio และเรซูเม่ได้แล้ว
- [ ] จบ **รอบ 1**

## M7b · LINE จริง (Opus · 6–8 ชม.)
**ต้องมีก่อน:** M7 (ต้องมี URL สาธารณะสำหรับ LIFF endpoint และ webhook) และเจ้าของ repo ตั้งค่าใน LINE Developers แล้ว: provider เดียวที่มี Messaging API channel ของ OA สาธิต + LINE Login channel ที่มี LIFF app (scope `openid`, `profile`, add friend option = normal) รวมถึงลงทะเบียน Reply API ตามเงื่อนไขใหม่ของ LINE ประเทศไทย (มีผล 1 ก.พ. 2570)
**ทำ:** (Spec §9.4, §9.6)
- จองผ่าน LIFF จากเมนู "จองคิว" ใน rich menu: ส่ง ID token มากับคำขอจอง เซิร์ฟเวอร์ตรวจด้วย verify endpoint แล้วตั้ง `contactLineUserId` ใน transaction เดียวกับนัด ปุ่มเพิ่มเพื่อนเมื่อยังไม่เป็นเพื่อน หน้าเว็บปกติยังจองได้เหมือนเดิม
- ผูก LINE ทีหลังจากหน้ายืนยัน/หน้าจัดการนัด (manage token + ID token) แล้วส่งข้อความยืนยันนัดทาง LINE ตอนผูก และคืนงานเตือน LINE ที่ถูกยกเลิกเพราะ `NO_RECIPIENT` ที่ยังไม่ถึงเวลา
- `POST /api/line/webhook` (ตรวจ `X-Line-Signature`): reply "นัดของฉัน" และข้อความต้อนรับตอน follow ใช้ reply เท่านั้น
- adapter `LINE_NOTIFICATION` และ `SMS` แบบ mock (migration เพิ่มค่าใน enum `NotificationChannel`) เป็นช่องทางสำรองของการเตือน 2 ชม. สำหรับนัดที่ไม่ได้ผูก LINE เปิด/ปิดต่อร้าน
**เกณฑ์ผ่าน**
- [ ] Integration: ID token ปลอม หมดอายุ หรือ `aud` ไม่ตรง ถูกปฏิเสธ และ userId มาจาก `sub` ที่ตรวจแล้วเท่านั้น (ไม่รับ userId จาก client)
- [ ] Integration: จองผ่าน LIFF ได้งาน LINE ทันที, ผูกทีหลังได้ข้อความยืนยัน 1 ข้อความและงานเตือนที่ยังไม่ถึงเวลากลับมา PENDING, ผูกซ้ำไม่สร้างงานซ้ำ, นัดที่ยกเลิกแล้วผูกไม่ได้
- [ ] Integration: webhook ที่ลายเซ็นผิดได้ 401 และไม่ทำอะไร, "นัดของฉัน" reply เฉพาะนัดของ userId นั้น และไม่เรียก push
- [ ] Integration: นัดที่ไม่ได้ผูก LINE ได้การเตือน 2 ชม. ทาง `LINE_NOTIFICATION`/`SMS` แบบ mock ตามการตั้งค่าร้าน และโหมด live ของสองช่องทางนี้ไม่มีให้เปิด
- [ ] ทดสอบจริงด้วยบัญชีใน `LINE_ALLOWLIST`: จองผ่าน LIFF แล้วได้ข้อความยืนยันและการเตือนบน LINE และ "นัดของฉัน" ตอบกลับได้ (แนบภาพหน้าจอใน PR)
- [ ] ตรวจเงื่อนไข Reply API และ pricing ของ LINE อีกครั้งก่อนเปิด live แล้วจดลง `docs/DECISIONS.md`

## M8 · ร้านรอบ 2: สปา, ทำเล็บ, ดนตรี (Sonnet · 5–8 ชม.)
**ทำ:** ธีม N, E, S, seed, รูปภาพ (สปาและทำเล็บเป็นภาพถ่าย ส่วนดนตรีเป็นกราฟิก), บริการเสริมแบบ ADDON ของร้านทำเล็บ และตรวจกฎเนื้อหาของร้านสายสุขภาพ (สปา) (การผูก LINE จริงย้ายไป M7b)
**เกณฑ์ผ่าน:** E2E smoke ร้านละ 1 flow, axe ผ่าน, Lighthouse ผ่าน และหน้าสปาไม่มีคำอ้างผลต่อสุขภาพ (ตรวจด้วยรายการคำต้องห้ามใน CI)

## M9 · ร้านรอบ 3: อู่รถ, สตูดิโอ, พิลาทิส, คลินิก (Sonnet · 7–12 ชม.)
**ทำ:** ธีม M, C, K, D และ resource ประเภท BAY/ROOM ร้านพิลาทิสกับคลินิกใช้ภาพประกอบ SVG ส่วนคลินิกมีป้าย "ไม่ใช่สถานพยาบาลจริง" ทุกหน้า
**เกณฑ์ผ่าน:** เหมือน M8 และคลินิกไม่มีช่องข้อมูลสุขภาพในฟอร์ม (มีเทสต์ยืนยัน)

---

## งานออกแบบ (ทำคู่ขนานกับ M0–M4 · M3 ต้องรอ D1)
- **D1 Design System:** token ของธีม A, B, P, H (สี 2 โหมดเฉพาะ P ที่เป็นธีมมืด, typography ไทย, spacing, radius), StatusBadge และ Button แล้วส่งออกเป็นไฟล์ CSS ให้ M3
- **D2 แคนวาส Claude Design รอบ 1:** ร้านละหนึ่งแคนวาส มี Hero 2–3 แบบ หน้าเลือกบริการ หน้าเลือกเวลา หน้ายืนยัน (มือถือก่อน) และตัวอย่างหลังบ้าน 2 หน้า
- **D3 รูปภาพรอบ 1:** สูตรภาพของร้านซาลอน (LAWAN ATELIER) กับรูป 5 รูป สร้างด้วย ChatGPT ตามสูตรใน `ASSETS.md` (เปลี่ยนจาก Higgsfield ดู `docs/DECISIONS.md` 2569-12-17) ส่วนร้านคอร์ตกับกรูมมิ่งเป็น SVG ซึ่งวาดตอน M5

---

## สถานะ
| Milestone | สถานะ | PR | หมายเหตุ |
|---|---|---|---|
| D1 | เสร็จ | [#7](https://github.com/TheetawatCode/thai-booking/pull/7) | token ใน `docs/design/` ส่งเข้า repo พร้อม M3 |
| D2 | เสร็จ | [#7](https://github.com/TheetawatCode/thai-booking/pull/7) | แคนวาสรอบ 1 อนุมัติแล้ว (หน้าแรก: L1, C1, P1) |
| D3 | เสร็จ | [#7](https://github.com/TheetawatCode/thai-booking/pull/7) | รอบ 1 · รูป LAWAN ATELIER 5 ไฟล์ ส่วน SVG ของคอร์ตกับกรูมมิ่งทำใน M5 |
| M0 | เสร็จ | [#1](https://github.com/TheetawatCode/thai-booking/pull/1) | |
| M1a | เสร็จ | [#2](https://github.com/TheetawatCode/thai-booking/pull/2) | |
| M1b | เสร็จ | [#3](https://github.com/TheetawatCode/thai-booking/pull/3) | |
| M2 | เสร็จ | [#4](https://github.com/TheetawatCode/thai-booking/pull/4) | |
| M4 | เสร็จ | [#5](https://github.com/TheetawatCode/thai-booking/pull/5) | ทำก่อน M3 |
| M3 | เสร็จ | [#7](https://github.com/TheetawatCode/thai-booking/pull/7) | ซาลอนเปลี่ยนเป็น LAWAN ATELIER |
| M5a | เสร็จ | [#8](https://github.com/TheetawatCode/thai-booking/pull/8) | หน้าร้าน L1/C1/P1 + flow จอง + SLOT_TAKEN + หน้าสรุปแบบง่าย |
| M5b | เสร็จ | [#9](https://github.com/TheetawatCode/thai-booking/pull/9) | หน้ายืนยัน/จัดการนัด (ดู เลื่อน ยกเลิก), .ics, ผูก LINE จำลอง, หมายเหตุ, PDPA + /privacy, rate limit, เปิดถึง HH:MM |
| M6a | เสร็จ | [#10](https://github.com/TheetawatCode/thai-booking/pull/10) | Auth.js + Membership, ปฏิทินรายวัน/สัปดาห์, รายละเอียดนัด, walk-in, กล่องข้อความจำลอง, งาน FAILED |
| M6b | ยังไม่เริ่ม | | ตั้งค่าร้าน (CRUD) |
| M7 | ยังไม่เริ่ม | | |
| M7b | ยังไม่เริ่ม | | LINE จริง (LIFF + webhook) |
| M8 | ยังไม่เริ่ม | | |
| M9 | ยังไม่เริ่ม | | |
