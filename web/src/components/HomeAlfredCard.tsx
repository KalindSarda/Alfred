import { useState } from "react";
import { api, type Briefing, type BriefingLine, type Transaction } from "../api";
import { rupees, shortDate } from "../format";
import { useRefreshMoney } from "../queries";
import { Link } from "../router";
import { useToast } from "./toast";
import { Card, Sheet } from "./ui";

/** Wraps ₹ amounts inside briefing sentences with `.amt` so the hide-amounts toggle blurs them too. */
function TextWithAmounts({ text }: { text: string }) {
  const parts = text.split(/(₹[\d,]+(?:\.\d+)?(?:\s?(?:L|Cr|K))?)/g);
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith("₹") ? (
          <span key={i} className="amt">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

function ActionRow({ line }: { line: BriefingLine }) {
  return line.to ? (
    <Link
      to={line.to}
      className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-field px-3 py-2 text-sm font-medium text-ink hover:bg-chip"
    >
      <span><TextWithAmounts text={line.text} /></span>
      <span className="shrink-0 font-bold text-accent">Open ›</span>
    </Link>
  ) : (
    <p className="rounded-xl bg-field px-3 py-2 text-sm text-ink"><TextWithAmounts text={line.text} /></p>
  );
}

/**
 * Home's Alfred card (design system §7, v6): replaces the navy panel.
 * Holds Needs you (including web draft confirm/discard), Since yesterday, and on desktop Progress + Coming up.
 * On phone, "Full brief ›" opens a Sheet with only the sections not already shown on Home.
 */
export function HomeAlfredCard({
  briefing,
  drafts,
  wide,
}: {
  briefing: Briefing;
  drafts: Transaction[];
  wide: boolean;
}) {
  const [fullOpen, setFullOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const refresh = useRefreshMoney();
  const toast = useToast();

  const sections = briefing.sections ?? [];
  const byKey = (k: "needs" | "position" | "progress" | "coming" | "trends") => sections.find((s) => s.key === k)?.lines ?? [];
  const needsLines = byKey("needs");
  const sinceLines = byKey("trends");
  const progressLines = byKey("progress");
  const comingLines = byKey("coming");

  const confirmDraft = async (id: string) => {
    setBusyId(id);
    try {
      await api.post(`/api/transactions/${id}/confirm`, {});
      await refresh();
      toast.show("Draft confirmed");
    } finally {
      setBusyId(null);
    }
  };

  const discardDraft = async (t: Transaction) => {
    setBusyId(t.id);
    try {
      await api.del(`/api/transactions/${t.id}`);
      await refresh();
      toast.show("Draft discarded", {
        label: "Undo",
        run: () => {
          void api.post(`/api/transactions/${t.id}/restore`, {}).then(() => refresh());
        },
      });
    } finally {
      setBusyId(null);
    }
  };

  const hasNeeds = drafts.length > 0 || needsLines.length > 0;

  return (
    <Card pad="p-5">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold">Alfred</h2>
        {!wide && (
          <button
            type="button"
            onClick={() => setFullOpen(true)}
            className="inline-flex min-h-11 items-center text-sm font-bold text-accent hover:underline"
          >
            Full brief ›
          </button>
        )}
      </div>

      <div className="space-y-4">
        <div>
          <p className="mb-2 text-xs font-bold tracking-wide text-soft uppercase">Needs you</p>
          {!hasNeeds ? (
            <p className="text-sm text-soft">Nothing needs you today.</p>
          ) : (
            <div className="space-y-2">
              {drafts.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-field px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {d.merchant || d.note || "Draft entry"} · <span className="amt">{rupees(d.amountPaise)}</span>
                    </p>
                    <p className="text-xs text-soft">{shortDate(d.txnDate)} · awaiting confirmation</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => confirmDraft(d.id)}
                      className="min-h-9 rounded-lg bg-brand px-3 text-xs font-bold text-white hover:bg-brand-strong disabled:opacity-50"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => discardDraft(d)}
                      className="min-h-9 rounded-lg bg-chip px-2.5 text-xs font-bold text-soft hover:text-bad disabled:opacity-50"
                    >
                      Discard
                    </button>
                  </div>
                </div>
              ))}
              {needsLines.map((line) => (
                <ActionRow key={line.key} line={line} />
              ))}
            </div>
          )}
        </div>

        {sinceLines.length > 0 && (
          <div className="border-t border-line pt-3">
            <p className="mb-1.5 text-xs font-bold tracking-wide text-soft uppercase">Since yesterday</p>
            <ul className="space-y-1.5 text-sm text-ink">
              {sinceLines.slice(0, 3).map((l) => (
                <li key={l.key}><TextWithAmounts text={l.text} /></li>
              ))}
            </ul>
          </div>
        )}

        {wide && progressLines.length > 0 && (
          <div className="border-t border-line pt-3">
            <p className="mb-1.5 text-xs font-bold tracking-wide text-soft uppercase">Progress</p>
            <ul className="space-y-1.5 text-sm text-ink">
              {progressLines.map((l) => (
                <li key={l.key}><TextWithAmounts text={l.text} /></li>
              ))}
            </ul>
          </div>
        )}

        {wide && comingLines.length > 0 && (
          <div className="border-t border-line pt-3">
            <p className="mb-1.5 text-xs font-bold tracking-wide text-soft uppercase">Coming up</p>
            <ul className="space-y-1.5 text-sm text-ink">
              {comingLines.map((l) => (
                <li key={l.key}><TextWithAmounts text={l.text} /></li>
              ))}
            </ul>
          </div>
        )}

        {wide && <p className="text-xs text-soft">{briefing.footer}</p>}
      </div>

      {fullOpen && (
        <Sheet title="Full brief" onClose={() => setFullOpen(false)} guard={false}>
          <div className="space-y-4">
            {progressLines.length === 0 && comingLines.length === 0 ? (
              <p className="text-sm text-soft">Nothing else to add this morning.</p>
            ) : (
              <>
                {progressLines.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-bold tracking-wide text-soft uppercase">Progress</p>
                    <ul className="space-y-1.5 text-sm text-ink">
                      {progressLines.map((l) => (
                        <li key={l.key}><TextWithAmounts text={l.text} /></li>
                      ))}
                    </ul>
                  </div>
                )}
                {comingLines.length > 0 && (
                  <div className="border-t border-line pt-3">
                    <p className="mb-1.5 text-xs font-bold tracking-wide text-soft uppercase">Coming up</p>
                    <ul className="space-y-1.5 text-sm text-ink">
                      {comingLines.map((l) => (
                        <li key={l.key}><TextWithAmounts text={l.text} /></li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
            <p className="border-t border-line pt-3 text-xs text-soft">{briefing.footer}</p>
          </div>
        </Sheet>
      )}
    </Card>
  );
}
