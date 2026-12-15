import { describe, expect, it } from "vitest";

import { instantAt } from "../time";
import { NOTIFICATION_TEMPLATES } from "./plan";
import { renderEmail, renderLine, type MessageData } from "./templates";

const MANAGE_URL =
  "https://demo.example.com/chang-kao/manage/AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd";

const data: MessageData = {
  template: "BOOKED",
  tenantName: "ช่างเก้า บาร์เบอร์ แอนด์ ซาลอน",
  serviceName: "ตัดผมชาย",
  resourceLabel: "ช่าง",
  resourceName: "ช่างเอ",
  contactName: "สมชาย ใจดี",
  // พฤ. 14 ม.ค. 2570 13:00–14:00 เวลาไทย
  startsAt: instantAt("2027-01-14", "13:00"),
  endsAt: instantAt("2027-01-14", "14:00"),
  timezone: "Asia/Bangkok",
  manageUrl: MANAGE_URL,
};

describe.each(NOTIFICATION_TEMPLATES)("เทมเพลต %s", (template) => {
  const email = renderEmail({ ...data, template });
  const line = renderLine({ ...data, template });

  it("อีเมลมีชื่อร้าน บริการ วันที่ พ.ศ. เวลา และลิงก์จัดการนัด", () => {
    for (const body of [email.html, email.text]) {
      expect(body).toContain("ช่างเก้า บาร์เบอร์ แอนด์ ซาลอน");
      expect(body).toContain("ตัดผมชาย");
      expect(body).toContain("พฤ. 14 ม.ค. 2570");
      expect(body).toContain("13:00–14:00 น.");
      expect(body).toContain(MANAGE_URL);
    }
    expect(email.subject).toContain("ช่างเก้า บาร์เบอร์ แอนด์ ซาลอน");
  });

  it("ข้อความ LINE มีชื่อร้าน บริการ วันที่ พ.ศ. เวลา และลิงก์จัดการนัด", () => {
    expect(line.text).toContain("ช่างเก้า บาร์เบอร์ แอนด์ ซาลอน");
    expect(line.text).toContain("ตัดผมชาย");
    expect(line.text).toContain("พฤ. 14 ม.ค. 2570");
    expect(line.text).toContain("13:00–14:00 น.");
    expect(line.text).toContain(MANAGE_URL);
  });

  it("ทุกข้อความบอกว่าเป็นเว็บไซต์สาธิต", () => {
    expect(email.text).toContain("เว็บไซต์สาธิต");
    expect(email.html).toContain("เว็บไซต์สาธิต");
    expect(line.text).toContain("เว็บไซต์สาธิต");
  });

  it("ตรงกับ snapshot", () => {
    expect({ email, line }).toMatchSnapshot();
  });
});

describe("ความปลอดภัยของเนื้อหา", () => {
  it("escape ชื่อที่ผู้จองกรอกในอีเมล HTML", () => {
    const email = renderEmail({ ...data, contactName: `<script>alert("x")</script> & 'คุณ'` });
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;คุณ&#39;",
    );
    // ข้อความล้วนไม่ต้อง escape
    expect(email.text).toContain(`<script>alert("x")</script>`);
  });

  it("ลิงก์ในอีเมลอยู่ใน href ที่ escape แล้ว", () => {
    const email = renderEmail({ ...data, manageUrl: "https://x.example.com/a?b=1&c=2" });
    expect(email.html).toContain('href="https://x.example.com/a?b=1&amp;c=2"');
  });
});

describe("วันเวลาตามเขตเวลาของร้าน", () => {
  it("นัด 23:30 UTC แสดงเป็นวันถัดไป 06:30 น. ตามเวลาไทย", () => {
    const line = renderLine({
      ...data,
      startsAt: new Date("2027-01-13T23:30:00Z"),
      endsAt: new Date("2027-01-14T00:30:00Z"),
    });
    expect(line.text).toContain("พฤ. 14 ม.ค. 2570");
    expect(line.text).toContain("06:30–07:30 น.");
  });

  it("นัดที่ไม่มีชื่อผู้ให้บริการ (ไม่ระบุ) ไม่แสดงบรรทัดผู้ให้บริการ", () => {
    const line = renderLine({ ...data, resourceName: null });
    expect(line.text).not.toContain("ช่าง:");
  });
});
