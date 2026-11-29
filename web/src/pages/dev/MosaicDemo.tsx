import { useState } from "react";
import { Mosaic } from "../../components/Mosaic";
import type { MosaicItem } from "../../mosaic";

const lakh = (n: number) => Math.round(n * 100) * 100; // rupees to paise, for readable sample figures

/** Dev only (`/dev/mosaic`): the three kinds of mosaic with a made-up life, before any screen uses the component. */
const SPEND: MosaicItem[] = [
  { key: "rent", label: "Rent", paise: lakh(150), color: "indigo" },
  { key: "food", label: "Food out", paise: lakh(98.4), color: "orange" },
  { key: "shop", label: "Shopping", paise: lakh(74), color: "pink" },
  { key: "groc", label: "Groceries", paise: lakh(62), color: "green" },
  { key: "bills", label: "Bills", paise: lakh(41), color: "blue" },
  { key: "move", label: "Transport", paise: lakh(28), color: "purple" },
  { key: "fun", label: "Fun", paise: lakh(21), color: "yellow" },
  { key: "health", label: "Health", paise: lakh(14), color: "teal" },
  { key: "subs", label: "Subscriptions", paise: lakh(6), color: "brown" },
  { key: "gym", label: "Gym", paise: lakh(5), color: "mint" },
  { key: "gifts", label: "Gifts", paise: lakh(4), color: "red" },
  { key: "kept", label: "Still with you", paise: lakh(120), color: "blue", variant: "kept" },
];

const ACCOUNTS: MosaicItem[] = [
  { key: "hdfc", label: "HDFC Salary", paise: lakh(210), color: "blue" },
  { key: "sav", label: "Savings", paise: lakh(400), color: "blue" },
  { key: "cash", label: "Cash", paise: lakh(20), color: "blue" },
  { key: "card", label: "HDFC Millennia owed", paise: lakh(86), color: "red", variant: "owe" },
];

const BROKERS: MosaicItem[] = [
  {
    key: "zerodha",
    label: "Zerodha",
    paise: lakh(300),
    color: "blue",
    children: [
      { key: "z1", label: "Index fund", paise: lakh(160), color: "blue" },
      { key: "z2", label: "Tech stock", paise: lakh(90), color: "blue" },
      { key: "z3", label: "Shared stock", paise: lakh(50), color: "blue" },
    ],
  },
  { key: "gold", label: "Gold", paise: lakh(120), color: "yellow" },
  { key: "epf", label: "EPF", paise: lakh(180), color: "green" },
  { key: "out", label: "Outside brokers", paise: lakh(60), color: "orange" },
];

export function MosaicDemo() {
  const [last, setLast] = useState("Tap a tile.");
  return (
    <div className="space-y-6 pb-8">
      <h1 className="text-[28px]">Mosaic (dev only)</h1>
      <p className="text-sm text-soft" role="status">
        {last}
      </p>
      {[
        { title: "Where the month's money went", items: SPEND, height: 360 },
        { title: "Where your money sits", items: ACCOUNTS, height: 240 },
        { title: "What you own (tap Zerodha)", items: BROKERS, height: 300 },
      ].map((m) => (
        <section key={m.title}>
          <h2 className="mb-2 text-xl font-extrabold">{m.title}</h2>
          <Mosaic items={m.items} label={m.title} height={m.height} onOpen={(item) => setLast(`Opened ${item.label}`)} />
        </section>
      ))}
    </div>
  );
}
