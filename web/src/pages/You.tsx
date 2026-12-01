import { useState } from "react";
import { api } from "../api";
import { rememberFeature } from "../components/JumpSearch";
import { Card, Icon } from "../components/ui";
import { groupedFeatures } from "../features";
import { useHideAmounts } from "../hideAmounts";
import { useMe } from "../queries";
import { Link } from "../router";
import { setTheme, useTheme } from "../theme";

/** You: Daylight profile header, Appearance controls, every feature in one place, and sign out. */
export function You({ onSearch }: { onSearch: () => void }) {
  const me = useMe();
  const theme = useTheme();
  const [hidden, toggleHidden] = useHideAmounts();
  const [signingOut, setSigningOut] = useState(false);

  const name = me.data?.displayName ?? "You";
  const initial = (name.trim()[0] ?? "K").toUpperCase();
  const groups = groupedFeatures(undefined, Boolean(me.data?.isOwner));

  const signOut = async () => {
    setSigningOut(true);
    try {
      await api.post("/api/auth/logout");
    } finally {
      window.location.assign("/login");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <span
          aria-hidden="true"
          className="font-display flex size-14 shrink-0 items-center justify-center rounded-full bg-brand text-2xl font-extrabold text-white"
        >
          {initial}
        </span>
        <div className="min-w-0">
          <h1 className="font-display truncate text-3xl font-extrabold">{name}</h1>
          <p className="text-sm text-soft">
            {me.data?.isOwner ? "Owner · signed in with email" : "Signed in with email"}
          </p>
        </div>
      </div>

      <Card className="space-y-4 p-4">
        <h2 className="text-xs font-bold tracking-wide text-soft uppercase">Appearance</h2>
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface p-1" role="group" aria-label="Theme">
          {(["light", "dark", "system"] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={theme === choice}
              onClick={() => setTheme(choice)}
              className={`min-h-10 rounded-lg px-2 text-xs font-bold capitalize transition-colors ${
                theme === choice ? "bg-brand text-white" : "text-soft hover:text-ink"
              }`}
            >
              {choice}
            </button>
          ))}
        </div>

        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-medium text-ink">
          <span>Hide amounts</span>
          <input
            type="checkbox"
            checked={hidden}
            onChange={toggleHidden}
            className="size-5 accent-brand"
          />
        </label>
      </Card>

      <button
        type="button"
        onClick={onSearch}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-card px-4 text-left text-soft hover:bg-hover"
      >
        <Icon name="search" className="size-5" />
        <span>Find anything: “emi”, “lent”, “goal”…</span>
      </button>

      {groups.map(({ group, items }) => (
        <section key={group} aria-label={group} className="space-y-2">
          <h2 className="text-xs font-bold tracking-wide text-soft uppercase">{group}</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {items.map((f) => (
              <li key={f.id}>
                <Link
                  to={f.to}
                  onClick={() => rememberFeature(f.id)}
                  className="flex min-h-16 flex-col justify-center rounded-2xl border border-line bg-card px-4 py-2.5 hover:bg-hover"
                >
                  <span className="font-bold text-ink">{f.title}</span>
                  <span className="text-sm text-soft">{f.blurb}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="pt-2">
        <button
          type="button"
          disabled={signingOut}
          onClick={() => void signOut()}
          className="min-h-11 w-full rounded-2xl border border-line bg-card px-4 py-3 text-sm font-bold text-bad hover:bg-bad-bg disabled:opacity-50"
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </div>
  );
}
