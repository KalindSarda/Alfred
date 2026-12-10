import { describe, expect, it } from "vitest";
import { briefFrame, moodOf, morningMessage } from "../src/alfred/briefVoice";
import type { BriefingLine } from "../src/alfred/voice";

const line = (key: string, section: BriefingLine["section"], importance: number, text = key): BriefingLine => ({ key, section, importance, text });
const NOW = new Date("2026-12-04T04:00:00Z");

describe("briefing mood and frame", () => {
  it("reads the mood from the lines", () => {
    expect(moodOf([])).toBe("good");
    expect(moodOf([line("rent", "needs", 60)])).toBe("steady");
    expect(moodOf([line("bills", "needs", 85)])).toBe("heavy");
  });
  it("says sir only on a heavy day and never repeats the opening on consecutive days", () => {
    const heavy = briefFrame({ name: "Kalind", now: NOW, lines: [line("bills", "needs", 90)], dayOfYear: 10 });
    expect(heavy.opening).toContain("sir");
    expect(heavy.moodLine).not.toMatch(/chai|lovely/i);
    const good = [1, 2, 3, 4].map((d) => briefFrame({ name: "Kalind", now: NOW, lines: [], dayOfYear: d }));
    for (const f of good) expect(f.opening).not.toContain("sir");
    for (let i = 1; i < good.length; i++) expect(good[i]!.opening + good[i]!.closing).not.toBe(good[i - 1]!.opening + good[i - 1]!.closing);
  });
  it("keeps Hindi off a heavy day", () => {
    for (let d = 0; d < 6; d++) expect(briefFrame({ name: "K", now: NOW, lines: [line("bills", "needs", 90)], dayOfYear: d }).closing).not.toMatch(/chalo/i);
  });
  it("builds the morning message without repeating an item", () => {
    const f = briefFrame({ name: "Kalind", now: NOW, lines: [], dayOfYear: 3 });
    const text = morningMessage(f, "Safe line.", ["Rent due."], null, "Rent due.").join("\n");
    expect(text.match(/Rent due\./g)).toHaveLength(1);
    expect(text.startsWith("Good ")).toBe(true);
  });
});
