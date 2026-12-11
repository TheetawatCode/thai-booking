import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "thai-booking · ระบบจองคิวออนไลน์ (เว็บไซต์สาธิต)",
  description: "แพลตฟอร์มจองคิวออนไลน์แบบหลายร้าน งาน Portfolio ข้อมูลทั้งหมดเป็นข้อมูลสมมติ",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className="h-full antialiased">
      <body className="flex min-h-full flex-col text-base leading-relaxed">{children}</body>
    </html>
  );
}
