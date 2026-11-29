import { lazy, Suspense, useMemo } from "react";
import { buildFlow, categoryStyles } from "../cashflow";
import { useCashflow, useCategories } from "../queries";
import { FlowLegend } from "./FlowLegend";
import { Card, Empty, Spinner } from "./ui";

// The diagram (and the d3 code behind it) loads when a card first needs to draw it.
const Sankey = lazy(() => import("./Sankey").then((m) => ({ default: m.Sankey })));


/** "Where the money went": income flowing through to expenses and savings for the chosen period. */
export function CashflowCard({ period }: { period: string }) {
  const query = useCashflow(period, "category");
  const categories = useCategories();
  const model = useMemo(() => (query.data ? buildFlow(query.data, categoryStyles(categories.data ?? [])) : null), [query.data, categories.data]);

  return (
    <Card>
      <div className="mb-3 border-b border-brass/50 pb-2">
        <h2 className="font-display text-lg">Where the money went</h2>
      </div>

      {query.isPending ? (
        <p className="py-8 text-center text-sm text-soft">Loading…</p>
      ) : query.isError ? (
        <Empty title="Could not load the cash flow">Check your connection and reload.</Empty>
      ) : !model ? (
        <Empty title="Nothing to chart in this period">Income and expenses you record will flow through here.</Empty>
      ) : (
        <>
          <Suspense fallback={<Spinner label="Loading the diagram" />}>
            <Sankey model={model} />
          </Suspense>
          <FlowLegend />
        </>
      )}
    </Card>
  );
}
