import type { VariantNote } from "@/content/tenants";

export interface FlowOption {
  id: string;
  label: string;
  kind: "VARIANT" | "ADDON";
  extraDurationMin: number;
  priceDeltaSatang: number;
}

export interface FlowService {
  id: string;
  name: string;
  durationMin: number;
  priceSatang: number | null;
  mode: "FIXED" | "MULTI_SLOT";
  slotStepMin: number | null;
  maxSlots: number | null;
  options: FlowOption[];
  /** resource ที่ทำบริการนี้ได้ */
  resourceIds: string[];
}

export interface FlowResource {
  id: string;
  name: string;
}

export interface FlowInitial {
  serviceId?: string;
  optionIds: string[];
  resourceId?: string;
  /** ISO ของเวลาเริ่มที่เลือกมาจากหน้าร้าน (ตารางคอร์ต) */
  start?: string;
  slots?: number;
}

export interface FlowProps {
  tenant: { slug: string; name: string; resourceLabel: string };
  services: FlowService[];
  resources: FlowResource[];
  allowAny: boolean;
  variantLegend: string;
  variantNotes: Record<string, VariantNote>;
  initial: FlowInitial;
}
