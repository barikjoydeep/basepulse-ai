
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Search,
  ShieldCheck,
  ExternalLink,
  Database,
  Info,
  Filter,
  X,
  RefreshCw,
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";

type Asset = {
  id: string;
  name: string;
  symbol: string;
  address: string;
  website: string;
  source: string;
  category: string;
};

const CATEGORIES = [
  "All",
  "DeFi",
  "Infrastructure",
  "Stablecoin",
  "Tokenized Assets",
] as const;

type CategoryFilter = (typeof CATEGORIES)[number];

export default function AssetExplorer() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadAssets() {
    setLoading(true);
    setError(null);

    const { data, error: fetchError } = await supabase
      .from("verified_assets")
      .select(
        "id, contract_address, name, symbol, category, official_website, official_source_url"
      )
      .eq("chain_id", 8453)
      .eq("verification_status", "verified")
      .order("name", { ascending: true });

    if (fetchError) {
      setError("Unable to load verified assets. Please try again.");
      setAssets([]);
      setLoading(false);
      return;
    }

    const mappedAssets: Asset[] = (data ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      symbol: item.symbol,
      address: item.contract_address,
      website: item.official_website,
      source: item.official_source_url,
      category: item.category,
    }));

    setAssets(mappedAssets);
    setLoading(false);
  }

  useEffect(() => {
    void loadAssets();
  }, []);

  const filteredAssets = useMemo(() => {
    const query = search.trim().toLowerCase();

    return assets.filter((asset) => {
      const matchesSearch =
        !query ||
        asset.name.toLowerCase().includes(query) ||
        asset.symbol.toLowerCase().includes(query) ||
        asset.address.toLowerCase().includes(query);

      const matchesCategory =
        category === "All" || asset.category === category;

      return matchesSearch && matchesCategory;
    });
  }, [assets, search, category]);

  function clearFilters() {
    setSearch("");
    setCategory("All");
  }

  return (
    <section
      id="assets"
      className="rounded-2xl border border-white/[0.07] bg-[#101116] p-5 sm:p-6"
    >
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
            <Database size={15} />
            Base Ecosystem
          </div>

          <h2 className="text-xl font-semibold tracking-tight text-white">
            Asset Explorer
          </h2>

          <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-500">
            Explore Base ecosystem assets using contract references reviewed
            against official project sources.
          </p>
        </div>

        <div className="inline-flex w-fit items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-400">
          <ShieldCheck size={15} />
          Official-source registry
        </div>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto]">
        <div className="relative">
          <Search
            size={17}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
          />

          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, symbol or contract address..."
            aria-label="Search assets"
            className="w-full rounded-xl border border-white/10 bg-[#17191e] py-3 pl-10 pr-10 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-blue-500/60"
          />

          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#17191e] px-3 py-2 text-xs text-zinc-400">
          <Filter size={15} />
          {loading ? "Loading..." : `${filteredAssets.length} assets`}
        </div>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {CATEGORIES.map((item) => {
          const isActive = category === item;

          return (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              aria-pressed={isActive}
              className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                isActive
                  ? "border-blue-500/30 bg-blue-600 text-white"
                  : "border-white/10 bg-white/[0.03] text-zinc-400 hover:bg-white/[0.07] hover:text-white"
              }`}
            >
              {item}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-3 rounded-xl border border-white/[0.07] bg-[#17191e] py-12 text-sm text-zinc-400">
          <RefreshCw size={17} className="animate-spin" />
          Loading verified Base assets...
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-500/20 bg-red-500/[0.04] px-5 py-10 text-center">
          <p className="text-sm text-red-400">{error}</p>

          <button
            type="button"
            onClick={() => void loadAssets()}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-xs text-zinc-300 hover:bg-white/5"
          >
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      ) : filteredAssets.length > 0 ? (
        <div className="space-y-3">
          {filteredAssets.map((asset) => (
            <article
              key={asset.id}
              className="rounded-xl border border-white/[0.07] bg-[#17191e] p-4 transition hover:border-blue-500/20"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold text-white">
                    {asset.name}
                  </h3>

                  <p className="mt-1 text-xs text-zinc-500">
                    {asset.symbol} · {asset.category}
                  </p>
                </div>

                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-2.5 py-1 text-[11px] font-medium text-emerald-400">
                  <ShieldCheck size={13} />
                  Verified
                </span>
              </div>

              <div className="mt-4 rounded-lg border border-white/[0.05] bg-black/20 p-3">
                <p className="mb-1 text-[10px] uppercase tracking-wider text-zinc-600">
                  Contract Address
                </p>

                <p className="break-all font-mono text-xs text-zinc-400">
                  {asset.address}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs">
                <a
                  href={`https://basescan.org/address/${asset.address}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-blue-400 hover:text-blue-300"
                >
                  View Contract
                  <ExternalLink size={12} />
                </a>

                <a
                  href={asset.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-white"
                >
                  Official Website
                  <ExternalLink size={12} />
                </a>

                <a
                  href={asset.source}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-white"
                >
                  Official Source
                  <ExternalLink size={12} />
                </a>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.015] px-5 py-12 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03]">
            <Database size={22} className="text-zinc-500" />
          </div>

          <h3 className="font-semibold text-white">
            {assets.length === 0
              ? "Verified asset registry is being prepared"
              : "No matching assets found"}
          </h3>

          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-500">
            {assets.length === 0
              ? "Verified assets will appear here after their contract addresses are reviewed and approved."
              : "Try another search term or category to find matching assets."}
          </p>

          {(search || category !== "All") && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-5 inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/5"
            >
              <X size={14} />
              Clear filters
            </button>
          )}
        </div>
      )}

      <div className="mt-5 flex items-start gap-3 rounded-xl border border-blue-500/10 bg-blue-500/[0.04] p-4">
        <Info size={16} className="mt-0.5 shrink-0 text-blue-400" />

        <p className="text-xs leading-6 text-zinc-400">
          Verification confirms that a contract address matches a reviewed
          official reference. It does not guarantee token safety, liquidity,
          market value or investment quality.
        </p>
      </div>
    </section>
  );
}
