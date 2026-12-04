import { useCashflow } from "../queries";
import { Card, Empty } from "./ui";
import { Waterfall } from "./Waterfall";

/** "Where the money went": what came in, the biggest categories stepping down, and what was kept, for the chosen period. */
export function CashflowCard({ period }: { period: string }) {
  const query = useCashflow(period, "category");

  return (
    <Card>
      <div className="mb-3">
        <h2 className="font-display text-lg font-extrabold">Where the money went</h2>
      </div>

      {query.isPending ? (
        <p className="py-8 text-center text-sm text-soft">Loading…</p>
      ) : query.isError ? (
        <Empty title="Could not load the cash flow">Check your connection and reload.</Empty>
      ) : query.data.incomePaise === 0 && query.data.expensePaise === 0 ? (
        <Empty title="Nothing to chart in this period">Income and expenses you record will flow through here.</Empty>
      ) : (
        <Waterfall cashflow={query.data} />
      )}
    </Card>
  );
}
