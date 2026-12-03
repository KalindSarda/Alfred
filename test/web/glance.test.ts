import { describe, expect, it } from "vitest";
import { glance } from "../../web/src/format";

const r = (rupees: number) => Math.round(rupees * 100);

describe("glance", () => {
  it("shows whole rupees under 1,000", () => {
    expect(glance(r(649))).toBe("₹649");
    expect(glance(0)).toBe("₹0");
    expect(glance(r(0.4))).toBe("₹0");
    expect(glance(r(999))).toBe("₹999");
    expect(glance(r(649.6))).toBe("₹650");
  });

  it("shows thousands as K with one decimal, dropping a trailing .0", () => {
    expect(glance(r(1000))).toBe("₹1K");
    expect(glance(r(74_500))).toBe("₹74.5K");
    expect(glance(r(15_000))).toBe("₹15K");
    expect(glance(r(9_840))).toBe("₹9.8K");
    expect(glance(r(45_800))).toBe("₹45.8K");
    expect(glance(r(38_500))).toBe("₹38.5K");
  });

  it("shows lakhs as L with up to two decimals, dropping trailing zeros", () => {
    expect(glance(r(150_000))).toBe("₹1.5L");
    expect(glance(r(141_000))).toBe("₹1.41L");
    expect(glance(r(342_000))).toBe("₹3.42L");
    expect(glance(r(100_000))).toBe("₹1L");
    expect(glance(r(704_549))).toBe("₹7.05L");
  });

  it("shows crores as Cr", () => {
    expect(glance(r(21_000_000))).toBe("₹2.1Cr");
    expect(glance(r(10_000_000))).toBe("₹1Cr");
    expect(glance(r(72_300_000))).toBe("₹7.23Cr");
  });

  it("moves up a unit instead of showing 100K or 100L", () => {
    expect(glance(r(999.6))).toBe("₹1K");
    expect(glance(r(99_960))).toBe("₹1L");
    expect(glance(r(9_999_600))).toBe("₹1Cr");
  });

  it("puts a real minus before the symbol", () => {
    expect(glance(-r(24_300))).toBe("−₹24.3K");
    expect(glance(-r(649))).toBe("−₹649");
    expect(glance(-r(150_000))).toBe("−₹1.5L");
    expect(glance(-r(0.3))).toBe("₹0");
  });

  it("refuses anything but whole paise", () => {
    expect(() => glance(1.5)).toThrow(RangeError);
  });
});

describe("dates", () => {
  it("writes the heading as Thu, 3 Dec and the timeline day as Sat 28", async () => {
    const { longDate, dayLabel } = await import("../../web/src/format");
    expect(longDate("2026-12-03")).toBe("Thu, 3 Dec");
    expect(longDate("2026-11-25")).toBe("Wed, 25 Nov");
    expect(dayLabel("2026-11-28")).toBe("Sat 28");
    expect(dayLabel("2026-12-01")).toBe("Tue 1");
  });
});
