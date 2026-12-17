import { cache } from "react";

import { getPrisma } from "@/server/db";
import { getTenantBySlug } from "@/server/tenant";

/** ใช้ร่วมกันระหว่าง layout และ page ในคำขอเดียว (ไม่ยิงฐานข้อมูลซ้ำ) */
export const loadTenant = cache((slug: string) => getTenantBySlug(getPrisma(), slug));
