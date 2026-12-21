import { Info, Phone } from "lucide-react";

import { buttonClasses } from "@/components/Button";

/** กล่องอธิบายว่าทำไมยกเลิก/เลื่อนไม่ได้ (ไอคอน + คำกำกับ ไม่พึ่งสีอย่างเดียว) */
export function Blocked({
  testId,
  title,
  message,
  phone,
}: {
  testId: string;
  title: string;
  message: string;
  /** เบอร์ร้าน ถ้ามีจะแสดงปุ่ม "โทรหาร้าน" */
  phone?: string | null;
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
      {phone ? (
        <a
          href={`tel:${phone.replaceAll("-", "")}`}
          className={buttonClasses("secondary", "gap-2")}
        >
          <Phone aria-hidden="true" size={20} className="shrink-0" />
          โทรหาร้าน {phone}
        </a>
      ) : null}
    </div>
  );
}
