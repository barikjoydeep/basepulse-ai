
"use client";

import { useMemo, useState } from "react";
import {
  Search,
  ShieldCheck,
  ExternalLink,
  Database,
  Info,
} from "lucide-react";

type Asset = {
  name: string;
  symbol: string;
  address: string;
  website: string;
  source: string;
  category: string;
};

const VERIFIED_ASSETS: Asset[] = [];

export default function AssetExplorer() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  const categories = [
    "All",
    "DeFi",
    "Infrastructure",
    "Stablecoin",
    "Tokenized Assets",
  ];

  const filteredAssets = useMemo(() => {
    const query = search.trim().toLowerCase();

    return VERIFIED_ASSETS.filter((asset) => {
      const matchesSearch =
        !query ||
        asset.name.toLowerCase().includes(query) ||
        asset.symbol.toLowerCase().includes(query) ||
        asset.address.toLowerCase().includes(query);

      const matchesCategory =
        category === "All" || asset.category === category;

      return matchesSearch && matchesCategory;
    });
  }, [search, category]);

  return (
    <section
      id="asset-explorer"
      className="scroll-mt-24 rounded-2xl border border-white/[0.07] bg-[#101116] p-5 md:p-6"
    >
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-blue-400" />
            <h2 className="text-lg font-semibold text-white">
              Asset Explorer
            </h2>
          </div>

          <p className="mt-1 text-sm text-zinc-500">
            Explore Base ecosystem assets with reviewed contract references.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400">
          <ShieldCheck className="h-4 w-4" />
          Official-source verification
        </div>
      </div>

      <div className="mt-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />

          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by asset name, symbol or contract..."
            className="w-full rounded-xl border border-white/10 bg-[#08090d] py-3 pl-10 pr-4 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-blue-500/50"
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {categories.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setCategory(item)}
            className={`rounded-lg px-3 py-2 text-xs transition ${
              category === item
                ? "bg-blue-500/15 text-blue-400"
                : "border border-white/[0.07] text-zinc-400 hover:bg-white/[0.04]"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="mt-6 flex items-center justify-between border-b border-white/[0.07] pb-3">
        <span className="text-xs text-zinc-500">
          {filteredAssets.length} reviewed assets
        </span>

        <span className="text-xs text-zinc-600">
          Base Mainnet · Chain ID 8453
        </span>
      </div>

      {filteredAssets.length > 0 ? (
        <div className="mt-3 divide-y divide-white/[0.06]">
          {filteredAssets.map((asset) => (
            <div
              key={asset.address}
              className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-white">
                    {asset.name}
                  </span>

                  <span className="text-xs text-zinc-500">
                    {asset.symbol}
                  </span>

                  <span className="flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-400">
                    <ShieldCheck className="h-3 w-3" />
                    Verified
                  </span>
                </div>

                <p className="mt-2 break-all font-mono text-xs text-zinc-500">
                  {asset.address}
                </p>

                <p className="mt-1 text-xs text-zinc-600">
                  {asset.category}
                </p>
              </div>

              <a
                href={`https://basescan.org/token/${asset.address}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-xs text-blue-400 hover:text-blue-300"
              >
                View contract
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-5 flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/[0.015] px-5 text-center">
          <Database className="mb-4 h-9 w-9 text-zinc-600" />

          <h3 className="text-sm font-medium text-zinc-300">
            {search
              ? "No matching reviewed assets"
              : "Verified asset registry is being prepared"}
          </h3>

          <p className="mt-2 max-w-md text-xs leading-6 text-zinc-600">
            {search
              ? "Try another asset name, symbol or contract address."
              : "Assets will appear after their Base contract addresses are checked against official project documentation or other authoritative sources."}
          </p>
        </div>
      )}

      <div className="mt-5 flex items-start gap-2 rounded-xl border border-blue-500/10 bg-blue-500/[0.04] p-3">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
        <p className="text-xs leading-5 text-zinc-500">
          Verified means the contract address has been reviewed against an
          authoritative source. It does not guarantee an asset is safe or
          financially sound.
        </p>
      </div>
    </section>
  );
}
