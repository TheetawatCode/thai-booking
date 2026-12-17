import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { findRawColors } from "./raw-colors";

describe("findRawColors", () => {
  it.each([
    ['className="bg-[#1f4fd8]"', "#1f4fd8"],
    ['style={{ color: "#fff" }}', "#fff"],
    ["border: 1px solid #DCCDB4;", "#DCCDB4"],
    ["background: rgb(0 0 0 / 50%)", "rgb("],
    ["color: hsl(210 40% 50%)", "hsl("],
    ["color: oklch(0.5 0.1 200)", "oklch("],
    ['className="bg-red-500"', "bg-red-500"],
    ['className="hover:text-slate-700"', "text-slate-700"],
    ['className="border-b border-gray-200"', "border-gray-200"],
    ['className="text-white"', "text-white"],
    ['className="bg-black/50"', "bg-black"],
  ])("จับสีตรงๆ ใน %s", (source, expected) => {
    expect(findRawColors(source)).toContain(expected);
  });

  it.each([
    'className="bg-surface text-ink border-hairline"',
    'className="bg-brand text-on-brand rounded-button"',
    'className="bg-slot-free text-on-slot-free"',
    'className="bg-transparent text-current"',
    '<a href="#main-content">',
    "const id = '#content'",
    'className="font-display text-accent-foreground-ish"',
  ])("ไม่จับ token เชิงความหมายหรือ anchor ใน %s", (source) => {
    expect(findRawColors(source)).toEqual([]);
  });
});

function sourceFiles(dir: string): string[] {
  try {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return sourceFiles(path);
      return /\.(tsx?|css)$/.test(name) ? [path] : [];
    });
  } catch {
    return [];
  }
}

describe("คอมโพเนนต์และหน้าเว็บใช้แต่ token เชิงความหมาย (CLAUDE.md กฎข้อ 7)", () => {
  const files = ["src/components", "src/app"].flatMap((dir) =>
    sourceFiles(join(process.cwd(), dir)),
  );

  it("พบไฟล์ที่ต้องตรวจ", () => {
    expect(files.length).toBeGreaterThan(5);
  });

  it("ไม่มี hex, rgb/hsl/oklch หรือสีพาเลตของ Tailwind ใน src/components และ src/app", () => {
    const violations = files.flatMap((file) =>
      findRawColors(readFileSync(file, "utf8")).map((hit) => `${file}: ${hit}`),
    );
    expect(violations).toEqual([]);
  });
});
