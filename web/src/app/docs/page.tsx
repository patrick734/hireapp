import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

export default function Docs() {
  const t = SITE.brand.ticker;
  const sections: DocSection[] = [
    {
      id: "what",
      title: "What Hire does",
      body: (
        <p>
          Hire is escrow for freelance work on Elysium (chain {ELYSIUM.id}), paid in HYPE. A client opens a deal for a named freelancer and locks the full price in the
          contract, split into milestones. The freelancer is paid milestone by milestone as the work is delivered. Neither side has to trust the other with the money,
          and the Hire team can&apos;t touch it either.
        </p>
      ),
    },
    {
      id: "client",
      title: "For clients",
      body: (
        <Bullets
          items={[
            <>Open a deal: the freelancer&apos;s wallet (or .ely name), a title, the terms, one or more milestones in HYPE, the time to accept, the deadline and the review time. You send the total when you open it.</>,
            <>Write in the terms what each milestone is and how you&apos;ll check it. The title and terms are public on-chain forever: put nothing private there.</>,
            <>Until the freelancer accepts, you can cancel and take it all back, including after the time to accept has passed.</>,
            <>When a milestone is delivered, review it within the review time: release it, or dispute it. If you do neither, anyone can pay it out to the freelancer once the review time ends.</>,
            <>You can release a milestone early, delivered or not. A milestone not delivered by the deadline can be taken back.</>,
          ]}
        />
      ),
    },
    {
      id: "freelancer",
      title: "For freelancers",
      body: (
        <Bullets
          items={[
            <>The client sends you the deal&apos;s link. Read the terms, then accept before the time runs out. The HYPE is already locked for you.</>,
            <>Mark each milestone delivered with a note: a link to the work, say. The note is public. The client then has the review time to release or dispute it; silence pays you.</>,
            <>Deliver before the deadline: after it, the client can take back any milestone you haven&apos;t delivered.</>,
            <>You can give a milestone back to the client at any time, if you can&apos;t finish it.</>,
            <>Your record (milestones paid, refunded and disputed, and HYPE earned) is kept by the contract and shown on your wallet&apos;s page.</>,
          ]}
        />
      ),
    },
    {
      id: "disputes",
      title: "Disputes",
      body: (
        <Bullets
          items={[
            <>A disputed milestone stays locked until it&apos;s settled one of these ways.</>,
            <>The arbiter, if the deal has one, decides how much goes to the freelancer and the rest goes to the client. They earn the cut set when the deal was opened (up to 10% of that milestone). Only pick an arbiter you both trust.</>,
            <>Either side can offer a split; when the other side offers the same amount, it&apos;s settled at once.</>,
            <>The client can still release it, and the freelancer can still give it back.</>,
            <>If none of that happens within 60 days of the dispute, anyone can split it in half.</>,
          ]}
        />
      ),
    },
    {
      id: "claims",
      title: "Claiming",
      body: (
        <p>
          Payments, refunds and arbiter cuts are credited to each wallet in the contract, then claimed under My deals or on the deal&apos;s page. That way no one can
          block a step by refusing HYPE. Anyone may call <span className="num">claim(wallet)</span>, but the HYPE only ever goes to that wallet.
        </p>
      ),
    },
    {
      id: "token",
      title: `Fees and $${t}`,
      body: (
        <p>
          The only fee is 1% of what freelancers are paid, sent to the fee vault, which sends it only to the treasury. Refunds and arbiter cuts are never charged. The
          owner can change the fee (up to 3%) and nothing else. ${t} is Hire&apos;s token on Montra.
        </p>
      ),
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Hire", SITE.addresses.hire],
            ["Fee vault", SITE.addresses.feeVault],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "devs",
      title: "For developers",
      body: (
        <p>
          <span className="num">open(NewDeal)</span> (payable: the sum of the milestones), <span className="num">cancel(id)</span>, <span className="num">accept(id)</span>,{" "}
          <span className="num">deliver(id, i, note)</span>, <span className="num">release(id, i)</span>, <span className="num">dispute(id, i)</span>,{" "}
          <span className="num">refund(id, i)</span>, <span className="num">refundLate(id, i)</span>, <span className="num">autoRelease(id, i)</span>,{" "}
          <span className="num">decide(id, i, toFreelancer)</span>, <span className="num">offer(id, i, toFreelancer)</span>, <span className="num">timeOut(id, i)</span>,{" "}
          <span className="num">claim(wallet)</span>. Reads: <span className="num">getDeal(s)</span>, <span className="num">dealsOf</span>, <span className="num">dealCount</span>,{" "}
          <span className="num">records</span>, <span className="num">owed</span>, <span className="num">offerBy</span>, <span className="num">offerAmount</span>. Events:{" "}
          <span className="num">Opened</span>, <span className="num">Accepted</span>, <span className="num">Cancelled</span>, <span className="num">Delivered</span>,{" "}
          <span className="num">Disputed</span>, <span className="num">Offered</span>, <span className="num">Settled</span>, <span className="num">Claimed</span>.
        </p>
      ),
    },
  ];
  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={<p>Escrow for freelance work, paid in HYPE: the client locks the price up front, and the freelancer is paid milestone by milestone as the work is delivered.</p>}
      sections={sections}
    />
  );
}
