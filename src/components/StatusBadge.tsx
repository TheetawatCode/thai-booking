import { CheckCheck, CircleCheck, CircleX, Clock, UserX, type LucideIcon } from "lucide-react";

import { statusDisplay, type BookingStatus, type StatusDisplay } from "@/domain/booking";

const ICONS: Record<StatusDisplay["icon"], LucideIcon> = {
  clock: Clock,
  "circle-check": CircleCheck,
  "check-check": CheckCheck,
  "circle-x": CircleX,
  "user-x": UserX,
};

const TONES: Record<StatusDisplay["tone"], string> = {
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-warning",
  danger: "bg-danger-tint text-danger",
};

/** ป้ายสถานะนัด: ไอคอนและคำกำกับเสมอ ไม่บอกด้วยสีอย่างเดียว */
export function StatusBadge({ status }: { status: BookingStatus }) {
  const { label, tone, icon } = statusDisplay(status);
  const Icon = ICONS[icon];
  return (
    <span
      className={`rounded-pill inline-flex items-center gap-1 px-3 py-1 text-xs leading-5 font-medium ${TONES[tone]}`}
    >
      <Icon aria-hidden="true" size={16} />
      {label}
    </span>
  );
}
