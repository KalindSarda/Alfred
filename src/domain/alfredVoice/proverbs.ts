/**
 * Proverbs for Alfred's voice (outputs/2026-12-04-alfred-voice-spec.md §6). One at most a day, only when the day's top
 * event carries one of the proverb's tags, never on a bad-news day. A repeat is fine: the pick rotates by day, nothing is stored.
 * Hindi is in Roman script; the sentence around it must make the meaning clear, so `meaning` travels with the text.
 */

export interface Proverb {
  id: string;
  text: string;
  meaning: string;
  tags: readonly string[];
  lang: "hi" | "en";
}

export const PROVERBS: readonly Proverb[] = [
  { id: "boond", text: "Boond boond se saagar banta hai", meaning: "Drop by drop, the ocean fills", tags: ["saving", "sip", "streak"], lang: "hi" },
  { id: "chaadar", text: "Jitni chaadar ho, utne hi pair phailao", meaning: "Stretch your legs only as far as the sheet", tags: ["budget-kept"], lang: "hi" },
  { id: "sabr", text: "Sabr ka phal meetha hota hai", meaning: "Patience bears sweet fruit", tags: ["investing", "goal-reached"], lang: "hi" },
  { id: "der", text: "Der aaye, durust aaye", meaning: "Late, but right", tags: ["late-entry", "bill-sorted"], lang: "hi" },
  { id: "aam", text: "Aam ke aam, guthliyon ke daam", meaning: "Mangoes, and paid for the stones too", tags: ["cashback"], lang: "hi" },
  { id: "saanp", text: "Saanp bhi mar jaaye aur laathi bhi na toote", meaning: "Solve it without breaking anything", tags: ["part-pay", "smart-plan"], lang: "hi" },
  { id: "chaah", text: "Jahaan chaah, wahaan raah", meaning: "Where there's a will, there's a way", tags: ["goal-back-on-track"], lang: "hi" },
  { id: "penny", text: "A penny saved is a penny earned", meaning: "Saving is earning", tags: ["saving"], lang: "en" },
  { id: "pennies", text: "Look after the pennies and the pounds look after themselves", meaning: "Small habits make big sums", tags: ["logging-streak", "small-cuts"], lang: "en" },
  { id: "stitch", text: "A stitch in time saves nine", meaning: "Early action is cheaper", tags: ["bill-early"], lang: "en" },
  { id: "coat", text: "Cut your coat according to your cloth", meaning: "Spend to your means", tags: ["budget-kept"], lang: "en" },
  { id: "rome", text: "Rome wasn't built in a day", meaning: "Big things take time", tags: ["emergency-fund", "fire"], lang: "en" },
  { id: "hay", text: "Make hay while the sun shines", meaning: "Use the good spell", tags: ["bonus", "extra-income"], lang: "en" },
  { id: "steady", text: "Slow and steady wins the race", meaning: "Consistency beats bursts", tags: ["streak"], lang: "en" },
];

export interface PickInput {
  /** Tags of the day's top event, in order of importance. */
  eventTags: readonly string[];
  /** A loss, a shortfall or anything else the person would not want a saying after. */
  badNews: boolean;
  /** Rotates the choice between equal matches; the day number (see `dayNumber`) works. */
  seed: number;
  /** Set once a proverb has already gone out today. */
  usedToday?: boolean;
}

/** Whole days since 1970-01-01 for a YYYY-MM-DD date; the same date always gives the same number. */
export const dayNumber = (date: string): number => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);

/** The proverb for today, or null: none on bad news, none if one has already gone, none unless a tag matches. */
export function pickProverb(input: PickInput, bank: readonly Proverb[] = PROVERBS): Proverb | null {
  if (input.badNews || input.usedToday) return null;
  for (const tag of input.eventTags) {
    const matches = bank.filter((p) => p.tags.includes(tag));
    if (matches.length > 0) return matches[Math.abs(input.seed) % matches.length] as Proverb;
  }
  return null;
}
