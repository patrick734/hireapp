import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";

export const metadata: Metadata = { title: `Terms · ${SITE.brand.name}` };

const UPDATED = "7 December 2026";

export default function Terms() {
  const n = SITE.brand.name;
  const who = `the team behind ${n} (“${n}”, “we”, “us”)`;
  const contact = SITE.links.x ? (
    <a href={SITE.links.x} target="_blank" rel="noreferrer" className="text-sea hover:underline">
      our X account
    </a>
  ) : (
    <>our official channels</>
  );

  const sections: DocSection[] = [
    {
      id: "agreement",
      title: "These terms",
      body: (
        <p>
          These terms are an agreement between you and {who}. They cover this website and its tools: opening, accepting, cancelling and settling deals, delivering
          and releasing milestones, disputes and claims on the Hire contract (the &ldquo;Site&rdquo;). By using the Site you accept them. How we handle data is in the{" "}
          <Link href="/privacy" className="text-sea hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      ),
    },
    {
      id: "eligibility",
      title: "Who can use it",
      body: (
        <p>
          You must be at least 18 and able to enter a binding agreement where you live. Don&apos;t use the Site if you&apos;re on a sanctions list, act for someone who is, or are
          in a place where using it would break the law.
        </p>
      ),
    },
    {
      id: "service",
      title: "What the Site is",
      body: (
        <>
          <p>
            The Site is an interface to the Hire contract, public smart contracts on Elysium (chain {ELYSIUM.id}). It is non-custodial: we never hold your funds or keys, and every
            transaction is signed by you in your own wallet. Transactions on Elysium are final once confirmed.
          </p>
          <p>
            We aren&apos;t a party to any deal. We don&apos;t check clients, freelancers, arbiters or their work, and we don&apos;t settle disputes. A deal is between
            the wallets in it, on the terms they wrote, and the contract only moves HYPE as its rules say.
          </p>
        </>
      ),
    },
    {
      id: "deals",
      title: "Deals",
      body: (
        <Bullets
          items={[
            <>Opening a deal locks its HYPE in the contract. You get it back only as the contract allows: by cancelling before the freelancer accepts, from a milestone not delivered by the deadline, a refund from the freelancer, or a dispute settled in your favour.</>,
            <>A delivered milestone pays the freelancer by itself once the review time passes without a dispute. Review deliveries in time.</>,
            <>An arbiter&apos;s decision is final on-chain. Only name an arbiter both sides trust. Without one, a dispute ends only by agreement, or by a half split after 60 days.</>,
            <>Titles, terms and delivery notes are public on-chain and can&apos;t be deleted. Don&apos;t put personal or confidential information in them.</>,
            <>Taxes, contracts and obligations outside the chain (invoices, rights to the work) are for the client and freelancer to agree; the Site doesn&apos;t handle them.</>,
          ]}
        />
      ),
    },
    {
      id: "conduct",
      title: "Fair use",
      body: (
        <Bullets
          items={[
            <>Don&apos;t attack, overload or try to disrupt the Site or its contracts.</>,
            <>Don&apos;t use the Site to mislead others or break the law.</>,
            <>If you find a security issue, tell us through {contact} rather than exploiting it.</>,
          ]}
        />
      ),
    },
    {
      id: "changes",
      title: "Changes",
      body: (
        <p>
          We may update these terms; the date at the top shows the latest version, and we&apos;ll announce significant changes on our channels. Continuing to use the Site means you
          accept the updated terms. If any part can&apos;t be enforced, the rest still applies.
        </p>
      ),
    },
    {
      id: "contact",
      title: "Contact",
      body: <p>Questions about these terms: {contact}.</p>,
    },
  ];

  return (
    <DocLayout
      label="Legal"
      title="Terms of use"
      sub={`LAST UPDATED ${UPDATED.toUpperCase()}`}
      summary={
        <Bullets
          items={[
            <>The Site is a non-custodial interface: you keep your own wallet, and we never hold your funds.</>,
            <>Nothing on the Site is financial advice. Do your own research.</>,
            <>Fees are paid in HYPE and aren&apos;t refundable.</>,
          ]}
        />
      }
      sections={sections}
    />
  );
}
