import { useState } from "react";
import type { Holding } from "../api";
import { buildInvestmentMosaic } from "../commitmentsAndInvestmentsModel";
import { rupees, rupeesCompact, shortDate } from "../format";
import { useHoldings, useInvestmentAccounts, usePriceStatus } from "../queries";
import { Investments } from "./Investments";
import { Mosaic } from "./Mosaic";
import { Orb } from "./Orb";
import { RefreshPrices } from "./PriceSheets";
import { Button, Card, Chevron, Sheet } from "./ui";

/** Money > Investments tab: v6 Prices strip + Broker mosaic with drill-in + full holding management below. */
export function InvestmentsTab() {
  const holdingsQuery = useHoldings("active");
  const accountsQuery = useInvestmentAccounts(false);
  const priceStatus = usePriceStatus();
  const [pricesOpen, setPricesOpen] = useState(false);
  const [selectedHolding, setSelectedHolding] = useState<Holding | null>(null);

  const holdings = holdingsQuery.data?.holdings ?? [];
  const accounts = accountsQuery.data?.accounts ?? [];
  const mosaic = buildInvestmentMosaic(holdings, accounts);
  const status = priceStatus.data;

  const refreshedText = status?.checkedAt
    ? `Prices refreshed ${shortDate(status.checkedAt.slice(0, 10))}`
    : "Prices not refreshed yet";

  return (
    <div className="space-y-8">
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-2.5">
          {mosaic.items.length > 0 && (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-soft">
                <span>
                  Investments <strong className="amt text-ink">{rupeesCompact(mosaic.totalPaise)}</strong>
                </span>
                <span>
                  gain{" "}
                  <strong className={`amt ${mosaic.gainPaise >= 0 ? "text-good" : "text-bad"}`}>
                    {mosaic.gainPaise >= 0 ? "+" : ""}
                    {rupeesCompact(mosaic.gainPaise)}
                  </strong>{" "}
                  · tap a broker
                </span>
              </div>
              <Mosaic
                items={mosaic.items}
                label="Investments by broker"
                height={360}
                rootLabel="All"
                onOpen={(item) => {
                  const h = mosaic.byId.get(item.key);
                  if (h) setSelectedHolding(h);
                }}
              />
            </>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          <button
            type="button"
            aria-expanded={pricesOpen}
            onClick={() => setPricesOpen((v) => !v)}
            className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3 text-left shadow-sm transition-colors hover:bg-hover"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Orb state="working" size={20} />
              <span className="truncate text-xs font-semibold text-ink">
                {refreshedText}
                {status?.linked ? ` · ${status.linked} linked` : ""}
              </span>
            </span>
            <Chevron open={pricesOpen} />
          </button>

          {pricesOpen && (
            <Card className="p-4">
              <RefreshPrices />
            </Card>
          )}

          <p className="text-xs text-soft">
            Only your share of anything shared counts. Tap a broker to see its holdings.
          </p>
        </div>
      </div>

      <Investments />

      {selectedHolding && (
        <Sheet title={selectedHolding.name} onClose={() => setSelectedHolding(null)}>
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 rounded-2xl border border-line bg-surface p-3 text-center">
              <div>
                <p className="text-[11px] font-semibold text-soft">Your share</p>
                <p className="font-display amt text-base font-extrabold text-ink">
                  {rupeesCompact(selectedHolding.myValuePaise)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-soft">Put in</p>
                <p className="font-display amt text-base font-extrabold text-ink">
                  {rupeesCompact(selectedHolding.myInvestedPaise)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-soft">Gain</p>
                <p className={`font-display amt text-base font-extrabold ${selectedHolding.myGainPaise >= 0 ? "text-good" : "text-bad"}`}>
                  {selectedHolding.myGainPaise >= 0 ? "+" : ""}
                  {rupeesCompact(selectedHolding.myGainPaise)}
                </p>
              </div>
            </div>

            {selectedHolding.shared && (
              <p className="rounded-xl bg-surface px-3 py-2 text-xs text-soft">
                Shared holding ({selectedHolding.shared.mySharePct}% yours
                {selectedHolding.shared.partners.length > 0
                  ? ` · with ${selectedHolding.shared.partners.map((p) => p.name).join(", ")}`
                  : ""}
                ). Full value is <span className="amt font-semibold text-ink">{rupees(selectedHolding.valuePaise)}</span>.
              </p>
            )}

            <div className="flex justify-end">
              <Button variant="primary" onClick={() => setSelectedHolding(null)}>
                Done
              </Button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
