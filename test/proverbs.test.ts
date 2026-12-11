import { describe, expect, it } from "vitest";
import { dayNumber, PROVERBS, pickProverb } from "../src/domain/alfredVoice/proverbs";

const base = { eventTags: ["streak"], badNews: false, seed: dayNumber("2026-12-04") };

describe("proverb picker", () => {
  it("has fourteen, each with a meaning and a tag, and none of the cut ones", () => {
    expect(PROVERBS).toHaveLength(14);
    expect(new Set(PROVERBS.map((p) => p.id)).size).toBe(14);
    for (const p of PROVERBS) expect(p.meaning && p.tags.length > 0).toBeTruthy();
    for (const id of ["anaar", "murgi", "eggs", "jaan"]) expect(PROVERBS.some((p) => p.id === id)).toBe(false);
  });
  it("matches on the day's top event tag", () => {
    expect(pickProverb({ ...base, eventTags: ["cashback"] })?.id).toBe("aam");
    expect(pickProverb({ ...base, eventTags: ["no-such-tag"] })).toBeNull();
  });
  it("gives the same proverb all day, and rotates between days", () => {
    const day = (d: string) => pickProverb({ ...base, seed: dayNumber(d) })?.id;
    expect(day("2026-12-04")).toBe(day("2026-12-04"));
    const week = ["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"].map(day);
    expect(new Set(week).size).toBe(2);
  });
  it("falls through to the next tag when the first has no proverb", () => {
    expect(pickProverb({ ...base, eventTags: ["no-such-tag", "bonus"] })?.id).toBe("hay");
  });
  it("says nothing on bad news or when one has gone today", () => {
    expect(pickProverb({ ...base, badNews: true })).toBeNull();
    expect(pickProverb({ ...base, usedToday: true })).toBeNull();
  });
});
