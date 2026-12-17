# thai-booking — Spec v1

> โปรเจกต์ที่ 7 ของ Portfolio · ธีตวัฒน์ (Full-stack Developer)
> Repo: `TheetawatCode/thai-booking` · สถานะเอกสาร: ร่าง v1 (11 ธ.ค. 2569)
> **งานสาธิต:** ทุกธุรกิจ ผู้ให้บริการ ลูกค้า อีเมล และเบอร์โทรในระบบเป็นข้อมูลสมมติทั้งหมด

---

## 1. เป้าหมาย

แพลตฟอร์มจองคิวออนไลน์แบบหลายร้าน (multi-tenant) ที่แต่ละร้านมีธีม บริการ และกฎการจองของตัวเอง
ใช้พิสูจน์ให้ HR ไทยและลูกค้าที่จ้างทำเว็บเห็นว่าทำระบบที่มี **ตรรกะเวลา การกันจองซ้อน และการแจ้งเตือนตามเวลา** ได้จริง และมีเทสต์รองรับ

**Bullet สำหรับเรซูเม่ (เป้าหมายเมื่อจบรอบ 1):**
> พัฒนาแพลตฟอร์มจองคิวออนไลน์แบบหลายร้านค้า ตั้งค่าธีมและกฎการจองแยกต่อร้าน รองรับการคำนวณช่วงเวลาว่าง การป้องกันจองซ้อนระดับฐานข้อมูล การยกเลิก/เลื่อนนัด และการแจ้งเตือนอัตโนมัติทางอีเมลและ LINE พร้อมหลังบ้านจัดการคิว ครอบคลุมด้วย unit, integration และ E2E test บน CI

### ไม่อยู่ในขอบเขต v1
- รับชำระเงิน/มัดจำ
- คลาสกลุ่มที่มีหลายที่นั่งต่อช่วงเวลา (ร้าน 9 ใช้แบบตัวต่อตัวไปก่อน)
- ระบบสมาชิกของลูกค้า (ลูกค้าจัดการนัดผ่านลิงก์ลับ)
- การสมัครเปิดร้านเอง (ร้านถูกสร้างจาก seed)
- หลายภาษา (UI ภาษาไทยอย่างเดียว)

---

## 2. ร้านตัวอย่างและรอบการทำ

| # | slug | ชื่อร้าน (สมมติ) | ประเภท resource | ธีม | สายภาพ | รอบ |
|---|---|---|---|---|---|---|
| 1 | `lawan-atelier` | LAWAN ATELIER (ลาวัลย์ อาเตอลิเย่) · ซาลอนพรีเมียมสำหรับทุกเพศ ย่านหลังสวน–ชิดลม | สไตลิสต์ (คน) | B Ivory Atelier | ภาพถ่าย | 1 |
| 8 | `court-one` | คอร์ทวัน แบดมินตัน | คอร์ต | P Fitness Energy (มืด) | กราฟิก | 1 |
| 5 | `puifai-pet` | ปุยฝ้าย เพ็ทกรูมมิ่ง | ช่างกรูม (คน) | H Sunny Pop | กราฟิก | 1 |
| 2 | `baan-baitoey` | บ้านใบเตย เวลเนส สปา | นักบำบัด (คน) | N Thai Heritage | ภาพถ่าย | 2 |
| 4 | `nell-lounge` | เนลล์ เลานจ์ | ช่าง (คน) | E Blush Beauty | ภาพถ่าย | 2 |
| 6 | `baan-note` | บ้านโน้ต มิวสิก | ครู (คน) | S Coral Navy | กราฟิก | 2 |
| 7 | `changdee-auto` | ช่างดี ออโต้เซอร์วิส | ช่องซ่อม (bay) | M Neo-brutal | กราฟิก | 3 |
| 3 | `filllight-studio` | ฟิลล์ไลท์ สตูดิโอ | ห้องสตูดิโอ | C Studio Ink | ภาพถ่าย | 3 |
| 9 | `somdul-studio` | สมดุล สตูดิโอ | ครู (คน) | K Lavender Mist | ภาพประกอบ | 3 |
| 10 | `lumina-skin` | ลูมิน่า สกิน คลินิก | ห้องหัตถการ | D Mint Fresh | ภาพประกอบ | 3 |

หลังบ้านทุกร้านใช้ธีม **A Navy Clinic** (พื้นขาว · กรมท่า · โคบอลต์ · IBM Plex Sans Thai) ให้เข้าชุดกับ Mini HRIS

---

## 3. ข้อกำหนดทั่วไป

- **มือถือมาก่อน:** ออกแบบที่ความกว้าง 360–430px ก่อน แล้วค่อยขยายไปเดสก์ท็อป ปุ่มหลักอยู่ในระยะนิ้วโป้ง และพื้นที่กดไม่ต่ำกว่า 44×44px
- **วันที่:** แสดงเป็น พ.ศ. ด้วย `Intl.DateTimeFormat('th-TH-u-ca-buddhist', …)` เช่น "พฤ. 10 ธ.ค. 2569"
- **เวลา:** ใช้เขตเวลา `Asia/Bangkok` ในการคิดตรรกะ ส่วนฐานข้อมูลเก็บเป็น `timestamptz` (UTC) ทุกฟิลด์ ห้ามใช้ `new Date()` ตรงๆ ในโค้ด domain ให้รับนาฬิกาผ่าน `Clock` ที่ฉีดเข้ามา
- **สถานะ:** ทุกสถานะมีไอคอนกับคำกำกับเสมอ ไม่บอกด้วยสีอย่างเดียว
- **ตัวหนังสือไทย:** เนื้อหาต้องไม่ต่ำกว่า 16px บนมือถือ, `line-height` 1.6 ขึ้นไป และฟอนต์ต้องรองรับวรรณยุกต์ไม่ให้ซ้อนกัน
- **การเข้าถึง:** ผ่าน WCAG 2.2 AA ทั้งคอนทราสต์ การใช้คีย์บอร์ด focus ring และ label ของฟอร์ม
- **ป้ายงานสาธิต:** ทุกหน้าของร้านมีแถบ "เว็บไซต์สาธิต · ข้อมูลทั้งหมดเป็นข้อมูลสมมติ" และมีหน้า `/about` อธิบายโปรเจกต์
- **ร้านสายสุขภาพ (2, 9, 10):** ห้ามมีคำแนะนำทางการแพทย์ ห้ามอ้างผลลัพธ์ ห้ามภาพก่อน/หลัง ห้ามมีช่องกรอกข้อมูลสุขภาพ และคำอธิบายบริการเป็นแค่ชื่อกับระยะเวลา

---

## 4. สแตก

| ส่วน | เลือกใช้ | หมายเหตุ |
|---|---|---|
| เฟรมเวิร์ก | Next.js (App Router) + TypeScript `strict` | Server Actions / Route Handlers |
| สไตล์ | Tailwind CSS v4 (`@theme` + CSS variables ต่อร้าน) | |
| ฐานข้อมูล | PostgreSQL (Neon free tier) + Prisma | ใช้ raw SQL migration สำหรับ exclusion constraint |
| เวลา | `@date-fns/tz` + `date-fns` | ห้ามใช้ moment |
| Validation | Zod | ใช้ schema ชุดเดียวกันทั้งฝั่งฟอร์มและเซิร์ฟเวอร์ |
| Auth หลังบ้าน | Auth.js (Credentials) | หรือใช้แบบเดียวกับ Mini HRIS เพื่อ reuse โค้ด |
| อีเมล | Adapter: `mock` / `resend` | ตรวจโควตาฟรีล่าสุดตอนทำ M4 |
| LINE | Adapter: `mock` / `line` (Messaging API push + reply), LIFF สำหรับจองใน LINE (M7b) | ดูหัวข้อ 9.4 |
| SMS / LINE notification messages | Adapter `mock` เท่านั้นใน v1 (M7b) | ดูหัวข้อ 9.6 |
| เทสต์ | Vitest (unit + integration), fast-check, Playwright, @axe-core/playwright | |
| CI | GitHub Actions + Postgres service container | |
| โฮสต์ | Vercel Hobby + Neon | |

---

## 5. โมเดลข้อมูล (สรุป)

```
Tenant        id, slug, name, themeKey, timezone('Asia/Bangkok'), resourceLabel('ช่าง'|'คอร์ต'|…),
              bookingPolicy(json), notificationSettings(json), isDemo
Resource      id, tenantId, name, kind(PERSON|ROOM|COURT|BAY), avatarStyle, isActive, sortOrder
Service       id, tenantId, name, description, durationMin, bufferAfterMin, priceSatang?,
              mode(FIXED|MULTI_SLOT), slotStepMin, maxSlots?, isActive
ServiceOption id, serviceId, label('S'|'M'|'L'|'ต่อเจล'…), extraDurationMin, priceDeltaSatang(int, default 0), kind(VARIANT|ADDON)
              -- ราคารวม = priceSatang ของบริการ + Σ priceDeltaSatang ของตัวเลือกที่เลือก (VARIANT = ส่วนต่างจากราคาฐาน, ADDON = ราคาที่บวกเพิ่ม)
ResourceService  resourceId, serviceId            -- resource ไหนทำบริการไหนได้
WorkingHours  id, tenantId, resourceId?, weekday(0-6), opensAt('10:00'), closesAt('20:00'),
              breakStart?, breakEnd?              -- resourceId=null คือเวลาของร้าน
TimeOff       id, tenantId, resourceId?, startsAt, endsAt, reason  -- วันหยุดร้าน/ลางาน
Customer      id, tenantId, name, phone, email?, lineUserId?, note?
              UNIQUE(tenantId, phone)  -- ฟอร์มจองสาธารณะสร้างได้แต่แก้ไม่ได้ แก้ได้เฉพาะ staff
Booking       id, tenantId, resourceId, serviceId, customerId, options(json),
              contactName, contactPhone, contactEmail?,   -- ข้อมูลติดต่อของนัดนี้ (snapshot) การแจ้งเตือนใช้ชุดนี้เสมอ
              contactLineUserId?,                         -- LINE userId ของนัดนี้ (ได้ตอนจองผ่าน LIFF หรือผูกทีหลัง) null = ยังไม่ผูก
              startsAt, endsAt, blockedRange tstzrange,   -- [startsAt, endsAt + buffer)
              status(PENDING|CONFIRMED|COMPLETED|CANCELLED|NO_SHOW),
              manageTokenHash, rescheduleCount, createdVia(CUSTOMER|ADMIN), version
BookingEvent  id, bookingId, type, fromStatus?, toStatus?, actor(CUSTOMER|STAFF|SYSTEM), at, meta
NotificationJob id, tenantId, bookingId, channel(EMAIL|LINE; M7b เพิ่ม LINE_NOTIFICATION|SMS), template, sendAt,
              status(PENDING|SENDING|SENT|FAILED|CANCELLED), attempts, lastError?,
              idempotencyKey UNIQUE, sentAt?, lockedUntil?   -- lockedUntil = lease ของงานที่เป็น SENDING
MockMessage   id, tenantId, bookingId, jobId, channel, template, to(ซ่อนบางส่วน), subject?, html?, text, createdAt
              -- ข้อความที่ "ส่ง" ในโหมด mock สำหรับกล่องข้อความจำลอง (token ในเนื้อหาถูกซ่อน)
StaffUser     id, email, passwordHash, name
Membership    staffUserId, tenantId, role(OWNER|STAFF)
```

**เงินเก็บเป็นสตางค์ (integer)** และ `bookingPolicy` ตรวจด้วย Zod:

```ts
{
  slotIntervalMin: 15,            // ระยะห่างของจุดเริ่มต้นที่แสดงให้เลือก
  minLeadMin: 120,                // จองล่วงหน้าอย่างน้อย
  maxAdvanceDays: 30,             // จองล่วงหน้าได้ไม่เกิน
  cancelCutoffMin: 180,           // ยกเลิกเองได้ถึงก่อนนัดกี่นาที
  rescheduleCutoffMin: 180,
  maxReschedules: 2,
  autoConfirm: true,              // false = เข้าสถานะ PENDING รอร้านยืนยัน
  allowAnyResource: true,         // ให้ลูกค้าเลือก "ไม่ระบุ" ได้
  bufferMayExceedClose: true      // buffer หลังนัดสุดท้ายเลยเวลาปิดได้ (false = ต้องจบภายในเวลาปิด)
}
```

---

## 6. ตรรกะเวลา (Time Engine)

อยู่ใน `src/domain/time/` เป็นโค้ดล้วนที่ไม่แตะฐานข้อมูลและไม่แตะนาฬิกาจริง ทุกฟังก์ชันรับ input ครบแล้วคืนผลลัพธ์ จึงเทสต์ได้ทั้งหมด

### 6.1 การคำนวณช่วงเวลาว่าง
`getAvailableSlots({ tenant, service, options, resourceId | 'ANY', date, now, workingHours, timeOff, existingBookings })`

1. คำนวณระยะเวลารวม = `service.durationMin + Σ option.extraDurationMin` ส่วน `blockedMin` = ระยะเวลารวม + `bufferAfterMin`
2. สร้างกรอบเวลาทำการของวันนั้นในเขตเวลาร้าน โดยหาจุดตัดของเวลาร้าน เวลาของ resource และช่วงพัก แล้วตัด `TimeOff` ออก
3. สร้างจุดเริ่มต้นทุกๆ `slotIntervalMin` นาที โดย **ตัวบริการต้องจบก่อนเวลาปิด** ส่วน buffer หลังนัดสุดท้ายเลยเวลาปิดได้ (ตั้งเป็น config ได้)
4. ตัดจุดที่ `blockedRange` ไปชนกับการจองที่ยังมีผลอยู่ (PENDING หรือ CONFIRMED)
5. ตัดจุดที่อยู่นอกช่วง `[now + minLeadMin, now + maxAdvanceDays]`
6. ถ้าเลือก `ANY` ให้รวมจุดเริ่มต้นของทุก resource ที่ทำบริการนี้ได้ จุดไหนมีอย่างน้อย 1 resource ว่างถือว่าว่าง
7. บริการแบบ `MULTI_SLOT` (คอร์ต) ให้คืนช่วงเวลาที่จองต่อเนื่องได้ 1..`maxSlots` ชั่วโมง

ช่วงเวลาทั้งหมดเป็นแบบครึ่งเปิด `[start, end)` นัดที่จบ 11:00 กับนัดที่เริ่ม 11:00 ไม่ถือว่าชนกัน

### 6.2 กฎยกเลิก/เลื่อน
`canCancel(booking, policy, now)` และ `canReschedule(...)` คืนค่าเป็น `{ ok: true } | { ok: false, reason: 'CUTOFF_PASSED' | 'LIMIT_REACHED' | 'INVALID_STATUS' }` แล้ว UI แปลง reason เป็นข้อความไทย ส่วน staff ข้ามกฎ cutoff ได้ และระบบบันทึกเป็น `BookingEvent`

### 6.3 เครื่องสถานะ
```
PENDING ──confirm──▶ CONFIRMED ──complete──▶ COMPLETED
   │                     │  └──no_show (หลังเวลาเริ่ม)──▶ NO_SHOW
   └──cancel──▶ CANCELLED ◀──cancel──┘
```
- `COMPLETED`, `CANCELLED` และ `NO_SHOW` เป็นสถานะสุดท้าย เปลี่ยนต่อไม่ได้
- กด `complete` หรือ `no_show` ได้หลังเวลาเริ่มนัดเท่านั้น
- การเลื่อนนัดไม่เปลี่ยนสถานะ แต่เปลี่ยน `startsAt/endsAt/blockedRange` และ `rescheduleCount += 1`

### 6.4 กรณีขอบที่ต้องมีเทสต์
นัดสุดท้ายของวันพอดีเวลาปิด, buffer ที่เลยเวลาปิด, ช่วงพักกลางวัน, วันหยุดทั้งวันและครึ่งวัน, การเปลี่ยนเดือนและปี (31 ธ.ค. → 1 ม.ค.), ร้านที่ปิดหลังเที่ยงคืน (สนามแบด 16:00–01:00 ข้ามวัน), `now` อยู่กลางวัน (จุดที่ผ่านไปแล้วหายไป), ขอบพอดีของ `minLeadMin`, การแปลง พ.ศ./ค.ศ. และ `now` ที่เป็นเวลา UTC ของวันก่อนหน้า (เช่น 23:30 UTC = 06:30 วันถัดไปในไทย)

---

## 7. การป้องกันจองซ้อน

**ด่านที่ 1 อยู่ในฐานข้อมูล ซึ่งเป็นแหล่งความจริงสุดท้าย:**
```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "Booking" ADD CONSTRAINT booking_no_overlap
  EXCLUDE USING gist ("resourceId" WITH =, "blockedRange" WITH &&)
  WHERE (status IN ('PENDING','CONFIRMED'));
```
คำขอสองรายการที่เข้ามาพร้อมกันจะมีรายการหนึ่งชน constraint (SQLSTATE `23P01`) เสมอ ไม่ว่าลำดับการทำงานของแอปจะเป็นแบบไหน

**ด่านที่ 2 อยู่ใน service `createBooking`:**
1. ตรวจ input ด้วย Zod แล้วคำนวณช่วงเวลาซ้ำฝั่งเซิร์ฟเวอร์ ไม่เชื่อค่าที่ client ส่งมา
2. ถ้าเลือก `ANY` ให้เรียง resource ที่ว่างตามจำนวนนัดในวันนั้นจากน้อยไปมาก (ถ้าเท่ากันใช้ `sortOrder`) แล้วลอง insert ทีละตัว ถ้าเจอ `23P01` ให้ลองตัวถัดไป
3. ถ้าทุกตัวชนหมด ให้คืน `SLOT_TAKEN` พร้อมช่วงเวลาที่ใกล้ที่สุด 3 ช่วงให้ UI เสนอ

**การเลื่อนนัด:** ใช้ `UPDATE` ใน transaction เดียว constraint จึงกันการเลื่อนไปทับนัดอื่นได้ และตรวจ `version` เพื่อกันกรณีสองคนแก้นัดเดียวกันพร้อมกัน (optimistic locking)

**ฝั่ง UI:** ไม่มีการล็อกช่วงเวลาระหว่างกรอกฟอร์มใน v1 ถ้าตอนยืนยันได้ `SLOT_TAKEN` ให้แสดงหน้า "ช่วงเวลานี้เพิ่งถูกจองไป" พร้อมเวลาว่างใกล้เคียง และข้อมูลที่กรอกไว้ไม่หาย

---

## 8. ลิงก์จัดการนัดของลูกค้า

- หลังจองเสร็จ ระบบสร้าง token 32 ไบต์ (base64url) = `HMAC-SHA256(MANAGE_TOKEN_SECRET, bookingId)` เก็บในฐานข้อมูลเฉพาะ `sha256` และส่ง token จริงไปในอีเมลกับ LINE เท่านั้น dispatcher คำนวณ token ใหม่จาก `bookingId` ตอนส่งข้อความ จึงไม่ต้องเก็บ token ไว้ที่ใดเลย
- `MANAGE_TOKEN_SECRET` ต้องยาวอย่างน้อย 32 ไบต์ ตรวจด้วย Zod ตอนเริ่มแอป (ไม่มีหรือสั้นเกิน แอปไม่เริ่ม) ตอนรับ token ให้หาจาก hash แล้วเทียบกับ token ที่คำนวณใหม่ด้วย `timingSafeEqual` ถ้าเปลี่ยน secret ลิงก์เดิมทั้งหมดใช้ไม่ได้
- URL: `/{tenant}/manage/{token}` ดูนัด ยกเลิก หรือเลื่อนได้ตาม policy
- token จะหมดอายุหลังนัดจบไป 7 วัน และหน้านี้ใส่ `noindex`
- จำกัดอัตราการเรียก (rate limit) ที่ endpoint จองและหน้าจัดการนัดต่อ IP แบบง่าย

---

## 9. การแจ้งเตือน

### 9.1 เหตุการณ์และเทมเพลต (ภาษาไทย)
| เหตุการณ์ | อีเมล | LINE |
|---|---|---|
| จองสำเร็จ (CONFIRMED) หรือได้รับคำขอ (PENDING) | ✓ | ✓ ถ้าผูก LINE แล้ว (จองผ่าน LIFF ผูกทันที; ผูกทีหลังได้ข้อความนี้ตอนผูก) |
| ร้านยืนยันนัด (PENDING → CONFIRMED) | ✓ | ✓ |
| เตือนก่อนนัด 24 ชม. | ✓ | ✓ |
| เตือนก่อนนัด 2 ชม. | – | ✓ |
| เลื่อนนัด | ✓ | ✓ |
| ยกเลิก (โดยลูกค้าหรือร้าน) | ✓ | ✓ |

### 9.2 Outbox + Dispatcher
- ทุกเหตุการณ์จะสร้างแถว `NotificationJob` **ใน transaction เดียวกับการเปลี่ยนแปลงนัด**
- `idempotencyKey = {bookingId}:{template}:{channel}:{startsAt ISO}` ถ้าเลื่อนนัด งานเตือนเดิมจะถูกเปลี่ยนเป็น `CANCELLED` แล้วสร้างงานใหม่ตามเวลาใหม่ ข้อความจึงไม่ซ้ำและไม่ส่งตามเวลาเก่า
- `POST /api/jobs/dispatch` ต้องมี `Authorization: Bearer $CRON_SECRET` จะดึงงานที่ `sendAt <= now` ด้วย `FOR UPDATE SKIP LOCKED` ครั้งละไม่เกิน 20 งาน (ให้ส่งทันภายใน 300 วินาทีของ Vercel Hobby แม้ทุกงานรอจน timeout 10 วินาที) แล้วส่ง ถ้าล้มเหลวจะ retry แบบ backoff สูงสุด 3 ครั้ง (รอ 5, 15, 45 นาที รายละเอียดใน `docs/DECISIONS.md`)
- **lease:** ตอนหยิบตั้ง `status = SENDING` และ `lockedUntil = now + 5 นาที` ถ้า dispatcher ตายกลางทาง รอบถัดไปจะหยิบงาน `SENDING` ที่ `lockedUntil < now` กลับมาส่งใหม่ (`attempts += 1` ใช้ขีดจำกัด retry เดิม ลองครบแล้วเป็น `FAILED`) และบันทึกผลได้เฉพาะ dispatcher ที่ยังถือ lease อยู่
- **กันส่งซ้ำที่ผู้ให้บริการ:** LINE ส่ง `X-Line-Retry-Key` และ Resend ส่ง `Idempotency-Key` เป็น `NotificationJob.id` ทั้งคู่ (เก็บ 24 ชม.) การส่งใหม่หลัง lease หมดจึงไม่ทำให้ลูกค้าได้ข้อความซ้ำ
- งาน LINE ส่งไปที่ `Booking.contactLineUserId` งานอีเมลส่งไปที่ `Booking.contactEmail` ถ้าไม่มีผู้รับตอนส่ง งานจะเป็น `CANCELLED` (`NO_RECIPIENT`)
- งานเตือนที่ dispatcher มาหยิบช้ากว่ากำหนดเกิน 60 นาที (และนัดยังไม่เริ่ม) ยังส่งได้ แต่ถ้านัดเริ่มไปแล้วให้ `CANCELLED`

### 9.3 ตัวกระตุ้นตามเวลา (โฮสต์ฟรี)
- **Vercel Hobby ใช้เป็นตัวหลักไม่ได้:** cron ของแพลนนี้รันได้ไม่เกินวันละครั้ง และเวลาที่รันจริงคลาดได้ถึงประมาณ 59 นาที ไม่พอสำหรับการเตือน 2 ชม. แต่ยังใช้เป็น **cron รีเซ็ตข้อมูล Demo วันละครั้ง** ได้
- **ตัวหลัก:** ใช้ GitHub Actions `schedule` ทุก 15 นาที เรียก `curl` ไปที่ dispatch endpoint (repo เป็น public จึงไม่เสียเงิน) ข้อควรรู้คือ GitHub อาจหน่วงเวลารันในช่วงคนใช้เยอะ จึงออกแบบให้ dispatcher ทนต่อการมาช้าได้ตามข้อ 9.2
- **สำรอง:** ใช้บริการ cron ภายนอกแบบฟรี (เช่น cron-job.org) เรียก endpoint เดียวกัน เปลี่ยนได้โดยไม่ต้องแก้โค้ด
- เทสต์ไม่ใช้ตัวกระตุ้นจริง ให้เรียก `dispatch(now)` ตรงๆ ด้วยนาฬิกาจำลอง

### 9.4 LINE (ตรวจจากแหล่งทางการเมื่อ 11 และ 15 ธ.ค. 2569)
- ส่งผ่าน **Messaging API** ของ LINE Official Account (บริการ LINE Notify ปิดไปตั้งแต่ 31 มี.ค. 2568 ห้ามใช้)
- แพลนไทย: ฟรี 0 บาทได้ 300 ข้อความ/เดือน ซื้อข้อความเพิ่มไม่ได้, Basic 1,280 บาทได้ 15,000 ข้อความ, Pro 1,780 บาทได้ 35,000 ข้อความ (ราคายังไม่รวม VAT 7%) ที่มา: lineforbusiness.com/th
- push นับโควตา ส่วน reply ตอนนี้ไม่นับโควตา **แต่ตั้งแต่ 1 ก.พ. 2570 LINE ประเทศไทยเปลี่ยนเงื่อนไข Reply API:** ใช้ฟรี 25,000 ข้อความ/เดือนหลังลงทะเบียนตามขั้นตอนของ LINE (ลิงก์ลงทะเบียนยังไม่ประกาศ) เกินนั้นแพลน Unlimited 5,000 บาท/เดือน (lineforbusiness.com/th/news/20261030-WJF) ต้องตรวจและลงทะเบียนก่อนเปิด M7b แบบ live
- **แผนสำหรับ Demo:** ค่าเริ่มต้นคือ `LINE_MODE=mock` (บันทึกลงตาราง + แสดงในหน้า "กล่องข้อความจำลอง" ของหลังบ้าน) ถ้าตั้ง `LINE_MODE=live` ระบบจะ push ได้เฉพาะ `userId` ที่อยู่ใน `LINE_ALLOWLIST` เท่านั้น (บัญชีของเจ้าของ repo) จึงไม่มีวันใช้โควตาเกิน 300

#### การผูก LINE (M7b)
- **ช่องทางหลัก: จองผ่าน LIFF** ลูกค้ากดเมนู "จองคิว" ใน rich menu ของ LINE OA สาธิต (URI action ไปที่ `https://liff.line.me/{liffId}`) LIFF เปิดหน้าเลือกร้าน/stepper เดิมของเว็บ (Spec §10) ภายใน LINE และได้ userId ตอนจอง จึงผูกกับนัดทันทีและได้ข้อความยืนยันทาง LINE เลย
  - LIFF app อยู่ใน LINE Login channel ที่เลือก scope `openid` (และ `profile` สำหรับ `liff.getFriendship()`) และเปิด **add friend option** (`bot_prompt=normal` แสดงตัวเลือกเพิ่มเพื่อนในหน้าขอความยินยอม) ลูกค้าที่ไม่ได้เพิ่มเพื่อนจะไม่ได้รับ push จึงให้หน้า LIFF แสดงปุ่ม "เพิ่มเพื่อนเพื่อรับการแจ้งเตือน" (`liff.requestFriendship()`) ถ้า `friendFlag = false`
  - LINE Login channel กับ Messaging API channel **ต้องอยู่ provider เดียวกัน** เพราะ userId ต่างกันในแต่ละ provider (developers.line.biz/en/docs/messaging-api/getting-user-ids)
  - **ห้ามเชื่อ userId จาก client:** หน้า LIFF ส่ง ID token จาก `liff.getIDToken()` มากับคำขอจอง เซิร์ฟเวอร์ตรวจด้วย `POST https://api.line.me/oauth2/v2.1/verify` (`client_id` = channel ID ของ LINE Login) แล้วใช้ `sub` เป็น `contactLineUserId` ใน transaction เดียวกับ `createBooking` (ห้ามส่งค่าจาก `liff.getDecodedIDToken()` หรือ `liff.getContext()` ไปเซิร์ฟเวอร์)
  - Demo ใช้ LINE OA และ LIFF app ตัวเดียวสำหรับทุกร้าน (LIFF เปิดหน้า `/` ให้เลือกร้าน) OA แยกต่อร้านอยู่นอกขอบเขต v1
- **หน้าเว็บปกติยังจองได้เหมือนเดิม** (ไม่ต้องมี LINE) และผูกทีหลังได้จากปุ่ม "รับแจ้งเตือนทาง LINE" ในหน้ายืนยัน/หน้าจัดการนัด ซึ่งเปิด LIFF พร้อม manage token เซิร์ฟเวอร์ตรวจทั้ง token และ ID token ก่อนตั้ง `contactLineUserId` (ในโหมด mock ใช้ปุ่ม "ผูก LINE (จำลอง)" ของ M5)
- **ตอนผูกทีหลัง** (ใน transaction เดียวกับการตั้ง `contactLineUserId`):
  1. สร้างข้อความยืนยันนัดทาง LINE ตามสถานะปัจจุบัน (`BOOKED`/`REQUESTED`) ส่งทันที เพราะตอนจองยังไม่ผูก จึงไม่มีงาน LINE ทันทีให้ส่ง (M4 สร้างงาน LINE ทันทีเฉพาะเมื่อผูกแล้ว)
  2. งานเตือน LINE ที่ยัง PENDING ใช้ได้เลยโดยไม่ต้องทำอะไร ส่วนงานเตือน LINE ที่ถูก `CANCELLED` ด้วย `NO_RECIPIENT` และ `sendAt` ยังไม่ผ่าน (กรณีที่จะมีในอนาคต) กลับเป็น PENDING
  3. นัดที่ยกเลิก/จบไปแล้วผูกไม่ได้
- **Webhook** `POST /api/line/webhook`: ตรวจ `X-Line-Signature` (HMAC-SHA256 ด้วย channel secret) ก่อนทุกอย่าง ตอบ 200 เร็ว และใช้ reply เท่านั้น (ไม่ใช้ push) ใน webhook
  - ข้อความ "นัดของฉัน" (หรือปุ่ม rich menu แบบ postback) → reply รายการนัดที่ยังมีผล (PENDING/CONFIRMED, ยังไม่เริ่ม) ของ `source.userId` ทุกร้าน สูงสุด 5 นัด พร้อมลิงก์จัดการนัด (token คำนวณใหม่จาก bookingId)
  - follow event → reply ข้อความต้อนรับและวิธีจอง (follow event มี reply token)
  - reply token ใช้ได้ครั้งเดียว และควรใช้ภายใน 1 นาทีหลังรับ webhook


### 9.5 อีเมล
ใช้ `EMAIL_MODE=mock|live` และ adapter `resend` ในโหมด mock ระบบจะแสดงตัวอย่างอีเมลแบบ HTML ได้ที่หลังบ้าน ถ้าจะเปิดโหมดจริงใน Demo ให้ส่งได้เฉพาะโดเมนหรือที่อยู่ใน allowlist เท่านั้น

### 9.6 ช่องทางตามเบอร์โทร: LINE notification messages และ SMS (mock เท่านั้นใน v1, M7b)
- เพิ่ม channel `LINE_NOTIFICATION` (LINE notification messages ส่งถึงผู้ใช้ LINE ตามเบอร์โทร ไม่ต้องเป็นเพื่อนกับ OA) และ `SMS` ใน adapter แบบ `mock` เท่านั้น ใช้ `Booking.contactPhone` (ซ่อนบางส่วนในกล่องข้อความจำลองเช่น `08X-XXX-1234`)
- ใช้เป็นช่องทางสำรองของ **การเตือน 2 ชม.** สำหรับนัดที่ไม่ได้ผูก LINE (ลำดับ: LINE push ถ้าผูก → LINE notification message → SMS) และเปิด/ปิดต่อร้านใน `notificationSettings`
- **ยังไม่มีโหมด live** เหตุผล (ตรวจ 15 ธ.ค. 2569 จาก developers.line.biz/en/docs/partner-docs/line-notification-messages):
  - LINE notification messages ใช้ได้กับ OA ในญี่ปุ่น ไทย และไต้หวัน แต่ **ต้องเป็นนิติบุคคลที่ยื่นขอใช้งานผ่านฝ่ายขายหรือ Sales partner ของ LINE** (ไม่ใช่แค่ Verified Account), แบบ flexible ต้องผ่าน UX review, ห้ามใช้เพื่อโฆษณา, ผู้รับต้องยินยอมในแอป LINE (ถ้ายังไม่ตั้งค่า LINE จะถามและลบข้อความถ้าไม่ยินยอมใน 24 ชม.), เบอร์ส่งเป็น SHA-256 ของรูปแบบ E.164 และคิดเงินตามข้อความที่ส่งถึงจริง
  - SMS มีค่าใช้จ่ายต่อข้อความ ต้องถามเจ้าของโปรเจกต์ก่อนเลือกผู้ให้บริการ (CLAUDE.md)
- ข้อความแจ้ง PDPA ในฟอร์มจอง (§10) ต้องบอกว่าเบอร์โทรอาจใช้ส่งการแจ้งเตือนนัด

---

## 10. ฝั่งลูกค้า

`/` คือหน้า "เลือกร้านตัวอย่าง" แสดงการ์ดทุกร้าน (ร้านที่ยังไม่เปิดแสดงป้าย "เร็วๆ นี้")

`/{tenant}` คือหน้าร้าน ประกอบด้วย Hero บริการเด่น และปุ่ม "จองคิว"

ขั้นตอนการจอง (stepper, มือถือ):
1. เลือกบริการ และตัวเลือก (ถ้ามี) โดยระยะเวลารวมอัปเดตทันที
2. เลือกผู้ให้บริการ หรือ "ไม่ระบุ" (ใช้คำตาม `resourceLabel`)
3. เลือกวันจากแถบเลื่อน 14 วัน แล้วเลือกเวลาจากกริด ถ้าวันนั้นไม่มีเวลาว่างให้แสดง empty state พร้อมปุ่ม "ไปวันว่างถัดไป"
4. กรอกชื่อ เบอร์โทร (รูปแบบไทย 0X-XXXX-XXXX) อีเมล (ไม่บังคับ แต่ถ้าไม่กรอกจะไม่ได้อีเมลแจ้งเตือน) และหมายเหตุ พร้อม **ข้อความแจ้งความเป็นส่วนตัวตาม PDPA** ใต้ฟอร์ม (เก็บข้อมูลอะไร ใช้เพื่อจัดการนัดและส่งการแจ้งเตือน เก็บนานเท่าไร ติดต่อใคร และระบุว่าเป็นเว็บไซต์สาธิต ห้ามใส่ข้อมูลจริง) และลิงก์ "นโยบายความเป็นส่วนตัว" ไปหน้า `/privacy` (เปิดแท็บใหม่ ข้อมูลที่กรอกไม่หาย) ถ้าจองผ่าน LIFF ให้ระบุว่าเก็บ LINE userId ด้วย
5. ตรวจสอบแล้วยืนยัน
6. หน้ายืนยันแสดงสถานะ ลิงก์จัดการนัด ปุ่ม "เพิ่มลงปฏิทิน" (.ics) และปุ่มผูก LINE (M5 เป็นแบบจำลอง, M7b เปิด LIFF จริง; ถ้าจองผ่าน LIFF แสดงว่าผูกแล้ว)

ต้องมี state ครบ: loading แบบ skeleton, empty, error (เครือข่ายล่ม), `SLOT_TAKEN` และ policy ไม่อนุญาต

---

## 11. หลังบ้าน (`/admin`)

- เข้าสู่ระบบ โดยหน้า login มีปุ่ม "ใช้บัญชี Demo" สำหรับ OWNER และ STAFF
- ตัวสลับร้าน (สำหรับผู้ใช้ที่มีหลาย Membership)
- **ปฏิทินรายวัน:** แบ่งคอลัมน์ตาม resource **ปฏิทินรายสัปดาห์:** แยกตาม resource ทีละคน และบนมือถือแสดงเป็นรายการ
- รายละเอียดนัด: เปลี่ยนสถานะ, เลื่อน (ใช้ตัวเลือกเวลาเดียวกับฝั่งลูกค้า แต่ข้าม cutoff ได้) และดูประวัติ `BookingEvent`
- สร้างนัดแทนลูกค้า (walk-in หรือโทรมาจอง)
- จัดการบริการ, ตัวเลือก, resource, เวลาทำการ, วันหยุด และ policy
- กล่องข้อความจำลอง (อีเมล/LINE ที่ระบบ "ส่ง" ในโหมด mock)
- **งานแจ้งเตือนที่ล้มเหลว:** รายการ `NotificationJob` ที่ `FAILED` ของร้าน (ช่องทาง เทมเพลต นัดที่เกี่ยวข้อง จำนวนครั้งที่ลอง `lastError` และเวลา) พร้อมตัวนับบนแดชบอร์ด ผู้รับแสดงแบบซ่อนบางส่วน และสถานะต้องมีไอคอนพร้อมคำกำกับ
- **สิทธิ์:** STAFF ดูนัดและเปลี่ยนสถานะได้ทุกนัดในร้าน แต่แก้การตั้งค่าร้านไม่ได้ ส่วน OWNER ทำได้ทั้งหมด และทุก query ต้องกรองด้วย `tenantId` จาก Membership เสมอ ห้ามเชื่อ `tenantId` จาก client

---

## 12. ธีมและงานออกแบบ

- token ของทุกธีมมาจาก **Design System artifact** (Claude Design) แล้วแปลงเป็น `src/themes/{key}.css` ที่ประกาศ CSS variables ภายใต้ `[data-theme="{key}"]` และ map เข้า `@theme` ของ Tailwind
- คอมโพเนนต์ใช้แต่ token เชิงความหมาย (`bg-surface`, `text-primary`, `bg-brand` …) ห้ามใช้สีตรงๆ
- Hero และหน้าจอหลักของแต่ละร้านออกแบบในแคนวาสของ Claude Design ก่อน แล้วค่อยเขียนโค้ด
- **รูปภาพ:** สายภาพถ่ายใช้ Higgsfield (เครดิตฟรีก่อน) ตาม "สูตรภาพ" ของแต่ละร้าน ไม่มีตัวหนังสือในภาพ ไม่มีใบหน้าคนชัด และร้านสายสุขภาพไม่มีภาพที่สื่อผลลัพธ์ สายกราฟิกใช้ SVG ที่เขียนในโค้ด ส่วนรูปผู้ให้บริการใช้อักษรย่อหรือภาพประกอบ ไม่ใช้ภาพหน้าคนที่ AI สร้าง
- รูปเก็บที่ `public/tenants/{slug}/` ในรูปแบบ AVIF/WebP ไฟล์ Hero ไม่เกิน 150 KB และทุกรูปมีที่มาบันทึกใน `ASSETS.md`

---

## 13. คุณภาพและเกณฑ์ปิดงาน

| ด้าน | เกณฑ์ |
|---|---|
| Unit (`src/domain/**`) | coverage บรรทัด ≥ 95%, branch ≥ 90% และมี property-based test ของ "slot ที่คืนมาไม่ชนกับนัดที่มีอยู่" |
| Integration | ต้องผ่าน: ยิงจองช่วงเดียวกันพร้อมกัน 20 คำขอแล้วสำเร็จได้แค่ 1, การเปลี่ยนสถานะ, สิทธิ์ข้ามร้าน และการสร้างงานแจ้งเตือน |
| E2E (Playwright) | Pixel 7 + iPhone 14 + Desktop Chrome: จองจนยืนยัน → นัดขึ้นในหลังบ้าน → ลูกค้ายกเลิกหรือเลื่อนผ่านลิงก์ → งานแจ้งเตือนถูกต้อง |
| a11y | axe ไม่พบ violation ระดับ serious/critical ในทุกหน้าหลัก |
| Lighthouse (มือถือ) | Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 90 ในหน้าร้านของรอบ 1 |
| CI | ทุก PR ต้องผ่าน lint, typecheck, unit, integration และ e2e ก่อน merge |

---

## 14. ข้อมูล Demo

- แต่ละร้านมี resource 2–4 ตัว บริการ 4–8 รายการ และนัดตัวอย่างย้อนหลัง 7 วันกับล่วงหน้า 14 วันกระจายครบทุกสถานะ
- ชื่อคนไทยสมมติ เบอร์โทรใช้รูปแบบ `08X-555-XXXX` และอีเมลใช้โดเมน `example.com`
- บัญชี Demo: `owner@demo.thai-booking.test` / `staff@demo.thai-booking.test` (รหัสผ่านอยู่ใน README และใช้ได้เฉพาะ Demo)
- cron ของ Vercel วันละครั้งตอน 04:00 น. เวลาไทย (หรือภายในชั่วโมงนั้น) รีเซ็ตข้อมูล Demo และเลื่อนวันของนัดตัวอย่างให้เป็นปัจจุบัน
