import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Settings, api, describeError } from "../api";
import { useToast } from "../components/toast";
import { Button, Card, ErrorText, Field, inputClass, Spinner } from "../components/ui";
import { DeleteAccountCard } from "../components/DeleteAccountCard";
import { PeopleCard } from "../components/PeopleCard";
import { TelegramCard } from "../components/TelegramCard";
import { shortDate, today } from "../format";
import { endSession, useMe, useRefreshMoney } from "../queries";
import { useState } from "react";
import { useClearDemo, useDemoStatus, useLoadDemo } from "../demo";
import { Link, navigate } from "../router";
import { setTheme, useTheme } from "../theme";
import { THEME_CHOICES } from "../themeChoice";

export function Settings() {
  const theme = useTheme();
  const client = useQueryClient();
  const toast = useToast();
  const refresh = useRefreshMoney();
  const me = useMe();
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => api.get<Settings>("/api/settings") });

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const saveName = useMutation({
    mutationFn: (displayName: string | null) => api.patch<Settings>("/api/settings", { displayName }),
    onSuccess: async (data) => {
      client.setQueryData(["settings"], data);
      await client.invalidateQueries({ queryKey: ["me"] });
      setNameDraft(null);
      toast.show("Saved");
    },
  });

  const saveStartDay = useMutation({
    mutationFn: (periodStartDay: number) => api.patch<Settings>("/api/settings", { periodStartDay }),
    onSuccess: async (data) => {
      client.setQueryData(["settings"], data);
      // Everything on Home is measured over this month, so it all needs recalculating.
      await refresh();
      toast.show("Saved");
    },
  });

  const saveLead = useMutation({
    mutationFn: (nudgeLeadDays: number) => api.patch<Settings>("/api/settings", { nudgeLeadDays }),
    onSuccess: (data) => {
      client.setQueryData(["settings"], data);
      toast.show("Saved");
    },
  });

  const saveHabit = useMutation({
    mutationFn: (patch: Partial<Pick<Settings, "logNudge" | "balanceCheck" | "logNudgeUntil" | "morningPush" | "monthlyReview" | "priceRefresh">>) => api.patch<Settings>("/api/settings", patch),
    onSuccess: (data) => {
      client.setQueryData(["settings"], data);
      toast.show("Saved");
    },
  });

  const demo = useDemoStatus();
  const loadDemo = useLoadDemo();
  const clearDemo = useClearDemo();

  const signOut = useMutation({
    mutationFn: (everywhere: boolean) => api.post(everywhere ? "/api/auth/logout-all" : "/api/auth/logout"),
    onSuccess: () => endSession(client),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-3xl">Settings</h1>

      <Card id="profile" className="space-y-3">
        <h2 className="font-medium">Account</h2>
        <p className="text-sm text-soft">{me.data?.email}</p>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const value = (nameDraft ?? me.data?.displayName ?? "").trim();
            saveName.mutate(value === "" ? null : value);
          }}
        >
          <Field label="What Alfred calls you" hint="He uses it in greetings. Clear it to use the name from your email.">
            <input
              className={inputClass}
              maxLength={40}
              value={nameDraft ?? me.data?.displayName ?? ""}
              onChange={(e) => setNameDraft(e.target.value)}
            />
          </Field>
          <Button type="submit" variant="secondary" disabled={nameDraft === null || saveName.isPending}>
            Save name
          </Button>
          <ErrorText>{saveName.isError ? describeError(saveName.error) : ""}</ErrorText>
        </form>
      </Card>

      <div id="telegram" className="scroll-mt-4">
        <TelegramCard />
      </div>

      {me.data?.isOwner && (
        <div id="people" className="scroll-mt-4">
          <PeopleCard />
        </div>
      )}

      <Card id="categories" className="space-y-3">
        <h2 className="font-medium">Categories</h2>
        <p className="text-sm text-soft">Add, rename, merge, archive or delete the categories your entries are filed under.</p>
        <Link
          to="/categories"
          className="flex min-h-11 w-fit items-center rounded-xl border border-line bg-card px-4 py-2.5 text-base font-medium text-ink hover:bg-hover"
        >
          Manage categories
        </Link>
      </Card>

      <Card id="month" className="space-y-3">
        <h2 className="font-medium">Your month</h2>
        {settings.isPending ? (
          <Spinner />
        ) : (
          <Field
            label="My month starts on day"
            hint="Cash flow on Home shows this month only. Set it to your salary day: with 30, you see the 30th to the 29th. Short months use their last day."
          >
            <select
              className={inputClass}
              value={settings.data?.periodStartDay ?? 1}
              onChange={(e) => saveStartDay.mutate(Number(e.target.value))}
            >
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {d === 1 ? "1 (calendar month)" : d}
                </option>
              ))}
            </select>
          </Field>
        )}
        <ErrorText>{saveStartDay.isError ? describeError(saveStartDay.error) : ""}</ErrorText>
      </Card>

      <Card id="reminders" className="space-y-3">
        <h2 className="font-medium">Card due-date reminders</h2>
        {settings.isPending ? (
          <Spinner />
        ) : (
          <Field label="Remind me this many days before a card is due" hint="Reminders go to Telegram once the bot is connected.">
            <select
              className={inputClass}
              value={settings.data?.nudgeLeadDays ?? 3}
              onChange={(e) => saveLead.mutate(Number(e.target.value))}
            >
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <option key={d} value={d}>
                  {d} day{d === 1 ? "" : "s"}
                </option>
              ))}
            </select>
          </Field>
        )}
        <ErrorText>{saveLead.isError ? describeError(saveLead.error) : ""}</ErrorText>
      </Card>

      <Card id="habit" className="space-y-3">
        <h2 className="font-medium">Keeping the books</h2>
        <p className="text-sm text-soft">Alfred can nudge you when you go quiet, so the records stay close to what your bank shows. Both arrive on Telegram.</p>
        {settings.data && (
          <>
            <label className="flex min-h-11 items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1 size-5 accent-brand" checked={settings.data.logNudge} onChange={(e) => saveHabit.mutate({ logNudge: e.target.checked })} />
              <span>
                Evening check-in
                <span className="block text-xs text-soft">Around 10:45 pm, when nothing has been logged that day. It eases off the longer you are quiet.</span>
              </span>
            </label>
            {settings.data.logNudge && settings.data.logNudgeUntil && settings.data.logNudgeUntil >= today() && (
              <p className="flex flex-wrap items-center gap-3 rounded-lg bg-sunk px-3 py-2 text-sm">
                Paused until {shortDate(settings.data.logNudgeUntil)}.
                <Button variant="secondary" className="min-h-11 py-1.5 text-sm" onClick={() => saveHabit.mutate({ logNudgeUntil: null })}>
                  Resume
                </Button>
              </p>
            )}
            <label className="flex min-h-11 items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1 size-5 accent-brand" checked={settings.data.priceRefresh} onChange={(e) => saveHabit.mutate({ priceRefresh: e.target.checked })} />
              <span>
                Refresh investment prices every week
                <span className="block text-xs text-soft">On Saturday morning Alfred fetches the prices of investments you have linked (stocks, funds, gold, silver) and tells you on Telegram what changed.</span>
              </span>
            </label>
            <label className="flex min-h-11 items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1 size-5 accent-brand" checked={settings.data.monthlyReview} onChange={(e) => saveHabit.mutate({ monthlyReview: e.target.checked })} />
              <span>
                Monthly review on Telegram
                <span className="block text-xs text-soft">On the first morning of your month: what came in, what went out, what you saved, and a few ratios.</span>
              </span>
            </label>
            <label className="flex min-h-11 items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1 size-5 accent-brand" checked={settings.data.morningPush} onChange={(e) => saveHabit.mutate({ morningPush: e.target.checked })} />
              <span>
                Morning briefing on Telegram
                <span className="block text-xs text-soft">At about 10 am, only on days when something needs attention: a payment, a debt, drafts to confirm, what is free to spend.</span>
              </span>
            </label>
            <label className="flex min-h-11 items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1 size-5 accent-brand" checked={settings.data.balanceCheck} onChange={(e) => saveHabit.mutate({ balanceCheck: e.target.checked })} />
              <span>
                Weekly balance check
                <span className="block text-xs text-soft">Sunday night: Alfred asks what your banks show and books any gap as one entry. It replaces that night's evening check-in.</span>
              </span>
            </label>
          </>
        )}
        <ErrorText>{saveHabit.isError ? describeError(saveHabit.error) : ""}</ErrorText>
      </Card>

      <Card id="appearance" className="space-y-3">
        <h2 className="font-medium">Appearance</h2>
        <p className="text-sm text-soft">System follows your phone or computer. This is saved on this device only.</p>
        <div role="radiogroup" aria-label="Appearance" className="flex gap-1 rounded-xl bg-chip p-1">
          {THEME_CHOICES.map((choice) => (
            <button
              key={choice}
              type="button"
              role="radio"
              aria-checked={theme === choice}
              onClick={() => setTheme(choice)}
              className={`min-h-11 flex-1 rounded-lg text-sm font-semibold capitalize ${theme === choice ? "bg-accent-fill text-white" : "text-soft"}`}
            >
              {choice}
            </button>
          ))}
        </div>
      </Card>

      <Card id="data" className="space-y-3">
        <h2 className="font-medium">Your data</h2>
        <p className="text-sm text-soft">
          Your records are yours. The backup holds everything, including deleted entries; the spreadsheet holds your current transactions.
        </p>
        <div className="flex flex-wrap gap-3">
          {[
            { href: "/api/export/json", label: "Download backup (JSON)" },
            { href: "/api/export/csv", label: "Download spreadsheet (CSV)" },
          ].map((l) => (
            <a
              key={l.href}
              href={l.href}
              download
              className="flex min-h-11 items-center rounded-xl border border-line bg-card px-4 py-2.5 text-base font-medium text-ink hover:bg-hover"
            >
              {l.label}
            </a>
          ))}
        </div>
      </Card>

      <Card id="setup" className="space-y-3">
        <h2 className="font-medium">Setup guide</h2>
        <p className="text-sm text-soft">Walk through your name, month start, accounts, cards and Telegram again.</p>
        <Link
          to="/setup"
          className="flex min-h-11 w-fit items-center rounded-xl border border-line bg-card px-4 py-2.5 text-base font-medium text-ink hover:bg-hover"
        >
          Run setup again
        </Link>
      </Card>

      <Card id="demo" className="space-y-3">
        <h2 className="font-medium">Sample data</h2>
        <p className="text-sm text-soft">
          {demo.data?.loaded
            ? "A small made-up life is loaded: accounts, a salary, rent, a loan, goals and investments, all marked Demo. Clear it when you are ready to use Alfred for real."
            : "Try Alfred with a small made-up life, with a guided tour. Everything is marked Demo, and clearing removes only that, never your own entries."}
        </p>
        <div className="flex flex-wrap gap-3">
          {demo.data?.loaded ? (
            <>
              <Link to="/tour" className="flex min-h-11 items-center rounded-xl border border-line bg-card px-4 py-2.5 text-base font-medium text-ink hover:bg-hover">
                Take the tour
              </Link>
              <Button variant="secondary" disabled={clearDemo.pending} onClick={clearDemo.clear}>
                Clear sample data and start fresh
              </Button>
            </>
          ) : (
            <Button
              variant="secondary"
              disabled={loadDemo.pending}
              onClick={() => {
                void loadDemo.load().then(() => navigate("/"));
              }}
            >
              Load sample data
            </Button>
          )}
        </div>
        <ErrorText>{loadDemo.error || clearDemo.error}</ErrorText>
      </Card>

      <Card id="signout" className="space-y-3">
        <h2 className="font-medium">Sign out</h2>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" disabled={signOut.isPending} onClick={() => signOut.mutate(false)}>
            Sign out
          </Button>
          <Button variant="secondary" disabled={signOut.isPending} onClick={() => signOut.mutate(true)}>
            Sign out everywhere
          </Button>
        </div>
      </Card>

      <div id="delete" className="scroll-mt-4">
        <DeleteAccountCard />
      </div>
    </div>
  );
}
