import type { BookingPolicyInput } from "@/server/booking";

/** ข้อมูลสมมติทั้งหมด (CLAUDE.md กฎข้อ 6) ตัดสินใจที่ SPEC ไม่ได้กำหนดจดไว้ใน docs/DECISIONS.md 2569-12-17 */

export interface ResourceSeed {
  key: string;
  name: string;
  kind: "PERSON" | "ROOM" | "COURT" | "BAY";
}

export interface OptionSeed {
  label: string;
  kind: "VARIANT" | "ADDON";
  extraDurationMin: number;
  /** VARIANT = ส่วนต่างจากราคาฐาน, ADDON = ราคาที่บวกเพิ่ม (บาท) */
  priceDeltaBaht: number;
}

export interface ServiceSeed {
  key: string;
  name: string;
  durationMin: number;
  priceBaht: number;
  bufferAfterMin?: number;
  options?: OptionSeed[];
  mode?: "FIXED" | "MULTI_SLOT";
  slotStepMin?: number;
  maxSlots?: number;
  /** key ของ resource ที่ทำบริการนี้ได้ */
  resources: string[];
}

export interface TenantSeed {
  slug: string;
  name: string;
  themeKey: "salon" | "court" | "pet";
  resourceLabel: string;
  /** เบอร์สมมติของร้าน รูปแบบ 02-555-XXXX */
  phone: string;
  policy: BookingPolicyInput;
  resources: ResourceSeed[];
  services: ServiceSeed[];
  hours: { weekdays: number[]; opensAt: string; closesAt: string };
}

/** ค่าเริ่มต้นของ Spec §5 */
const BASE_POLICY: BookingPolicyInput = {
  slotIntervalMin: 30,
  minLeadMin: 120,
  maxAdvanceDays: 30,
  cancelCutoffMin: 180,
  rescheduleCutoffMin: 180,
  maxReschedules: 2,
  autoConfirm: true,
  allowAnyResource: true,
  bufferMayExceedClose: true,
};

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

export const TENANTS: TenantSeed[] = [
  {
    slug: "lawan-atelier",
    name: "LAWAN ATELIER",
    themeKey: "salon",
    resourceLabel: "สไตลิสต์",
    phone: "02-555-0101",
    policy: BASE_POLICY,
    resources: [
      { key: "ploy", name: "คุณพลอย", kind: "PERSON" },
      { key: "max", name: "คุณแม็กซ์", kind: "PERSON" },
      { key: "june", name: "คุณจูน", kind: "PERSON" },
    ],
    services: [
      {
        key: "short-cut",
        name: "ตัดผมสั้น",
        durationMin: 60,
        priceBaht: 1200,
        resources: ["ploy", "max"],
      },
      {
        key: "long-cut",
        name: "ตัดผมยาว + ไดร์",
        durationMin: 75,
        priceBaht: 1500,
        resources: ["ploy", "june"],
      },
      {
        key: "balayage",
        name: "ทำสีบาลายาจ",
        durationMin: 180,
        priceBaht: 4500,
        resources: ["ploy"],
      },
      {
        key: "treatment",
        name: "ทรีตเมนต์",
        durationMin: 45,
        priceBaht: 1800,
        resources: ["ploy", "max", "june"],
      },
      { key: "shave", name: "โกนหนวด", durationMin: 30, priceBaht: 800, resources: ["max"] },
    ],
    // เปิด 10:00–20:00 ปิดวันจันทร์ (weekday 1)
    hours: { weekdays: [0, 2, 3, 4, 5, 6], opensAt: "10:00", closesAt: "20:00" },
  },
  {
    slug: "court-one",
    name: "คอร์ทวัน แบดมินตัน",
    themeKey: "court",
    resourceLabel: "คอร์ต",
    phone: "02-555-0102",
    policy: { ...BASE_POLICY, slotIntervalMin: 60 },
    resources: [1, 2, 3, 4].map((n) => ({
      key: `court-${n}`,
      name: `คอร์ต ${n}`,
      kind: "COURT" as const,
    })),
    services: [
      {
        key: "court-hour",
        name: "เช่าคอร์ต",
        durationMin: 60,
        priceBaht: 180,
        mode: "MULTI_SLOT",
        slotStepMin: 60,
        maxSlots: 3,
        resources: ["court-1", "court-2", "court-3", "court-4"],
      },
    ],
    // 16:00–01:00 ข้ามเที่ยงคืน
    hours: { weekdays: EVERY_DAY, opensAt: "16:00", closesAt: "01:00" },
  },
  {
    slug: "puifai-pet",
    name: "ปุยฝ้าย เพ็ทกรูมมิ่ง",
    themeKey: "pet",
    resourceLabel: "ช่างกรูม",
    phone: "02-555-0103",
    policy: BASE_POLICY,
    resources: [
      { key: "nun", name: "คุณนุ่น", kind: "PERSON" },
      { key: "biw", name: "คุณบิว", kind: "PERSON" },
    ],
    services: [
      {
        key: "wash-trim",
        name: "อาบน้ำ + ตัดขน",
        durationMin: 60,
        priceBaht: 450,
        bufferAfterMin: 15,
        // ขนาดน้อง: ราคารวม S/M/L = 450/650/900 บาท ระยะเวลา 60/90/120 นาที
        options: [
          { label: "S", kind: "VARIANT", extraDurationMin: 0, priceDeltaBaht: 0 },
          { label: "M", kind: "VARIANT", extraDurationMin: 30, priceDeltaBaht: 200 },
          { label: "L", kind: "VARIANT", extraDurationMin: 60, priceDeltaBaht: 450 },
        ],
        resources: ["nun", "biw"],
      },
    ],
    hours: { weekdays: EVERY_DAY, opensAt: "10:00", closesAt: "19:00" },
  },
];

/** บัญชี Demo (Spec §14) ใช้ได้เฉพาะ Demo รหัสผ่านระบุใน README */
export const DEMO_PASSWORD = "demo-thai-booking-2569";
export const DEMO_ACCOUNTS = {
  owner: { email: "owner@demo.thai-booking.test", name: "เจ้าของร้านสาธิต", role: "OWNER" },
  staff: { email: "staff@demo.thai-booking.test", name: "พนักงานสาธิต", role: "STAFF" },
} as const;

/** key ของบริการใน seed รุ่นก่อน (กรูมมิ่ง 3 ขนาดแยกบริการ) ลบทิ้งถ้ายังไม่มีนัดอ้างถึง */
export const LEGACY_SERVICE_KEYS: Record<string, string[]> = {
  "puifai-pet": ["size-s", "size-m", "size-l"],
};
