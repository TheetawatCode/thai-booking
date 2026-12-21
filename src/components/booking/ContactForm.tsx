"use client";

import { useId } from "react";

import { NOTE_MAX_LENGTH, noteLength } from "@/domain/booking";

export interface ContactValues {
  name: string;
  phone: string;
  email: string;
  note: string;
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
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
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
      <Field
        label="หมายเหตุ (ไม่บังคับ)"
        hint="ไม่ต้องระบุข้อมูลสุขภาพหรือข้อมูลส่วนตัวที่อ่อนไหว"
        htmlFor={`${id}-note`}
        errorId={`${id}-note-error`}
        error={errors.note}
      >
        <textarea {...field("note")} rows={3} className={INPUT} />
        <p
          data-testid="note-counter"
          className={`text-sm ${noteLength(values.note) > NOTE_MAX_LENGTH ? "text-danger" : "text-ink-muted"}`}
        >
          {noteLength(values.note)}/{NOTE_MAX_LENGTH} ตัวอักษร
        </p>
      </Field>
      <PdpaNotice />
      <p className="text-ink-muted text-sm">
        เว็บไซต์นี้เป็นงานสาธิต โปรดใช้ชื่อและเบอร์สมมติ เช่น 08X-555-XXXX ห้ามกรอกข้อมูลจริง
      </p>
    </div>
  );
}

/** ข้อความแจ้งความเป็นส่วนตัว (PDPA) ใต้ฟอร์ม: เป็น notice ไม่ใช่ checkbox ขอความยินยอม (docs/DECISIONS.md 2569-12-15) */
function PdpaNotice() {
  return (
    <section
      aria-labelledby="pdpa-title"
      data-testid="pdpa-notice"
      className="border-hairline bg-surface rounded-card space-y-2 border p-4 text-base"
    >
      <h3 id="pdpa-title" className="font-semibold">
        ข้อมูลส่วนบุคคลของคุณ
      </h3>
      <ul className="list-disc space-y-1 pl-5">
        <li>ข้อมูลที่เก็บ: ชื่อ เบอร์โทรศัพท์ อีเมล (ถ้ากรอก) และหมายเหตุ (ถ้ากรอก)</li>
        <li>ใช้เพื่อ: จัดการนัดนี้และส่งการแจ้งเตือนนัดให้คุณเท่านั้น ไม่นำไปใช้อย่างอื่น</li>
        <li>เก็บไว้นาน: เว็บไซต์สาธิตล้างข้อมูลเป็นรอบทุกวัน</li>
        <li>ติดต่อขอดู แก้ไข หรือลบข้อมูล: เปิด issue ที่ github.com/TheetawatCode/thai-booking</li>
        <li>นี่คือเว็บไซต์สาธิต โปรดใช้ข้อมูลสมมติ ห้ามกรอกข้อมูลจริง</li>
      </ul>
      <p>
        <a
          href="/privacy"
          target="_blank"
          rel="noopener noreferrer"
          className="text-ink min-h-hit-min inline-flex items-center underline"
        >
          นโยบายความเป็นส่วนตัว (เปิดในแท็บใหม่)
        </a>
      </p>
    </section>
  );
}
