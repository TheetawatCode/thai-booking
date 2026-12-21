import { describe, expect, it } from "vitest";

import { buildBookingIcs, type IcsInput } from "./ics";

const base: IcsInput = {
  uid: "0b5f7c1e-booking@thai-booking.example",
  summary: "ตัดผมสั้น · LAWAN ATELIER",
  description: "สไตลิสต์: คุณพลอย",
  location: "LAWAN ATELIER หลังสวน",
  startsAt: new Date("2026-12-21T07:00:00Z"), // 14:00 เวลาไทย
  endsAt: new Date("2026-12-21T08:15:00Z"), // 15:15
  now: new Date("2026-12-17T03:00:00Z"),
};

const lines = (ics: string) => ics.split("\r\n");

describe("สร้างไฟล์ .ics ของนัด", () => {
  it("ขึ้นต้น/ลงท้ายเป็น VCALENDAR และมี VEVENT เดียว ใช้ CRLF ทุกบรรทัด", () => {
    const ics = buildBookingIcs(base);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  });

  it("เวลาเริ่มและจบเป็นเวลาท้องถิ่น Asia/Bangkok พร้อม VTIMEZONE (+07:00 ไม่มีเวลาออมแสง)", () => {
    const l = lines(buildBookingIcs(base));
    expect(l).toContain("DTSTART;TZID=Asia/Bangkok:20261221T140000");
    expect(l).toContain("DTEND;TZID=Asia/Bangkok:20261221T151500");
    expect(l).toContain("BEGIN:VTIMEZONE");
    expect(l).toContain("TZID:Asia/Bangkok");
    expect(l).toContain("TZOFFSETFROM:+0700");
    expect(l).toContain("TZOFFSETTO:+0700");
  });

  it("DTSTAMP เป็น UTC จากนาฬิกาที่ส่งเข้ามา (ไม่เรียกเวลาจริง)", () => {
    expect(lines(buildBookingIcs(base))).toContain("DTSTAMP:20261217T030000Z");
  });

  it("นัดที่ข้ามเที่ยงคืน (23:00–01:00) จบในวันถัดไป และ UTC ของวันก่อนหน้าแปลงถูกวัน", () => {
    const l = lines(
      buildBookingIcs({
        ...base,
        startsAt: new Date("2026-12-31T16:00:00Z"), // 23:00 31 ธ.ค. เวลาไทย
        endsAt: new Date("2026-12-31T18:00:00Z"), // 01:00 1 ม.ค.
      }),
    );
    expect(l).toContain("DTSTART;TZID=Asia/Bangkok:20261231T230000");
    expect(l).toContain("DTEND;TZID=Asia/Bangkok:20270101T010000");
  });

  it("escape อักขระพิเศษ (, ; \\ และขึ้นบรรทัดใหม่) ตาม RFC 5545", () => {
    const ics = buildBookingIcs({ ...base, summary: "a,b;c\\d", description: "บรรทัด1\nบรรทัด2" });
    expect(ics).toContain("SUMMARY:a\\,b\;c\\\\d");
    expect(ics).toContain("DESCRIPTION:บรรทัด1\\nบรรทัด2");
  });

  it("พับบรรทัดที่ยาวเกิน 75 ไบต์ โดยไม่ตัดกลางตัวอักษรไทย และคืนข้อความเดิมเมื่อรวมบรรทัด", () => {
    const long = "บริการยาวมากๆ ".repeat(20).trim();
    const ics = buildBookingIcs({ ...base, summary: long });
    for (const line of lines(ics)) {
      expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(75);
      // ถอดรหัส UTF-8 ได้โดยไม่มีตัวอักษรเสียหาย
      expect(Buffer.from(line, "utf8").toString("utf8")).toBe(line);
      expect(line).not.toContain("�");
    }
    const unfolded = ics.replaceAll("\r\n ", "");
    expect(unfolded).toContain(`SUMMARY:${long}`);
    expect(ics).toMatch(/\r\n [^\r\n]/); // มีบรรทัดต่อที่ขึ้นต้นด้วยช่องว่าง
  });

  it("ใส่ UID คงที่ SEQUENCE และสถานะ CONFIRMED ให้แอปปฏิทินอัปเดตนัดเดิมได้", () => {
    const l = lines(buildBookingIcs({ ...base, sequence: 2 }));
    expect(l).toContain(`UID:${base.uid}`);
    expect(l).toContain("SEQUENCE:2");
    expect(l).toContain("STATUS:CONFIRMED");
  });

  it("ไม่ใส่ LOCATION/DESCRIPTION เมื่อไม่ได้ส่งมา", () => {
    const bare: IcsInput = {
      ...base,
      location: undefined,
      description: undefined,
    } as unknown as IcsInput;
    const ics = buildBookingIcs(bare);
    expect(ics).not.toContain("LOCATION");
    expect(ics).not.toContain("DESCRIPTION");
  });

  it("เวลาจบไม่หลังเวลาเริ่มแล้วโยน RangeError", () => {
    expect(() => buildBookingIcs({ ...base, endsAt: base.startsAt })).toThrow(RangeError);
  });
});
