import { Info } from "lucide-react";

/** กล่องอธิบายว่าทำไมยกเลิก/เลื่อนไม่ได้ (ไอคอน + คำกำกับ ไม่พึ่งสีอย่างเดียว) */
export function Blocked({
  testId,
  title,
  message,
}: {
  testId: string;
  title: string;
  message: string;
}) {
  return (
    <div
      data-testid={testId}
      className="border-hairline bg-surface rounded-card space-y-1 border p-4"
    >
      <p className="flex items-center gap-2 font-semibold">
        <Info aria-hidden="true" size={20} className="shrink-0" />
        {title}
      </p>
      <p>{message}</p>
    </div>
  );
}
