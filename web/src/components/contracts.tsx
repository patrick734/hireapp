"use client";

import { SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { Section } from "./ui";

/** What the contracts guarantee, and every address worth checking. */
export function Contracts() {
  const a = SITE.addresses;
  const rows: [string, string][] = [
    ["Hire", a.hire],
    ["Fee vault", a.feeVault],
    ["$" + SITE.brand.ticker + " token", a.token],
  ];
  const rules = [
    "Every deal is funded in full when it's opened: the HYPE sits in the contract, not with the client, the freelancer or the Hire team.",
    "A delivered milestone pays the freelancer when the client releases it, or by itself once the review time passes without a dispute. A milestone not delivered by the deadline can be refunded to the client.",
    "A dispute ends only by the arbiter both sides agreed to when the deal was opened, by both sides agreeing on a split, or by a half split after 60 days. Nobody else can decide it.",
    "The fee is 1% of what freelancers are paid, sent to the fee vault. Refunds and arbiter cuts are never charged. Payouts are claimed by each wallet, so no one can block a step.",
    "The team can change only the fee (never above 3%). Nobody can move a deal's HYPE or HYPE that's owed, including the Hire team.",
  ];
  return (
    <Section id="contracts" index="05" title="Contracts & guarantees">
      <div className="grid gap-5 lg:grid-cols-2">
        <ul className="space-y-2 text-[13.5px] leading-relaxed text-soft">
          {rules.map((r) => (
            <li key={r} className="flex gap-2.5">
              <span className="num text-gold">›</span>
              {r}
            </li>
          ))}
        </ul>
        <div className="divide-y divide-line self-start border border-line">
          {rows.map(([label, addr]) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
              <span className="text-[13px] text-soft">{label}</span>
              {addr ? (
                <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="num break-all text-[11.5px] text-sea hover:underline">
                  {addr} ↗
                </a>
              ) : (
                <span className="num text-[11.5px] text-dim">at launch</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
