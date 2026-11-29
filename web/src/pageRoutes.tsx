import { lazy, Suspense } from "react";
import { Spinner } from "./components/ui";

/**
 * Every screen is its own chunk, fetched when first opened, so the first load carries the shell and not the whole app. (This
 * lives beside the router rather than in it: the pages import the router, so the router cannot import the pages.)
 * `lazy` wants a default export; each page names its own, so these small adapters pick it.
 */
const Home = lazy(() => import("./pages/Home").then((m) => ({ default: m.Home })));
const Transactions = lazy(() => import("./pages/Transactions").then((m) => ({ default: m.Transactions })));
const Trends = lazy(() => import("./pages/Trends").then((m) => ({ default: m.Trends })));
const Plan = lazy(() => import("./pages/Plan").then((m) => ({ default: m.Plan })));
const Accounts = lazy(() => import("./pages/Accounts").then((m) => ({ default: m.Accounts })));
const You = lazy(() => import("./pages/You").then((m) => ({ default: m.You })));
const Settings = lazy(() => import("./pages/Settings").then((m) => ({ default: m.Settings })));
const Categories = lazy(() => import("./pages/Categories").then((m) => ({ default: m.Categories })));
const Tour = lazy(() => import("./pages/Tour").then((m) => ({ default: m.Tour })));
// Only in the dev server: a page to look at the mosaic before any screen uses it. The build drops it.
const MosaicDemo = import.meta.env.DEV ? lazy(() => import("./pages/dev/MosaicDemo").then((m) => ({ default: m.MosaicDemo }))) : null;

export const Login = lazy(() => import("./pages/Login").then((m) => ({ default: m.Login })));
export const Setup = lazy(() => import("./pages/Setup").then((m) => ({ default: m.Setup })));

function Screen({ path }: { path: string }) {
  switch (path) {
    case "/activity":
      return <Transactions />;
    case "/trends":
      return <Trends />;
    case "/plan":
      return <Plan />;
    case "/money":
      return <Accounts />;
    case "/you":
      return <You onSearch={() => window.dispatchEvent(new Event("alfred:find"))} />;
    case "/settings":
      return <Settings />;
    case "/categories":
      return <Categories />;
    case "/tour":
      return <Tour />;
    case "/dev/mosaic":
      return MosaicDemo ? <MosaicDemo /> : <Home />;
    default:
      return <Home />;
  }
}

/** The screen for an address, loaded on demand. */
export function Page({ path }: { path: string }) {
  return (
    <Suspense fallback={<Spinner label="Loading" />}>
      <Screen path={path} />
    </Suspense>
  );
}

/** A full-page screen shown before the app itself (sign-in, setup), loaded on demand. */
export function Standalone({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<Spinner label="Loading" />}>{children}</Suspense>;
}
