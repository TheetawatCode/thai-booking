# thai-booking

One booking engine, a look for every shop.

Design system for **thai-booking** (Portfolio project 7): a multi-tenant appointment platform demo for Thai shops. Each shop is a colour **theme** of this one system, so components use token names only and never raw hex. Version 1 covers the admin (A) and the three round-1 shops chosen on 17 Dec 2569. Everything here is demo material: every shop, person, phone number and price is invented.

| Theme | Shop | Look | Font family |
|---|---|---|---|
| `admin` (A · Navy Clinic) | Admin for every shop | White canvas, navy sidebar, one cobalt action. Same values as the Mini HRIS system so the portfolio reads as one body of work. | `sans` IBM Plex Sans Thai |
| `salon` (B · Ivory Atelier) | LAWAN ATELIER (ลาวัลย์ อาเตอลิเย่) · หลังสวน–ชิดลม | Quiet luxury: ivory ground, near-black type and buttons, thin champagne lines, marble-and-daylight photos. Gender-neutral, never vintage. | `salon-display` Trirong for headlines, `salon` Anuphan for text |
| `court` (P · Fitness Energy) | คอร์ทวัน แบดมินตัน | Near-black ground, lime for free slots and the main action, white for the current selection. The only dark theme. | `sport` Kanit |
| `pet` (H · Sunny Pop) | ปุยฝ้าย เพ็ทกรูมมิ่ง | White ground, ink-blue text and actions, sunny yellow bands, hand-drawn SVG pets. | `sport` Kanit |

Chosen first screens (canvas "thai-booking · หน้าแรกร้านรอบ 1"): salon **L1 Ivory Atelier** (17 Dec 2569; replaced the earlier ช่างเก้า concept), court **C1 ตารางคืนนี้**, pet **P1 เลือกขนาดน้อง**.

## Content fundamentals

- **Thai first.** All UI copy is Thai. Address the customer as "คุณ", or leave the subject out. Buttons are short verbs with no ค่ะ/ครับ: "จองคิว", "จองเลย", "ดูเวลาว่าง", "ยกเลิกนัด".
- **Booking status words** (fixed list, always with an icon): รอยืนยัน (`warning`), ยืนยันแล้ว (`success`), เสร็จสิ้น (`success`), ยกเลิก (`danger`), ไม่มาตามนัด (`danger`).
- **Slot words:** ว่าง, เต็ม, ปิด, เลือก. A slot is never told apart by colour alone.
- **Dates and times.** Buddhist Era with a fixed short weekday table: "พฤ. 17 ธ.ค. 2569". 24-hour times "14:30". Durations "45 นาที", "2 ชั่วโมง". Prices in baht without decimals on storefronts ("350 บาท").
- **Demo strip.** Every shop page starts with "เว็บไซต์สาธิต · ข้อมูลทั้งหมดเป็นข้อมูลสมมติ" on `demo-banner`.
- **Health-adjacent shops** (spa, pilates, clinic; later rounds): no medical advice, no claims of results, no health questions in forms.
- **Avoid** filler slogans ("ยกระดับประสบการณ์"), emoji, stock photos of people's faces.

## Visual foundations

- **Phone first.** Screens are designed at 390px (`phone-width`) and must work at 360px. Touch targets at least 44px (`hit-min`).
- **One action colour per shop.** `brand` is the primary button and the selected state; `on-brand` is its text. `accent` is the shop's second colour for anchors and big shapes: in `salon` it is champagne, used for hairlines, avatar rings and small marks; the salon's primary button is near-black `brand` with square-ish corners (2px).
- **Slots.** Free: `slot-free` with `on-slot-free` and the word or time. Taken: `slot-taken` with `on-slot-taken`, the word เต็ม and the time struck through. Selected: `accent` (court) or `brand` with a 2px `focus` ring.
- **Type.** One family per theme (table above). Body 16px with line height 1.7 or more so Thai tone marks never collide; nothing below 12px. One display headline per screen.
- **Shape.** Cards `radius-lg` (pet `radius-xl`), slot cells `radius-sm`, salon buttons 2px and badges `radius-pill`, court buttons `radius-md`. Borders (`hairline`) over shadows.
- **Pictures.** Salon uses photos of the room and of the work: ivory marble, linen, daylight, olive trees, never faces (recipe in the repo's `ASSETS.md`). Court and pet use no photos: type, slot grids and simple SVG drawings in theme colours. People who give a service are shown as initials on a coloured circle.

## Iconography

Line icons, 1.5–2px stroke, 16–24px, in `currentColor`. Lucide is the suggested set. No emoji.

## Accessibility

Every text pair in this system meets 4.5:1 in its theme (checked again 17 Dec 2569 after the salon change). Focus ring: 2px `focus`, 2px offset. Status and slot state always carry a word or icon besides colour.

## Using it in the app

The Next.js app writes each theme as CSS variables under `[data-theme="<id>"]` (`src/themes/<id>.css`) with the same names as the tokens (`--brand`, `--slot-free` …) and sets the theme's font family on the root. Components read only those variables.
