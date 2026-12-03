import { formatAmountInput, formatRupees, parsePaise } from "../../src/domain/money";
import { todayIst } from "../../src/domain/dates";

export const rupees = (paise: number): string => formatRupees(paise);

/** Trims trailing zeros after a decimal point: "74.50" to "74.5", "15.0" to "15", but "100" stays "100". */
function trimZeros(text: string): string {
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}

/**
 * An amount for a glance (design system, P2.1): whole rupees under ₹1,000 ("₹649"), then K with one decimal ("₹74.5K",
 * "₹15K"), then L for lakhs with up to two decimals ("₹1.5L", "₹1.41L"), then Cr ("₹2.1Cr"). A negative gets a real minus
 * ("−₹24.3K"). It rounds, so it is never the figure to store or to type into a box; tapping an `<Amount>` shows the exact one.
 */
export function glance(paise: number): string {
  if (!Number.isInteger(paise)) throw new RangeError("glance expects integer paise");
  const abs = Math.abs(paise);
  const wholeRupees = Math.round(abs / 100);
  const sign = paise < 0 && wholeRupees > 0 ? "−" : "";
  if (wholeRupees < 1000) return `${sign}₹${wholeRupees}`;
  // Tenths of a thousand; a figure that rounds up to 100K is a lakh, one that rounds up to 100L is a crore.
  const tenthsOfK = Math.round(abs / 10_000);
  if (tenthsOfK < 1000) return `${sign}₹${trimZeros((tenthsOfK / 10).toFixed(1))}K`;
  const hundredthsOfL = Math.round(abs / 100_000);
  if (hundredthsOfL < 10_000) return `${sign}₹${trimZeros((hundredthsOfL / 100).toFixed(2))}L`;
  const hundredthsOfCr = Math.round(abs / 10_000_000);
  return `${sign}₹${trimZeros((hundredthsOfCr / 100).toFixed(2))}Cr`;
}

/** The glance format under its older name; every screen that showed a compact figure now shows this one. */
export const rupeesCompact = glance;

/** "27 Oct" from an IST calendar date such as "2026-10-27". */
export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** "Tue, 27 Oct" for list group headings. */
export function longDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** "Sat 28": the weekday and day of the month, for timelines where the month is clear from the heading. */
export function dayLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" })} ${d.getUTCDate()}`;
}

/** Like parsePaise but allows zero, an empty box (as zero) and a leading minus, for opening balances. */
export function parseSignedPaise(input: string): number | null {
  const text = input.trim().replace(/,/g, "");
  if (text === "" || /^-?0+(\.0{1,2})?$/.test(text)) return 0;
  const negative = text.startsWith("-");
  const paise = parsePaise(negative ? text.slice(1) : text);
  return paise === null ? null : negative ? -paise : paise;
}

/** A stored amount as it is shown in an amount box: grouped the Indian way ("12,34,567.50"). */
export const paiseToInput = (paise: number): string => formatAmountInput(paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2), true);

/** A quantity typed as "15.2" (up to four decimals) in whole 1/10,000 units; null when it is not a positive number. */
export function qtyToE4(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(\.\d{1,4})?$/.test(t)) return null;
  const n = Math.round(Number.parseFloat(t) * 10_000);
  return n > 0 ? n : null;
}

export const e4ToQty = (e4: number): string => String(Math.round(e4) / 10_000);

export const today = (): string => todayIst();

export const newKey = (): string => crypto.randomUUID();
