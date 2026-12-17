# บันทึกการตัดสินใจ (Decisions)

รูปแบบ: วันที่ · เรื่อง · ทางเลือกที่พิจารณา · ที่เลือก · เหตุผล

## 2569-12-11 · โครงสร้างโปรเจกต์
- **ทางเลือก:** แยก repo ทีละร้าน / ทำร้านเดียวก่อน / แพลตฟอร์มเดียวหลายร้าน
- **เลือก:** แพลตฟอร์มเดียวหลายร้าน (multi-tenant) 10 ร้านตัวอย่าง แบ่ง 3 รอบ
- **เหตุผล:** ตรรกะเวลา การกันจองซ้อน และการแจ้งเตือนเขียนและเทสต์ครั้งเดียว และเป็นจุดขายบนเรซูเม่

## 2569-12-11 · ร้านรอบ 1
- **เลือก:** ซาลอน (ธีม B), คอร์ตแบด (ธีม P), กรูมมิ่งสัตว์เลี้ยง (ธีม H); หลังบ้านใช้ธีม A
- **เหตุผล:** ครอบคลุม resource ที่เป็นคน/คอร์ต, การจองหลายชั่วโมง และระยะเวลาตามตัวเลือก; ใช้ภาพถ่ายแค่ร้านเดียว

## 2569-12-11 · ตัวกระตุ้นการแจ้งเตือนตามเวลา
- **ทางเลือก:** Vercel Cron (Hobby) / GitHub Actions schedule / cron ภายนอก
- **เลือก:** GitHub Actions ทุก 15 นาที เรียก `POST /api/jobs/dispatch`; cron ภายนอกเป็นสำรอง; Vercel Cron ใช้รีเซ็ต Demo วันละครั้ง
- **เหตุผล:** Vercel Hobby รัน cron ได้วันละครั้งและคลาดได้ ±59 นาที (vercel.com/docs, ตรวจ 11 ธ.ค. 2569) ไม่พอสำหรับเตือนก่อน 2 ชม.

## 2569-12-11 · LINE
- **เลือก:** Messaging API (push) ผ่าน adapter, ค่าเริ่มต้น `mock`, โหมด `live` ส่งเฉพาะ allowlist
- **เหตุผล:** แพลนฟรีของไทย 300 ข้อความ/เดือน ซื้อเพิ่มไม่ได้ (lineforbusiness.com/th, ตรวจ 11 ธ.ค. 2569); push นับโควตา ส่วน reply ไม่นับ; LINE Notify ปิดบริการแล้ว
- **ต้องตรวจซ้ำ:** ก่อนเปิดโหมด live (M4/M8)

## 2569-12-11 · รูปภาพ
- **เลือก:** Higgsfield เครดิตฟรีก่อน (รอบ 1 ใช้เฉพาะร้านซาลอน ~5 รูป); ร้านอื่นในรอบ 1 เป็นกราฟิก SVG
- **เหตุผล:** เครดิตฟรี 10 เครดิต ≈ 13 รูปที่ 0.75 เครดิต/รูป พอสำหรับรอบ 1; ตัดสินใจเรื่องจ่ายเงินตอนรอบ 2–3

## 2569-12-11 · เวอร์ชัน Prisma (M0)
- **ทางเลือก:** Prisma 8 (tag `latest` บน npm ตอนนี้เป็น `8.0.0-rc.42`) / Prisma 7.10.1 (stable ล่าสุด)
- **เลือก:** Prisma 7.10.1 + driver adapter `@prisma/adapter-pg`, generator `prisma-client` ส่งออกไปที่ `src/generated/prisma` (ไม่ commit), ไฟล์ตั้งค่าชื่อ `prisma7.config.ts` ตามค่าเริ่มต้นของ `prisma init` รุ่นนี้
- **เหตุผล:** ไม่ใช้รุ่น RC กับงานที่ต้องให้ CI เสถียร ค่อยอัปเกรดเมื่อ 8 ออกเป็น stable

## 2569-12-11 · Postgres ในเครื่องและเวอร์ชัน Node (M0)
- **เลือก:** docker compose ใช้ `postgres:17-alpine` เปิดพอร์ต **5433** และสร้างฐานข้อมูล `thai_booking_test` ให้อัตโนมัติ; CI ใช้ Node 24 (LTS), `engines.node >= 24`
- **เหตุผล:** เครื่องนักพัฒนามักมี Postgres ฟังพอร์ต 5432 อยู่แล้ว; แยกฐานข้อมูลเทสต์เพื่อไม่ให้ integration test ล้างข้อมูล dev

## 2569-12-11 · ชื่อวันแบบย่อขึ้นกับเวอร์ชัน ICU (บันทึกไว้ให้ M1)
- **พบ:** `Intl.DateTimeFormat('th-TH-u-ca-buddhist', { weekday: 'short' })` บน Node 26 (ICU 79.1) ได้ "พฤหัส" ไม่ใช่ "พฤ." ตามตัวอย่างใน Spec §3 ส่วน `weekday: 'narrow'` ได้ "พฤ"
- **ผลต่อ M0:** เทสต์ตัวอย่างตรวจแค่ วัน เดือน ปี พ.ศ. (ไม่ตรวจชื่อวัน) เพื่อให้ผลเหมือนกันทุกเวอร์ชัน Node
- **ต้องตัดสินใจใน M1:** ใช้ตารางชื่อวันย่อของเราเอง หรือยอมรับรูปแบบตาม ICU

## 2569-12-13 · ชื่อวันแบบย่อใช้ตารางของเราเอง (M1a)
- **ทางเลือก:** ใช้ผลจาก ICU (`weekday: 'short'` ได้ "พฤหัส") / ใช้ `weekday: 'narrow'` ("พฤ" ไม่มีจุด) / ตารางคงที่ของเราเอง
- **เลือก:** ตารางคงที่ `อา. จ. อ. พ. พฤ. ศ. ส.` (index 0 = อาทิตย์) ใน `src/domain/time/format-th.ts` ส่วน วัน เดือน และปี พ.ศ. ใช้ `Intl.DateTimeFormat('th-TH-u-ca-buddhist')`
- **เหตุผล:** ผลของ ICU เปลี่ยนตามเวอร์ชัน Node ทำให้ UI และเทสต์ไม่คงที่ ตารางของเราตรงกับตัวอย่างใน Spec §3 ("พฤ. 10 ธ.ค. 2569") ทุกเครื่อง

## 2569-12-13 · ความหมายของเวลาทำการ (M1a)
- **เรื่อง:** Spec §5/§6 ไม่ได้กำหนดรายละเอียดของ `WorkingHours` เหล่านี้
- **เลือก:**
  1. weekday 0 = อาทิตย์ … 6 = เสาร์ (ตรงกับตารางชื่อวัน)
  2. `closesAt <= opensAt` แปลว่าปิดวันถัดไป (เช่น 16:00–01:00) ช่วงที่ข้ามเที่ยงคืนนับเป็นของ "วันที่เปิด" และไม่โผล่ซ้ำในวันถัดไป; `closesAt == opensAt` ถือว่าข้อมูลผิดและ throw (ไม่รองรับเปิด 24 ชม. ใน v1)
  3. ช่วงพักที่เวลาน้อยกว่าเวลาเปิด ถือว่าอยู่หลังเที่ยงคืน (เช่น เปิด 16:00 ปิด 02:00 พัก 00:00–00:30)
  4. resource ที่ไม่มีกฎเวลาของตัวเองเลย ใช้เวลาของร้าน; resource ที่มีกฎแล้วแต่ไม่มีกฎของวันนั้น ถือว่าหยุดวันนั้น; ร้านที่ไม่มีกฎของวันนั้นถือว่าปิด (resource เปิดเกินร้านไม่ได้)
  5. วันที่ใช้ชนิด `DateKey` ("YYYY-MM-DD") ตีความตามเขตเวลาของร้าน
- **เหตุผล:** เรียบง่ายที่สุดที่ครอบคลุมสนามแบด 16:00–01:00 และกะแยกเช้า/บ่าย

## 2569-12-13 · ช่วงหลังเที่ยงคืนของ slot เป็นของ "วันที่เปิด" (M1b)
- **เรื่อง:** ร้านที่ปิดหลังเที่ยงคืน (สนามแบด 16:00–01:00) จุดเริ่ม 00:00 และ 00:30 ควรแสดงในวันไหน
- **ทางเลือก:** แสดงในวันตามปฏิทินของจุดเริ่ม (วันอังคาร) / แสดงใน "วันที่เปิด" (วันจันทร์)
- **เลือก:** `getAvailableSlots({ date })` ใช้ `getOpenWindows` ของ `date` ตรงๆ จุดเริ่มหลังเที่ยงคืนของคืนวันจันทร์จึงอยู่ในผลของวันจันทร์ และไม่โผล่ในผลของวันอังคาร (เทสต์ใน `slots.test.ts` หัวข้อ "ร้านที่ปิดหลังเที่ยงคืน")
- **เหตุผล:** ตรงกับที่ลูกค้าคิด ("คืนวันจันทร์") และสอดคล้องกับกติกาเวลาทำการของ M1a ข้อ 2 ทำให้ช่วงเวลาไม่ถูกนับซ้ำสองวัน

## 2569-12-13 · รายละเอียดของ getAvailableSlots ที่ Spec ไม่ได้กำหนด (M1b)
- **เลือก:**
  1. **ตารางจุดเริ่ม:** นับทุก `slotIntervalMin` จากเที่ยงคืนของ "วันที่เปิด" ในเขตเวลาร้าน (ช่วงเปิดที่เริ่ม 10:10 ได้จุดแรก 10:30 เมื่อ interval = 30) แทนการนับจากต้นช่วงเปิดแต่ละช่วง
  2. **ขอบเขตเวลา:** `start >= now + minLeadMin` และ `start <= now + maxAdvanceDays × 24 ชม.` รวมขอบทั้งสองข้าง
  3. **buffer:** ตัวบริการต้องอยู่ในช่วงเปิด ส่วน buffer หลังนัดเลยขอบช่วงเปิดได้ (ทั้งเวลาปิด ช่วงพัก และวันหยุด) เป็นค่าเริ่มต้น ตั้ง `bookingPolicy.bufferMayExceedClose = false` เพื่อบังคับให้ buffer อยู่ในช่วงเปิดด้วย ส่วนการเช็กชนกับนัดเดิมใช้ `[start, end + buffer)` เสมอ ให้ตรงกับ `blockedRange` ของ exclusion constraint
  4. **MULTI_SLOT:** ตัวเลือก n ช่วง (n = 1..`maxSlots`) ยาว `ระยะเวลารวม + (n − 1) × slotStepMin` นาที; ไม่ตั้ง `slotStepMin` ใช้ `durationMin`, ไม่ตั้ง `maxSlots` = 1; คอร์ตใช้ `durationMin = slotStepMin = 60` จึงได้ 1..maxSlots ชั่วโมง จุดเริ่มยังใช้ `slotIntervalMin` ของร้าน
  5. **ตัวเลือก VARIANT/ADDON:** บวก `extraDurationMin` ทุกตัวที่ส่งเข้ามา (การบังคับว่าเลือก VARIANT ได้ตัวเดียวเป็นหน้าที่ของ validation ฝั่ง service)
  6. **ผลลัพธ์:** `{ start, choices: [{ slots, durationMin, end, resourceIds }] }` โดย `resourceIds` คือ resource ที่ว่างสำหรับตัวเลือกนั้น (เรียงตามลำดับ `resources` ที่ส่งเข้ามา) ให้ M2 ใช้เลือก resource เมื่อเป็น ANY; resource ที่ไม่อยู่ใน `resources` ได้ผลว่าง
- **เหตุผล:** ทางที่เรียบง่ายที่สุดที่ทำให้กริดเวลาดูเป็นระเบียบ และให้ผลของโดเมนกับ constraint ในฐานข้อมูลตรงกัน

## 2569-12-13 · กฎยกเลิก/เลื่อน และเครื่องสถานะ (M1b)
- **เลือก:**
  1. cutoff: ทำได้เมื่อ `now <= startsAt − cutoffMin` (ขอบพอดียังทำได้) ใช้ `cancelCutoffMin` กับ `rescheduleCutoffMin` แยกกัน
  2. ลำดับการตรวจ: `INVALID_STATUS` (ต้องเป็น PENDING/CONFIRMED) → `LIMIT_REACHED` (เฉพาะเลื่อน, `rescheduleCount >= maxReschedules`) → `CUTOFF_PASSED`
  3. STAFF (`{ actor: 'STAFF' }`) ข้ามได้เฉพาะ cutoff ไม่ข้ามสถานะและจำนวนครั้งที่เลื่อน
  4. `complete`/`no_show` ทำได้เมื่อ `now >= startsAt` (ตรงเวลาเริ่มพอดีได้) ผลที่ไม่ผ่านคือ `INVALID_TRANSITION` หรือ `NOT_STARTED_YET`
- **เหตุผล:** Spec §6.2–6.3 ไม่ได้ระบุขอบและลำดับ เลือกแบบที่อธิบายกับลูกค้าได้ง่าย ("ยกเลิกได้ถึง 12:00")

## 2569-12-13 · โมเดลข้อมูลและการเขียน Booking (M2)
- **blockedRange:** Prisma ไม่รองรับ `tstzrange` จึงประกาศเป็น `Unsupported("tstzrange")` Prisma client จึงสร้าง Booking ไม่ได้ การเขียนที่แตะ `blockedRange` (สร้าง/เลื่อน/เปลี่ยนสถานะ) อยู่ใน `src/server/booking/repository.ts` เป็น raw SQL ที่กรอง `tenantId` ทุกคำสั่ง
  - ทางเลือกที่ไม่เลือก: generated column จาก `endsAt` + คอลัมน์ `blockedUntil` เพิ่ม (ต้องเพิ่มฟิลด์นอก Spec §5)
- **check constraint เพิ่ม:** `booking_range_consistent` (`lower = startsAt`, `upper >= endsAt`, `[)`, `endsAt > startsAt`), version ≥ 1, rescheduleCount ≥ 0
- **id:** UUID จาก `gen_random_uuid()` ในฐานข้อมูล ให้ raw INSERT ไม่ต้องสร้าง id เอง
- **Customer:** unique `(tenantId, phone)` เก็บเบอร์เป็นตัวเลขล้วน สร้างนัดใช้ `INSERT … ON CONFLICT DO NOTHING` ใน transaction เดียวกับนัด (ลูกค้าเบอร์เดิมได้แถวเดิม **โดยไม่แก้ข้อมูล** ดูหัวข้อ "ข้อมูลติดต่อของนัด" ด้านล่าง)
- **Booking.options:** snapshot `{ slots, items: [{ id, label, kind, extraDurationMin }] }` เลื่อนนัดใช้ resource ตัวเลือก และจำนวนช่วงเดิม ส่วน buffer ใช้ค่าปัจจุบันของบริการ (ตรงกับที่ Time Engine ใช้คำนวณช่วงว่าง)
- **BookingEvent.type:** `CREATED | RESCHEDULED | STATUS_CHANGED` (ยกเลิกคือ STATUS_CHANGED ที่ `toStatus = CANCELLED`) `at`/`createdAt`/`updatedAt` มาจาก `Clock`
- **เหตุผล:** ทางที่เรียบง่ายที่สุดที่ไม่เพิ่มฟิลด์นอก Spec และให้ constraint ในฐานข้อมูลเป็นตัวตัดสิน

## 2569-12-13 · ผลลัพธ์และรายละเอียดของ booking services (M2)
- **รูปแบบผลลัพธ์:** คืน `{ ok: true, … } | { ok: false, code }` แทนการ throw ให้ UI แปลง code เป็นข้อความไทย error ที่ไม่คาดคิด (เช่นฐานข้อมูลล่ม) ยัง throw
- **code:** `INVALID_INPUT` (Zod, ข้อความไทย), `NOT_FOUND` (ร้าน/บริการ/resource/นัดไม่อยู่ในร้านนี้), `ANY_NOT_ALLOWED`, `SLOT_UNAVAILABLE` (ไม่ใช่ช่วงที่ร้านเปิดให้จอง เช่นนอกเวลา ไม่อยู่บนตาราง เลย lead), `SLOT_TAKEN` (ช่วงเปิดให้จองแต่มีคนจองแล้ว พร้อม `alternatives`), `VERSION_CONFLICT` (พร้อม `currentVersion`), `TOKEN_EXPIRED`, และ reason จาก policy/เครื่องสถานะ
- **เวลาว่างใกล้เคียง:** ค้นใน "วันที่เปิด" ตั้งแต่ 1 วันก่อนถึง 7 วันหลังวันที่ขอ ด้วย resource/ANY และจำนวนช่วงเดิม เลือก 3 ช่วงที่ห่างจากเวลาที่ขอน้อยที่สุด (เท่ากันเอาที่เร็วกว่า ไม่รวมเวลาที่ขอ) แล้วเรียงตามเวลา (`nearestStarts` ใน `src/domain/time/nearest.ts`)
- **ANY:** เรียงตามจำนวนนัด PENDING/CONFIRMED ที่เริ่มใน "วันที่เปิด" นั้น → `sortOrder` → ลำดับเดิม (`orderAnyCandidates`) แต่ละตัวลองใน transaction ของตัวเอง
- **optimistic locking:** เลื่อนนัดต้องส่ง `expectedVersion` ส่วนยกเลิก/เปลี่ยนสถานะส่งหรือไม่ก็ได้ แต่ UPDATE ทุกครั้งมี `WHERE version = <ที่อ่านมา>` จึงไม่มี lost update; ทุกการเปลี่ยนแปลง `version += 1`
- **การอ้างถึงนัด:** ลูกค้าใช้ `{ tenantSlug, token }` พนักงานใช้ `{ tenantId, bookingId }` โดย `tenantId` ต้องมาจาก Membership (M6) `transitionStatus` รับเฉพาะแบบพนักงาน
- **manage token:** หมดอายุเมื่อ `now > endsAt + 7 วัน` (ขอบพอดียังใช้ได้) token ที่รูปแบบไม่ใช่ base64url 43 ตัวอักษรตอบ NOT_FOUND โดยไม่ query
- **Zod:** เพิ่ม dependency `zod` 4.x ตามสแตกใน Spec §4

## 2569-12-13 · deadlock ของ exclusion constraint เมื่อยิงพร้อมกัน (M2)
- **พบ:** ยิง ANY พร้อมกันหลายคำขอ บางครั้งได้ `40P01 deadlock detected` แทน `23P01` เพราะ insert ที่ชนกันใน gist exclusion constraint ต่างฝ่ายต่างเห็น tuple ที่ยังไม่ commit ของอีกฝ่ายแล้วรอกัน (ไม่มี speculative insertion แบบ unique index) มีเทสต์ที่ทำให้เกิดซ้ำได้ 5/5 ก่อนแก้
- **ทางเลือก:** retry เมื่อเจอ 40P01 อย่างเดียว (ถูกต้องแต่ช้า แต่ละครั้งรอ `deadlock_timeout` 1 วินาที) / `SERIALIZABLE` / advisory lock ต่อ resource
- **เลือก:** `pg_advisory_xact_lock(7201, hashtext(resourceId))` ก่อนเขียนนัดใน transaction (คำขอที่แย่ง resource เดียวกันเข้าคิว แล้วตัวที่ตามมาได้ 23P01 ทันที) และเก็บ retry 40P01 สูงสุด 5 ครั้งไว้เป็นตาข่ายสำรอง
- **ยังเป็นไปตามกฎข้อ 2:** lock ไม่ได้เช็กการชนเอง ตัวตัดสินยังเป็น `booking_no_overlap` (ลอง drop constraint แล้วเทสต์ยิงพร้อมกันล้มทันที 8 ข้อ)

## 2569-12-13 · ข้อมูลติดต่อของนัด และการจองห้ามแก้ Customer (M2)
- **ปัญหา (พบตอนตรวจ PR #4):** ฟอร์มจองเป็นแบบสาธารณะ แต่เดิม `ON CONFLICT (tenantId, phone) DO UPDATE` เขียนทับชื่อและอีเมลของ Customer เดิม ใครก็ใส่เบอร์คนอื่นพร้อมอีเมลตัวเองได้ แล้วตั้งแต่ M4 จะได้รับอีเมลและลิงก์จัดการนัดของเจ้าของเบอร์ไป
- **ทางเลือก:** ยืนยันเบอร์ด้วย OTP (มีค่าใช้จ่าย/นอกขอบเขต v1) / ไม่ผูก Customer เลย / ผูก Customer ตามเบอร์แต่ห้ามแก้ และเก็บข้อมูลติดต่อแยกต่อนัด
- **เลือก:**
  1. Booking มี `contactName`, `contactPhone`, `contactEmail?` เป็น snapshot ของสิ่งที่ผู้จองกรอกตอนจองนัดนั้น **การแจ้งเตือนใช้ค่าชุดนี้เสมอ** ไม่อ่านจาก Customer
  2. การจองฝั่งลูกค้า (และ `createBooking` ทุกทางใน M2) ใช้ `findOrCreateCustomer`: insert ถ้ายังไม่มี ถ้ามีแล้วใช้ id เดิมโดยไม่ update (รวมถึงไม่เติมอีเมลที่ว่างอยู่) การแก้ข้อมูลลูกค้าเป็นสิทธิ์ของ staff เท่านั้น (M6)
  3. ถ้าอีก transaction เพิ่ง insert เบอร์เดียวกัน `DO NOTHING` จะไม่คืนแถว จึงอ่านด้วยคำสั่ง SELECT ใหม่ (snapshot ใหม่ใน READ COMMITTED) ซึ่งเห็นแถวที่ commit แล้วเสมอ
- **ผลที่ตามมา:** ผู้ที่ใส่เบอร์คนอื่นได้รับแจ้งเตือนเฉพาะนัดที่ตัวเองจองด้วยอีเมลของตัวเอง ส่วนนัดและข้อมูลของเจ้าของเบอร์ไม่เปลี่ยน; Customer.name/email คือข้อมูลจากการจองครั้งแรก (หรือที่ staff แก้) ใช้เป็นข้อมูลอ้างอิงหลังบ้านเท่านั้น
- **migration:** `booking_contact_snapshot` เพิ่มคอลัมน์ NOT NULL โดยไม่มีค่าเริ่มต้น ใช้ได้เพราะตาราง Booking ยังไม่เคยมีข้อมูลจริง (ยังไม่เคย deploy)

## 2569-12-15 · ทำ M4 ก่อน M3
- **เรื่อง:** M3 (ธีมและคอมโพเนนต์) ต้องใช้ token จาก Design System (D1) ซึ่งยังไม่เสร็จ
- **ทางเลือก:** รอ D1 / ทำ M3 ด้วย token ชั่วคราวแล้วแก้ทีหลัง / สลับไปทำ M4 ก่อน
- **เลือก:** สลับลำดับเป็น M2 → M4 → M3 (แก้ใน `docs/MILESTONES.md`)
- **เหตุผล:** M4 ต้องการแค่ M2 (นัดและ transaction) ไม่ต้องใช้ UI หรือธีม จึงทำได้ทันทีโดยไม่สร้างงานที่ต้องรื้อทีหลัง ส่วนหน้ากล่องข้อความจำลองที่เป็น UI ย้ายไป M6 (M4 มีแค่ `listMockMessages`)

## 2569-12-15 · manage token แบบ HMAC (M4)
- **ปัญหา:** ข้อความเตือนส่งหลังจองหลายชั่วโมง แต่ฐานข้อมูลเก็บแค่ sha256 ของ token (Spec §8) dispatcher จึงสร้างลิงก์จัดการนัดไม่ได้
- **ทางเลือก:** token = HMAC จาก secret + bookingId / เก็บ token แบบเข้ารหัสในงาน (เพิ่มคอลัมน์ และ token กู้คืนได้จากฐานข้อมูล + กุญแจ) / สร้าง token ใหม่ทุกข้อความ (ลิงก์ในข้อความก่อนหน้าใช้ไม่ได้)
- **เลือก:** `token = base64url(HMAC-SHA256(MANAGE_TOKEN_SECRET, "manage-token:v1:" + bookingId))` (43 ตัวอักษร/32 ไบต์ รูปแบบเดิม) `bookingId` สร้างฝั่งแอปด้วย `randomUUID()` ก่อน INSERT ฐานข้อมูลยังเก็บเฉพาะ sha256 ตอนรับ token หาจาก hash แล้วเทียบกับ token ที่คำนวณใหม่ด้วย `timingSafeEqual`
- **เงื่อนไข (ตามที่เจ้าของโปรเจกต์กำหนด):** `MANAGE_TOKEN_SECRET` ยาว ≥ 32 ไบต์ (นับไบต์ UTF-8) ตรวจด้วย Zod ใน `src/server/env.ts` ซึ่ง `src/instrumentation.ts` เรียกตอนเริ่มเซิร์ฟเวอร์ ไม่มีหรือสั้นเกินจะ `process.exit(1)` (ทดสอบแล้วว่า `next start` จบด้วย exit code 1) `.env.example` ปล่อยค่าว่างไว้ให้สร้างเอง และ CI ใช้ค่าทดสอบ
- **ผลที่ตามมา:** secret รั่ว = สร้าง token ของทุกนัดได้ (เท่ากับกุญแจของทางเลือกเข้ารหัส) และเปลี่ยน secret = ลิงก์เดิมทั้งหมดใช้ไม่ได้ จึงต้องเก็บ secret ใน Vercel/GitHub secrets เท่านั้น แก้ Spec §8 ให้ตรงแล้ว
- **เพิ่มเติม:** `CRON_SECRET` ใช้กติกา ≥ 32 ไบต์เดียวกัน และ dispatch endpoint เทียบ Bearer ด้วย `timingSafeEqual` (เทียบ sha256 ของทั้งสองค่าเพื่อให้ยาวเท่ากัน)

## 2569-12-15 · ผู้รับ LINE ของนัด (M4)
- **ปัญหา:** Booking ไม่มีช่องเก็บ LINE userId และการแจ้งเตือนห้ามอ่านจาก Customer (หัวข้อ "ข้อมูลติดต่อของนัด" ของ M2)
- **ทางเลือก:** เพิ่ม `Booking.contactLineUserId` / ไม่สร้างงาน LINE จนกว่าจะมีการผูก LINE (M5/M8)
- **เลือก:** เพิ่ม `Booking.contactLineUserId String?` (migration `notifications`) ค่าเป็น null จนกว่าลูกค้าจะผูก LINE หลังจอง (M5 แบบจำลอง, M8 แบบจริง)
  - ข้อความทันที (จองสำเร็จ/ยืนยัน/เลื่อน/ยกเลิก) ทาง LINE สร้างเฉพาะเมื่อผูกแล้ว ณ ตอนนั้น
  - งานเตือนทาง LINE สร้างเสมอ เพราะลูกค้าอาจผูก LINE หลังจอง ถ้าตอนส่งยังไม่ผูก งานเป็น `CANCELLED` (`lastError = NO_RECIPIENT`)
  - อีเมลสร้างเฉพาะนัดที่มี `contactEmail` (Spec §10 ไม่กรอกอีเมลก็ไม่ได้อีเมล)

## 2569-12-15 · รายละเอียดของการแจ้งเตือนที่ Spec ไม่ได้กำหนด (M4)
- **เทมเพลต:** `BOOKED` (CONFIRMED ทันที), `REQUESTED` (PENDING), `CONFIRMED` (ร้านยืนยัน), `REMINDER_24H`, `REMINDER_2H`, `RESCHEDULED`, `CANCELLED` (ใช้ข้อความเดียวไม่ว่าใครยกเลิก) LINE ใช้ข้อความตัวอักษรล้วน ยังไม่ใช้ Flex ทุกข้อความมีบรรทัด "ข้อความนี้มาจากเว็บไซต์สาธิต" เนื้อหาสร้างตอนส่งจากข้อมูลนัดล่าสุด
- **การเตือน:** ตั้งเฉพาะนัดที่ CONFIRMED (นัด PENDING ได้การเตือนเมื่อร้านยืนยัน) และข้ามการเตือนที่ `sendAt <= now` ตอนวางแผน (จองล่วงหน้าไม่ถึง 24 ชม. จึงไม่ได้เตือน 24 ชม. ที่เลยเวลาไปแล้ว)
- **การยกเลิกงาน:** เลื่อนนัด/complete/no_show ยกเลิกเฉพาะงานเตือนที่ PENDING ส่วนยกเลิกนัดยกเลิกทุกงานที่ PENDING (รวมข้อความ "จองสำเร็จ" ที่ยังไม่ได้ส่ง) แล้วสร้างข้อความแจ้งยกเลิก `lastError` ของงานที่ถูกยกเลิกคือ `BOOKING_<เหตุการณ์>`
- **idempotencyKey ซ้ำ:** ใช้ `ON CONFLICT ("idempotencyKey") DO UPDATE ... WHERE status = 'CANCELLED'` เลื่อนไปแล้วเลื่อนกลับเวลาเดิม งานเดิมจึงกลับมา PENDING (ไม่ชน unique) ส่วนงานที่ส่งไปแล้วไม่ถูกส่งซ้ำ
- **retry:** ส่งครั้งแรก + retry 3 ครั้ง (รวม 4) รอ 5, 15, 45 นาที (ตัว cron 15 นาทีจึงหยิบจริงตามรอบถัดไป) HTTP 429/5xx/เครือข่ายล่ม/exception ลองใหม่ได้ 4xx อื่นเป็น `FAILED` ทันที `lastError` เก็บแค่รหัส เช่น `resend:HTTP_503` ไม่เก็บเนื้อหาจากผู้ให้บริการ
- **การหยิบงาน:** CTE `SELECT … FOR UPDATE SKIP LOCKED` + `UPDATE … SET status = 'SENDING', attempts + 1` ในคำสั่งเดียว แล้วส่งนอก transaction ~~งานที่ค้าง SENDING ไม่ถูกส่งซ้ำ (at-most-once)~~ **เปลี่ยนเป็น lease + retry แล้ว ดูหัวข้อ "lease ของงานที่กำลังส่ง" ด้านล่าง**
- **ทดสอบว่า lock ทำงานจริง:** ลบ `FOR UPDATE SKIP LOCKED` ชั่วคราวแล้วเทสต์ dispatcher พร้อมกันล้ม 2 ข้อ แล้วใส่กลับ
- **สถานะนัดตอนส่ง:** งานเตือนของนัดที่ไม่ใช่ CONFIRMED หรือเริ่มไปแล้ว (`startsAt <= now`) เป็น `CANCELLED` ข้อความประเภทอื่นส่งตามปกติ
- **กล่องข้อความจำลอง:** ตาราง `MockMessage` (Spec §9.4 "บันทึกลงตาราง") ผู้รับเก็บแบบซ่อนบางส่วน (`s***@example.com`, `U…1234`) และ manage token ในเนื้อหาถูกแทนด้วย `[ซ่อนไว้]` ฐานข้อมูลจึงยังไม่มี token จริงเลย `listMockMessages(prisma, tenantId)` กรองด้วย tenantId ที่ต้องมาจาก Membership (M6)
- **live mode:** `withAllowlist` ห่อ adapter จริงเสมอ allowlist ว่าง = ไม่ส่งให้ใคร อีเมลรองรับทั้งที่อยู่เต็มและทั้งโดเมน (`@example.com`) ผู้รับนอก allowlist เป็น `CANCELLED` (`NOT_IN_ALLOWLIST`) โดยไม่เรียกเครือข่าย ไม่ใช้ SDK ของ Resend/LINE (เรียก REST ด้วย `fetch` ไม่เพิ่ม dependency)
- **notify.yml:** `schedule */15` + `workflow_dispatch`, `permissions: {}`, ใช้ secret `DISPATCH_URL` และ `CRON_SECRET` ถ้ายังไม่ตั้งจะข้ามด้วย notice (secret จริงตั้งใน M7)

## 2569-12-15 · ตรวจโควตา Resend และ LINE ซ้ำ (M4)
ตรวจจากแหล่งทางการเมื่อ 15 ธ.ค. 2569
- **Resend** (resend.com/pricing, resend.com/docs/knowledge-base/account-quotas-and-limits)
  - Free: 3,000 อีเมล/เดือน และ **100 อีเมล/วัน** (รีเซ็ตเที่ยงคืน UTC นับทุกผู้รับ To/CC/BCC) โดเมนที่ยืนยันได้ 3 โดเมน เก็บข้อมูล 30 วัน เกินโควตาได้ HTTP 429 (`daily_quota_exceeded`) และ Resend ไม่ queue ให้
  - แพลนถัดไป Pro $20/เดือน 50,000 อีเมล ไม่มีโควตารายวัน
  - rate limit 10 คำขอ/วินาที/ทีม (เกินได้ 429)
  - ถ้ายังไม่ยืนยันโดเมน (ใช้ `onboarding@resend.dev`) ส่งได้เฉพาะอีเมลของบัญชี Resend เอง (ได้ 403) ดังนั้นโหมด live ของ Demo จึงจำกัดผู้รับด้วย allowlist อยู่แล้ว
  - `Idempotency-Key` ยาวไม่เกิน 256 ตัวอักษร เก็บ 24 ชม. (ใช้ id ของงาน ซึ่งเป็น UUID 36 ตัวอักษร)
- **LINE Messaging API** (developers.line.biz/en/docs/messaging-api/pricing, lineforbusiness.com/th/service/line-oa-features/broadcast-message)
  - push, multicast, broadcast และ narrowcast นับโควตา ส่วน reply ไม่นับ นับตามจำนวนผู้รับ ไม่ใช่จำนวน message object ต่อคำขอ เกินโควตาได้ error และไม่ส่ง
  - แพลนไทย (ยังไม่รวม VAT 7%): ฟรี 300 ข้อความ/เดือน (ตารางไม่มีตัวเลือกซื้อเพิ่ม), เบสิก 1,280 บาท 15,000 ข้อความ (ส่วนเกิน 0.1 บาท), โปร 1,780 บาท 35,000 ข้อความ (ส่วนเกิน 0.06 บาท) ตรงกับที่จดไว้ 11 ธ.ค. 2569 ส่วนที่เพิ่มคือราคาส่วนเกินของแพลนเสียเงิน
  - หน้า `lineforbusiness.com/th/pricing` ตอบ 404 แล้ว ใช้หน้า broadcast-message ที่หน้า pricing ของ LINE Developers ลิงก์ไปแทน
  - `X-Line-Retry-Key` ต้องเป็น UUID ใช้ได้ 24 ชม. ส่งซ้ำได้ 409
  - LINE Notify ปิดบริการ 31 มี.ค. 2568 (notify-bot.line.me/closing-announce)
- **สรุป:** โหมด mock ไม่มีค่าใช้จ่าย โหมด live ของ Demo จำกัดด้วย allowlist จึงไม่เกิน 100 อีเมล/วัน และ 300 ข้อความ LINE/เดือน ไม่ต้องจ่ายเงิน

## 2569-12-15 · lease ของงานที่กำลังส่ง แทน at-most-once (M4, ก่อน merge PR #5)
- **ปัญหา:** แบบเดิมถ้า dispatcher ตายระหว่างส่ง (เช่น function ถูกตัด) งานค้าง SENDING ตลอดไป ลูกค้าไม่ได้ข้อความเลย
- **ทางเลือก:** at-most-once (เดิม) / lease + retry (at-least-once ฝั่งเรา แล้วให้ผู้ให้บริการกันซ้ำ) / ถือ row lock ระหว่างส่ง (transaction ค้างระหว่างรอเครือข่าย)
- **เลือก:** lease + retry ตามที่เจ้าของโปรเจกต์กำหนด
  1. ตอนหยิบตั้ง `status = SENDING`, `lockedUntil = now + 5 นาที`, `attempts += 1` (คอลัมน์ใหม่ `NotificationJob.lockedUntil` + check constraint `notification_job_lease_only_when_sending`: มี lockedUntil ก็ต่อเมื่อเป็น SENDING)
  2. รอบถัดไปหยิบงาน `SENDING` ที่ `lockedUntil < now` (ขอบพอดีเท่ากับ now ยังไม่หยิบ) กลับมาส่งใหม่ นับเป็นอีกครั้งใน `attempts` และใช้ขีดจำกัดเดิม (ครั้งแรก + retry 3 = 4 ครั้ง) ถ้า lease หมดตอนที่ลองครบ 4 ครั้งแล้วเป็น `FAILED` (`lastError = LEASE_EXPIRED`) โดยไม่ส่ง
  3. บันทึกผลเฉพาะเมื่อ lease ยังเป็นของเรา (`WHERE status = 'SENDING' AND attempts = <ค่าตอนหยิบ>`) dispatcher ที่ช้าจน lease หมดและมีตัวอื่นหยิบไปแล้วจึงเขียนทับไม่ได้ และไม่นับในสรุปผล
- **กันส่งซ้ำที่ผู้ให้บริการ (ตรวจจากเอกสารทางการ 15 ธ.ค. 2569):**
  - LINE: `X-Line-Retry-Key` = `NotificationJob.id` (ต้องเป็น UUID, ใช้ได้ 24 ชม., key ซ้ำได้ 409 "The retry key is already accepted" ซึ่งเราถือว่าสำเร็จ) ที่มา: developers.line.biz/en/docs/messaging-api/retrying-api-request
  - Resend: **มี** idempotency key จึงใช้ `Idempotency-Key` = `NotificationJob.id` (ยาว 1–256 ตัวอักษร, เก็บ 24 ชม.) ที่มา: resend.com/docs/dashboard/emails/idempotency-keys
  - ทั้งสองเก็บ key 24 ชม. นานกว่ารอบ retry ทั้งหมด (5 + 15 + 45 นาที + lease) จึงครอบคลุมทุกการส่งใหม่ของงานเดียวกัน
  - **ข้อจำกัดที่เหลือ:** Resend ตอบ 409 `invalid_idempotent_request` ถ้า key เดิมแต่ payload ต่าง เนื้อหาเราสร้างตอนส่งจากข้อมูลนัดล่าสุด ถ้านัดถูกแก้ระหว่างครั้งแรกกับครั้งที่ส่งใหม่ จะได้ 409 ซึ่งเราจัดเป็น FAILED (ไม่ส่งซ้ำ แต่ลูกค้าอาจไม่ได้ข้อความถ้าครั้งแรกไปไม่ถึง) และถ้าคำขอแรกไม่ถึง Resend เลย การส่งใหม่ก็เป็นการส่งครั้งแรกตามปกติ โหมด mock ไม่มี key กันซ้ำ แต่เป็นการเขียนลงฐานข้อมูลของเราเอง
- **จำนวนงานต่อรอบ (ตรวจ vercel.com/docs/functions/configuring-functions/duration และ /limitations 15 ธ.ค. 2569):** Vercel Hobby ตั้ง duration ได้ค่าเริ่มต้น = ค่าสูงสุด = **300 วินาที** (Fluid compute เปิดเป็นค่าเริ่มต้น) เกินแล้วถูกตัดและได้ 504 `FUNCTION_INVOCATION_TIMEOUT`
  - timeout ต่อการเรียกผู้ให้บริการ `SEND_TIMEOUT_MS = 10 วินาที` และ `DISPATCH_BATCH_LIMIT = 20` (เดิม 50) กรณีแย่สุด 20 × 10 = **200 วินาที** เหลือ 100 วินาทีสำหรับ cold start และ query ปกติ ~0.3 วินาที/งาน ≈ 6 วินาที/รอบ
  - route ตั้ง `export const maxDuration = 300` ให้ชัด และ lease (5 นาที = 300 วินาที) ไม่สั้นกว่า maxDuration งานจึงไม่ถูกหยิบซ้ำขณะที่ function ตัวเดิมยังทำงานอยู่
  - ปริมาณ: 20 งาน/รอบ × 4 รอบ/ชม. = 80 งาน/ชม. เกินพอสำหรับ Demo (ถ้าค้างมากก็ทยอยส่งรอบถัดไป)
  - มีเทสต์ใน `dispatch-rules.test.ts` ว่า `DISPATCH_BATCH_LIMIT × SEND_TIMEOUT_MS ≤ 240 วินาที` และน้อยกว่า lease
- **ทดสอบว่าเทสต์จับได้จริง:** เอาเงื่อนไขหยิบงาน lease หมดออก → ล้ม 2 ข้อ, เอา guard `attempts` ออก → ล้ม 1 ข้อ, เปลี่ยน `<` เป็น `<=` → ข้อขอบพอดีล้ม แล้วคืนโค้ดเดิม

## 2569-12-15 · คำเตือน "Ecmascript file had an error" ตอน build (M4)
- **สาเหตุ:** Next คอมไพล์ `src/instrumentation.ts` ทั้งสำหรับ Node.js และ Edge runtime เงื่อนไขเดิมเขียนเป็น early return ด้วย `process.env["NEXT_RUNTIME"]` ซึ่ง bundler ตัดโค้ดทิ้งไม่ได้ bundle ของ Edge จึงยังมี `process.exit` และ Turbopack เตือนว่า "A Node.js API is used (process.exit) which is not supported in the Edge Runtime" (บรรทัด "Ecmascript file had an error" คือหัวสรุปของคำเตือนนี้ build ยังสำเร็จ exit 0 และตอนรันจริงไม่เคยเรียกฝั่ง Edge)
- **แก้:** ใช้แบบที่ Next แนะนำ `if (process.env.NEXT_RUNTIME === "nodejs") await import("./instrumentation-node")` โค้ดตรวจ env และ `process.exit` อยู่ใน `src/instrumentation-node.ts` ที่โหลดเฉพาะ Node.js
- **ตรวจแล้ว (production build: `next build` แล้ว `next start`):** build ไม่มีคำเตือน, JS ใน `.next/server/edge` ไม่มี `process.exit` หรือโค้ดตรวจ env, secret ว่าง → exit 1, secret 31 ไบต์ → exit 1 (ทั้งสองกรณีพิมพ์ชื่อตัวแปรและวิธีแก้ ไม่พิมพ์ค่า), secret ถูกต้อง → หน้าแรก HTTP 200

## 2569-12-15 · การผูก LINE หลักเป็นการจองผ่าน LIFF และเพิ่ม M7b
- **เดิม:** ผูกผ่าน webhook ตอนเพิ่มเพื่อน + โค้ด 6 หลัก (M8 ถ้ามีเวลา) ลูกค้าต้องสลับไปมาระหว่างเว็บกับ LINE และนัดส่วนใหญ่จะไม่ได้ผูก งานเตือน LINE จึงจบที่ `NO_RECIPIENT`
- **ทางเลือก:** คงแบบเดิม / จองผ่าน LIFF ที่เปิดจาก rich menu ของ OA / ใช้ LINE Login บนเว็บปกติ
- **เลือก:** จองผ่าน LIFF เป็นช่องทางหลัก (ได้ userId ตอนจอง พร้อม add friend option) หน้าเว็บปกติยังจองได้และผูกทีหลังได้ ย้ายงานนี้จาก M8 ไป milestone ใหม่ **M7b · LINE จริง** ต่อจาก M7 เพราะต้องมี URL สาธารณะสำหรับ LIFF/webhook ก่อน และไม่ปนกับงานร้านรอบ 2
- **เหตุผล:** LIFF ใช้ stepper เดิมทั้งหมด ไม่ต้องทำ UI ใหม่ ลูกค้าที่จองใน LINE ผูกโดยไม่ต้องทำอะไรเพิ่ม และ "นัดของฉัน" ใช้ reply ซึ่งไม่ใช้โควตา push 300 ข้อความ/เดือน
- **ข้อเท็จจริงที่ตรวจแล้ว (developers.line.biz, 15 ธ.ค. 2569):**
  - userId ต่างกันในแต่ละ provider แต่เหมือนกันทุก channel ใน provider เดียวกัน → LINE Login channel ของ LIFF ต้องอยู่ provider เดียวกับ Messaging API channel (docs/messaging-api/getting-user-ids)
  - ส่งข้อมูลผู้ใช้ไปเซิร์ฟเวอร์ให้ใช้ ID token จาก `liff.getIDToken()` ไม่ใช่ `liff.getDecodedIDToken()` และตรวจที่เซิร์ฟเวอร์ (เลือกใช้ `POST /oauth2/v2.1/verify` เพราะง่ายที่สุด ได้ `sub` เป็น userId) ต้องเลือก scope `openid` (docs/liff/developing-liff-apps, docs/line-login/verify-id-token)
  - add friend option ใช้ `bot_prompt` = `normal` (ตัวเลือกเพิ่มเพื่อนในหน้าขอความยินยอม) หรือ `aggressive` (เปิดหน้าใหม่หลังขอความยินยอม) เลือก `normal` เพราะรบกวนน้อยกว่า ตรวจสถานะด้วย `liff.getFriendship()` (ต้องมี scope `profile`) (docs/line-login/link-a-bot)
  - follow event มี reply token, reply token ใช้ได้ครั้งเดียว (เอกสารอ้างอิงระบุว่าควรใช้ภายใน 1 นาที แต่ส่วนนี้อ่านได้จากสรุป ไม่ใช่ข้อความเต็ม ให้ตรวจซ้ำใน M7b)
- **ยังไม่ยืนยัน ต้องตรวจใน M7b:** URI action ของ rich menu รับ `https://liff.line.me/{liffId}` ได้ (หน้าเอกสาร rich menu แสดงแค่ https URL ทั่วไป และหน้าอ้างอิงส่วน URI action อ่านไม่ถึง)
- **เงื่อนไข Reply API ใหม่ของ LINE ประเทศไทย** (lineforbusiness.com/th/news/20261030-WJF ลงวันที่ 9 พ.ย. 2569): ตั้งแต่ 1 ก.พ. 2570 ใช้ Reply API ฟรี 25,000 ข้อความ/เดือน **หลังลงทะเบียน** ตามขั้นตอนของ LINE (ลิงก์ลงทะเบียน "โปรดติดตามประกาศครั้งถัดไป") เกินนั้นแพลน Unlimited 5,000 บาท/เดือน นับต่อผู้รับ (ในกลุ่มนับตามจำนวนคนในกลุ่ม) Auto-response ใน LINE OA Manager ไม่ได้รับผลกระทบ ปริมาณของ Demo ต่ำกว่า 25,000 มาก จึงไม่มีค่าใช้จ่าย แต่ **ต้องลงทะเบียน** (ใส่เป็นเงื่อนไขก่อนเริ่ม M7b) ถ้าสุดท้ายลงทะเบียนไม่ได้หรือมีค่าใช้จ่าย ต้องถามเจ้าของโปรเจกต์ก่อน
- **ข้อความยืนยันตอนผูกทีหลัง:** M4 สร้างงาน LINE ทันทีเฉพาะเมื่อผูกแล้ว ส่วนที่ถูก `CANCELLED` ด้วย `NO_RECIPIENT` คืองานเตือนที่ถึงเวลาแล้วแต่ยังไม่ผูก ดังนั้นตอนผูก M7b จะ (1) สร้างข้อความยืนยันตามสถานะปัจจุบันใหม่ 1 ข้อความ (2) คืนงานเตือน LINE ที่ `NO_RECIPIENT` และยังไม่ถึงเวลาให้เป็น PENDING เลือกแบบนี้แทนการแก้ M4 ให้สร้างงาน LINE ทันทีเสมอ เพราะจะได้ข้อความยืนยันเดียวตามสถานะล่าสุด แทนที่จะได้ทั้ง "จองสำเร็จ" และ "เลื่อนนัด" ย้อนหลังพร้อมกัน
- **Demo ใช้ OA เดียวทุกร้าน:** แต่ละร้านมี OA ของตัวเองต้องเก็บ channel secret/token ต่อร้านและ LIFF ต่อร้าน เกินขอบเขต v1 จดไว้เป็นงานต่อยอด

## 2569-12-15 · ช่องทางตามเบอร์โทร (LINE notification messages, SMS) เป็น mock เท่านั้น
- **ทางเลือก:** ทำ live เลย / ทำ adapter แบบ mock ไว้ก่อน / ไม่ทำ
- **เลือก:** adapter `LINE_NOTIFICATION` และ `SMS` แบบ mock ใน M7b ใช้เป็นช่องทางสำรองของการเตือน 2 ชม. สำหรับนัดที่ไม่ได้ผูก LINE
- **เหตุผลที่ไม่ทำ live:**
  - LINE notification messages (ตรวจ developers.line.biz/en/docs/partner-docs/line-notification-messages/overview และ technical-specs, 15 ธ.ค. 2569): ใช้ได้ในไทย แต่ **ต้องเป็นนิติบุคคลที่ยื่นขอผ่านฝ่ายขายหรือ Sales partner ของ LINE** เอกสารไม่ได้ระบุว่าแค่ Verified Account ก็พอ (ที่บันทึกไว้ในคำขอว่า "ต้องเป็น Verified Account" ยังหาไม่เจอในเอกสารทางการ) แบบ flexible ต้องผ่าน UX review, ห้ามใช้เพื่อโฆษณา, ผู้รับต้องยินยอมในแอป LINE, คิดเงินต่อข้อความที่ส่งถึงจริง ไม่ระบุว่านับรวมโควตาปกติหรือไม่ งาน Portfolio ส่วนตัวจึงน่าจะขอใช้จริงไม่ได้
  - SMS มีค่าใช้จ่ายต่อข้อความ (CLAUDE.md: เรื่องที่มีค่าใช้จ่ายต้องถามก่อน)
- **ผลต่อโมเดลข้อมูล (M7b):** เพิ่มค่า `LINE_NOTIFICATION`, `SMS` ใน enum `NotificationChannel` และผู้รับคือ `Booking.contactPhone` (ซ่อนบางส่วนใน `MockMessage`)

## 2569-12-15 · PDPA ในฟอร์มจอง (M5) และงาน FAILED ในหลังบ้าน (M6)
- **PDPA:** ฟอร์มจองเก็บชื่อ เบอร์ อีเมล (และ LINE userId เมื่อจองผ่าน LIFF) ซึ่งเป็นข้อมูลส่วนบุคคลตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 แม้เป็นเว็บสาธิตก็มีคนจริงกรอกได้ จึงเพิ่มข้อความแจ้งใต้ฟอร์มและหน้า `/privacy` ใน M5 ข้อความต้องย้ำว่าเป็นเว็บสาธิตและไม่ควรใส่ข้อมูลจริง เลือกเป็นข้อความแจ้ง (notice) ไม่ใช่ checkbox ขอความยินยอม เพราะการใช้ข้อมูลเพื่อจัดการนัดและแจ้งเตือนนัดเป็นส่วนหนึ่งของบริการที่ลูกค้าขอ เนื้อหาของหน้า `/privacy` ไม่ใช่คำแนะนำทางกฎหมาย ถ้าจะนำไปใช้กับร้านจริงต้องให้ผู้เชี่ยวชาญตรวจ
- **งาน FAILED:** หลัง M4 งานที่ล้มครบ 4 ครั้งหรือ lease หมดจะเป็น `FAILED` เงียบๆ ร้านควรเห็นเพื่อโทรแจ้งลูกค้าเอง จึงเพิ่มหน้าแสดงงาน FAILED ใน M6 (อ่านอย่างเดียว ปุ่ม "ส่งใหม่" ยังไม่อยู่ในขอบเขต) กรองด้วย tenantId จาก Membership

## 2569-12-17 · ร้านซาลอนรอบ 1 เปลี่ยนเป็น LAWAN ATELIER (M3)
- **เดิม:** `chang-kao` ช่างเก้า บาร์เบอร์ แอนด์ ซาลอน (ธีม B Calm Sage) ภาพถ่าย Higgsfield
- **เลือก:** `lawan-atelier` LAWAN ATELIER (ลาวัลย์ อาเตอลิเย่) ซาลอนพรีเมียมสำหรับทุกเพศ ย่านหลังสวน–ชิดลม ธีม B Ivory Atelier (`salon`) หน้าแรก L1 Ivory Atelier (เลือกสไตลิสต์) ส่วน `court-one` ใช้ C1 ตารางคืนนี้ และ `puifai-pet` ใช้ P1 เลือกขนาดน้อง (หน้าจริงทำใน M5)
- **เหตุผล:** เจ้าของโปรเจกต์เลือกทิศทางใหม่จากแคนวาส D2 (ภาพลักษณ์พรีเมียมเหมาะกับ Portfolio มากกว่าร้านตัดผมชาย) แก้ SPEC §2 และ MILESTONES ให้ตรงแล้ว เอกสารออกแบบ `docs/design/README.md` บันทึกการเปลี่ยนนี้ไว้เอง
- **รูป:** สร้างด้วย ChatGPT ตามสูตรภาพ Ivory Atelier ใน `ASSETS.md` แทน Higgsfield (ไม่ใช้เครดิต) ไม่มีใบหน้าคนในภาพ ไฟล์ Hero 146,006 ไบต์ ไม่เกิน 150 KB ตาม SPEC §12
- **ตัวอย่างข้อความ:** เทสต์เทมเพลตแจ้งเตือน (M4) ยังใช้ชื่อร้านสมมติ "ช่างเก้า" เป็นข้อมูลทดสอบ ไม่ได้อ้างถึงร้านที่ seed จึงไม่แก้

## 2569-12-17 · ธีมของ M3: ชื่อ token และค่าที่ธีมไม่มี
- **ชื่อ:** id ของธีมเป็น `admin`, `salon`, `court`, `pet` (ตาม `docs/design/tokens.json`) เก็บใน `Tenant.themeKey` ส่วนค่าเก่า/ที่ไม่รู้จักถอยกลับไปใช้ `admin`
- **token ใช้ชื่อตามไฟล์ออกแบบ** คือ `bg-canvas`, `bg-surface`, `text-ink`, `text-ink-muted`, `bg-brand`, `text-on-brand`, `bg-brand-tint`, `bg-accent`, `border-hairline`, `bg-slot-free` ฯลฯ (CLAUDE.md ยกตัวอย่าง `text-primary` ไว้ แต่ไฟล์ออกแบบไม่มี token ชื่อนี้ ข้อความหลักคือ `ink`)
- **ค่าที่ธีมไหนไม่มี** (success/warning/danger ของ salon และ pet) ใช้ค่าของ `admin` โดย `pnpm themes:build` เขียนค่าที่ถอยกลับแล้วลงไฟล์ธีมทุกตัวให้ครบ (เทสต์ตรวจว่าไฟล์ใน `src/themes/` ตรงกับ `tokens.json`)
- **ความโค้งของปุ่ม:** README ของ design system กำหนดไว้แค่ salon = 2px และ court = `radius-md` จึงเพิ่ม `--radius-button` ต่อธีม โดย admin = `radius-sm`, pet = `radius-md` (ทางเลือกที่เรียบง่ายที่สุด เปลี่ยนได้ที่ตารางเดียว) และ `--radius-card` (pet = `radius-xl` ที่เหลือ `radius-lg`)
- **ฟอนต์:** โหลดผ่าน `next/font/google` (self-host ตอน build ไม่ยิง Google ตอนผู้ใช้เปิดหน้า) ทั้ง 4 ตระกูล ไม่ preload เพราะ browser ดาวน์โหลดเฉพาะไฟล์ที่หน้านั้นใช้จริง ชื่อตัวแปรฟอนต์แต่ละตัวถูกอ้างใน `--font-body`/`--font-display` ของธีม
- **กันสีตรงๆ:** เทสต์ unit `no-raw-colors` สแกน `src/components` และ `src/app` หา hex, `rgb()/hsl()/oklch()` และสีพาเลตของ Tailwind (`bg-red-500`, `text-white` …) แทนกฎ ESLint เพราะ ESLint config เป็น `.mjs` นำเข้าโค้ด TS ไม่สะดวก

## 2569-12-17 · ข้อมูล seed ที่ SPEC ไม่ได้กำหนด (M3)
- **Resource ไม่มีคำอธิบาย:** ตำแหน่งและความถนัดของสไตลิสต์ (เช่น "Creative Director · ทำสีบาลายาจ บ็อบ") เก็บในไฟล์เนื้อหาร้าน `src/content/tenants.ts` พร้อมรูปและข้อความหน้าแรก แทนการเพิ่มคอลัมน์ใน `Resource` (เพิ่มคอลัมน์ = เปลี่ยนโมเดลข้อมูลหลัก ต้องถามเจ้าของก่อน)
- **ราคาตามขนาดของกรูมมิ่ง:** ~~seed เป็น 3 บริการแยกกัน~~ แทนที่แล้วด้วยการตัดสินใจ 2569-12-17 ด้านล่าง (เพิ่ม `ServiceOption.priceDeltaSatang`)
- **ใครทำบริการอะไร (LAWAN ATELIER):** แบ่งตามความถนัด คุณพลอย ทำทุกบริการยกเว้นโกนหนวด, คุณแม็กซ์ ทำตัดผมสั้น/โกนหนวด/ทรีตเมนต์, คุณจูน ทำตัดผมยาว + ไดร์/ทรีตเมนต์ ทำให้ "ไม่ระบุ" ใช้ได้กับทุกบริการ
- **ค่า policy:** ใช้ค่าเริ่มต้นของ Spec §5 เหมือนกันทุกร้าน (`autoConfirm: true`) ยกเว้นคอร์ตที่ `slotIntervalMin = 60` ตามการจองรายชั่วโมง และ `bufferAfterMin = 0` ทุกบริการ ยกเว้น "อาบน้ำ + ตัดขน" ของปุยฝ้ายที่ 15 นาที (เวลาทำความสะอาดโต๊ะ ให้เทสต์ช่วงเวลาของขนาด L มี buffer จริง)
- **ช่วงเวลา:** LAWAN ATELIER เปิด 10:00–20:00 ปิดวันจันทร์ (weekday 1), คอร์ตวัน 16:00–01:00 ทุกวัน (ข้ามเที่ยงคืน), ปุยฝ้าย 10:00–19:00 ทุกวัน (SPEC ไม่ได้กำหนด เลือกเวลาที่เรียบง่ายที่สุด)
- **id ของแถว seed:** คำนวณแบบ deterministic (UUID v5 จากคีย์ธรรมชาติ) แล้ว upsert ตาม id เพื่อให้ `pnpm db:seed` รันซ้ำได้โดยไม่ซ้อน และไม่ต้องเพิ่ม unique constraint ใหม่
- **บัญชี Demo:** `owner@…` เป็น OWNER และ `staff@…` เป็น STAFF ของทั้ง 3 ร้าน เก็บรหัสผ่านแบบ scrypt (`node:crypto`, ไม่เพิ่ม dependency) ตั้งเฉพาะตอนสร้างบัญชีครั้งแรก รันซ้ำไม่เปลี่ยน hash รหัสผ่านสำหรับ Demo ระบุใน README

## 2569-12-17 · ราคาของตัวเลือกบริการ `priceDeltaSatang` (M3, ก่อน merge PR #7)
- **ปัญหา:** `ServiceOption` ไม่มีราคา กรูมมิ่งขนาด S/M/L (450/650/900 บาท, 60/90/120 นาที) จึงต้อง seed เป็น 3 บริการแยก ซึ่งไม่ตรงกับแนวคิด "บริการเดียว เลือกตัวเลือก" ของ Spec และร้านทำเล็บรอบ 2 ต้องมีบริการเสริมที่คิดราคาเพิ่ม
- **ทางเลือก:** คง 3 บริการ / เพิ่มคอลัมน์ราคาใน `ServiceOption` / เก็บราคาตัวเลือกใน JSON
- **เลือก:** เพิ่ม `ServiceOption.priceDeltaSatang` (int, ค่าเริ่มต้น 0) ตามที่เจ้าของโปรเจกต์สั่ง migration `service_option_price_delta` ความหมาย: VARIANT = ส่วนต่างจากราคาฐาน, ADDON = ราคาที่บวกเพิ่ม ราคารวม = `priceSatang` + Σ `priceDeltaSatang` (ฟังก์ชัน `totalPriceSatang` และ `optionSummary` ใน `src/domain/booking/price.ts`) ส่วนระยะเวลารวมยังคิดจาก `extraDurationMin` เหมือนเดิม
- **seed puifai-pet:** บริการเดียว "อาบน้ำ + ตัดขน" ฐาน 450 บาท 60 นาที buffer 15 นาที พร้อม VARIANT S (+0 บาท, +0 นาที), M (+200, +30), L (+450, +60) ได้ 450/650/900 บาท และ 60/90/120 นาทีเท่าเดิม seed ลบบริการ 3 ไซส์ของรุ่นก่อนที่ยังไม่มีนัดอ้างถึง (id deterministic เดิม)
- **ส่วนต่างติดลบ** (ส่วนลดของตัวเลือก) อนุญาต แต่ราคารวมต่ำกว่า 0 หรือไม่ใช่จำนวนเต็มสตางค์ถูกปฏิเสธ (`RangeError`)
- **ยังไม่ทำ (M5):** การเก็บราคารวมลงใน snapshot `Booking.options` ตอนจอง ตอนนี้ใช้เฉพาะแสดงหน้าร้าน

## 2569-12-17 · slug ที่ไม่มีร้านต้องได้ HTTP 404 ด้วย `proxy.ts` (M3)
- **ปัญหา:** `notFound()` ใน `<Suspense>` ของ layout ทำงานหลังเริ่ม stream (Cache Components ส่ง shell ก่อนเสมอ) จึงได้ 200 + `noindex` ไม่ใช่ 404 (docs/app/api-reference/file-conventions/loading.md#status-codes)
- **เลือก:** `src/proxy.ts` (Node.js runtime) ตรวจ slug ด้วย `tenant.count` แล้ว rewrite ไป `/_not-found` พร้อม status 404 ตามที่เอกสารแนะนำ เส้นทางสงวน (`about`, `privacy`, `admin`, `api`, `tenants`) และไฟล์ static ข้ามไป ตรรกะแยก slug อยู่ใน `src/domain/tenant/slug.ts` พร้อมเทสต์ ตัวเช็กในหน้า (`notFound()`) ยังอยู่เป็นด่านสำรอง
- **ข้อแลกเปลี่ยน:** เพิ่ม query เบา 1 ครั้งต่อคำขอหน้าร้าน (เพิ่มแคชสั้นๆ ได้ถ้าจำเป็นตอน M7) ตรวจด้วย E2E บน production build ว่าได้ 404 ทั้ง `/no-such-shop` และ `/no-such-shop/book`

## 2569-12-17 · ปักเวอร์ชัน runner ของ CI
- **เรื่อง:** `runs-on` ของทุก workflow เปลี่ยนจาก `ubuntu-latest` เป็น `ubuntu-24.04` (`ci.yml` 5 job, `notify.yml` 1 job)
- **ทางเลือก:** (ก) คง `ubuntu-latest` แล้วรอ image ใหม่แก้ (ข) ปักเวอร์ชัน
- **เหตุผล:** `ubuntu-latest` เลื่อนเวอร์ชันเองแล้วทำให้ CI ล้มจาก `apt` ได้ 403 ปักเวอร์ชันให้ผลรันซ้ำได้เหมือนเดิม ต้องมาอัปเดตเลขเองเมื่อ GitHub เลิกรองรับ 24.04
