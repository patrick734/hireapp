"use client";

import type { Address } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { IS_LIVE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { amount as fmt } from "@/lib/format";
import { hire, same, useDeals, useNames } from "@/lib/hire";
import { DealList } from "./deal-list";
import { Stat } from "./ui";

/** A wallet's record on Hire: what it earned as a freelancer, how its milestones ended, and every deal it's in. */
export function WalletView({ wallet }: { wallet: Address }) {
  const { address } = useAccount();
  const name = useNames([wallet])(wallet);
  const q = { enabled: IS_LIVE, refetchInterval: 30_000 };
  const rec = useReadContract({ ...hire, functionName: "records", args: [wallet], query: q }).data as readonly [number, number, number, bigint] | undefined;
  const ids = (useReadContract({ ...hire, functionName: "dealsOf", args: [wallet], query: q }).data as readonly bigint[] | undefined) ?? [];
  const { list } = useDeals([...new Set(ids)].reverse());
  const [released, refunded, disputed, earned] = rec ?? [0, 0, 0, 0n];
  const hired = list.filter((d) => same(d.freelancer, wallet));
  const opened = list.filter((d) => same(d.client, wallet));
  const judged = list.filter((d) => same(d.arbiter, wallet));
  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <span className="label">Record on Hire</span>
        <h1 className="mt-1 break-all text-[22px] font-semibold tracking-tight sm:text-[28px]">{name ?? wallet}</h1>
        <a href={explorerAddress(wallet)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-muted hover:text-sea">
          {wallet} ↗
        </a>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Earned" value={`${fmt(earned)} HYPE`} accent="gold" sub="as a freelancer, after fees" />
          <Stat label="Paid in full" value={released} sub="milestones released" />
          <Stat label="Refunded" value={refunded} sub="milestones given back" />
          <Stat label="Disputed" value={disputed} sub="milestones the client disputed" />
        </div>
        <p className="mt-3 text-[12px] text-muted">
          Counted by the contract from deals on Hire only. Anyone can open deals between wallets they control, so read the deals themselves, not just the numbers.
        </p>
      </div>
      {[
        ["Hired for", hired],
        ["Opened as the client", opened],
        ["Arbiter of", judged],
      ].map(([label, l]) => (
        <div key={label as string} className="panel space-y-2 p-4 sm:p-5">
          <span className="label block">{label as string}</span>
          <DealList list={l as typeof list} me={address} empty="None." />
        </div>
      ))}
    </div>
  );
}
