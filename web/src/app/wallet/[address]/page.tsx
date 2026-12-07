import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAddress, isAddress } from "viem";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { WalletView } from "@/components/wallet-view";
import { SITE } from "@/config/site";

type Props = { params: Promise<{ address: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { address } = await params;
  return { title: `${address.slice(0, 6)}…${address.slice(-4)} · ${SITE.brand.name}` };
}

export default async function WalletPage({ params }: Props) {
  const { address } = await params;
  if (!isAddress(address)) notFound();
  return (
    <div>
      <Header />
      <main className="mx-auto max-w-[1240px] px-4 py-6 pb-16 sm:px-6">
        <WalletView wallet={getAddress(address)} />
      </main>
      <Footer />
    </div>
  );
}
