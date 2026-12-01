import { useEffect, useRef, useState } from "react";
import { DemoBanner } from "./components/DemoBanner";
import { InviteSwitch } from "./components/InviteSwitch";
import { JumpSearch } from "./components/JumpSearch";
import { Orb } from "./components/Orb";
import { QuickAddSheet } from "./components/QuickAddSheet";
import { SideNav } from "./components/SideNav";
import { TourChip } from "./components/TourChip";
import { Icon, Spinner } from "./components/ui";
import { Login, Page, Setup, Standalone } from "./pageRoutes";
import { inviteEmailFromHash } from "./invite";
import { clearInviteHash } from "./inviteUrl";
import { useMe, useReviewCounts } from "./queries";
import { Link, replacePath, usePath, useScrollToHash, useSearch } from "./router";
import { HUB_PATHS, type Hub, hubOf, redirectFor } from "./routes";

/** The four places on the tab bar and the sidebar, in order. You is not one of them: it opens from the avatar (and sits at the foot of the sidebar). */
const HUBS: { hub: Hub; label: string; icon: "home" | "transactions" | "accounts" | "budgets" }[] = [
  { hub: "today", label: "Home", icon: "home" },
  { hub: "activity", label: "Activity", icon: "transactions" },
  { hub: "money", label: "Money", icon: "accounts" },
  { hub: "plan", label: "Plan", icon: "budgets" },
];

/** The first letter of a name, for the round avatar. */
export function initialOf(name: string | null | undefined): string {
  const letter = (name ?? "").trim().match(/\p{L}|\p{N}/u)?.[0];
  return letter ? letter.toUpperCase() : "A";
}

export function App() {
  const me = useMe();
  const path = usePath();
  const search = useSearch();
  useScrollToHash(path, search);
  // Where the New-transaction sheet grows from: the centre of the button that opened it.
  const [adding, setAdding] = useState<{ x: number; y: number } | null | false>(false);
  const [finding, setFinding] = useState(false);
  const openAdd = (button: HTMLElement | null) => {
    const box = button?.getBoundingClientRect();
    setAdding(box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null);
  };
  const plusPhone = useRef<HTMLButtonElement>(null);
  const plusSide = useRef<HTMLButtonElement>(null);
  // Ctrl or Cmd + K, or a bare "/" outside a text box, opens the search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey)) {
        e.preventDefault();
        setFinding(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const current = hubOf(path);
  // Old addresses (Transactions, Accounts, Freedom, Protection, Everything, Budgets) move over quietly.
  useEffect(() => {
    const to = redirectFor(path, window.location.search, window.location.hash);
    if (to) replacePath(to);
  }, [path]);
  // The You page's search box opens the same search.
  useEffect(() => {
    const open = () => setFinding(true);
    window.addEventListener("alfred:find", open);
    return () => window.removeEventListener("alfred:find", open);
  }, []);
  const review = useReviewCounts(Boolean(me.data));
  // An invitation link carries the invited address in its fragment; it matters only when someone else is signed in.
  const [invite, setInvite] = useState(() => inviteEmailFromHash(window.location.hash));
  const signedInAs = me.data?.email.toLowerCase();
  useEffect(() => {
    if (me.isSuccess && !me.data) setInvite(null);
    if (invite && signedInAs === invite) {
      clearInviteHash();
      setInvite(null);
    }
  }, [me.isSuccess, me.data, signedInAs, invite]);
  const reviewTotal = (review.data?.uncategorizedCount ?? 0) + (review.data?.draftCount ?? 0);

  if (me.isPending) return <Spinner label="Starting" />;
  if (me.isError) {
    return (
      <p role="alert" className="p-6 text-center text-soft">
        Could not reach the server. Check your connection and reload.
      </p>
    );
  }
  if (!me.data) return <Standalone><Login /></Standalone>;
  if (invite && signedInAs !== invite) {
    return (
      <InviteSwitch
        current={me.data.email}
        invited={invite}
        onStay={() => {
          clearInviteHash();
          setInvite(null);
        }}
      />
    );
  }
  // New people are guided through setup first; "Run setup again" under Settings opens it on request.
  if (me.data.needsSetup || path === "/setup") return <Standalone><Setup /></Standalone>;

  const badge = (hub: Hub) => (hub === "activity" && reviewTotal > 0 ? reviewTotal : 0);
  const initial = initialOf(me.data.displayName || me.data.email);
  const onYou = current === "you";

  return (
    <div className="min-h-dvh md:flex">
      {/* From 768 px: a labelled sidebar. From 1100 px the hubs open out into every screen of each. */}
      <aside className="hidden w-[232px] shrink-0 flex-col gap-1 border-r border-line p-4 md:sticky md:top-0 md:flex md:h-dvh md:self-start">
        <Link to="/" aria-label="Alfred, go to Home" className="mb-3 flex min-h-11 items-center gap-2 px-2 text-2xl font-extrabold tracking-tight">
          <Orb size={24} speed={0.35} />
          Alfred
        </Link>
        <button
          ref={plusSide}
          type="button"
          onClick={() => openAdd(plusSide.current)}
          className="mb-3 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent-fill font-bold text-white hover:bg-brand-strong"
        >
          <Icon name="plus" className="size-5" /> New entry
        </button>
        <nav aria-label="Main" className="min-[1100px]:hidden">
          {HUBS.map((item) => (
            <Link
              key={item.hub}
              to={HUB_PATHS[item.hub]}
              aria-current={current === item.hub ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-bold ${current === item.hub ? "bg-chip text-accent" : "text-soft hover:bg-hover"}`}
            >
              <Icon name={item.icon} className="size-5" />
              {item.label}
              {badge(item.hub) > 0 && (
                <span className="ml-auto rounded-full bg-warn-bg px-2 py-0.5 text-xs text-warn-ink" aria-label={`${badge(item.hub)} entries need attention`}>
                  {badge(item.hub)}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <div className="hidden min-h-0 flex-1 overflow-y-auto overscroll-contain min-[1100px]:block">
          <SideNav path={path} search={search} reviewCount={reviewTotal} />
        </div>
        <div className="min-[768px]:max-[1099px]:flex-1" />
        <button type="button" onClick={() => setFinding(true)} className="mb-1 flex min-h-11 items-center gap-3 rounded-xl border border-line px-3 text-[15px] font-semibold text-soft hover:bg-hover">
          <Icon name="search" className="size-5" />
          Find
          <kbd className="ml-auto rounded bg-chip px-1.5 py-0.5 text-xs font-bold">Ctrl K</kbd>
        </button>
        <Link to="/you" aria-current={onYou ? "page" : undefined} className={`flex min-h-12 items-center gap-3 rounded-xl px-3 text-[15px] font-bold ${onYou ? "bg-chip text-accent" : "text-soft hover:bg-hover"}`}>
          <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-accent-fill text-sm font-extrabold text-white">
            {initial}
          </span>
          You
        </Link>
      </aside>

      <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-5 pb-32 md:p-8 md:pb-8">
        <header className="sticky top-0 z-30 -mx-5 mb-2 flex items-center justify-between bg-bg px-5 pt-[env(safe-area-inset-top)] md:hidden">
          <Link to="/" aria-label="Alfred, go to Home" className="flex min-h-11 items-center gap-2 text-2xl font-extrabold tracking-tight">
            <Orb size={22} speed={0.35} />
            Alfred
          </Link>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setFinding(true)} aria-label="Find anything" className="flex size-11 items-center justify-center rounded-full text-soft hover:bg-hover">
              <Icon name="search" className="size-5" />
            </button>
            <Link to="/you" aria-label="You: settings and everything else" aria-current={onYou ? "page" : undefined} className="flex size-11 items-center justify-center">
              <span className={`flex size-9 items-center justify-center rounded-full bg-accent-fill text-base font-extrabold text-white ${onYou ? "ring-2 ring-accent ring-offset-2 ring-offset-bg" : ""}`}>{initial}</span>
            </Link>
          </div>
        </header>
        <div className={current === "today" || current === "money" ? "" : "max-w-3xl"}>
          <DemoBanner />
          <Page path={path} />
        </div>
      </main>

      {/* Phone: a floating tab bar, Home, Activity, +, Money, Plan. */}
      <nav
        aria-label="Main"
        className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+10px)] z-40 grid h-[66px] grid-cols-5 items-center rounded-[33px] border border-line bg-surface shadow-md md:hidden"
      >
        {HUBS.slice(0, 2).map((item) => (
          <TabLink key={item.hub} item={item} active={current === item.hub} badge={badge(item.hub)} />
        ))}
        <button ref={plusPhone} type="button" onClick={() => openAdd(plusPhone.current)} aria-label="New transaction" className="flex min-h-14 items-center justify-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-accent-fill text-white shadow-md">
            <Icon name="plus" className="size-7" />
          </span>
        </button>
        {HUBS.slice(2, 4).map((item) => (
          <TabLink key={item.hub} item={item} active={current === item.hub} badge={badge(item.hub)} />
        ))}
      </nav>

      <TourChip />
      {adding !== false && <QuickAddSheet origin={adding} onClose={() => setAdding(false)} />}
      {finding && <JumpSearch onClose={() => setFinding(false)} />}
    </div>
  );
}

function TabLink({ item, active, badge }: { item: (typeof HUBS)[number]; active: boolean; badge: number }) {
  return (
    <Link
      to={HUB_PATHS[item.hub]}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11.5px] font-bold ${active ? "text-accent" : "text-soft"}`}
    >
      <span className="relative">
        <Icon name={item.icon} className="size-6" />
        {badge > 0 && (
          <span className="absolute -top-1 -right-3 min-w-4 rounded-full bg-d-orange px-1 text-center text-[11px] leading-4 font-extrabold text-d-orange-ink" aria-label={`${badge} entries need attention`}>
            {badge}
          </span>
        )}
      </span>
      {item.label}
    </Link>
  );
}
