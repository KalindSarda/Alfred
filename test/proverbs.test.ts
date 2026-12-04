import { describe, expect, it } from "vitest";
import { PROVERBS, pickProverb } from "../src/domain/alfredVoice/proverbs";

const base = { eventTags: ["streak"], badNews: false, lastUsed: {}, today: "2026-12-04", seed: 0 };

describe("proverb picker", () => {
  it("has the spec's eighteen, each with a meaning and a tag", () => {
    expect(PROVERBS).toHaveLength(18);
    expect(new Set(PROVERBS.map((p) => p.id)).size).toBe(18);
    for (const p of PROVERBS) expect(p.meaning && p.tags.length > 0).toBeTruthy();
  });
  it("matches on the day's top event tag", () => {
    expect(pickProverb({ ...base, eventTags: ["cashback"] })?.id).toBe("aam");
    expect(pickProverb({ ...base, eventTags: ["no-such-tag"] })).toBeNull();
  });
  it("rotates between equal matches", () => {
    const ids = [0, 1].map((seed) => pickProverb({ ...base, seed })?.id);
    expect(new Set(ids).size).toBe(2);
  });
  it("does not repeat within 30 days, and may on the 30th", () => {
    const all = { boond: "2026-11-20", steady: "2026-11-20" };
    expect(pickProverb({ ...base, lastUsed: all })).toBeNull();
    expect(pickProverb({ ...base, lastUsed: { boond: "2026-11-04", steady: "2026-11-04" } })).not.toBeNull();
  });
  it("falls through to the next tag when the first has nothing fresh", () => {
    expect(pickProverb({ ...base, eventTags: ["cashback", "bonus"], lastUsed: { aam: "2026-12-01" } })?.id).toBe("hay");
  });
  it("says nothing on bad news or when one has gone today", () => {
    expect(pickProverb({ ...base, badNews: true })).toBeNull();
    expect(pickProverb({ ...base, usedToday: true })).toBeNull();
  });
});
