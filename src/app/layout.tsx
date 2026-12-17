import type { Metadata } from "next";

import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "thai-booking · ระบบจองคิวออนไลน์ (เว็บไซต์สาธิต)",
  description: "แพลตฟอร์มจองคิวออนไลน์แบบหลายร้าน งาน Portfolio ข้อมูลทั้งหมดเป็นข้อมูลสมมติ",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${fontVariables} h-full antialiased`}>
      <body className="bg-canvas text-ink font-body flex min-h-full flex-col">{children}</body>
    </html>
  );
}
