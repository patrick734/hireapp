import { Contracts } from "@/components/contracts";
import { DealForm } from "@/components/deal-form";
import { LatestDeals, MyDeals } from "@/components/deal-list";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Lookup } from "@/components/lookup";
import { Section } from "@/components/ui";

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <div className="py-8 sm:py-12">
          <span className="label !text-sea">Freelance escrow on Elysium mainnet</span>
          <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
            Hire anyone, pay in HYPE. <span className="text-gold">The money is locked up front and paid as the work is delivered.</span>
          </h1>
          <p className="mt-4 max-w-[720px] text-[15px] leading-relaxed text-soft">
            The client funds the deal milestone by milestone. The freelancer accepts, delivers each milestone and the client releases it, or disputes it within the review
            time. Silence pays the freelancer, and a missed deadline refunds the client. Disputes go to an arbiter you both picked, or an agreed split.
          </p>
        </div>
        <Section id="new" index="01" title="Open a deal">
          <DealForm />
        </Section>
        <MyDeals index="02" />
        <Lookup index="03" />
        <LatestDeals index="04" />
        <Contracts />
      </main>
      <Footer />
    </div>
  );
}
