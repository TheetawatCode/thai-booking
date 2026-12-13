import { describe, expect, it } from "vitest";
import { orderAnyCandidates } from "./assign";

describe("ลำดับ resource ที่จะลองเมื่อลูกค้าเลือก ANY", () => {
  it("resource ที่มีนัดในวันนั้นน้อยกว่าได้ลองก่อน", () => {
    expect(
      orderAnyCandidates([
        { id: "a", sortOrder: 0, bookingsThatDay: 3 },
        { id: "b", sortOrder: 1, bookingsThatDay: 0 },
        { id: "c", sortOrder: 2, bookingsThatDay: 1 },
      ]),
    ).toEqual(["b", "c", "a"]);
  });

  it("จำนวนนัดเท่ากันให้ใช้ sortOrder จากน้อยไปมาก", () => {
    expect(
      orderAnyCandidates([
        { id: "z", sortOrder: 5, bookingsThatDay: 1 },
        { id: "y", sortOrder: 2, bookingsThatDay: 1 },
        { id: "x", sortOrder: 9, bookingsThatDay: 0 },
      ]),
    ).toEqual(["x", "y", "z"]);
  });

  it("จำนวนนัดและ sortOrder เท่ากันให้คงลำดับเดิม", () => {
    expect(
      orderAnyCandidates([
        { id: "p", sortOrder: 0, bookingsThatDay: 0 },
        { id: "q", sortOrder: 0, bookingsThatDay: 0 },
      ]),
    ).toEqual(["p", "q"]);
  });

  it("ไม่มี resource ว่างเลยได้รายการว่าง", () => {
    expect(orderAnyCandidates([])).toEqual([]);
  });
});
