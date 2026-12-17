import { Anuphan, IBM_Plex_Sans_Thai, Kanit, Trirong } from "next/font/google";

// self-host ตอน build ตัวแปรเหล่านี้ถูกอ้างจาก --theme-font-* ใน src/themes/*.css
// ไม่ preload: browser ดาวน์โหลดเฉพาะไฟล์ฟอนต์ที่หน้านั้นใช้จริง
// (next/font ต้องการค่าแบบ literal ในไฟล์นี้ จึงเขียนซ้ำแทนการ spread)
const plexSansThai = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans-thai",
  display: "swap",
  preload: false,
});
const anuphan = Anuphan({
  subsets: ["thai", "latin"],
  variable: "--font-anuphan",
  display: "swap",
  preload: false,
});
const trirong = Trirong({
  subsets: ["thai", "latin"],
  weight: ["400"],
  variable: "--font-trirong",
  display: "swap",
  preload: false,
});
const kanit = Kanit({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-kanit",
  display: "swap",
  preload: false,
});

export const fontVariables = [plexSansThai, anuphan, trirong, kanit]
  .map((font) => font.variable)
  .join(" ");
