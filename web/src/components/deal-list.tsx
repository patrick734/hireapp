"use client";

import Link from "next/link";
import type { Address } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { amount as fmt } from "@/lib/format";
import { hire, lastIds, same, useDeals, useNames, type Deal } from "@/lib/hire";
import { useNow } from "@/lib/hooks";
import { ClaimBox, StatusChip } from "./deal-view";
import { Section } from "./ui";

/** Deals as rows: title, who, how much, where it stands. */
export function DealList({ list, empty, me }: { list: Deal[]; empty: string; me?: Address }) {
  const now = useNow();
  const name = useNames(list.flatMap((d) => [d.client, d.freelancer]));
  if (!list.length) return <p className="text-[13px] text-muted">{empty}</p>;
  const who = (a: Address) => (same(a, me) ? "you" : (name(a) ?? `${a.slice(0, 6)}…${a.slice(-4)}`));
  return (
    <div className="divide-y divide-line border border-line">
      {list.map((d) => {
        const paid = d.milestones.filter((m) => m.stage === "Released" || m.stage === "Split").length;
        return (
          <Link key={String(d.id)} href={`/deal/${d.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3.5 py-3 hover:bg-panel-2">
            <span className="num w-10 text-[11.5px] text-dim">#{String(d.id)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] text-text">{d.title}</span>
              <span className="num block truncate text-[11.5px] text-muted">
                {who(d.client)} → {who(d.freelancer)} · {paid}/{d.milestones.length} paid
              </span>
            </span>
            <span className="num text-[13.5px] text-gold">{fmt(d.total)} HYPE</span>
            <StatusChip deal={d} now={now} />
          </Link>
        );
      })}
    </div>
  );
}

/** The newest deals, from anyone. */
export function LatestDeals({ index }: { index: string }) {
  const q = { enabled: IS_LIVE, refetchInterval: 15_000 };
  const count = useReadContract({ ...hire, functionName: "dealCount", query: q }).data as bigint | undefined;
  const escrowed = useReadContract({ ...hire, functionName: "totalEscrowed", query: q }).data as bigint | undefined;
  const paid = useReadContract({ ...hire, functionName: "totalPaid", query: q }).data as bigint | undefined;
  const { list, isLoading } = useDeals(lastIds(count, SITE.dealsShown));
  return (
    <Section
      id="deals"
      index={index}
      title="Latest deals"
      right={
        <span className="num text-[11.5px] text-muted">
          {String(count ?? 0n)} deals · {fmt(escrowed ?? 0n)} HYPE funded · {fmt(paid ?? 0n)} HYPE paid to freelancers
        </span>
      }
    >
      <DealList list={list} empty={!IS_LIVE ? "Deals appear here once Hire is live." : isLoading ? "Loading…" : "No deals yet. Open the first one above."} />
    </Section>
  );
}

/** Every deal the connected wallet is in, and its HYPE to claim. */
export function MyDeals({ index }: { index: string }) {
  const { address } = useAccount();
  const ids = (useReadContract({ ...hire, functionName: "dealsOf", args: [address as Address], query: { enabled: IS_LIVE && !!address, refetchInterval: 15_000 } }).data as readonly bigint[] | undefined) ?? [];
  const { list } = useDeals([...new Set(ids)].reverse());
  return (
    <Section id="mine" index={index} title="My deals">
      {!address ? (
        <p className="text-[13px] text-muted">Connect a wallet to see the deals you opened, were hired for or judge, and to claim what you&apos;re owed.</p>
      ) : (
        <div className="space-y-4">
          <ClaimBox />
          <DealList list={list} me={address} empty="You're not in any deal yet." />
        </div>
      )}
    </Section>
  );
}
