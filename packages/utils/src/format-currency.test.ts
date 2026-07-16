import { describe, it, expect } from "vitest";
import { formatCurrency } from "./format-currency";

describe("formatCurrency", () => {
  it("formats USD by default", () => {
    expect(formatCurrency(1234.56)).toBe("$1,234.56");
  });

  it("formats with custom currency", () => {
    expect(formatCurrency(100, "EUR")).toContain("100");
  });

  it("abbreviates large numbers by default", () => {
    expect(formatCurrency(1200000)).toBe("$1.2M");
    expect(formatCurrency(3500000000)).toBe("$3.5B");
  });

  it("supports forcing abbreviation for smaller numbers", () => {
    expect(formatCurrency(1500, "USD", true)).toBe("$1.5K");
  });
});
