import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "primary" | "secondary";

const BASE =
  "inline-flex min-h-hit-min min-w-hit-min items-center justify-center gap-2 rounded-button px-5 py-2 text-base font-semibold";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand text-on-brand",
  secondary: "border border-hairline bg-surface text-ink",
};

// ปุ่มที่ยังกดไม่ได้ใช้สไตล์ "เต็ม" เดียวกับช่องเวลา เพื่อไม่พึ่งสีอย่างเดียว คำอธิบายอยู่ในข้อความรอบๆ
const DISABLED = "cursor-not-allowed bg-slot-taken text-on-slot-taken";

export function buttonClasses(variant: Variant = "primary", extra?: string) {
  return classes(variant, false, extra);
}

function classes(variant: Variant, disabled: boolean | undefined, extra?: string) {
  return [BASE, disabled ? DISABLED : VARIANTS[variant], extra].filter(Boolean).join(" ");
}

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type={type} className={classes(variant, props.disabled, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={classes(variant, false, className)} {...props} />;
}
