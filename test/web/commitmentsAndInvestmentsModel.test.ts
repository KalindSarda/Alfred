import { describe, expect, it } from "vitest";
import { buildInvestmentMosaic, buildTimelineRows, simulateLoanPartPay } from "../../web/src/commitmentsAndInvestmentsModel";
import type { CommitmentsView, Holding, InvestmentAccount } from "../../web/src/api";

describe("buildTimelineRows", () => {
  it("subtracts uncounted items from safeToSpendPaise and flags shortfalls", () => {
    const view: CommitmentsView = {
      from: "2026-12-01",
      until: "2027-01-01",
      basis: "salary",
      safeToSpendPaise: 500_000,
      freeToSpendPaise: 100_000,
      commitmentsPaise: 400_000,
      items: [
        {
          key: "card:1",
          date: "2026-12-05",
          title: "Card bill",
          amountPaise: 200_000,
          source: "card",
          accountId: "c1",
          accountName: "Millennia",
          accountKind: "card",
          counted: true,
        },
        {
          key: "loan:1",
          date: "2026-12-10",
          title: "Car loan EMI",
          amountPaise: 400_000,
          source: "loan",
          accountId: "b1",
          accountName: "HDFC",
          accountKind: "bank",
          counted: false,
        },
        {
          key: "emi:1",
          date: "2026-12-18",
          title: "Phone EMI",
          amountPaise: 200_000,
          source: "emi",
          accountId: "c1",
          accountName: "Millennia",
          accountKind: "card",
          counted: false,
        },
      ],
      shortfalls: [],
    };
    const out = buildTimelineRows(view);
    expect(out.rows[0]?.runningPaise).toBe(500_000);
    expect(out.rows[0]?.shortfall).toBe(false);
    expect(out.rows[1]?.runningPaise).toBe(100_000);
    expect(out.rows[1]?.shortfall).toBe(false);
    expect(out.rows[2]?.runningPaise).toBe(-100_000);
    expect(out.rows[2]?.shortfall).toBe(true);
    expect(out.hasShortfall).toBe(true);
  });
});

describe("simulateLoanPartPay", () => {
  it("reduces months left in shorten mode and lowers EMI in lower mode", () => {
    const loan = {
      outstandingPaise: 34_000_000,
      ratePct: 9.1,
      emiPaise: 1_482_000,
      dueDay: 30,
    };
    const shorten = simulateLoanPartPay(loan, 5_000_000, "shorten", "2026-12-01");
    expect(shorten).not.toBeNull();
    expect(shorten!.monthsSaved).toBeGreaterThan(0);
    expect(shorten!.interestSavedPaise).toBeGreaterThan(0);
    expect(shorten!.newEmiPaise).toBe(loan.emiPaise);

    const lower = simulateLoanPartPay(loan, 5_000_000, "lower", "2026-12-01");
    expect(lower).not.toBeNull();
    expect(lower!.newEmiPaise).toBeLessThan(loan.emiPaise);
    expect(lower!.emiDropPaise).toBeGreaterThan(0);
    expect(lower!.interestSavedPaise).toBeGreaterThan(0);
  });
});

describe("buildInvestmentMosaic", () => {
  it("groups by broker using only myValuePaise and annotates shared holdings", () => {
    const accounts: InvestmentAccount[] = [
      {
        id: "acc1",
        name: "Zerodha",
        purpose: null,
        color: null,
        archived: false,
        holdingCount: 2,
        valuePaise: 500_000,
        investedPaise: 400_000,
        gainPaise: 100_000,
        gainPct: 25,
        sharePct: 83.3,
      },
    ];
    const makeHolding = (over: Partial<Holding>): Holding => ({
      id: "h1",
      name: "Parag Parikh Flexi Cap",
      kind: "mf",
      kindName: "Mutual fund",
      status: "active",
      investmentAccountId: "acc1",
      accountName: "Zerodha",
      isEmergency: false,
      countsForFire: true,
      openingInvestedPaise: 0,
      openingUnitsE4: 0,
      investedPaise: 100_000,
      soldPaise: 0,
      valuePaise: 200_000,
      valueDate: "2026-12-01",
      staleDays: 0,
      gainPaise: 100_000,
      gainPct: 100,
      entries: [],
      values: [],
      tracking: "value",
      unitLabel: null,
      unitOne: null,
      ratePer: 1,
      unitsHeldE4: 0,
      ratePaise: null,
      priceLink: null,
      rateSource: null,
      avgCostPaise: null,
      lots: [],
      contributions: [],
      missingUnits: 0,
      myInvestedPaise: 100_000,
      myValuePaise: 200_000,
      myGainPaise: 100_000,
      shared: null,
      ...over,
    });

    const holdings: Holding[] = [
      makeHolding({ id: "h1", name: "PPFCF", myValuePaise: 200_000, myInvestedPaise: 150_000, myGainPaise: 50_000 }),
      makeHolding({
        id: "h2",
        name: "Nifty ETF",
        valuePaise: 500_000,
        myValuePaise: 300_000,
        myInvestedPaise: 250_000,
        myGainPaise: 50_000,
        shared: {
          partners: [
            {
              contactId: "p1",
              name: "Arun",
              putInPaise: 150_000,
              paidOutPaise: 0,
              sharePct: 40,
              valuePaise: 200_000,
              gainPaise: 50_000,
              owedPaise: 200_000,
              dueNowPaise: 0,
              entries: [],
            },
          ],
          mySharePct: 60,
          history: [],
        },
      }),
      makeHolding({
        id: "h3",
        name: "Gold 12g",
        investmentAccountId: null,
        accountName: null,
        myValuePaise: 100_000,
        myInvestedPaise: 80_000,
        myGainPaise: 20_000,
      }),
    ];

    const res = buildInvestmentMosaic(holdings, accounts);
    expect(res.totalPaise).toBe(600_000);
    expect(res.gainPaise).toBe(120_000);
    expect(res.items).toHaveLength(2);
    expect(res.items[0]?.label).toBe("Zerodha");
    expect(res.items[0]?.paise).toBe(500_000);
    expect(res.items[0]?.children?.[0]?.sub).toContain("your 60% share");
    expect(res.items[0]?.children?.[0]?.sub).toContain("Arun");
    expect(res.items[1]?.label).toBe("Mutual fund");
    expect(res.items[1]?.paise).toBe(100_000);
  });
});
