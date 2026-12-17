/**
 * เนื้อหาหน้าร้านที่ไม่อยู่ในฐานข้อมูล: ข้อความแนะนำ รูป และตำแหน่งของสไตลิสต์
 * (ไม่เพิ่มคอลัมน์ใน Resource เพราะเป็นการเปลี่ยนโมเดลข้อมูลหลัก ดู docs/DECISIONS.md 2569-12-17)
 * ข้อมูลทั้งหมดเป็นข้อมูลสมมติ รูปที่มาดู ASSETS.md
 */
export type Hero =
  | { kind: "photo"; src: string; width: number; height: number; alt: string }
  | { kind: "accent" }
  | { kind: "tint" };

export interface ResourceProfile {
  /** ตำแหน่งและความถนัด เช่น "Creative Director · ทำสีบาลายาจ บ็อบ" */
  title: string;
  image?: { src: string; alt: string };
}

export interface VariantNote {
  /** ชื่อเรียก เช่น "ตัวเล็ก" */
  name: string;
  /** คำอธิบายสั้น เช่น "ไม่เกิน 5 กก. · ชิวาวา ปอม" */
  hint: string;
}

export interface TenantContent {
  tagline: string;
  /** หัวข้อใหญ่ของหน้าร้าน (h1) */
  headline: string;
  /** หัวข้อกลุ่มตัวเลือกแบบ VARIANT ในหน้าจอง เช่น "ขนาดน้อง" (ไม่ตั้ง = "ตัวเลือก") */
  variantLegend?: string;
  /** key = label ของ ServiceOption (VARIANT) */
  variantNotes?: Record<string, VariantNote>;
  hero: Hero;
  /** key = ชื่อ resource ตามที่ seed */
  profiles: Record<string, ResourceProfile>;
  ogImage?: string;
}

const LAWAN = "/tenants/lawan-atelier";

export const TENANT_CONTENT: Record<string, TenantContent> = {
  "lawan-atelier": {
    tagline: "ซาลอนพรีเมียมสำหรับทุกเพศ · ย่านหลังสวน–ชิดลม",
    headline: "เลือกสไตลิสต์ที่เข้าใจคุณ",
    hero: {
      kind: "photo",
      src: `${LAWAN}/lawan-interior.webp`,
      width: 1600,
      height: 1066,
      alt: "ห้องทำผมโทนงาช้าง หินอ่อนสีขาว และแสงธรรมชาติของ LAWAN ATELIER",
    },
    ogImage: `${LAWAN}/lawan-og.jpg`,
    profiles: {
      คุณพลอย: {
        title: "Creative Director · ทำสีบาลายาจ บ็อบ",
        image: { src: `${LAWAN}/lawan-work-ploy.webp`, alt: "ผลงานบ็อบบาลายาจของคุณพลอย" },
      },
      คุณแม็กซ์: {
        title: "Senior Stylist · ตัดสั้น เฟด โกนหนวด",
        image: { src: `${LAWAN}/lawan-work-max.webp`, alt: "ผลงานทรงสั้นเท็กซ์เจอร์ของคุณแม็กซ์" },
      },
      คุณจูน: {
        title: "Stylist · ผมยาว ทรีตเมนต์",
        image: { src: `${LAWAN}/lawan-work-june.webp`, alt: "ผลงานผมยาวเลเยอร์ของคุณจูน" },
      },
    },
  },
  "court-one": {
    tagline: "สนามแบดมินตัน 4 คอร์ต จองเป็นรายชั่วโมง",
    headline: "คืนนี้ว่างตรงไหน",
    hero: { kind: "tint" },
    profiles: {},
  },
  "puifai-pet": {
    tagline: "กรูมมิ่งสัตว์เลี้ยง เลือกบริการตามขนาดตัวน้อง",
    headline: "อาบน้ำ ตัดขน ให้หอมฟู",
    variantLegend: "ขนาดน้อง",
    variantNotes: {
      S: { name: "ตัวเล็ก", hint: "ไม่เกิน 5 กก. · ชิวาวา ปอม" },
      M: { name: "ตัวกลาง", hint: "5–15 กก. · คอร์กี้ ชิบะ" },
      L: { name: "ตัวใหญ่", hint: "15 กก. ขึ้นไป · โกลเด้น ฮัสกี้" },
    },
    hero: { kind: "accent" },
    profiles: {},
  },
};

const FALLBACK: TenantContent = { tagline: "", headline: "", hero: { kind: "tint" }, profiles: {} };

export function contentFor(slug: string): TenantContent {
  return TENANT_CONTENT[slug] ?? FALLBACK;
}

/** ลำดับการแสดงในหน้าเลือกร้าน (ตาม SPEC §2) */
export function tenantOrder(slug: string): number {
  const index = Object.keys(TENANT_CONTENT).indexOf(slug);
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

/** ร้านรอบ 2–3 ที่ยังไม่เปิด แสดงป้าย "เร็วๆ นี้" (SPEC §10) */
export const COMING_SOON = [
  { slug: "baan-baitoey", name: "บ้านใบเตย เวลเนส สปา" },
  { slug: "nell-lounge", name: "เนลล์ เลานจ์" },
  { slug: "baan-note", name: "บ้านโน้ต มิวสิก" },
  { slug: "changdee-auto", name: "ช่างดี ออโต้เซอร์วิส" },
  { slug: "filllight-studio", name: "ฟิลล์ไลท์ สตูดิโอ" },
  { slug: "somdul-studio", name: "สมดุล สตูดิโอ" },
  { slug: "lumina-skin", name: "ลูมิน่า สกิน คลินิก" },
] as const;
