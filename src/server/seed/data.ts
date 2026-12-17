import type { BookingPolicyInput } from "@/server/booking";

/** ข้อมูลสมมติทั้งหมด (CLAUDE.md กฎข้อ 6) ตัดสินใจที่ SPEC ไม่ได้กำหนดจดไว้ใน docs/DECISIONS.md 2569-12-17 */

export interface ResourceSeed {
  key: string;
  name: string;
  kind: "PERSON" | "ROOM" | "COURT" | "BAY";
}

export interface ServiceSeed {
  key: string;
  name: string;
  durationMin: number;
  priceBaht: number;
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
    policy: BASE_POLICY,
    resources: [
      { key: "nun", name: "คุณนุ่น", kind: "PERSON" },
      { key: "biw", name: "คุณบิว", kind: "PERSON" },
    ],
    services: [
      {
        key: "size-s",
        name: "กรูมมิ่ง ไซส์ S",
        durationMin: 60,
        priceBaht: 450,
        resources: ["nun", "biw"],
      },
      {
        key: "size-m",
        name: "กรูมมิ่ง ไซส์ M",
        durationMin: 90,
        priceBaht: 650,
        resources: ["nun", "biw"],
      },
      {
        key: "size-l",
        name: "กรูมมิ่ง ไซส์ L",
        durationMin: 120,
        priceBaht: 900,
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
