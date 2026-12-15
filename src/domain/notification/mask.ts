/** ซ่อนข้อมูลติดต่อก่อนบันทึกหรือแสดงในกล่องข้อความจำลอง (CLAUDE.md กฎข้อ 5) */

export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  return local.length === 1 ? `*@${domain}` : `${local[0]}***@${domain}`;
}

export function maskLineUserId(userId: string): string {
  if (userId.length < 8) return "***";
  return `${userId[0]}…${userId.slice(-4)}`;
}
