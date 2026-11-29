/** The Plan overview colours, then a few more, handed to accounts in turn so neighbours rarely share one. */
export const ACCOUNT_COLORS = ["var(--d-blue)", "var(--d-teal)", "var(--d-purple)", "var(--d-orange)", "var(--d-pink)", "var(--d-indigo)", "var(--d-brown)", "var(--d-mint)", "var(--d-yellow)", "var(--d-gray)"];

/** A colour per account that stays the same: its place among all the person's accounts by name. */
export function accountColors(accounts: { id: string; name: string }[]): Map<string, string> {
  const sorted = [...accounts].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return new Map(sorted.map((a, i) => [a.id, ACCOUNT_COLORS[i % ACCOUNT_COLORS.length] as string]));
}

/** How this month compares with the same days last month for one account. */
export type SpendChange = { kind: "new" } | { kind: "same" } | { kind: "up" | "down"; paise: number };

export function spendChange(spentPaise: number, previousPaise: number): SpendChange {
  if (previousPaise === 0) return spentPaise > 0 ? { kind: "new" } : { kind: "same" };
  const diff = spentPaise - previousPaise;
  return diff === 0 ? { kind: "same" } : { kind: diff > 0 ? "up" : "down", paise: Math.abs(diff) };
}
