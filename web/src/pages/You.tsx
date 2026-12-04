import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useState } from "react";
import { api, type Settings } from "../api";
import { rememberFeature } from "../components/JumpSearch";
import { Card, Icon, Sheet, Toggle } from "../components/ui";
import { groupedFeatures } from "../features";
import { useHideAmounts } from "../hideAmounts";
import { useMe } from "../queries";
import { Link } from "../router";
import { setTheme, useTheme } from "../theme";

interface Member {
  id: string;
  name: string;
  isOwner: boolean;
  disabled: boolean;
}

const ROW = "flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-sm";

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-soft" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function RowBody({ label, value }: { label: ReactNode; value?: ReactNode }) {
  return (
    <>
      <span className="min-w-0 font-semibold text-ink">{label}</span>
      <span className="flex shrink-0 items-center gap-2 text-soft">
        {value}
        <Chevron />
      </span>
    </>
  );
}

/** A row that goes somewhere: another screen, a setting, a download. */
function LinkRow({ to, href, label, value, onClick }: { to?: string; href?: string; label: ReactNode; value?: ReactNode; onClick?: () => void }) {
  if (to) {
    return (
      <Link to={to} className={ROW}>
        <RowBody label={label} value={value} />
      </Link>
    );
  }
  if (href) {
    return (
      <a href={href} download className={ROW}>
        <RowBody label={label} value={value} />
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className={ROW}>
      <RowBody label={label} value={value} />
    </button>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="p-4">
      <h2 className="mb-1 text-xs font-bold tracking-wide text-soft uppercase">{title}</h2>
      <div className="divide-y divide-line">{children}</div>
    </Card>
  );
}

const onOff = (on: boolean | undefined, when: string) => (on === undefined ? "" : on ? when : "Off");

/** You: who is signed in, four cards (Appearance, Alfred, People, Your data), every feature in one sheet, and sign out. */
export function You({ onSearch }: { onSearch: () => void }) {
  const me = useMe();
  const theme = useTheme();
  const [hidden, toggleHidden] = useHideAmounts();
  const [signingOut, setSigningOut] = useState(false);
  const [features, setFeatures] = useState(false);
  const isOwner = Boolean(me.data?.isOwner);
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => api.get<Settings>("/api/settings") });
  const people = useQuery({ queryKey: ["people"], queryFn: () => api.get<{ members: Member[] }>("/api/people"), enabled: isOwner });

  const name = me.data?.displayName ?? "You";
  const initial = (name.trim()[0] ?? "K").toUpperCase();
  const groups = groupedFeatures(undefined, isOwner);
  const s = settings.data;

  const signOut = async () => {
    setSigningOut(true);
    try {
      await api.post("/api/auth/logout");
    } finally {
      window.location.assign("/login");
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-4">
        <span aria-hidden="true" className="font-display flex size-14 shrink-0 items-center justify-center rounded-full bg-brand text-2xl font-extrabold text-white">
          {initial}
        </span>
        <div className="min-w-0">
          <h1 className="font-display truncate text-3xl font-extrabold">{name}</h1>
          <p className="text-sm text-soft">{isOwner ? "Owner · signed in with email" : "Signed in with email"}</p>
        </div>
      </div>

      <button type="button" onClick={onSearch} className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-surface px-4 text-left text-soft shadow-sm hover:bg-hover">
        <Icon name="search" className="size-5" />
        <span>Find anything: “emi”, “lent”, “goal”…</span>
      </button>

      <div className="grid items-start gap-4 md:grid-cols-2">
        <Card className="space-y-4 p-4">
          <h2 className="text-xs font-bold tracking-wide text-soft uppercase">Appearance</h2>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-chip p-1" role="group" aria-label="Theme">
            {(["light", "dark", "system"] as const).map((choice) => (
              <button
                key={choice}
                type="button"
                aria-pressed={theme === choice}
                onClick={() => setTheme(choice)}
                className={`min-h-10 rounded-lg px-2 text-sm font-bold capitalize transition-colors ${theme === choice ? "bg-surface text-ink shadow-sm" : "text-soft hover:text-ink"}`}
              >
                {choice}
              </button>
            ))}
          </div>
          <Toggle label="Hide amounts when the app opens" checked={hidden} onChange={toggleHidden} />
        </Card>

        <Panel title="Alfred">
          <LinkRow to="/settings#telegram" label="Telegram" value={me.data ? (me.data.telegramLinked ? "Linked" : "Link it") : ""} />
          <LinkRow to="/settings#habit" label="Morning brief on Telegram" value={onOff(s?.morningPush, "About 10 am")} />
          <LinkRow to="/settings#habit" label="Evening check-in" value={onOff(s?.logNudge, "About 10:45 pm")} />
          <LinkRow to="/settings#habit" label="Price refresh" value={onOff(s?.priceRefresh, "Saturdays")} />
        </Panel>

        <Panel title="People">
          {isOwner ? (
            <>
              {(people.data?.members ?? []).map((m) => (
                <div key={m.id} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate font-semibold text-ink">{m.name}</span>
                  <span className="shrink-0 text-soft">{m.disabled ? "Access removed" : m.isOwner ? "You, the owner" : "Own ledger"}</span>
                </div>
              ))}
              <LinkRow to="/settings#people" label={<span className="text-accent">Invite someone</span>} />
            </>
          ) : (
            <p className="py-3 text-sm text-soft">Your ledger is private to you. Only the owner can invite people.</p>
          )}
        </Panel>

        <Panel title="Your data">
          <LinkRow to="/categories" label="Categories" />
          <LinkRow href="/api/export/json" label="Download a backup" value="JSON" />
          <LinkRow href="/api/export/csv" label="Transactions as CSV" />
          <LinkRow to="/settings#demo" label="Explore with sample data" />
          <LinkRow to="/tour" label="Take the tour" />
          <LinkRow onClick={() => setFeatures(true)} label="All features" />
        </Panel>
      </div>

      <div className="flex flex-wrap gap-3 pt-2">
        <Link to="/settings" className="flex min-h-11 flex-1 items-center justify-center rounded-2xl bg-surface px-4 py-3 text-sm font-bold text-ink shadow-sm hover:bg-hover">
          All settings
        </Link>
        <button type="button" disabled={signingOut} onClick={() => void signOut()} className="min-h-11 flex-1 rounded-2xl bg-surface px-4 py-3 text-sm font-bold text-bad shadow-sm hover:bg-bad-bg disabled:opacity-50">
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>

      {features && (
        <Sheet title="All features" onClose={() => setFeatures(false)} guard={false}>
          <div className="space-y-5">
            {groups.map(({ group, items }) => (
              <section key={group} aria-label={group} className="space-y-2">
                <h3 className="text-xs font-bold tracking-wide text-soft uppercase">{group}</h3>
                <ul className="grid gap-2">
                  {items.map((f) => (
                    <li key={f.id}>
                      <Link
                        to={f.to}
                        onClick={() => {
                          rememberFeature(f.id);
                          setFeatures(false);
                        }}
                        className="flex min-h-14 flex-col justify-center rounded-2xl bg-chip px-4 py-2.5 hover:bg-hover"
                      >
                        <span className="font-bold text-ink">{f.title}</span>
                        <span className="text-sm text-soft">{f.blurb}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
