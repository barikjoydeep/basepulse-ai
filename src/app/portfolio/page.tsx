"use client";

import { useState } from "react";
import TokenHoldings from "@/components/portfolio/token-holdings";
import { ChartNoAxesCombined, ShieldCheck, Wallet } from "lucide-react";

export default function PortfolioPage() {
  const [, setTokenUsdValue] = useState<number | null>(null);

  return (
    <main className="min-h-screen bg-[#060914] px-4 py-8 text-slate-100 selection:bg-cyan-400/25 sm:px-6 lg:px-9">
      <div className="mx-auto max-w-[1600px] space-y-8">
        <section className="relative overflow-hidden rounded-[28px] border border-blue-400/20 bg-[radial-gradient(ellipse_at_85%_10%,rgba(34,211,238,0.16),transparent_30%),linear-gradient(125deg,#101d39_0%,#0b1428_55%,#090f1d_100%)] p-7 shadow-[0_28px_90px_rgba(0,0,0,0.3)] md:p-10">
          <div className="relative max-w-3xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-300/20 bg-blue-300/[0.08] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-200">
              <Wallet className="h-3.5 w-3.5" /> Wallet intelligence
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white md:text-5xl">Portfolio Overview</h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300/75 md:text-base">Review Base wallet assets, token balances and available valuation data in one place.</p>
          </div>
        </section>

        <section className="rounded-2xl border border-white/[0.07] bg-[#0b1220] p-5 shadow-[0_16px_45px_rgba(0,0,0,0.18)] md:p-7">
          <div className="mb-5 flex items-center gap-3">
            <span className="rounded-xl bg-blue-500/10 p-2.5 text-blue-300"><ChartNoAxesCombined className="h-5 w-5" /></span>
            <div><h2 className="font-semibold text-white">Token Holdings</h2><p className="mt-1 text-xs text-slate-500">Wallet assets and available market valuations.</p></div>
          </div>
          <TokenHoldings onValuationChange={setTokenUsdValue} />
        </section>

        <div className="flex items-start gap-3 rounded-xl border border-emerald-500/15 bg-emerald-500/[0.04] p-4 text-xs leading-6 text-slate-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          Portfolio values depend on supported token metadata and available price sources. Unverified assets may not have a reliable USD valuation.
        </div>
      </div>
    </main>
  );
}
