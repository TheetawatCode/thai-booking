"use client";

import { useId } from "react";

export interface ContactValues {
  name: string;
  phone: string;
  email: string;
}
export type ContactErrors = Partial<Record<keyof ContactValues, string>>;

const INPUT =
  "min-h-hit-min w-full rounded-sm border border-hairline bg-surface px-3 py-2 text-base text-ink aria-[invalid=true]:border-danger";

function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  errorId,
}: {
  label: string;
  hint?: string;
  error?: string | undefined;
  children: React.ReactNode;
  htmlFor: string;
  errorId: string;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="block font-medium">
        {label}
      </label>
      {hint ? <p className="text-ink-muted text-sm">{hint}</p> : null}
      {children}
      {error ? (
        <p id={errorId} role="alert" className="text-danger text-base">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** ฟอร์มข้อมูลผู้จอง: ทุกช่องมี label และ error ภาษาไทยที่บอกวิธีแก้ (ไม่มีช่องข้อมูลสุขภาพ) */
export function ContactForm({
  values,
  errors,
  onChange,
}: {
  values: ContactValues;
  errors: ContactErrors;
  onChange: (next: ContactValues) => void;
}) {
  const id = useId();
  const field = (key: keyof ContactValues) => ({
    id: `${id}-${key}`,
    "aria-invalid": errors[key] ? (true as const) : undefined,
    "aria-describedby": errors[key] ? `${id}-${key}-error` : undefined,
    value: values[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      onChange({ ...values, [key]: e.target.value }),
  });
  return (
    <div className="space-y-4">
      <Field
        label="ชื่อ-นามสกุล"
        htmlFor={`${id}-name`}
        errorId={`${id}-name-error`}
        error={errors.name}
      >
        <input {...field("name")} type="text" autoComplete="name" className={INPUT} />
      </Field>
      <Field
        label="เบอร์โทรศัพท์"
        hint="ใช้ติดต่อและส่งการแจ้งเตือนนัด เช่น 081-555-0123"
        htmlFor={`${id}-phone`}
        errorId={`${id}-phone-error`}
        error={errors.phone}
      >
        <input
          {...field("phone")}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          className={INPUT}
        />
      </Field>
      <Field
        label="อีเมล (ไม่บังคับ)"
        hint="ถ้าไม่กรอก จะไม่ได้รับอีเมลแจ้งเตือน"
        htmlFor={`${id}-email`}
        errorId={`${id}-email-error`}
        error={errors.email}
      >
        <input
          {...field("email")}
          type="email"
          inputMode="email"
          autoComplete="email"
          className={INPUT}
        />
      </Field>
      <p className="text-ink-muted text-sm">
        เว็บไซต์นี้เป็นงานสาธิต โปรดใช้ชื่อและเบอร์สมมติ เช่น 08X-555-XXXX ห้ามกรอกข้อมูลจริง
      </p>
    </div>
  );
}
