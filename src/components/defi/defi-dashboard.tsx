"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
  PieChart as PieChartIcon,
  ChevronLeft,
  ChevronRight,
  Layers,
  TrendingUp,
  Droplets,
  Copy,
  Clock,
  Database,
  Gauge,
  Coins,
  Link2,
  AlertTriangle,
} from "lucide-react";

import {
  ResponsiveContainer,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { CapitalIntelligence } from "./capital-intelligence";
import { HistoricalIntelligence } from "./historical-intelligence";

type LendingProtocol = {
  name: string;
  slug: string;
  tvlUsd: number;
  websiteUrl: string | null;
  defillamaUrl: string;
};

type LendingData = {
  network: string;
  provider: string;
  protocolCount: number;
  aggregateProtocolTvlUsd: number;
  source: string;
  fetchedAt: string;
  methodologyNote: string;
  protocols: LendingProtocol[];
};

type MorphoTokenInfo = {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  logoUri: string | null;
  priceUsd: number | null;
  priceTimestamp: string | null;
  priceProvider: string | null;
};

type MorphoMarket = {
  marketId: string;
  chainId: number;
  loanToken: MorphoTokenInfo;
  collateralToken: MorphoTokenInfo;
  oracleAddress: string;
  irmAddress: string;
  lltv: number;
  creationTimestamp: number;
  creationBlockNumber: string;
  supplyAssets: number | null;
  borrowAssets: number | null;
  liquidityAssets: number | null;
  utilizationRate: number | null;
  supplyUsd: number | null;
  borrowUsd: number | null;
  liquidityUsd: number | null;
  supplyApy: Record<string, number | null>;
  borrowApy: Record<string, number | null>;
  lastIndexedBlock: string | null;
  lastAccrualTimestamp: number | null;
  dataAvailable: boolean;
  error: string | null;
};

type MorphoData = {
  network: string;
  chainId: number;
  provider: string;
  marketCount: number;
  successfulMarketCount: number;
  failedMarketCount: number;
  totalSupplyUsd: number | null;
  totalBorrowUsd: number | null;
  totalLiquidityUsd: number | null;
  weightedSupplyApy: {
    values: Record<string, number | null>;
    marketCounts: Record<string, number>;
    outlierCounts: Record<string, number>;
  };
  weightedBorrowApy: {
    values: Record<string, number | null>;
    marketCounts: Record<string, number>;
    outlierCounts: Record<string, number>;
  };
  source: string;
  fetchedAt: string;
  methodologyNote: string;
  paginationComplete?: boolean;
  markets: MorphoMarket[];
};

type LendingApiResponse = {
  success: boolean;
  data?: LendingData;
  error?: string;
};

type MorphoApiResponse = {
  success: boolean;
  data?: MorphoData;
  error?: string;
};

type SortMode = "tvl-desc" | "tvl-asc" | "name";

const PAGE_SIZE = 10;
const MORPHO_PAGE_SIZE = 12;

const APY_PERIODS = ["6h", "24h", "7d", "30d", "90d", "1y"];

const LOW_LIQUIDITY_THRESHOLD_USD = 10_000;
const APY_OUTLIER_THRESHOLD = 1;

const CHART_COLORS = [
  "#3B82F6",
  "#8B5CF6",
  "#06B6D4",
  "#10B981",
  "#F59E0B",
  "#64748B",
];

function formatUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "Unavailable";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatAmount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "Unavailable";
  }

  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 4,
  }).format(value);
}

function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }

  return `${(value * 100).toFixed(2)}%`;
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unavailable";
  }

  return date.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatTimestamp(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value <= 0) {
    return "Unavailable";
  }

  return formatDate(new Date(value * 1000).toISOString());
}

function formatAddress(address: string): string {
  if (!address || address.length < 14) {
    return address || "Unavailable";
  }

  return `${address.slice(0, 8)}...${address.slice(-6)}`;
}

function isApyOutlier(value: number | null | undefined): boolean {
  return (
    value !== null &&
    value !== undefined &&
    Number.isFinite(value) &&
    Math.abs(value) > APY_OUTLIER_THRESHOLD
  );
}

function DetailCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">{label}</p>
        {icon && <span className="text-blue-400">{icon}</span>}
      </div>

      <p className="mt-3 break-words text-lg font-semibold text-white">
        {value}
      </p>

      {detail && (
        <p className="mt-1 break-words text-xs text-zinc-500">{detail}</p>
      )}
    </div>
  );
}

function AddressRow({
  label,
  address,
}: {
  label: string;
  address: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  const available =
    Boolean(address) &&
    address !== "Unavailable" &&
    address !== "0x";

  return (
    <div className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.07] bg-black/20 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0">
        <p className="text-xs text-zinc-500">{label}</p>
        <p className="mt-2 break-all font-mono text-xs text-zinc-300">
          {address || "Unavailable"}
        </p>
      </div>

      {available && (
        <button
          type="button"
          onClick={() => void copyAddress()}
          className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-300 transition hover:bg-white/[0.06] sm:self-center"
        >
          <Copy className="h-3.5 w-3.5" />
          {copied ? "Copied" : "Copy"}
        </button>
      )}
    </div>
  );
}

function TokenDetail({
  title,
  token,
}: {
  title: string;
  token: MorphoTokenInfo;
}) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
      <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
        {title}
      </p>

      <div className="mt-3 flex items-center gap-3">
        {token.logoUri ? (
          <img
            src={token.logoUri}
            alt={token.symbol}
            className="h-10 w-10 rounded-full bg-white/5 object-contain"
          />
        ) : (
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-500/10 text-sm font-semibold text-blue-300">
            {token.symbol.slice(0, 2)}
          </div>
        )}

        <div className="min-w-0">
          <p className="truncate font-semibold text-white">{token.symbol}</p>
          <p className="truncate text-xs text-zinc-500">{token.name}</p>
        </div>
      </div>

      <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-3">
        <div className="flex justify-between gap-3 text-xs">
          <span className="text-zinc-500">Decimals</span>
          <span className="text-zinc-300">{token.decimals}</span>
        </div>

        <div className="flex justify-between gap-3 text-xs">
          <span className="text-zinc-500">USD Price</span>
          <span className="text-zinc-300">
            {token.priceUsd !== null
              ? `$${token.priceUsd.toLocaleString("en-US", {
                  maximumFractionDigits: 8,
                })}`
              : "Unavailable"}
          </span>
        </div>

        <div className="flex justify-between gap-3 text-xs">
          <span className="text-zinc-500">Price Provider</span>
          <span className="text-right text-zinc-300">
            {token.priceProvider ?? "Unavailable"}
          </span>
        </div>

        <div className="flex justify-between gap-3 text-xs">
          <span className="text-zinc-500">Price Updated</span>
          <span className="text-right text-zinc-300">
            {token.priceTimestamp
              ? formatDate(token.priceTimestamp)
              : "Unavailable"}
          </span>
        </div>
      </div>

      <div className="mt-4 border-t border-white/[0.06] pt-3">
        <p className="text-xs text-zinc-500">Contract Address</p>
        <p className="mt-2 break-all font-mono text-xs text-zinc-400">
          {token.address}
        </p>

        {token.address !== "0x0000000000000000000000000000000000000000" && (
          <a
            href={`https://basescan.org/token/${token.address}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
          >
            View on BaseScan
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    </div>
  );
}

function MarketDetail({
  market,
  onBack,
}: {
  market: MorphoMarket;
  onBack: () => void;
}) {
  const marketUrl = `https://app.morpho.org/market?id=${market.marketId}&network=base`;

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-center">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="mb-4 inline-flex items-center gap-2 text-sm text-blue-400 transition hover:text-blue-300"
          >
            <ChevronLeft className="h-4 w-4" />
            Back to Market Explorer
          </button>

          <h3 className="text-xl font-semibold">
            {market.loanToken.symbol}
            <span className="mx-2 text-zinc-600">/</span>
            {market.collateralToken.symbol}
          </h3>

          <p className="mt-2 text-xs text-zinc-500">
            Morpho Blue â”¬â•– Base Mainnet â”¬â•– Chain ID {market.chainId}
          </p>
        </div>

        <a
          href={marketUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-500/20 bg-blue-500/10 px-4 py-2.5 text-sm text-blue-300 transition hover:bg-blue-500/15"
        >
          Open Morpho Market
          <ExternalLink className="h-4 w-4" />
        </a>
      </div>

      {!market.dataAvailable && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-300">
          Some market data could not be loaded.
          {market.error && (
            <p className="mt-1 text-xs text-amber-200/70">
              {market.error}
            </p>
          )}
        </div>
      )}

      <div>
        <div className="mb-4 flex items-center gap-2">
          <Activity className="h-5 w-5 text-blue-400" />
          <h4 className="font-semibold">Market Overview</h4>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <DetailCard
            label="Total Supply"
            value={formatUsd(market.supplyUsd)}
            detail={`${formatAmount(market.supplyAssets)} ${market.loanToken.symbol}`}
            icon={<TrendingUp className="h-4 w-4" />}
          />

          <DetailCard
            label="Total Borrow"
            value={formatUsd(market.borrowUsd)}
            detail={`${formatAmount(market.borrowAssets)} ${market.loanToken.symbol}`}
            icon={<ArrowUpRight className="h-4 w-4" />}
          />

          <DetailCard
            label="Available Liquidity"
            value={formatUsd(market.liquidityUsd)}
            detail={`${formatAmount(market.liquidityAssets)} ${market.loanToken.symbol}`}
            icon={<Droplets className="h-4 w-4" />}
          />

          <DetailCard
            label="Utilization Rate"
            value={formatPercent(market.utilizationRate)}
            detail="Borrowed assets / supplied assets"
            icon={<Gauge className="h-4 w-4" />}
          />
        </div>
      </div>

      <div>
        <div className="mb-4 flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-emerald-400" />
          <h4 className="font-semibold">Historical APY</h4>
        </div>

        <div className="overflow-x-auto rounded-xl border border-white/[0.07]">
          <table className="w-full min-w-[560px] text-left">
            <thead>
              <tr className="border-b border-white/[0.07] bg-white/[0.02] text-xs text-zinc-500">
                <th className="p-4 font-medium">Period</th>
                <th className="p-4 text-right font-medium">Supply APY</th>
                <th className="p-4 text-right font-medium">Borrow APY</th>
              </tr>
            </thead>

            <tbody>
              {APY_PERIODS.map((period) => (
                <tr
                  key={period}
                  className="border-b border-white/[0.05] last:border-0"
                >
                  <td className="p-4 text-sm text-zinc-300">{period}</td>
                  <td className="p-4 text-right text-sm font-medium tabular-nums text-emerald-400">
                    {formatPercent(market.supplyApy[period])}
                  </td>
                  <td className="p-4 text-right text-sm font-medium tabular-nums text-amber-400">
                    {formatPercent(market.borrowApy[period])}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-2 text-xs leading-5 text-zinc-500">
          APY values are historical period averages returned by Morpho.
          They are not guaranteed future returns.
        </p>
      </div>

      <div>
        <div className="mb-4 flex items-center gap-2">
          <Database className="h-5 w-5 text-blue-400" />
          <h4 className="font-semibold">Market Parameters</h4>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <DetailCard
            label="LLTV"
            value={formatPercent(market.lltv)}
            detail="Liquidation Loan-To-Value"
          />

          <DetailCard
            label="Chain ID"
            value={String(market.chainId)}
            detail="Base Mainnet"
          />

          <DetailCard
            label="Creation Block"
            value={market.creationBlockNumber}
            detail="Market deployment block"
          />

          <DetailCard
            label="Creation Time"
            value={formatTimestamp(market.creationTimestamp)}
            detail="Market creation timestamp"
          />
        </div>
      </div>

      <div>
        <div className="mb-4 flex items-center gap-2">
          <Link2 className="h-5 w-5 text-blue-400" />
          <h4 className="font-semibold">Protocol Configuration</h4>
        </div>

        <div className="space-y-3">
          <AddressRow label="Market ID" address={market.marketId} />
          <AddressRow label="Oracle Address" address={market.oracleAddress} />
          <AddressRow
            label="Interest Rate Model Address"
            address={market.irmAddress}
          />
        </div>
      </div>

      <div>
        <div className="mb-4 flex items-center gap-2">
          <Coins className="h-5 w-5 text-blue-400" />
          <h4 className="font-semibold">Token Information</h4>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <TokenDetail title="Loan Token" token={market.loanToken} />
          <TokenDetail title="Collateral Token" token={market.collateralToken} />
        </div>
      </div>

      <div>
        <div className="mb-4 flex items-center gap-2">
          <Clock className="h-5 w-5 text-blue-400" />
          <h4 className="font-semibold">Data Status</h4>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <DetailCard
            label="Last Indexed Block"
            value={market.lastIndexedBlock ?? "Unavailable"}
          />

          <DetailCard
            label="Last Accrual"
            value={
              market.lastAccrualTimestamp
                ? formatTimestamp(market.lastAccrualTimestamp)
                : "Unavailable"
            }
          />
        </div>

        <p className="mt-3 text-xs leading-5 text-zinc-500">
          Market data is supplied by Morpho API. Token prices and
          timestamps reflect the provider data returned for each token.
          Missing values are shown as unavailable.
        </p>
      </div>

      <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
        <p className="text-xs font-medium text-zinc-400">
          Market Data Notice
        </p>
        <p className="mt-2 text-xs leading-5 text-zinc-500">
          This page presents market information for research purposes.
          LLTV is the liquidation loan-to-value parameter. Utilization
          is calculated from borrowed assets divided by supplied assets.
          Historical APY does not guarantee future returns. Token prices
          may change and may be unavailable.
        </p>
      </div>
    </div>
  );
}

export function DefiDashboard() {
  const [data, setData] = useState<LendingData | null>(null);
  const [morphoData, setMorphoData] = useState<MorphoData | null>(null);

  const [loading, setLoading] = useState(true);
  const [morphoLoading, setMorphoLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [morphoError, setMorphoError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("tvl-desc");
  const [currentPage, setCurrentPage] = useState(1);

  const [morphoSearch, setMorphoSearch] = useState("");
  const [morphoPage, setMorphoPage] = useState(1);
  const [selectedMarketId, setSelectedMarketId] = useState<string | null>(null);

  async function loadData() {
    setLoading(true);
    setMorphoLoading(true);

    setError(null);
    setMorphoError(null);

    const [lendingResult, morphoResult] = await Promise.allSettled([
      fetch("/api/defi", {
        method: "GET",
        cache: "no-store",
      }),
      fetch("/api/defi/morpho", {
        method: "GET",
        cache: "no-store",
      }),
    ]);

    if (lendingResult.status === "fulfilled") {
      try {
        const result: LendingApiResponse =
          await lendingResult.value.json();

        if (!lendingResult.value.ok || !result.success || !result.data) {
          throw new Error(
            result.error ?? "Unable to load lending protocol data."
          );
        }

        setData(result.data);
        setCurrentPage(1);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load lending protocol data."
        );
      }
    } else {
      setError("Unable to connect to the lending data API.");
    }

    if (morphoResult.status === "fulfilled") {
      try {
        const result: MorphoApiResponse =
          await morphoResult.value.json();

        if (!morphoResult.value.ok || !result.success || !result.data) {
          throw new Error(
            result.error ?? "Unable to load Morpho market data."
          );
        }

        setMorphoData(result.data);
        setMorphoPage(1);
      } catch (err) {
        setMorphoError(
          err instanceof Error
            ? err.message
            : "Unable to load Morpho market data."
        );
      }
    } else {
      setMorphoError("Unable to connect to the Morpho data API.");
    }

    setLoading(false);
    setMorphoLoading(false);
  }

  useEffect(() => {
    void loadData();
  }, []);

  const filteredProtocols = useMemo(() => {
    if (!data) return [];

    const query = search.trim().toLowerCase();

    return data.protocols
      .filter((protocol) =>
        protocol.name.toLowerCase().includes(query)
      )
      .sort((a, b) => {
        if (sortMode === "tvl-asc") {
          return a.tvlUsd - b.tvlUsd;
        }

        if (sortMode === "name") {
          return a.name.localeCompare(b.name);
        }

        return b.tvlUsd - a.tvlUsd;
      });
  }, [data, search, sortMode]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredProtocols.length / PAGE_SIZE)
  );

  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedProtocols = filteredProtocols.slice(
    (safeCurrentPage - 1) * PAGE_SIZE,
    safeCurrentPage * PAGE_SIZE
  );

  const chartData = useMemo(() => {
    if (!data) return [];

    const sorted = [...data.protocols].sort(
      (a, b) => b.tvlUsd - a.tvlUsd
    );

    const topFive = sorted.slice(0, 5);

    const remainingTvl = sorted
      .slice(5)
      .reduce((total, protocol) => total + protocol.tvlUsd, 0);

    const result = topFive.map((protocol) => ({
      name: protocol.name,
      value: protocol.tvlUsd,
    }));

    if (remainingTvl > 0) {
      result.push({
        name: "Other Protocols",
        value: remainingTvl,
      });
    }

    return result;
  }, [data]);

  const topProtocol = data?.protocols.reduce<LendingProtocol | null>(
    (largest, protocol) => {
      if (!largest || protocol.tvlUsd > largest.tvlUsd) {
        return protocol;
      }

      return largest;
    },
    null
  ) ?? null;

  const filteredMorphoMarkets = useMemo(() => {
    if (!morphoData) return [];

    const query = morphoSearch.trim().toLowerCase();

    return morphoData.markets
      .filter((market) => {
        return (
          market.loanToken.symbol.toLowerCase().includes(query) ||
          market.loanToken.name.toLowerCase().includes(query) ||
          market.collateralToken.symbol.toLowerCase().includes(query) ||
          market.collateralToken.name.toLowerCase().includes(query) ||
          market.marketId.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => {
        return (b.supplyUsd ?? -1) - (a.supplyUsd ?? -1);
      });
  }, [morphoData, morphoSearch]);

  const selectedMarket = useMemo(() => {
    if (!morphoData || !selectedMarketId) return null;

    return (
      morphoData.markets.find(
        (market) => market.marketId === selectedMarketId
      ) ?? null
    );
  }, [morphoData, selectedMarketId]);

  const morphoTotalPages = Math.max(
    1,
    Math.ceil(filteredMorphoMarkets.length / MORPHO_PAGE_SIZE)
  );

  const safeMorphoPage = Math.min(morphoPage, morphoTotalPages);

  const paginatedMorphoMarkets = filteredMorphoMarkets.slice(
    (safeMorphoPage - 1) * MORPHO_PAGE_SIZE,
    safeMorphoPage * MORPHO_PAGE_SIZE
  );

  const highestSupplyApyMarket = useMemo(() => {
    if (!morphoData) return null;

    return morphoData.markets.reduce<MorphoMarket | null>(
      (highest, market) => {
        const apy = market.supplyApy["24h"];

        if (apy === null || !Number.isFinite(apy)) {
          return highest;
        }

        if (
          !highest ||
          apy > (highest.supplyApy["24h"] ?? -Infinity)
        ) {
          return market;
        }

        return highest;
      },
      null
    );
  }, [morphoData]);

  const highestBorrowApyMarket = useMemo(() => {
    if (!morphoData) return null;

    return morphoData.markets.reduce<MorphoMarket | null>(
      (highest, market) => {
        const apy = market.borrowApy["24h"];

        if (apy === null || !Number.isFinite(apy)) {
          return highest;
        }

        if (
          !highest ||
          apy > (highest.borrowApy["24h"] ?? -Infinity)
        ) {
          return market;
        }

        return highest;
      },
      null
    );
  }, [morphoData]);

  function changeSearch(value: string) {
    setSearch(value);
    setCurrentPage(1);
  }

  function changeSort(value: SortMode) {
    setSortMode(value);
    setCurrentPage(1);
  }

  function changeMorphoSearch(value: string) {
    setMorphoSearch(value);
    setMorphoPage(1);
  }

  return (
    <main className="min-h-screen space-y-6 bg-[#090a0f] p-4 text-white sm:p-6 lg:p-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-blue-400">
            <Activity className="h-4 w-4" />
            Base Financial Intelligence
          </div>

          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            DeFi Intelligence
          </h1>

          <p className="mt-2 max-w-2xl text-sm text-zinc-400">
            Explore Base lending protocols, Morpho markets, capital
            activity and protocol-level liquidity data.
          </p>
        </div>

        <button
          onClick={() => void loadData()}
          disabled={loading || morphoLoading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-zinc-200 transition hover:bg-white/[0.08] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${
              loading || morphoLoading ? "animate-spin" : ""
            }`}
          />
          Refresh data
        </button>
      </section>

      {error && (
        <section className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
          <p className="text-sm text-red-300">{error}</p>

          <button
            onClick={() => void loadData()}
            className="mt-3 text-sm text-red-200 underline"
          >
            Try again
          </button>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Lending Protocols"
          value={loading ? "Loading..." : String(data?.protocolCount ?? 0)}
          detail="Detected on Base"
          icon={<ShieldCheck className="h-5 w-5" />}
        />

        <MetricCard
          label="Aggregate Protocol TVL"
          value={
            loading
              ? "Loading..."
              : formatUsd(data?.aggregateProtocolTvlUsd ?? null)
          }
          detail="DeFiLlama reported aggregate"
          icon={<Wallet className="h-5 w-5" />}
        />

        <MetricCard
          label="Largest Protocol"
          value={
            loading
              ? "Loading..."
              : topProtocol?.name ?? "Unavailable"
          }
          detail={
            topProtocol
              ? `${formatUsd(topProtocol.tvlUsd)} TVL`
              : "No data"
          }
          icon={<ArrowUpRight className="h-5 w-5" />}
        />

        <MetricCard
          label="Data Provider"
          value={data?.provider ?? (loading ? "Loading..." : "Unavailable")}
          detail="External data source"
          icon={<Activity className="h-5 w-5" />}
        />
      </section>

      <section className="rounded-2xl border border-blue-500/15 bg-[#101116] p-5 sm:p-6">
        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-blue-400" />
              <h2 className="text-lg font-semibold">
                Morpho Market Analytics
              </h2>
            </div>

            <p className="mt-1 text-sm text-zinc-500">
              Base Mainnet lending markets powered by Morpho Blue
            </p>
          </div>

          <span className="w-fit rounded-lg border border-blue-500/20 bg-blue-500/5 px-3 py-1.5 text-xs text-blue-300">
            Chain ID 8453
          </span>
        </div>

        {morphoError && (
          <div className="mb-5 rounded-xl border border-red-500/20 bg-red-500/5 p-4">
            <p className="text-sm text-red-300">{morphoError}</p>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Morpho Markets"
            value={
              morphoLoading
                ? "Loading..."
                : String(morphoData?.marketCount ?? 0)
            }
            detail={
              morphoData
                ? `${morphoData.successfulMarketCount} successfully indexed`
                : "Base listed markets"
            }
            icon={<Layers className="h-5 w-5" />}
          />

          <MetricCard
            label="Total Supply"
            value={
              morphoLoading
                ? "Loading..."
                : formatUsd(morphoData?.totalSupplyUsd ?? null)
            }
            detail="Market supply value"
            icon={<TrendingUp className="h-5 w-5" />}
          />

          <MetricCard
            label="Total Borrow"
            value={
              morphoLoading
                ? "Loading..."
                : formatUsd(morphoData?.totalBorrowUsd ?? null)
            }
            detail="Market borrow value"
            icon={<ArrowUpRight className="h-5 w-5" />}
          />

          <MetricCard
            label="Available Liquidity"
            value={
              morphoLoading
                ? "Loading..."
                : formatUsd(morphoData?.totalLiquidityUsd ?? null)
            }
            detail="Reported market liquidity"
            icon={<Droplets className="h-5 w-5" />}
          />
        </div>

        {morphoLoading ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-20 animate-pulse rounded-xl bg-white/[0.04]"
              />
            ))}
          </div>
        ) : morphoData ? (
          <>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
                <p className="text-xs text-zinc-500">
                  Highest 24h Average Supply APY
                </p>

                <p className="mt-2 text-xl font-semibold text-emerald-400">
                  {formatPercent(
                    highestSupplyApyMarket?.supplyApy["24h"]
                  )}
                </p>

                <p className="mt-1 text-xs text-zinc-500">
                  {highestSupplyApyMarket
                    ? `${highestSupplyApyMarket.loanToken.symbol} / ${highestSupplyApyMarket.collateralToken.symbol}`
                    : "No APY data available"}
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
                <p className="text-xs text-zinc-500">
                  Highest 24h Average Borrow APY
                </p>

                <p className="mt-2 text-xl font-semibold text-amber-400">
                  {formatPercent(
                    highestBorrowApyMarket?.borrowApy["24h"]
                  )}
                </p>

                <p className="mt-1 text-xs text-zinc-500">
                  {highestBorrowApyMarket
                    ? `${highestBorrowApyMarket.loanToken.symbol} / ${highestBorrowApyMarket.collateralToken.symbol}`
                    : "No APY data available"}
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-white/[0.07] bg-black/20 p-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                <p className="text-sm font-medium text-zinc-300">
                  Market Risk Indicators
                </p>
              </div>

              <p className="mt-2 text-xs leading-5 text-zinc-500">
                Low Liquidity identifies markets with less than $10,000
                reported available liquidity. APY Outlier identifies
                24h historical APY values outside the -100% to 100% range.
                These are screening indicators, not official Morpho risk
                ratings or investment recommendations.
              </p>
            </div>

            {selectedMarket ? (
              <MarketDetail
                market={selectedMarket}
                onBack={() => setSelectedMarketId(null)}
              />
            ) : (
              <div className="mt-6">
                <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="font-semibold">Market Explorer</h3>

                    <p className="mt-1 text-xs text-zinc-500">
                      {morphoData.successfulMarketCount} successful markets
                      {" â”¬â•– "}
                      {morphoData.failedMarketCount} failed markets
                    </p>
                  </div>

                  <div className="relative w-full sm:max-w-xs">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />

                    <input
                      value={morphoSearch}
                      onChange={(event) =>
                        changeMorphoSearch(event.target.value)
                      }
                      placeholder="Search token or market ID..."
                      className="w-full rounded-xl border border-white/10 bg-black/20 py-3 pl-10 pr-4 text-sm outline-none transition placeholder:text-zinc-600 focus:border-blue-500/50"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left">
                    <thead>
                      <tr className="border-b border-white/[0.07] text-xs uppercase tracking-wider text-zinc-500">
                        <th className="pb-4 font-medium">Market</th>
                        <th className="pb-4 text-right font-medium">
                          Supply
                        </th>
                        <th className="pb-4 text-right font-medium">
                          Borrow
                        </th>
                        <th className="pb-4 text-right font-medium">
                          Liquidity
                        </th>
                        <th className="pb-4 text-right font-medium">
                          Supply APY
                        </th>
                        <th className="pb-4 text-right font-medium">
                          Borrow APY
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {paginatedMorphoMarkets.map((market) => {
                        const supplyApy = market.supplyApy["24h"];
                        const borrowApy = market.borrowApy["24h"];

                        const lowLiquidity =
                          market.liquidityUsd !== null &&
                          Number.isFinite(market.liquidityUsd) &&
                          market.liquidityUsd <
                            LOW_LIQUIDITY_THRESHOLD_USD;

                        const supplyOutlier = isApyOutlier(supplyApy);
                        const borrowOutlier = isApyOutlier(borrowApy);

                        return (
                          <tr
                            key={market.marketId}
                            className="border-b border-white/[0.05] last:border-0"
                          >
                            <td className="py-4">
                              <p className="font-medium">
                                {market.loanToken.symbol}
                                <span className="mx-1 text-zinc-600">/</span>
                                {market.collateralToken.symbol}
                              </p>

                              <p className="mt-1 text-xs text-zinc-500">
                                {market.loanToken.name}
                              </p>

                              <div className="mt-2 flex flex-wrap gap-2">
                                {lowLiquidity && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/20 bg-amber-500/10 px-2 py-1 text-[10px] font-medium text-amber-300">
                                    <AlertTriangle className="h-3 w-3" />
                                    Low Liquidity
                                  </span>
                                )}

                                {(supplyOutlier || borrowOutlier) && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-red-500/20 bg-red-500/10 px-2 py-1 text-[10px] font-medium text-red-300">
                                    <AlertTriangle className="h-3 w-3" />
                                    APY Outlier
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedMarketId(market.marketId)
                                }
                                className="mt-2 inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
                              >
                                View market details
                                <ChevronRight className="h-3 w-3" />
                              </button>
                            </td>

                            <td className="py-4 text-right">
                              <p className="text-sm font-medium tabular-nums">
                                {formatUsd(market.supplyUsd)}
                              </p>

                              <p className="mt-1 text-xs text-zinc-500">
                                {formatAmount(market.supplyAssets)}{" "}
                                {market.loanToken.symbol}
                              </p>
                            </td>

                            <td className="py-4 text-right">
                              <p className="text-sm font-medium tabular-nums">
                                {formatUsd(market.borrowUsd)}
                              </p>

                              <p className="mt-1 text-xs text-zinc-500">
                                {formatAmount(market.borrowAssets)}{" "}
                                {market.loanToken.symbol}
                              </p>
                            </td>

                            <td className="py-4 text-right">
                              <p className="text-sm font-medium tabular-nums">
                                {formatUsd(market.liquidityUsd)}
                              </p>

                              <p className="mt-1 text-xs text-zinc-500">
                                {formatAmount(market.liquidityAssets)}{" "}
                                {market.loanToken.symbol}
                              </p>
                            </td>

                            <td className="py-4 text-right text-sm font-medium tabular-nums text-emerald-400">
                              {formatPercent(supplyApy)}
                              {supplyOutlier && (
                                <span className="mt-1 block text-[10px] text-red-300">
                                  Outlier
                                </span>
                              )}
                            </td>

                            <td className="py-4 text-right text-sm font-medium tabular-nums text-amber-400">
                              {formatPercent(borrowApy)}
                              {borrowOutlier && (
                                <span className="mt-1 block text-[10px] text-red-300">
                                  Outlier
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {filteredMorphoMarkets.length === 0 && (
                    <p className="py-10 text-center text-sm text-zinc-500">
                      No matching Morpho markets found.
                    </p>
                  )}
                </div>

                {filteredMorphoMarkets.length > 0 && (
                  <div className="mt-5 flex flex-col items-center justify-between gap-4 border-t border-white/[0.06] pt-5 sm:flex-row">
                    <p className="text-sm text-zinc-500">
                      Page {safeMorphoPage} of {morphoTotalPages}
                      {" â”¬â•– "}
                      {filteredMorphoMarkets.length} markets
                    </p>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setMorphoPage((page) => Math.max(1, page - 1))
                        }
                        disabled={safeMorphoPage === 1}
                        className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Previous
                      </button>

                      <button
                        onClick={() =>
                          setMorphoPage((page) =>
                            Math.min(morphoTotalPages, page + 1)
                          )
                        }
                        disabled={safeMorphoPage === morphoTotalPages}
                        className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        Next
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 border-t border-white/[0.06] pt-4 text-xs leading-5 text-zinc-500">
              <p>
                Provider: {morphoData.provider} â”¬â•– Network:{" "}
                {morphoData.network} â”¬â•– Last updated:{" "}
                {formatDate(morphoData.fetchedAt)}
              </p>

              <p className="mt-2">{morphoData.methodologyNote}</p>

              <p className="mt-2">
                APY figures are historical period averages, not guaranteed
                future returns. The highest APY is a market-level figure,
                not a network-wide average. USD values depend on token
                price data. Aggregate market values may include overlapping
                or related market exposure.
              </p>

              <a
                href={morphoData.source}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-2 text-blue-400 hover:text-blue-300"
              >
                View Morpho API source
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </>
        ) : (
          <p className="py-10 text-center text-sm text-zinc-500">
            Morpho market data is unavailable.
          </p>
        )}
      </section>

      {morphoData && (
        <CapitalIntelligence
          markets={morphoData.markets}
          paginationComplete={morphoData.paginationComplete ?? false}
        />
      )}

            <HistoricalIntelligence />

      <section className="rounded-2xl border border-white/[0.07] bg-[#101116] p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-2">
          <PieChartIcon className="h-5 w-5 text-blue-400" />

          <div>
            <h2 className="text-lg font-semibold">TVL Distribution</h2>

            <p className="mt-1 text-sm text-zinc-500">
              Top 5 protocols compared with all remaining protocols
            </p>
          </div>
        </div>

        {loading ? (
          <div className="h-64 animate-pulse rounded-xl bg-white/[0.04]" />
        ) : chartData.length > 0 ? (
          <div className="grid items-center gap-6 lg:grid-cols-2">
            <div className="h-72 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={72}
                    outerRadius={112}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {chartData.map((entry, index) => (
                      <Cell
                        key={entry.name}
                        fill={CHART_COLORS[index % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>

                  <Tooltip
                    formatter={(value) => [
                      formatUsd(Number(value)),
                      "TVL",
                    ]}
                    contentStyle={{
                      backgroundColor: "#181a22",
                      border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: "12px",
                      color: "#ffffff",
                    }}
                    itemStyle={{ color: "#ffffff" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-4">
              {chartData.map((entry, index) => {
                const share =
                  data && data.aggregateProtocolTvlUsd > 0
                    ? (entry.value / data.aggregateProtocolTvlUsd) * 100
                    : 0;

                return (
                  <div key={entry.name}>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              CHART_COLORS[index % CHART_COLORS.length],
                          }}
                        />

                        <span className="truncate text-sm text-zinc-300">
                          {entry.name}
                        </span>
                      </div>

                      <span className="shrink-0 text-sm font-medium tabular-nums text-white">
                        {share.toFixed(2)}%
                      </span>
                    </div>

                    <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(share, 100)}%`,
                          backgroundColor:
                            CHART_COLORS[index % CHART_COLORS.length],
                        }}
                      />
                    </div>

                    <p className="mt-1 text-xs text-zinc-500">
                      {formatUsd(entry.value)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-zinc-500">
            No chart data available.
          </p>
        )}

        <p className="mt-4 border-t border-white/[0.06] pt-4 text-xs leading-5 text-zinc-500">
          The chart includes all returned lending protocols. Protocol TVL
          can overlap due to composability.
        </p>
      </section>

      <section className="rounded-2xl border border-white/[0.07] bg-[#101116] p-5 sm:p-6">
        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold">Lending Protocols</h2>

            <p className="mt-1 text-sm text-zinc-500">
              {data?.protocolCount ?? 0} detected protocols on Base
            </p>
          </div>

          <span className="w-fit rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-xs text-emerald-300">
            Base Mainnet
          </span>
        </div>

        <div className="mb-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />

            <input
              value={search}
              onChange={(event) => changeSearch(event.target.value)}
              placeholder="Search protocols..."
              className="w-full rounded-xl border border-white/10 bg-black/20 py-3 pl-10 pr-4 text-sm outline-none transition placeholder:text-zinc-600 focus:border-blue-500/50"
            />
          </div>

          <select
            value={sortMode}
            onChange={(event) =>
              changeSort(event.target.value as SortMode)
            }
            className="rounded-xl border border-white/10 bg-[#17181f] px-4 py-3 text-sm text-zinc-200 outline-none focus:border-blue-500/50"
          >
            <option value="tvl-desc">Highest TVL</option>
            <option value="tvl-asc">Lowest TVL</option>
            <option value="name">Name A-Z</option>
          </select>
        </div>

        <div className="mb-4 flex items-center justify-between text-xs text-zinc-500">
          <span>
            Showing{" "}
            {filteredProtocols.length === 0
              ? 0
              : (safeCurrentPage - 1) * PAGE_SIZE + 1}
            {" - "}
            {Math.min(safeCurrentPage * PAGE_SIZE, filteredProtocols.length)}
            {" of "}
            {filteredProtocols.length} protocols
          </span>

          <span>{PAGE_SIZE} per page</span>
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="h-16 animate-pulse rounded-xl bg-white/[0.04]"
              />
            ))}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left">
                <thead>
                  <tr className="border-b border-white/[0.07] text-xs uppercase tracking-wider text-zinc-500">
                    <th className="pb-4 font-medium">#</th>
                    <th className="pb-4 font-medium">Protocol</th>
                    <th className="pb-4 text-right font-medium">TVL</th>
                    <th className="pb-4 text-right font-medium">Share</th>
                  </tr>
                </thead>

                <tbody>
                  {paginatedProtocols.map((protocol, index) => {
                    const share =
                      data && data.aggregateProtocolTvlUsd > 0
                        ? (protocol.tvlUsd /
                            data.aggregateProtocolTvlUsd) *
                          100
                        : 0;

                    return (
                      <tr
                        key={protocol.slug}
                        className="border-b border-white/[0.05] last:border-0"
                      >
                        <td className="py-4 text-sm text-zinc-500">
                          {(safeCurrentPage - 1) * PAGE_SIZE + index + 1}
                        </td>

                        <td className="py-4">
                          <span className="font-medium">
                            {protocol.name}
                          </span>

                          <div className="mt-2 flex flex-wrap items-center gap-3">
                            {protocol.websiteUrl && (
                              <a
                                href={protocol.websiteUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
                              >
                                Official Website
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}

                            <a
                              href={protocol.defillamaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-purple-400 hover:text-purple-300"
                            >
                              DeFiLlama
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        </td>

                        <td className="py-4 text-right text-sm font-medium tabular-nums">
                          {formatUsd(protocol.tvlUsd)}
                        </td>

                        <td className="py-4 text-right">
                          <span className="text-sm text-zinc-300">
                            {share.toFixed(2)}%
                          </span>

                          <div className="ml-auto mt-2 h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-blue-500"
                              style={{
                                width: `${Math.min(share, 100)}%`,
                              }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {filteredProtocols.length === 0 && (
                <p className="py-10 text-center text-sm text-zinc-500">
                  No matching protocols found.
                </p>
              )}
            </div>

            {filteredProtocols.length > 0 && (
              <div className="mt-6 flex flex-col items-center justify-between gap-4 border-t border-white/[0.06] pt-5 sm:flex-row">
                <p className="text-sm text-zinc-500">
                  Page {safeCurrentPage} of {totalPages}
                </p>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      setCurrentPage((page) => Math.max(1, page - 1))
                    }
                    disabled={safeCurrentPage === 1}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </button>

                  <button
                    onClick={() =>
                      setCurrentPage((page) =>
                        Math.min(totalPages, page + 1)
                      )
                    }
                    disabled={safeCurrentPage === totalPages}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.07] bg-[#101116] p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-blue-400" />
            <h2 className="font-semibold">Data Transparency</h2>
          </div>

          <p className="mt-3 text-sm leading-6 text-zinc-400">
            Protocol TVL is retrieved from DeFiLlama. Morpho market
            information is retrieved separately from the Morpho API.
            These are different datasets and should not be added together
            as unique capital.
          </p>

          <div className="mt-4 space-y-2 text-xs text-zinc-500">
            <p>Network: {data?.network ?? "Base"}</p>
            <p>Provider: {data?.provider ?? "DeFiLlama"}</p>

            <p>
              Last updated:{" "}
              {data ? formatDate(data.fetchedAt) : "Unavailable"}
            </p>
          </div>

          {data && (
            <a
              href={data.source}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300"
            >
              View original source
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </div>

        <div className="rounded-2xl border border-amber-500/15 bg-amber-500/[0.04] p-5">
          <div className="flex items-center gap-2">
            <ArrowDownRight className="h-5 w-5 text-amber-400" />
            <h2 className="font-semibold">Methodology Notice</h2>
          </div>

          <p className="mt-3 text-sm leading-6 text-zinc-400">
            {data?.methodologyNote ??
              "Aggregate protocol TVL may overlap due to composability."}
          </p>

          <p className="mt-3 text-xs leading-5 text-zinc-500">
            Morpho APY values are historical averages. They are not
            guaranteed future returns. Missing USD valuations remain
            unavailable rather than being treated as zero. Low Liquidity
            and APY Outlier labels are informational screening indicators.
          </p>
        </div>
      </section>
    </main>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-[#101116] p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-zinc-400">{label}</p>
        <span className="text-blue-400">{icon}</span>
      </div>

      <p className="mt-4 break-words text-2xl font-semibold tracking-tight">
        {value}
      </p>

      <p className="mt-2 text-xs text-zinc-500">{detail}</p>
    </div>
  );
}


