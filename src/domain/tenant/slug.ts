/** เส้นทางระดับแรกที่ไม่ใช่ slug ของร้าน (หน้าของแพลตฟอร์ม, API และไฟล์ใน public) */
const RESERVED = new Set(["about", "privacy", "admin", "api", "tenants", "favicon.ico"]);

/** slug ของร้านจาก pathname หรือ null ถ้าไม่ใช่เส้นทางของร้าน (ใช้ใน proxy ตรวจร้านก่อนเริ่ม stream) */
export function tenantSlugOf(pathname: string): string | null {
  const first = pathname.split("/")[1];
  if (!first || first.startsWith("_next")) return null;
  let slug: string;
  try {
    slug = decodeURIComponent(first);
  } catch {
    return null;
  }
  return RESERVED.has(slug) ? null : slug;
}
