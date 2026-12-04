import { describe, expect, it } from "vitest";
import { formatDateIN, formatInr } from "./format";

describe("formatInr", () => {
  it("groups lakh/crore style", () => {
    expect(formatInr(0)).toBe("0");
    expect(formatInr(500)).toBe("500");
    expect(formatInr(14200)).toBe("14,200");
    expect(formatInr(150000)).toBe("1,50,000");
    expect(formatInr(1240000)).toBe("12,40,000");
    expect(formatInr(10000000)).toBe("1,00,00,000");
  });
});

describe("formatDateIN", () => {
  it("formats DD/MM/YYYY", () => {
    expect(formatDateIN(new Date(2026, 11, 6))).toBe("06/12/2026");
    expect(formatDateIN(new Date(2026, 0, 9))).toBe("09/01/2026");
  });
});
