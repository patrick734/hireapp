"use client";

import { useQuery } from "@tanstack/react-query";
import type { Address } from "viem";
import { usePublicClient, useReadContract, useReadContracts } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { elyResolverAbi, elyReverseAbi, hireAbi } from "./abis";

export const ZERO = "0x0000000000000000000000000000000000000000" as Address;
export const hire = {
  address: SITE.addresses.hire as Address,
  abi: hireAbi,
  chainId: ELYSIUM.id,
} as const;

/** Mirrors the contract's limits, so the form can say what's wrong before the wallet does. */
export const LIMITS = {
  milestones: 20,
  title: 100,
  terms: 1000,
  note: 300,
  minWindow: 3600,
  maxAcceptDays: 30,
  minReviewDays: 1,
  maxReviewDays: 30,
  maxDeadlineDays: 365,
  maxArbiterPct: 10,
  disputeTimeout: 60 * 86_400,
};

/** Milestone stages, in the contract's order. */
export const STAGES = ["Funded", "Delivered", "Disputed", "Released", "Refunded", "Split"] as const;
export type Stage = (typeof STAGES)[number];

export type Milestone = { amount: bigint; deliveredAt: number; disputedAt: number; stage: Stage; toFreelancer: bigint };
export type Deal = {
  id: bigint;
  client: Address;
  freelancer: Address;
  arbiter: Address;
  arbiterBps: number;
  createdAt: number;
  acceptBy: number;
  acceptedAt: number;
  deadline: number;
  reviewTime: number;
  cancelled: boolean;
  title: string;
  terms: string;
  milestones: Milestone[];
  total: bigint;
};

type RawMilestone = { amount: bigint; deliveredAt: number; disputedAt: number; stage: number; toFreelancer: bigint };
type RawDeal = Omit<Deal, "id" | "milestones" | "total"> & { milestones: readonly RawMilestone[] };

export function toDeal(id: bigint, raw: unknown): Deal {
  const r = raw as RawDeal;
  const milestones = r.milestones.map((m) => ({ ...m, deliveredAt: Number(m.deliveredAt), disputedAt: Number(m.disputedAt), stage: STAGES[m.stage] }));
  return {
    ...r,
    id,
    createdAt: Number(r.createdAt),
    acceptBy: Number(r.acceptBy),
    acceptedAt: Number(r.acceptedAt),
    deadline: Number(r.deadline),
    reviewTime: Number(r.reviewTime),
    milestones,
    total: milestones.reduce((s, m) => s + m.amount, 0n),
  };
}

export const isOpen = (m: Milestone) => m.stage === "Funded" || m.stage === "Delivered" || m.stage === "Disputed";

/** Where a deal stands, in a word, for lists. */
export function dealStatus(d: Deal, now: number): { text: string; tone: "gold" | "sea" | "amber" | "muted" } {
  if (d.cancelled) return { text: "Cancelled", tone: "muted" };
  if (!d.acceptedAt) return now < d.acceptBy ? { text: "Waiting to be accepted", tone: "sea" } : { text: "Not accepted", tone: "muted" };
  if (d.milestones.some((m) => m.stage === "Disputed")) return { text: "In dispute", tone: "amber" };
  if (d.milestones.some((m) => m.stage === "Delivered")) return { text: "In review", tone: "sea" };
  if (d.milestones.some((m) => m.stage === "Funded")) return { text: "In progress", tone: "gold" };
  return { text: "Done", tone: "muted" };
}

/** Same wallet, ignoring case. */
export const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

export const lastIds = (count: bigint | undefined, n: number) => {
  const c = Number(count ?? 0n);
  return Array.from({ length: Math.min(c, n) }, (_, i) => BigInt(c - 1 - i));
};

/** Reads deals by id. */
export function useDeals(ids: readonly bigint[]) {
  const q = useReadContract({ ...hire, functionName: "getDeals", args: [ids as bigint[]], query: { enabled: IS_LIVE && ids.length > 0, refetchInterval: 15_000 } });
  const list = ((q.data as unknown[] | undefined) ?? []).map((x, i) => toDeal(ids[i], x));
  return { list, isLoading: q.isLoading && ids.length > 0, error: q.error };
}

/** The note the freelancer left with each delivery of a deal, by milestone (the latest one wins). */
export function useNotes(id: bigint | undefined) {
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  return useQuery({
    queryKey: ["notes", String(id)],
    enabled: IS_LIVE && id != null && !!pc,
    refetchInterval: 30_000,
    retry: 1,
    queryFn: async () => {
      const head = await pc!.getBlockNumber();
      const notes: Record<number, string> = {};
      for (let from = BigInt(SITE.deployBlock); from <= head; from += BigInt(SITE.logChunk)) {
        const to = from + BigInt(SITE.logChunk) - 1n < head ? from + BigInt(SITE.logChunk) - 1n : head;
        const logs = await pc!.getContractEvents({ ...hire, eventName: "Delivered", args: { id: id! }, fromBlock: from, toBlock: to });
        for (const l of logs) notes[Number(l.args.i)] = l.args.note ?? "";
      }
      return notes;
    },
  });
}

/** Primary .ely names for a set of wallets (missing = none). */
export function useNames(wallets: readonly Address[]) {
  const list = [...new Set(wallets.filter((w) => w && w !== ZERO).map((w) => w.toLowerCase()))] as Address[];
  const q = useReadContracts({
    allowFailure: true,
    contracts: list.map((a) => ({
      address: SITE.elyNames.reverse,
      abi: elyReverseAbi,
      functionName: "nameOf" as const,
      args: [a] as const,
      chainId: ELYSIUM.id,
    })),
    query: { enabled: list.length > 0, staleTime: 300_000 },
  });
  const names: Record<string, string> = {};
  list.forEach((a, i) => {
    const n = q.data?.[i]?.result as string | undefined;
    if (n) names[a] = `${n}.ely`;
  });
  return (a: string) => names[a.toLowerCase()];
}

/** A wallet typed as 0x… or name.ely: the address it stands for, once known. */
export function useWalletInput(text: string): { address?: Address; looking: boolean; unknown: boolean } {
  const t = text.trim();
  const hex = /^0x[0-9a-fA-F]{40}$/.test(t) ? (t as Address) : undefined;
  const label = !hex && /^[a-z0-9-]+\.ely$/i.test(t) ? t.slice(0, -4).toLowerCase() : undefined;
  const q = useReadContract({
    address: SITE.elyNames.resolver,
    abi: elyResolverAbi,
    functionName: "resolve",
    args: [label ?? ""],
    chainId: ELYSIUM.id,
    query: { enabled: !!label, staleTime: 60_000 },
  });
  const resolved = q.data as Address | undefined;
  if (hex) return { address: hex, looking: false, unknown: false };
  if (!label) return { looking: false, unknown: !!t };
  if (q.isLoading) return { looking: true, unknown: false };
  return resolved && resolved !== ZERO ? { address: resolved, looking: false, unknown: false } : { looking: false, unknown: true };
}
