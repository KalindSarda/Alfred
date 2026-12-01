import { useState } from "react";
import { parseIstDate } from "../../../src/domain/dates";
import { CategoryDetailSheet } from "../components/CategoryDetailSheet";
import { HomeAlfredCard } from "../components/HomeAlfredCard";
import { HomeHero } from "../components/HomeHero";
import { Mosaic } from "../components/Mosaic";
import { ORB_MOMENTS, Orb } from "../components/Orb";
import { Waterfall } from "../components/Waterfall";
import { WeekStrip } from "../components/WeekStrip";
import { Button, Card, Empty, Spinner } from "../components/ui";
import { rupeesCompact, shortDate, today } from "../format";
import { useHideAmounts } from "../hideAmounts";
import { buildInMosaicItems, buildOutMosaicItems, type HomeMosaicItem } from "../homeModel";
import { useAccounts, useAllowance, useBriefing, useCashflow, useCommitments, useDrafts } from "../queries";
import { Link } from "../router";
import { useWide } from "../useWide";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

function EyeIcon({ hidden }: { hidden: boolean }) {
  return hidden ? (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path d="M3 3l18 18" strokeLinecap="round" />
      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" strokeLinecap="round" />
      <path d="M9.9 4.2A10.4 10.4 0 0 1 12 4c6.4 0 10 8 10 8a17.5 17.5 0 0 1-3.2 4.3M6.6 6.6A17.7 17.7 0 0 0 2 12s3.6 8 10 8a10 10 0 0 0 5.4-1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function Home() {
  const period = "cycle";
  const wide = useWide();
  const [hidden, toggleHidden] = useHideAmounts();
  const [monthTab, setMonthTab] = useState<"out" | "in" | "flow">("out");
  const [detailItem, setDetailItem] = useState<HomeMosaicItem | null>(null);

  const accounts = useAccounts();
  const briefing = useBriefing();
  const commitments = useCommitments();
  const allowance = useAllowance();
  const cashflow = useCashflow(period, "category");
  const drafts = useDrafts();

  if (accounts.isPending || briefing.isPending) return <Spinner />;
  if (accounts.isError || briefing.isError) {
    return <Empty title="Could not load your dashboard">Check your connection and reload.</Empty>;
  }

  const todayDate = today();
  const monthName = MONTHS[parseIstDate(todayDate).month - 1] ?? "This month";
  const b = briefing.data;
  const draftList = drafts.data ?? [];
  const needsCount = (b.sections?.find((s) => s.key === "needs")?.lines.length ?? 0) + draftList.length;

  const header = (
    <header className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3.5">
        <Orb size={64} state={ORB_MOMENTS.calm.state} speed={ORB_MOMENTS.calm.speed} label="Alfred" className="shrink-0" />
        <div className="min-w-0">
          <h1 className="font-display truncate text-[21px] leading-tight font-extrabold md:text-[28px]">{b.greeting}</h1>
          <p className="mt-0.5 text-sm text-soft">
            {needsCount === 0
              ? "All is in order. Nothing needs you."
              : needsCount === 1
                ? "All is in order. 1 thing needs you."
                : `All is in order. ${needsCount} things need you.`}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-soft">{shortDate(todayDate)}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={toggleHidden}
          aria-label={hidden ? "Show amounts" : "Hide amounts"}
          aria-pressed={hidden}
          className="flex size-11 items-center justify-center rounded-full bg-surface text-ink shadow-sm hover:bg-chip"
        >
          <EyeIcon hidden={hidden} />
        </button>
      </div>
    </header>
  );

  // First-run empty state when no accounts exist yet.
  if ((accounts.data ?? []).length === 0) {
    return (
      <div className="space-y-6">
        {header}
        <Card pad="p-6">
          <h2 className="font-display text-lg font-extrabold">Start here</h2>
          <p className="mt-1.5 text-sm text-soft">
            Add your first bank account or credit card, or explore with sample data from Setup.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/setup">
              <Button>Open setup</Button>
            </Link>
            <Link to="/money">
              <Button variant="secondary">Add account</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const cf = cashflow.data;
  const outItems = cf ? buildOutMosaicItems(cf) : [];
  const inItems = cf ? buildInMosaicItems(cf) : [];
  const activeItems = monthTab === "out" ? outItems : inItems;

  const monthCard = (
    <Card pad="p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold">{monthName}</h2>
          {cf && (
            <p className="text-xs font-semibold text-soft">
              {monthTab === "out" && (
                <>
                  Spent <span className="amt text-ink">{rupeesCompact(cf.expensePaise)}</span>
                  {cf.incomePaise > 0 && (
                    <>
                      {" of "}
                      <span className="amt text-ink">{rupeesCompact(cf.incomePaise)}</span>
                    </>
                  )}
                </>
              )}
              {monthTab === "in" && (
                <>
                  Came in <span className="amt text-good">{rupeesCompact(cf.incomePaise)}</span>
                </>
              )}
              {monthTab === "flow" && (
                <>
                  In <span className="amt text-ink">{rupeesCompact(cf.incomePaise)}</span> · Out{" "}
                  <span className="amt text-ink">{rupeesCompact(cf.expensePaise)}</span>
                </>
              )}
            </p>
          )}
        </div>

        <div className="inline-flex rounded-xl bg-chip p-1" role="group" aria-label="Month view">
          {(["out", "in", "flow"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setMonthTab(t)}
              aria-pressed={monthTab === t}
              className={`min-h-9 rounded-lg px-3 text-xs font-bold capitalize transition-colors ${
                monthTab === t ? "bg-brand text-white" : "text-soft hover:text-ink"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {cashflow.isPending ? (
        <Spinner label="Loading month" />
      ) : monthTab === "flow" && cf ? (
        <Waterfall cashflow={cf} />
      ) : activeItems.length === 0 ? (
        <p className="py-12 text-center text-sm text-soft">
          {monthTab === "out" ? "No confirmed spending or income yet this month." : "No confirmed income yet this month."}
        </p>
      ) : (
        <Mosaic
          items={activeItems}
          label={monthTab === "out" ? `Where ${monthName}'s money went` : `Where ${monthName}'s income came from`}
          height={wide ? 440 : 340}
          onOpen={(item) => {
            const found = activeItems.find((x) => x.key === item.key);
            if (found && found.categoryId !== null) setDetailItem(found);
          }}
        />
      )}
    </Card>
  );

  return (
    <div className="min-w-0 space-y-6">
      {header}

      <div className="grid min-w-0 items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div className="min-w-0 space-y-6">
          {commitments.data && (
            <HomeHero commitments={commitments.data} allowance={allowance.data} today={todayDate} />
          )}
          <HomeAlfredCard briefing={b} drafts={draftList} wide={wide} />
        </div>

        <div className="min-w-0 space-y-6">
          {monthCard}
          {commitments.data && <WeekStrip commitments={commitments.data} today={todayDate} />}
        </div>
      </div>

      {detailItem && (
        <CategoryDetailSheet
          item={detailItem}
          period={period}
          mode={monthTab === "in" ? "in" : "out"}
          onClose={() => setDetailItem(null)}
        />
      )}
    </div>
  );
}
