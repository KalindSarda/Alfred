import { describe, expect, it } from "vitest";
import { login, makeApp, registeredUser } from "./api-helpers";

type Json = Record<string, any>;

async function session() {
  const app = makeApp();
  const user = await registeredUser();
  const cookie = await login(app, user.email);
  const api = async (method: string, path: string, body?: unknown) => {
    const res = await app.call(method, path, { cookie, ...(body !== undefined && { body }) });
    const text = await res.text();
    return { status: res.status, json: (text ? JSON.parse(text) : null) as Json };
  };
  return { api };
}

describe("GET /api/alfred/brief", () => {
  it("returns the worked-out sections alongside the day's lines, uncapped, in conversation order", async () => {
    const { api } = await session();
    const hdfc = (await api("POST", "/api/accounts", { kind: "bank", name: "HDFC", openingBalancePaise: 5_00_000_00 })).json;
    const cats = (await api("GET", "/api/categories")).json.items as Json[];
    const salary = cats.find((c) => c.name === "Salary")!.id;
    const groceries = cats.find((c) => c.name === "Groceries")!.id;
    const add = (body: object) => api("POST", "/api/transactions", body);
    await add({ type: "income", amountPaise: 80_000_00, txnDate: "2026-10-01", accountId: hdfc.id, categoryId: salary });
    await add({ type: "expense", amountPaise: 2_000_00, txnDate: "2026-10-05", accountId: hdfc.id, categoryId: groceries });

    const res = await api("GET", "/api/alfred/brief");
    expect(res.status).toBe(200);
    const keys = (res.json.sections as Json[]).map((s) => s.key);
    expect(keys).toContain("month");
    expect(keys).toContain("cushion");
    const order = ["needs", "position", "month", "cushion", "coming", "watch", "progress", "trends"];
    expect([...keys].sort((a, b) => order.indexOf(a) - order.indexOf(b))).toEqual(keys);
    const month = (res.json.sections as Json[]).find((s) => s.key === "month")!;
    expect(month.lines[0].text).toContain("brought in ₹80K");
  });

  it("matches Home hero glance rounding (₹1.02L) in both /api/alfred/brief and /api/alfred/briefing", async () => {
    const { api } = await session();
    await api("POST", "/api/accounts", { kind: "bank", name: "HDFC", openingBalancePaise: 1_02_000_00 });
    const [brief, briefing] = await Promise.all([api("GET", "/api/alfred/brief"), api("GET", "/api/alfred/briefing")]);
    expect(brief.status).toBe(200);
    expect(briefing.status).toBe(200);
    const briefPos = (brief.json.sections as Json[]).find((s) => s.key === "position")?.lines[0]?.text;
    const homePos = (briefing.json.sections as Json[]).find((s) => s.key === "position")?.lines[0]?.text;
    expect(briefPos).toContain("₹1.02L");
    expect(homePos).toContain("₹1.02L");
    expect(briefPos).toBe(homePos);
  });

  it("leaves Home's briefing as it was: capped, with none of the worked-out sections", async () => {
    const { api } = await session();
    await api("POST", "/api/accounts", { kind: "bank", name: "HDFC", openingBalancePaise: 1_000_00 });
    const res = await api("GET", "/api/alfred/briefing");
    expect(res.status).toBe(200);
    expect((res.json.sections as Json[]).some((s) => s.key === "month" || s.key === "cushion")).toBe(false);
  });
});
