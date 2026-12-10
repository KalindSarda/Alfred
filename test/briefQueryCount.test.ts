import { describe, expect, it } from "vitest";
import { transactions } from "../src/db/schema";
import { listAccountsWithFigures } from "../src/services/ledger";
import { getBriefing, getFullBrief } from "../src/services/alfred";
import { createDemoData } from "../src/services/demo";
import { newId, nowIso } from "../src/utils/id";
import { createUser, db } from "./helpers";
import { countingDb } from "./queryCount";

const TODAY = "2026-12-01";
const NOW = new Date("2026-12-01T09:00:00+05:30");

/** Workers Free allows 50 D1 queries per request; record current baseline and fail if it regresses further (see QUERY-COUNT.md). */
const MEASURED_CEILING = {
  newUser: 30,
  demoUser: 90,
  manyTxns: 95,
};

function summarizeSql(sql: string[]): string {
  const counts = new Map<string, number>();
  for (const q of sql) {
    const match = q.match(/\b(?:from|into|update)\s+"?([a-z_]+)"?/i);
    const key = match ? match[1]! : q.slice(0, 32);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([t, n]) => `${t}:${n}`)
    .join(", ");
}

describe("GET /api/alfred/brief D1 query count", () => {
  it("measures and enforces ceiling for new user", async () => {
    const userId = await createUser();
    const full = countingDb();
    await getFullBrief(full.db, userId, TODAY, NOW);
    const home = countingDb();
    await getBriefing(home.db, userId, TODAY, NOW);

    console.log(`BRIEF_COUNT new-user: full=${full.log.count} (strict=${full.log.strict}) [${summarizeSql(full.log.sql)}] | home=${home.log.count}`);
    expect(full.log.count).toBeLessThanOrEqual(MEASURED_CEILING.newUser);
  });

  it("measures and enforces ceiling for demo-data user", async () => {
    const userId = await createUser();
    await createDemoData(db, userId, TODAY);

    const full = countingDb();
    await getFullBrief(full.db, userId, TODAY, NOW);
    const home = countingDb();
    await getBriefing(home.db, userId, TODAY, NOW);

    console.log(`BRIEF_COUNT demo-user: full=${full.log.count} (strict=${full.log.strict}) [${summarizeSql(full.log.sql)}] | home=${home.log.count}`);
    expect(full.log.count).toBeLessThanOrEqual(MEASURED_CEILING.demoUser);
  });

  it("measures and enforces ceiling for user with many transactions (250+)", async () => {
    const userId = await createUser();
    await createDemoData(db, userId, TODAY);
    const accts = await listAccountsWithFigures(db, userId, TODAY);
    const bank = accts.find((a) => a.kind === "bank")!;

    const batchRows = Array.from({ length: 250 }, (_, i) => ({
      id: newId(),
      userId,
      type: "expense" as const,
      amountPaise: 15_000 + (i % 50) * 100,
      accountId: bank.id,
      txnDate: `2026-11-${String((i % 28) + 1).padStart(2, "0")}`,
      merchant: `Merchant ${i % 15}`,
      status: "confirmed" as const,
      source: "web" as const,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }));
    for (let i = 0; i < batchRows.length; i += 4) {
      await db.insert(transactions).values(batchRows.slice(i, i + 4));
    }

    const full = countingDb();
    await getFullBrief(full.db, userId, TODAY, NOW);
    const home = countingDb();
    await getBriefing(home.db, userId, TODAY, NOW);

    console.log(`BRIEF_COUNT many-txns: full=${full.log.count} (strict=${full.log.strict}) [${summarizeSql(full.log.sql)}] | home=${home.log.count}`);
    expect(full.log.count).toBeLessThanOrEqual(MEASURED_CEILING.manyTxns);
  });
});
