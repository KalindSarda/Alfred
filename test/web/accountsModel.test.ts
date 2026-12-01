import { describe, expect, it } from "vitest";
import { buildAccountsMosaic, cardFillPct, suggestAccountColor, swatchFor } from "../../web/src/accountsModel";
import type { BankAccount, CardAccount } from "../../web/src/api";

const bank = (over: Partial<BankAccount>): BankAccount => ({
  id: "b1",
  kind: "bank",
  name: "HDFC Bank",
  last4: "1234",
  color: null,
  openingBalancePaise: 0,
  countsTowardSafeToSpend: true,
  isEmergency: false,
  balancePaise: 50_000_00,
  blockedPaise: 0,
  availablePaise: 50_000_00,
  archived: false,
  entryCount: 1,
  ...over,
});

const card = (over: Partial<CardAccount>): CardAccount => ({
  id: "c1",
  kind: "card",
  name: "Millennia",
  last4: "8812",
  color: "indigo",
  creditLimitPaise: 100_000_00,
  statementDay: 18,
  dueDay: 3,
  openingOutstandingPaise: 0,
  archived: false,
  entryCount: 1,
  outstandingPaise: 20_000_00,
  unbilledPaise: 5_000_00,
  statementOutstandingPaise: 15_000_00,
  emiToComePaise: 10_000_00,
  availableCreditPaise: 70_000_00,
  utilizationPct: 30,
  nextStatementDate: "2026-12-18",
  nextDueDate: "2027-01-03",
  ...over,
});

describe("accountsModel", () => {
  it("suggests swatch keys from bank/card names per design system §5.6", () => {
    expect(suggestAccountColor("HDFC Millennia")).toBe("indigo");
    expect(suggestAccountColor("Amazon Pay ICICI")).toBe("graphite");
    expect(suggestAccountColor("SBI Savings")).toBe("blue");
    expect(suggestAccountColor("Axis Ace")).toBe("pink");
    expect(suggestAccountColor("OneCard")).toBe("dusk");
    expect(suggestAccountColor("Yes Bank")).toBe("ocean");
    expect(suggestAccountColor("Unknown Bank")).toBeNull();
    expect(swatchFor(null, "green").key).toBe("green");
  });

  it("builds Accounts mosaic with positive banks and hatched red card debt", () => {
    const items = buildAccountsMosaic(
      [bank({ id: "b1", name: "HDFC", balancePaise: 40_000_00, color: "indigo" }), bank({ id: "b2", balancePaise: 0 })],
      [card({ id: "c1", name: "Millennia", outstandingPaise: 18_000_00 }), card({ id: "c2", outstandingPaise: 0 })],
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ key: "bank:b1", color: "indigo", accountKind: "bank" });
    expect(items[1]).toMatchObject({ key: "card:c1", label: "Millennia owes", variant: "owe", color: "red", accountKind: "card" });
  });

  it("calculates card utilisation including EMIs to come", () => {
    expect(cardFillPct(card({ creditLimitPaise: 100_000_00, outstandingPaise: 20_000_00, emiToComePaise: 10_000_00 }))).toBe(30);
    expect(cardFillPct(card({ creditLimitPaise: 10_000_00, outstandingPaise: 12_000_00, emiToComePaise: 0 }))).toBe(100);
  });
});
