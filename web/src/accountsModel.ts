import type { BankAccount, CardAccount } from "./api";
import { rupeesCompact } from "./format";
import type { DataColor, MosaicItem } from "./mosaic";
import { CATEGORY_SET, spreadColors } from "./homeModel";

export type AccountColorKey =
  | "blue"
  | "indigo"
  | "purple"
  | "pink"
  | "red"
  | "orange"
  | "teal"
  | "green"
  | "graphite"
  | "sunset"
  | "ocean"
  | "dusk";

export interface AccountSwatch {
  key: AccountColorKey;
  label: string;
  mosaicColor: DataColor;
  cssBg: string;
  darkText?: boolean;
}

export const ACCOUNT_SWATCHES: readonly AccountSwatch[] = [
  { key: "blue", label: "Blue", mosaicColor: "blue", cssBg: "var(--sw-blue)" },
  { key: "indigo", label: "Indigo", mosaicColor: "indigo", cssBg: "var(--sw-indigo)" },
  { key: "purple", label: "Purple", mosaicColor: "purple", cssBg: "var(--sw-purple)" },
  { key: "pink", label: "Pink", mosaicColor: "pink", cssBg: "var(--sw-pink)" },
  { key: "red", label: "Red", mosaicColor: "red", cssBg: "var(--sw-red)" },
  { key: "orange", label: "Orange", mosaicColor: "orange", cssBg: "var(--sw-orange)", darkText: true },
  { key: "teal", label: "Teal", mosaicColor: "teal", cssBg: "var(--sw-teal)", darkText: true },
  { key: "green", label: "Green", mosaicColor: "green", cssBg: "var(--sw-green)", darkText: true },
  { key: "graphite", label: "Graphite", mosaicColor: "gray", cssBg: "var(--sw-graphite)" },
  { key: "sunset", label: "Sunset", mosaicColor: "orange", cssBg: "var(--sw-sunset)" },
  { key: "ocean", label: "Ocean", mosaicColor: "blue", cssBg: "var(--sw-ocean)" },
  { key: "dusk", label: "Dusk", mosaicColor: "indigo", cssBg: "var(--sw-dusk)" },
];

const SUGGESTIONS: [RegExp, AccountColorKey][] = [
  [/hdfc/i, "indigo"],
  [/icici|amazon/i, "graphite"],
  [/\bsbi\b|state bank/i, "blue"],
  [/axis/i, "pink"],
  [/kotak/i, "red"],
  [/amex|american/i, "teal"],
  [/onecard|one card/i, "dusk"],
  [/idfc/i, "purple"],
  [/\byes\b/i, "ocean"],
  [/hsbc/i, "red"],
];

/** Suggests a swatch key from an account/card name (design system §5.6). */
export function suggestAccountColor(name: string): AccountColorKey | null {
  for (const [re, key] of SUGGESTIONS) {
    if (re.test(name)) return key;
  }
  return null;
}

export function swatchFor(color: string | null | undefined, fallback: AccountColorKey = "blue"): AccountSwatch {
  return ACCOUNT_SWATCHES.find((s) => s.key === color) ?? ACCOUNT_SWATCHES.find((s) => s.key === fallback)!;
}

export interface AccountsMosaicItem extends MosaicItem {
  accountId: string;
  accountKind: "bank" | "card";
}

/** An account's usual tile colour: one of the category colours, picked from its name so it stays the same each time. */
function accountColor(name: string): DataColor {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return CATEGORY_SET[hash % CATEGORY_SET.length]!;
}

/** Builds Money > Accounts mosaic items: positive bank balances + hatched red card debt (design system §5.2). */
export function buildAccountsMosaic(banks: readonly BankAccount[], cards: readonly CardAccount[]): AccountsMosaicItem[] {
  const items: AccountsMosaicItem[] = [];
  for (const b of banks) {
    if (b.archived || b.balancePaise <= 0) continue;
        const sub = b.isEmergency
      ? "emergency fund"
      : b.blockedPaise > 0
        ? `${rupeesCompact(b.balancePaise - b.blockedPaise)} free · ${rupeesCompact(b.blockedPaise)} blocked`
        : b.countsTowardSafeToSpend
          ? "counts toward spending"
          : "set aside";
    items.push({
      key: `bank:${b.id}`,
      label: b.name,
      paise: b.balancePaise,
      color: accountColor(b.name),
      sub,
      accountId: b.id,
      accountKind: "bank",
    });
  }
  for (const c of cards) {
    if (c.archived || c.outstandingPaise <= 0) continue;
    items.push({
      key: `card:${c.id}`,
      label: `${c.name} owes`,
      paise: c.outstandingPaise,
      color: "red",
      sub: "on your card",
      variant: "owe",
      accountId: c.id,
      accountKind: "card",
    });
  }
  return spreadColors(items);
}

/** Card utilisation % including EMIs to come (design system §5.3). */
export function cardFillPct(card: CardAccount): number {
  if (card.creditLimitPaise <= 0) return 0;
  return Math.min(100, Math.round(((Math.max(0, card.outstandingPaise) + card.emiToComePaise) / card.creditLimitPaise) * 100));
}

/**
 * The account form asks for what the account holds (or owes) now, which is what a person can read off their bank. The server
 * keeps the figure from before the first entry: the balance is that plus every entry. So the figure to store is what was typed
 * less everything the entries add up to, `current - opening`, which is unchanged by the edit.
 */
export function openingFromCurrent(typedCurrentPaise: number, current: { balancePaise: number; openingPaise: number }): number {
  return typedCurrentPaise - (current.balancePaise - current.openingPaise);
}
