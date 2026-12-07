"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { parseEventLogs, parseUnits, type Address } from "viem";
import { useAccount, useBalance, useReadContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { hireAbi } from "@/lib/abis";
import { amount as fmt, short } from "@/lib/format";
import { hire, LIMITS, same, useWalletInput } from "@/lib/hire";
import { chip, Note, useSend } from "./send";

const bytes = (s: string) => new TextEncoder().encode(s).length;
const parseHype = (s: string) => {
  try {
    return s ? parseUnits(s, 18) : 0n;
  } catch {
    return 0n;
  }
};

const field = "num h-11 w-full min-w-0 border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60";

/** A wallet as 0x… or name.ely, with what it resolves to underneath. */
function WalletField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint: string }) {
  const w = useWalletInput(value);
  return (
    <label className="block space-y-1.5">
      <span className="label block">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value.trim())} placeholder="0x… or name.ely" spellCheck={false} className={field} />
      <span className="num block text-[11.5px] text-muted">
        {w.looking ? "Looking up the name…" : w.unknown ? <span className="text-amber">Not a wallet address or a known .ely name.</span> : w.address && !/^0x/i.test(value) ? `= ${short(w.address)}` : hint}
      </span>
    </label>
  );
}

/** Days as quick picks, or any number typed in. */
function Days({ label, picks, value, onPick, custom, onCustom, hint }: { label: string; picks: readonly number[]; value: number; onPick: (n: number) => void; custom: string; onCustom: (s: string) => void; hint: string }) {
  return (
    <div className="space-y-1.5">
      <span className="label block">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {picks.map((d) => (
          <button key={d} type="button" onClick={() => (onPick(d), onCustom(""))} className={chip(!custom && value === d)}>
            {d}d
          </button>
        ))}
        <input value={custom} onChange={(e) => onCustom(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="days" inputMode="decimal" className="num h-6 w-16 border border-line bg-panel-2 px-2 text-[11.5px] outline-none focus:border-gold/60" />
      </div>
      <span className="block text-[11.5px] text-muted">{hint}</span>
    </div>
  );
}

/** Open a deal: name the freelancer, describe the work, split the HYPE into milestones and fund it. */
export function DealForm() {
  const router = useRouter();
  const { address } = useAccount();
  const d = SITE.deal;
  const [freelancerIn, setFreelancerIn] = useState("");
  const [title, setTitle] = useState("");
  const [terms, setTerms] = useState("");
  const [amounts, setAmounts] = useState<string[]>([""]);
  const [acceptDays, setAcceptDays] = useState<number>(d.acceptDays[1]);
  const [acceptIn, setAcceptIn] = useState("");
  const [deadlineDays, setDeadlineDays] = useState<number>(d.deadlineDays[1]);
  const [deadlineIn, setDeadlineIn] = useState("");
  const [reviewDays, setReviewDays] = useState<number>(d.reviewDays[1]);
  const [reviewIn, setReviewIn] = useState("");
  const [arbiterIn, setArbiterIn] = useState("");
  const [cut, setCut] = useState<number>(d.arbiterCuts[1]);
  const { busy, msg, run } = useSend();
  const freelancer = useWalletInput(freelancerIn);
  const arbiter = useWalletInput(arbiterIn);
  const hype = useBalance({ address, chainId: ELYSIUM.id, query: { enabled: !!address, refetchInterval: 15_000 } }).data?.value;
  const feeBps = (useReadContract({ ...hire, functionName: "feeBps", query: { enabled: IS_LIVE } }).data as number | undefined) ?? 100;

  const values = amounts.map(parseHype);
  const total = values.reduce((s, v) => s + v, 0n);
  const accept = acceptIn ? Number(acceptIn) : acceptDays;
  const deadline = deadlineIn ? Number(deadlineIn) : deadlineDays;
  const review = reviewIn ? Number(reviewIn) : reviewDays;
  const hasArbiter = !!arbiterIn;

  const problem = !IS_LIVE
    ? "Deals open once Hire is live."
    : !freelancerIn
      ? "Who are you hiring? Paste their wallet or .ely name."
      : freelancer.looking
        ? "Looking up the freelancer's name…"
        : !freelancer.address
          ? "The freelancer's wallet isn't valid."
          : same(freelancer.address, address)
            ? "You can't hire yourself."
            : !title.trim()
              ? "Give the deal a title."
              : bytes(title) > LIMITS.title
                ? `The title is too long (${LIMITS.title} bytes at most).`
                : bytes(terms) > LIMITS.terms
                  ? `The terms are too long (${LIMITS.terms} bytes at most).`
                  : values.some((v) => !v)
                    ? "Every milestone needs an amount of HYPE above zero."
                    : hype != null && total > hype
                      ? `The deal is ${fmt(total)} HYPE; you have ${fmt(hype)}.`
                      : !(accept * 86_400 >= LIMITS.minWindow + 240) || accept > LIMITS.maxAcceptDays
                        ? `Time to accept: from a few hours up to ${LIMITS.maxAcceptDays} days.`
                        : !(deadline > accept) || deadline > LIMITS.maxDeadlineDays
                          ? `The deadline must come after the time to accept, and within ${LIMITS.maxDeadlineDays} days.`
                          : !(review >= LIMITS.minReviewDays) || review > LIMITS.maxReviewDays
                            ? `Review time: ${LIMITS.minReviewDays} to ${LIMITS.maxReviewDays} days.`
                            : hasArbiter && arbiter.looking
                              ? "Looking up the arbiter's name…"
                              : hasArbiter && !arbiter.address
                                ? "The arbiter's wallet isn't valid."
                                : hasArbiter && (same(arbiter.address, address) || same(arbiter.address, freelancer.address))
                                  ? "The arbiter must be someone other than you and the freelancer."
                                  : null;

  const submit = () =>
    run(async (w) => {
      const now = Math.floor(Date.now() / 1000);
      // A couple of minutes of slack, so the contract's windows still hold when the block lands.
      const acceptBy = now + Math.min(Math.max(Math.round(accept * 86_400), LIMITS.minWindow + 120), LIMITS.maxAcceptDays * 86_400 - 120);
      const due = Math.min(now + Math.round(deadline * 86_400), now + LIMITS.maxDeadlineDays * 86_400 - 120);
      return w({
        ...hire,
        functionName: "open",
        value: total,
        args: [
          {
            freelancer: freelancer.address!,
            arbiter: hasArbiter ? (arbiter.address as Address) : "0x0000000000000000000000000000000000000000",
            arbiterBps: hasArbiter ? Math.round(cut * 100) : 0,
            acceptBy,
            deadline: Math.max(due, acceptBy + 60),
            reviewTime: Math.round(review * 86_400),
            title: title.trim(),
            terms: terms.trim(),
            amounts: values,
          },
        ],
      });
    }, "Your deal is open and funded.").then((r) => {
      if (!r) return;
      const ev = parseEventLogs({ abi: hireAbi, logs: r.logs, eventName: "Opened" })[0];
      if (ev) router.push(`/deal/${ev.args.id}`);
    });

  const setAmount = (i: number, v: string) => setAmounts((a) => a.map((x, k) => (k === i ? v.replace(/[^0-9.]/g, "") : x)));

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-4">
        <WalletField label="Freelancer" value={freelancerIn} onChange={setFreelancerIn} hint="The only wallet that can accept this deal and be paid for it." />
        <label className="block space-y-1.5">
          <span className="label block">Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.title} placeholder="Landing page for $COIN" className={field} />
        </label>
        <label className="block space-y-1.5">
          <span className="label flex justify-between">
            <span>Terms</span>
            <span className={bytes(terms) > LIMITS.terms ? "text-amber" : ""}>
              {bytes(terms)}/{LIMITS.terms}
            </span>
          </span>
          <textarea
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            rows={5}
            placeholder={"What's to be delivered for each milestone, and how you'll check it.\n1. Design, shared as a link.\n2. The site built and live."}
            className="w-full min-w-0 border border-line bg-panel-2 px-3 py-2.5 text-[13.5px] leading-relaxed outline-none focus:border-gold/60"
          />
          <span className="block text-[11.5px] text-muted">The title and terms are stored on-chain for anyone to read, forever. Don&apos;t put anything private in them.</span>
        </label>

        <div className="space-y-2">
          <span className="label block">Milestones, in HYPE</span>
          {amounts.map((a, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <span className="num w-6 text-[12px] text-dim">{String(i + 1).padStart(2, "0")}</span>
              <input value={a} onChange={(e) => setAmount(i, e.target.value)} inputMode="decimal" placeholder="0.0" className={`${field} !h-10 !w-32`} />
              <span className="flex flex-wrap gap-1.5">
                {d.amounts.map((x) => (
                  <button key={x} type="button" onClick={() => setAmount(i, String(x))} className={chip(a === String(x))}>
                    {x}
                  </button>
                ))}
              </span>
              {amounts.length > 1 && (
                <button type="button" onClick={() => setAmounts((l) => l.filter((_, k) => k !== i))} className="num ml-auto text-[11.5px] text-muted hover:text-red" aria-label={`Remove milestone ${i + 1}`}>
                  remove
                </button>
              )}
            </div>
          ))}
          {amounts.length < LIMITS.milestones && (
            <button type="button" onClick={() => setAmounts((l) => [...l, ""])} className="btn h-8 !text-[11px]">
              + Milestone
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <Days label="Time to accept" picks={d.acceptDays} value={acceptDays} onPick={setAcceptDays} custom={acceptIn} onCustom={setAcceptIn} hint="Until then you can cancel and take it all back. After, too, if they never accepted." />
        <Days label="Deadline" picks={d.deadlineDays} value={deadlineDays} onPick={setDeadlineDays} custom={deadlineIn} onCustom={setDeadlineIn} hint="A milestone not delivered by then can be refunded to you." />
        <Days label="Review time" picks={d.reviewDays} value={reviewDays} onPick={setReviewDays} custom={reviewIn} onCustom={setReviewIn} hint="After each delivery, to release or dispute it. If you do neither, it pays out." />
        <WalletField label="Arbiter (optional)" value={arbiterIn} onChange={setArbiterIn} hint="Someone you both trust to settle a dispute. Leave empty for none." />
        {hasArbiter && (
          <div className="space-y-1.5">
            <span className="label block">Arbiter&apos;s cut of a milestone they settle</span>
            <div className="flex flex-wrap gap-1.5">
              {d.arbiterCuts.map((c) => (
                <button key={c} type="button" onClick={() => setCut(c)} className={chip(cut === c)}>
                  {c}%
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="space-y-2 border border-line bg-panel-2 p-3.5">
          <div className="flex justify-between text-[13px]">
            <span className="text-muted">You lock</span>
            <span className="num text-text">{fmt(total)} HYPE</span>
          </div>
          <div className="flex justify-between text-[13px]">
            <span className="text-muted">Freelancer gets, if all is paid</span>
            <span className="num text-soft">{fmt(total - (total * BigInt(feeBps)) / 10_000n)} HYPE</span>
          </div>
          <p className="text-[11.5px] leading-relaxed text-muted">
            The {feeBps / 100}% fee comes only out of what the freelancer is paid. Refunds to you are never charged.
          </p>
          <button onClick={() => void submit()} disabled={!!busy || !!problem} className="btn btn-gold h-11 w-full">
            {busy ?? (problem ? "Open the deal" : `Lock ${fmt(total)} HYPE and open`)}
          </button>
          {problem && !busy && <p className="num text-[11.5px] text-muted">{problem}</p>}
          <Note msg={msg} />
        </div>
      </div>
    </div>
  );
}
