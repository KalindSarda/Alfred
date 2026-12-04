import { useState } from "react";
import { api, type Briefing, type BriefingLine, type Transaction } from "../api";
import { rupees, shortDate } from "../format";
import { useFullBrief, useRefreshMoney } from "../queries";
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

const LABEL = "mb-2 text-[11px] font-extrabold tracking-[.1em] text-accent uppercase";

function ActIcon({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden="true" className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-bold text-accent">
      {children}
    </span>
  );
}

/** One "needs you" item: soft-accent circle, the sentence, small buttons under it. */
function Act({ icon, children, buttons }: { icon: string; children: React.ReactNode; buttons?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <ActIcon>{icon}</ActIcon>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug text-ink">{children}</p>
        {buttons && <div className="mt-2 flex flex-wrap items-center gap-2">{buttons}</div>}
      </div>
    </div>
  );
}

const SMALL_GHOST = "inline-flex min-h-9 items-center rounded-lg bg-chip px-3 text-xs font-bold text-soft hover:text-bad disabled:opacity-50";
const SMALL_PRIMARY = "inline-flex min-h-9 items-center rounded-lg bg-brand px-3 text-xs font-bold text-white hover:bg-brand-strong disabled:opacity-50";

function ActionRow({ line }: { line: BriefingLine }) {
  return (
    <Act
      icon="↻"
      buttons={
        line.to ? (
          <Link to={line.to} className={SMALL_PRIMARY}>
            Open
          </Link>
        ) : undefined
      }
    >
      <TextWithAmounts text={line.text} />
    </Act>
  );
}

function Lines({ lines }: { lines: BriefingLine[] }) {
  return (
    <ul className="space-y-1.5 text-sm text-ink">
      {lines.map((l) => (
        <li key={l.key}>
          <TextWithAmounts text={l.text} />
        </li>
      ))}
    </ul>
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
  const byKey = (k: BriefingLine["section"]) => sections.find((s) => s.key === k)?.lines ?? [];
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

  const rule = "border-t border-dashed border-line-strong pt-4";

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
        <h2 className="font-display text-lg font-extrabold">Alfred</h2>
        <button type="button" onClick={() => setFullOpen(true)} className="inline-flex min-h-11 items-center text-sm font-bold text-accent hover:underline">
          Full brief ›
        </button>
      </div>

      <Card pad="p-5">
        <div className="space-y-4">
          <div>
            <p className={LABEL}>Needs you</p>
            {!hasNeeds ? (
              <p className="text-sm text-soft">Nothing needs you today.</p>
            ) : (
              <div className="space-y-3.5">
                {drafts.map((d) => (
                  <Act
                    key={d.id}
                    icon="✓"
                    buttons={
                      <>
                        <button type="button" disabled={busyId === d.id} onClick={() => discardDraft(d)} className={SMALL_GHOST}>
                          Discard
                        </button>
                        <button type="button" disabled={busyId === d.id} onClick={() => confirmDraft(d.id)} className={SMALL_PRIMARY}>
                          Confirm
                        </button>
                      </>
                    }
                  >
                    {d.merchant || d.note || "Draft entry"} · <span className="amt">{rupees(d.amountPaise)}</span> on {shortDate(d.txnDate)}, waiting for you to confirm
                  </Act>
                ))}
                {needsLines.map((line) => (
                  <ActionRow key={line.key} line={line} />
                ))}
              </div>
            )}
          </div>

          {sinceLines.length > 0 && (
            <div className={rule}>
              <p className={LABEL}>Since yesterday</p>
              <Lines lines={sinceLines.slice(0, 3)} />
            </div>
          )}

          {wide && progressLines.length > 0 && (
            <div className={rule}>
              <p className={LABEL}>Progress</p>
              <Lines lines={progressLines} />
            </div>
          )}

          {wide && comingLines.length > 0 && (
            <div className={rule}>
              <p className={LABEL}>Coming up</p>
              <Lines lines={comingLines} />
            </div>
          )}

          {wide && <p className="text-xs text-soft italic">{briefing.footer}</p>}
        </div>
      </Card>

      {fullOpen && <FullBrief greeting={briefing.greeting} onClose={() => setFullOpen(false)} />}
    </section>
  );
}

const INTRO: Record<BriefingLine["section"], string> = {
  needs: "First, what needs you.",
  position: "Here is where you stand.",
  month: "Now, how the month is going.",
  cushion: "If trouble came, this is how long you would be fine.",
  coming: "And what is coming.",
  watch: "A few things I would look at.",
  progress: "And how you are getting on with your plans.",
  trends: "Lastly, the trends.",
};

/**
 * Alfred's full brief, in the order you would say it aloud: what needs you, where you stand, how the month is going, how long the
 * money would last, what is coming, what is worth a look, progress. A line that suggests something has a button that goes there.
 */
function FullBrief({ greeting, onClose }: { greeting: string; onClose: () => void }) {
  const brief = useFullBrief(true);
  return (
    <Sheet title="Full brief" onClose={onClose} guard={false} wide>
      {brief.isPending ? (
        <p className="py-8 text-center text-sm text-soft">Working it out…</p>
      ) : brief.isError ? (
        <p className="py-8 text-center text-sm text-soft">I could not put the brief together just now. Try again in a moment.</p>
      ) : (
        <div className="space-y-5">
          <p className="text-sm text-soft">{greeting} Everything below is arithmetic on what you have recorded; where I am estimating, I say so.</p>
          {brief.data.sections.map((section, i) => (
            <div key={section.key} className={i > 0 ? "border-t border-dashed border-line-strong pt-4" : undefined}>
              <p className={LABEL}>{section.title}</p>
              <p className="mb-2 text-xs text-soft italic">{INTRO[section.key]}</p>
              <div className="space-y-3.5">
                {section.lines.map((line) => (
                  <div key={line.key}>
                    <p className="text-sm leading-snug text-ink">
                      <TextWithAmounts text={line.text} />
                    </p>
                    {line.to && (
                      <div className="mt-2">
                        <Link to={line.to} onClick={onClose} className={SMALL_PRIMARY}>
                          {line.action ?? "Open"}
                        </Link>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
          <p className="border-t border-dashed border-line-strong pt-3 text-xs text-soft italic">{brief.data.footer}</p>
        </div>
      )}
    </Sheet>
  );
}
