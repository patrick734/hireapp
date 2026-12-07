"use client";

import Link from "next/link";
import { useState } from "react";
import { formatUnits, parseUnits, type Address } from "viem";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { amount as fmt, short } from "@/lib/format";
import { dealStatus, hire, LIMITS, same, toDeal, useNames, useNotes, ZERO, type Deal, type Milestone } from "@/lib/hire";
import { useNow } from "@/lib/hooks";
import { chip, dateText, Note, until, useSend } from "./send";

const TONE = { gold: "border-gold/50 text-gold", sea: "border-sea/50 text-sea", amber: "border-amber/60 text-amber", muted: "text-muted" } as const;
const field = "num h-10 min-w-0 border border-line bg-panel-2 px-3 text-[13px] outline-none focus:border-gold/60";

export function StatusChip({ deal, now }: { deal: Deal; now: number }) {
  const s = dealStatus(deal, now);
  return <span className={`chip ${TONE[s.tone]}`}>{s.text}</span>;
}

/** A wallet as its .ely name or short address, linking to its record on Hire. */
export function Who({ wallet, name, you }: { wallet: Address; name?: string; you?: boolean }) {
  return (
    <Link href={`/wallet/${wallet}`} className="num text-[12.5px] text-text hover:text-gold">
      {name ?? short(wallet)}
      {you && <span className="text-gold"> (you)</span>}
    </Link>
  );
}

/** A note is shown as text; a lone https link becomes clickable. */
function NoteText({ text }: { text: string }) {
  if (/^https:\/\/\S+$/i.test(text))
    return (
      <a href={text} target="_blank" rel="noreferrer nofollow" className="break-all text-sea hover:underline">
        {text} ↗
      </a>
    );
  return <span className="whitespace-pre-wrap break-words">{text}</span>;
}

/** HYPE typed in, with quick picks as shares of `max`. */
function HypeInput({ value, onChange, max }: { value: string; onChange: (v: string) => void; max: bigint }) {
  const picks: [string, bigint][] = [
    ["0", 0n],
    ["half", max / 2n],
    ["all", max],
  ];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <input value={value} onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" placeholder="HYPE" className={`${field} w-28`} />
      {picks.map(([l, v]) => (
        <button key={l} type="button" onClick={() => onChange(formatUnits(v, 18))} className={chip(value === formatUnits(v, 18))}>
          {l}
        </button>
      ))}
    </div>
  );
}

const parse = (s: string) => {
  try {
    return s ? parseUnits(s, 18) : null;
  } catch {
    return null;
  }
};

function MilestoneRow({ deal, i, m, note, offer, now, me }: { deal: Deal; i: number; m: Milestone; note?: string; offer?: { by: Address; amount: bigint }; now: number; me?: Address }) {
  const { busy, msg, run } = useSend();
  const [noteIn, setNoteIn] = useState("");
  const [split, setSplit] = useState("");
  const isClient = same(me, deal.client);
  const isFreelancer = same(me, deal.freelancer);
  const isArbiter = deal.arbiter !== ZERO && same(me, deal.arbiter);
  const accepted = deal.acceptedAt > 0 && !deal.cancelled;
  const reviewEnds = m.deliveredAt + deal.reviewTime;
  const splitsAt = m.disputedAt + LIMITS.disputeTimeout;
  const cut = (m.amount * BigInt(deal.arbiterBps)) / 10_000n;
  const id = deal.id;
  const idx = BigInt(i);
  const act = (fn: string, args: readonly unknown[], done: string) =>
    run((w) => w({ ...hire, functionName: fn as "release", args: args as [bigint, bigint] }), done);

  const splitV = parse(split);
  const theirOffer = offer && offer.by !== ZERO && !same(offer.by, me) ? offer : undefined;
  const myOffer = offer && offer.by !== ZERO && same(offer.by, me) ? offer : undefined;

  let state: React.ReactNode;
  if (m.stage === "Funded")
    state = deal.cancelled ? "Cancelled" : !accepted ? "Funded, waiting for the freelancer to accept" : now > deal.deadline ? "Not delivered by the deadline" : `Waiting for delivery · deadline ${until(deal.deadline, now)}`;
  else if (m.stage === "Delivered")
    state = now < reviewEnds ? `Delivered ${until(m.deliveredAt, now)} · pays out ${until(reviewEnds, now)} unless disputed` : "Delivered, and the review time is over: it can be paid out";
  else if (m.stage === "Disputed")
    state = now < splitsAt ? `Disputed · if not settled, split in half ${until(splitsAt, now)}` : "Disputed for 60 days: it can be split in half";
  else if (m.stage === "Released") state = deal.cancelled ? "Refunded (deal cancelled)" : `Paid to the freelancer: ${fmt(m.toFreelancer)} HYPE before the fee`;
  else if (m.stage === "Refunded") state = deal.cancelled ? "Refunded (deal cancelled)" : "Refunded to the client";
  else state = `Split: ${fmt(m.toFreelancer)} HYPE to the freelancer before the fee, the rest to the client${deal.arbiter !== ZERO ? " (and the arbiter's cut, if they decided it)" : ""}`;

  const open = m.stage === "Funded" || m.stage === "Delivered" || m.stage === "Disputed";
  const btn = "btn h-9 !text-[11px]";
  return (
    <div className="space-y-3 border border-line bg-panel-2 p-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="flex items-baseline gap-2.5">
          <span className="num text-[11px] text-dim">{String(i + 1).padStart(2, "0")}</span>
          <span className="num text-[16px] font-semibold text-text">{fmt(m.amount)} HYPE</span>
        </span>
        <span className={`chip ${open ? (m.stage === "Disputed" ? TONE.amber : TONE.sea) : TONE.muted}`}>{m.stage === "Funded" && deal.cancelled ? "Refunded" : m.stage}</span>
      </div>
      <p className="text-[12.5px] text-soft">{state}</p>
      {note != null && m.deliveredAt > 0 && (
        <div className="border-l-2 border-gold/50 pl-3 text-[12.5px] text-soft">
          <span className="label block">Delivery note</span>
          {note ? <NoteText text={note} /> : <span className="text-muted">No note.</span>}
        </div>
      )}
      {m.stage === "Disputed" && offer && offer.by !== ZERO && (
        <p className="num text-[12px] text-amber">
          {same(offer.by, deal.client) ? "The client" : "The freelancer"} offers {fmt(offer.amount)} HYPE to the freelancer, the rest to the client.
        </p>
      )}

      {open && accepted && (
        <div className="space-y-2.5">
          {isFreelancer && m.stage === "Funded" && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <input value={noteIn} onChange={(e) => setNoteIn(e.target.value)} maxLength={LIMITS.note} placeholder="A link to the work, or a note (public)" className={`${field} flex-1`} />
              <button onClick={() => void run((w) => w({ ...hire, functionName: "deliver", args: [id, idx, noteIn.trim()] }), "Marked delivered. The client's review time has started.").then((r) => r && setNoteIn(""))} disabled={!!busy} className="btn btn-gold h-10">
                Mark delivered
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {isClient && (
              <button onClick={() => void act("release", [id, idx], "Paid to the freelancer.")} disabled={!!busy} className={`${btn} btn-gold`}>
                Release {fmt(m.amount)} HYPE
              </button>
            )}
            {isClient && m.stage === "Delivered" && now < reviewEnds && (
              <button onClick={() => void act("dispute", [id, idx], "Disputed. Settle it with an offer, or the arbiter decides.")} disabled={!!busy} className={`${btn} border-amber/60 text-amber`}>
                Dispute
              </button>
            )}
            {isClient && m.stage === "Funded" && now > deal.deadline && (
              <button onClick={() => void act("refundLate", [id, idx], "Refunded to you. Claim it below.")} disabled={!!busy} className={btn}>
                Take it back (late)
              </button>
            )}
            {m.stage === "Delivered" && now >= reviewEnds && (
              <button onClick={() => void act("autoRelease", [id, idx], "Paid out to the freelancer.")} disabled={!!busy} className={`${btn} btn-gold`}>
                Pay out to the freelancer
              </button>
            )}
            {m.stage === "Disputed" && now >= splitsAt && (
              <button onClick={() => void act("timeOut", [id, idx], "Split in half.")} disabled={!!busy} className={btn}>
                Split in half
              </button>
            )}
            {isFreelancer && (
              <button onClick={() => void act("refund", [id, idx], "Given back to the client.")} disabled={!!busy} className={btn}>
                Give back to the client
              </button>
            )}
          </div>

          {m.stage === "Disputed" && (isClient || isFreelancer) && (
            <div className="space-y-2 border-t border-line pt-2.5">
              <span className="label block">Settle it together: HYPE to the freelancer</span>
              <HypeInput value={split} onChange={setSplit} max={m.amount} />
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => void act("offer", [id, idx, splitV!], theirOffer && theirOffer.amount === splitV ? "Agreed and settled." : "Offer made. It settles when the other side offers the same.")}
                  disabled={!!busy || splitV == null || splitV > m.amount}
                  className={btn}
                >
                  {theirOffer && theirOffer.amount === splitV ? "Agree and settle" : "Offer this split"}
                </button>
                {theirOffer && (
                  <button onClick={() => void act("offer", [id, idx, theirOffer.amount], "Agreed and settled.")} disabled={!!busy} className={`${btn} btn-gold`}>
                    Accept their {fmt(theirOffer.amount)} HYPE
                  </button>
                )}
              </div>
              {myOffer && <p className="num text-[11.5px] text-muted">Your offer of {fmt(myOffer.amount)} HYPE is waiting for the other side.</p>}
            </div>
          )}
          {m.stage === "Disputed" && isArbiter && (
            <div className="space-y-2 border-t border-line pt-2.5">
              <span className="label block">Decide: HYPE to the freelancer (your cut is {fmt(cut)} HYPE)</span>
              <HypeInput value={split} onChange={setSplit} max={m.amount - cut} />
              <button
                onClick={() => void act("decide", [id, idx, splitV!], "Decided. Everyone can claim their share.")}
                disabled={!!busy || splitV == null || splitV > m.amount - cut}
                className={`${btn} btn-gold`}
              >
                Decide
              </button>
            </div>
          )}
        </div>
      )}
      {busy && <p className="num text-[12px] text-muted">{busy}</p>}
      <Note msg={msg} />
    </div>
  );
}

/** HYPE the connected wallet can claim from Hire. */
export function ClaimBox() {
  const { address } = useAccount();
  const owed = useReadContract({ ...hire, functionName: "owed", args: [address!], query: { enabled: IS_LIVE && !!address, refetchInterval: 15_000 } }).data as bigint | undefined;
  const { busy, msg, run } = useSend();
  if (!owed && !msg) return null;
  return (
    <div className="space-y-2 border border-gold/40 bg-panel-2 p-3.5">
      <span className="label block">To claim</span>
      <p className="text-[13px] text-soft">Payments, refunds and arbiter cuts from your deals: {fmt(owed ?? 0n)} HYPE.</p>
      <button onClick={() => void run((w) => w({ ...hire, functionName: "claim", args: [address!] }), "Claimed.")} disabled={!!busy || !owed} className="btn btn-gold h-10 w-full">
        {busy ?? `Claim ${fmt(owed ?? 0n)} HYPE`}
      </button>
      <Note msg={msg} />
    </div>
  );
}

/** Accept or cancel, before the deal starts. */
function StartBox({ deal, now, me }: { deal: Deal; now: number; me?: Address }) {
  const { busy, msg, run } = useSend();
  if (deal.cancelled || deal.acceptedAt)
    return msg ? (
      <div className="border border-sea/40 bg-panel-2 p-3.5">
        <Note msg={msg} />
      </div>
    ) : null;
  const isClient = same(me, deal.client);
  const isFreelancer = same(me, deal.freelancer);
  const open = now < deal.acceptBy;
  return (
    <div className="space-y-2 border border-sea/40 bg-panel-2 p-3.5">
      <span className="label block">{open ? `Waiting for the freelancer · ${until(deal.acceptBy, now)}` : "Never accepted"}</span>
      <p className="text-[12.5px] text-soft">
        {isFreelancer
          ? open
            ? "Read the terms. Accepting commits you to them; the HYPE is already locked for you, paid out milestone by milestone."
            : "The time to accept has passed."
          : isClient
            ? open
              ? "Until the freelancer accepts, you can cancel and take everything back."
              : "The freelancer didn't accept in time. Cancel to take your HYPE back."
            : "The freelancer hasn't accepted this deal yet."}
      </p>
      <div className="flex flex-wrap gap-2">
        {isFreelancer && open && (
          <button onClick={() => void run((w) => w({ ...hire, functionName: "accept", args: [deal.id] }), "Accepted. The deal has started.")} disabled={!!busy} className="btn btn-gold h-10">
            Accept the deal
          </button>
        )}
        {isClient && (
          <button onClick={() => void run((w) => w({ ...hire, functionName: "cancel", args: [deal.id] }), "Cancelled. Claim your HYPE below.")} disabled={!!busy} className="btn h-10">
            Cancel and take it back
          </button>
        )}
      </div>
      {busy && <p className="num text-[12px] text-muted">{busy}</p>}
      <Note msg={msg} />
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 px-3.5 py-2">
      <span className="text-[12.5px] text-muted">{k}</span>
      <span className="num text-[12.5px] text-soft">{v}</span>
    </div>
  );
}

/** One deal: its terms, parties, timeline and milestones, with the steps the connected wallet can take. */
export function DealView({ id }: { id: bigint }) {
  const { address } = useAccount();
  const now = useNow();
  const q = useReadContract({ ...hire, functionName: "getDeal", args: [id], query: { enabled: IS_LIVE, refetchInterval: 15_000 } });
  const deal = q.data ? toDeal(id, q.data) : undefined;
  const notes = useNotes(deal ? id : undefined).data;
  const name = useNames(deal ? [deal.client, deal.freelancer, deal.arbiter] : []);
  const disputed = deal ? deal.milestones.map((m, i) => [m, i] as const).filter(([m]) => m.stage === "Disputed") : [];
  const offers = useReadContracts({
    contracts: disputed.flatMap(([, i]) => [
      { ...hire, functionName: "offerBy" as const, args: [id, BigInt(i)] as const },
      { ...hire, functionName: "offerAmount" as const, args: [id, BigInt(i)] as const },
    ]),
    query: { enabled: disputed.length > 0, refetchInterval: 15_000 },
  }).data;
  const offerFor = (i: number) => {
    const k = disputed.findIndex(([, j]) => j === i);
    if (k < 0 || !offers) return undefined;
    return { by: offers[2 * k]?.result as Address, amount: (offers[2 * k + 1]?.result as bigint) ?? 0n };
  };

  if (!IS_LIVE) return <p className="panel p-5 text-[13px] text-muted">Deals appear here once Hire is live.</p>;
  if (q.isLoading) return <p className="panel p-5 text-[13px] text-muted">Loading deal #{String(id)}…</p>;
  if (!deal) return <p className="panel p-5 text-[13px] text-muted">There&apos;s no deal #{String(id)}.</p>;

  const paidOut = deal.milestones.filter((m) => m.stage === "Released" || m.stage === "Split").reduce((s, m) => s + m.toFreelancer, 0n);
  const locked = deal.milestones.filter((m) => m.stage === "Funded" || m.stage === "Delivered" || m.stage === "Disputed").reduce((s, m) => s + m.amount, 0n);
  const parties: [string, Address][] = [
    ["Client", deal.client],
    ["Freelancer", deal.freelancer],
    ...(deal.arbiter !== ZERO ? ([["Arbiter", deal.arbiter]] as [string, Address][]) : []),
  ];
  const mine = parties.some(([, a]) => same(a, address));

  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <span className="label">Deal #{String(id)}</span>
            <h1 className="mt-1 break-words text-[24px] font-semibold tracking-tight sm:text-[32px]">{deal.title}</h1>
          </div>
          <StatusChip deal={deal} now={now} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="border border-line bg-panel-2 px-3 py-2.5">
            <span className="label block">Total</span>
            <span className="num text-[17px] font-semibold text-gold">{fmt(deal.total)} HYPE</span>
          </div>
          <div className="border border-line bg-panel-2 px-3 py-2.5">
            <span className="label block">Still locked</span>
            <span className="num text-[17px] font-semibold text-text">{fmt(locked)} HYPE</span>
          </div>
          <div className="border border-line bg-panel-2 px-3 py-2.5">
            <span className="label block">Paid out</span>
            <span className="num text-[17px] font-semibold text-text">{fmt(paidOut)} HYPE</span>
          </div>
          <div className="border border-line bg-panel-2 px-3 py-2.5">
            <span className="label block">Milestones</span>
            <span className="num text-[17px] font-semibold text-text">{deal.milestones.length}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <div className="panel p-4 sm:p-5">
            <span className="label block">Terms</span>
            <p className="mt-2 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-soft">{deal.terms || "No terms were written beyond the title."}</p>
          </div>
          <div className="panel space-y-3 p-4 sm:p-5">
            <span className="label block">Milestones</span>
            {deal.milestones.map((m, i) => (
              <MilestoneRow key={i} deal={deal} i={i} m={m} note={notes?.[i] ?? (m.deliveredAt ? "" : undefined)} offer={offerFor(i)} now={now} me={address} />
            ))}
          </div>
        </div>
        <div className="space-y-4 self-start">
          <StartBox deal={deal} now={now} me={address} />
          {mine && <ClaimBox />}
          <div className="panel divide-y divide-line">
            {parties.map(([k, a]) => (
              <Row key={k} k={k} v={<Who wallet={a} name={name(a)} you={same(a, address)} />} />
            ))}
            <Row k="Opened" v={dateText(deal.createdAt)} />
            <Row k={deal.acceptedAt ? "Accepted" : "Accept by"} v={dateText(deal.acceptedAt || deal.acceptBy)} />
            <Row k="Deadline" v={dateText(deal.deadline)} />
            <Row k="Review time" v={`${+(deal.reviewTime / 86_400).toFixed(2)} days`} />
            {deal.arbiter !== ZERO && <Row k="Arbiter's cut" v={`${deal.arbiterBps / 100}% of a milestone they settle`} />}
            <Row
              k="Contract"
              v={
                <a href={explorerAddress(SITE.addresses.hire)} target="_blank" rel="noreferrer" className="text-sea hover:underline">
                  {short(SITE.addresses.hire)} ↗
                </a>
              }
            />
          </div>
          {!address && <p className="text-[12.5px] text-muted">Connect the client&apos;s, freelancer&apos;s or arbiter&apos;s wallet to take the next step.</p>}
        </div>
      </div>
    </div>
  );
}
