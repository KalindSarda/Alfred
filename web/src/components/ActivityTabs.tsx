import { Link } from "../router";
import { HideAmountsButton } from "./HideAmountsButton";

/** The Activity header: its title, the eye, and the Entries | Trends segment (links, so each half keeps its own address). */
export function ActivityTabs({ current }: { current: "entries" | "trends" }) {
  const tab = (to: string, label: string, on: boolean) => (
    <Link to={to} aria-current={on ? "page" : undefined} className={`flex min-h-10 items-center justify-center rounded-lg px-5 text-sm font-bold ${on ? "bg-surface text-ink shadow-sm" : "text-soft hover:text-ink"}`}>
      {label}
    </Link>
  );
  return (
    <header className="flex items-center justify-between gap-3">
      <h1 className="font-display text-3xl font-extrabold">Activity</h1>
      <div className="flex items-center gap-2">
        <nav aria-label="Activity" className="grid grid-cols-2 gap-1 rounded-xl bg-chip p-1">
          {tab("/activity", "Entries", current === "entries")}
          {tab("/trends", "Trends", current === "trends")}
        </nav>
        <HideAmountsButton />
      </div>
    </header>
  );
}
