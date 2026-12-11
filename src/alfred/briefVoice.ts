import { pickProverb } from "../domain/alfredVoice/proverbs";
import { type BriefingLine, dayPart } from "./voice";

/**
 * The frame around a briefing, in the voice of outputs/2026-12-04-alfred-voice-spec.md: an opening, a line on how the day
 * looks, and a closing. The same frame opens the Home card, the full brief and the Telegram morning message.
 *
 * Mood decides the address and the close: a good or ordinary day may use the first name and end lightly; a heavy day says
 * "sir", ends with reassurance and one next step, and has no banter. Wording varies by day so two days in a row never open
 * the same way (the choice rotates with the day of the year, so nothing has to be remembered). At most one Hindi word, never
 * on a heavy day. The mood is about the day, never about the person.
 */

export type Mood = "good" | "steady" | "heavy";

/** What moved the mood, read from the lines the briefing already has. */
export function moodOf(lines: readonly BriefingLine[]): Mood {
  const needs = lines.filter((l) => l.section === "needs");
  if (needs.some((l) => l.importance >= 85 || l.key === "shortfall")) return "heavy";
  if (lines.some((l) => l.key === "position" && /short of what your cards/.test(l.text))) return "heavy";
  if (lines.some((l) => l.key === "budget" && l.importance >= 58)) return needs.length > 0 ? "heavy" : "steady";
  return needs.length > 0 ? "steady" : "good";
}

const pick = <T>(options: readonly T[], day: number): T => options[day % options.length] as T;

const OPENING = {
  good: [(p: string, n: string) => `${p}, ${n}.`, (p: string, n: string) => `${p}, ${n}. Lovely to see you.`],
  steady: [(p: string, n: string) => `${p}, ${n}.`],
  heavy: [(p: string) => `${p}, sir.`],
} as const;

const GOOD_MOOD = ["A calm one, actually.", "Nothing needs you today, which is how I like it.", "Quiet, in the best way."];
const STEADY_MOOD = ["Nothing alarming, but there is a little to tidy.", "A few things for your attention, none of them urgent.", "All in hand, with one or two things to see to."];

const GOOD_CLOSE_PLAIN = ["Go and enjoy your chai.", "That is everything. Have a good day."];
const GOOD_CLOSE = ["Go and enjoy your chai.", "That is everything. Have a good day.", "Chalo, off you go."];
const STEADY_CLOSE = ["Shall I remind you again this evening?", "That is the lot. I will keep watch.", "Say the word and I will take care of the rest."];
const HEAVY_CLOSE = [
  "Nothing here is out of hand. I will keep an eye on it and tell you when we are back on track.",
  "You are covered. Shall we go through it together when you are ready?",
  "It is manageable, and I will keep watching it. Tell me where you would like to start.",
];

/**
 * Which good-news event wins when more than one is on the page (Kalind, 2026-12-11): a reached goal, then the emergency
 * fund, then extra income, then a goal back on track, then streaks and the rest. Only events the briefing can detect today
 * are listed; the others in the approved table (goal reached, extra income, no-spend and logging streaks, bills, cashback)
 * have no signal in the briefing's lines yet and are left out rather than guessed.
 */
export const EVENT_PRIORITY = ["goal-reached", "emergency-fund", "extra-income", "goal-back-on-track", "streak", "saving"] as const;

/** The good-news tags in the lines, best first. */
export function eventTags(lines: readonly BriefingLine[]): string[] {
  const found = new Set(lines.flatMap((l) => (l.event ? [l.event] : [])));
  return [...EVENT_PRIORITY.filter((t) => found.has(t)), ...[...found].filter((t) => !(EVENT_PRIORITY as readonly string[]).includes(t))];
}

export interface BriefFrame {
  mood: Mood;
  /** "Good morning, Kalind." with the address the mood chose. */
  opening: string;
  /** One line of how the day looks. */
  moodLine: string;
  closing: string;
}

const PART = { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening" } as const;

/** How many things need attention, said in words ("Two things need you today"). */
const COUNT_WORD = ["No", "One", "Two", "Three", "Four", "Five"] as const;

export function briefFrame(input: { name: string; now: Date; lines: readonly BriefingLine[]; dayOfYear: number }): BriefFrame {
  const mood = moodOf(input.lines);
  const part = PART[dayPart(input.now)];
  const day = input.dayOfYear;
  const needs = input.lines.filter((l) => l.section === "needs").length;
  const opening = (pick(OPENING[mood], day) as (p: string, n: string) => string)(part, input.name);
  const moodLine =
    mood === "good"
      ? pick(GOOD_MOOD, day)
      : mood === "steady"
        ? pick(STEADY_MOOD, day)
        : `${COUNT_WORD[Math.min(needs, 5)] ?? "Several"} ${needs === 1 ? "thing needs" : "things need"} you today, and I would rather you heard ${needs === 1 ? "it" : "them"} from me.`;
  // A proverb only on a good day, one at most, never heavy. The plain closings are used so the day has one Hindi touch, not two.
  const proverb = mood === "good" ? pickProverb({ eventTags: eventTags(input.lines), badNews: false, seed: day }) : null;
  const closing = proverb
    ? `${pick(GOOD_CLOSE_PLAIN, day)} ${proverb.text}. ${proverb.meaning}.`
    : pick(mood === "good" ? GOOD_CLOSE : mood === "steady" ? STEADY_CLOSE : HEAVY_CLOSE, day);
  return { mood, opening, moodLine, closing };
}

/** The Telegram morning message: opening and mood, what is available, what needs you, since yesterday, coming up, closing. */
export function morningMessage(frame: BriefFrame, safeLine: string | null, needs: string[], since: string | null, coming: string | null): string[] {
  const out = [`${frame.opening} ${frame.moodLine}`];
  if (safeLine) out.push("", safeLine);
  if (needs.length > 0) out.push("", "Needs you:", ...needs.map((a) => `• ${a}`));
  if (since) out.push("", `Since yesterday: ${since}`);
  if (coming && !needs.includes(coming)) out.push("", `Coming up: ${coming}`);
  out.push("", frame.closing);
  return out;
}

/** The evening check-in: one easy question. */
export const EVENING_QUESTION = "Anything to log from today? A plain 'nothing' counts too.";
