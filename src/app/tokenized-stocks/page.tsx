"use client";
import StockPriceHistory from "@/components/tokenized-stocks/stock-price-history";


import { useEffect, useMemo, useState } from "react";

import {
  useAccount,
  useConnect,
  useDisconnect,
  usePublicClient,
  useSwitchChain,
} from "wagmi";

import { base } from "wagmi/chains";

import {
  Activity,
  ArrowDownUp,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  Building2,
  CheckCircle2,
  ExternalLink,
  Info,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";

type MarketData = {
  price_usd: number | null;
  change_24h: number | null;
  volume_24h_usd: number | null;
  liquidity_usd: number | null;
  market_cap_usd: number | null;
  dex: string | null;
  pair_address: string | null;
};

type DataAvailability = {
  nav: boolean;
  nav_feed: boolean;
  dex_market: boolean;
  liquidity: boolean;
};

type Stock = {
  contract_address: string;
  symbol: string;
  name: string;
  decimals?: number;
  icon_url?: string;
  total_supply?: number | string;
  isin?: string;
  multiplier?: number | string;
  description?: string;
  first_mint_date?: string;
  adgm_isin?: string;
  nav_price?: number | null;
  nav_price_updated_at?: string | null;
  nav_feed_address?: string | null;
  market_data: MarketData;
  data_availability: DataAvailability;
};

type StockApiResponse = {
  success: boolean;
  source: {
    stocks: string;
    nav: string;
    market: string;
  };
  chain: string;
  chainId: number;
  count: number;
  pagesFetched: number;
  hasMore: boolean;
  dexBatches?: {
    total: number;
    succeeded: number;
    failed: number;
    partial: boolean;
  };
  coverage: {
    totalStocks: number;
    navAvailable: number;
    navUnavailable: number;
    navFeedsMatched: number;
    dexMarketAvailable: number;
    dexMarketUnavailable: number;
  };
  stocks: Stock[];
  updatedAt: string;
  error?: string;
};

type SortOption =
  | "name"
  | "supply"
  | "symbol"
  | "volume"
  | "liquidity"
  | "gainers"
  | "losers"
  | "price"
  | "marketCap";

type CoverageFilter =
  | "all"
  | "dex"
  | "nav"
  | "unmatched";

type StockTreemapTile = {
  stock: Stock;
  x: number;
  y: number;
  width: number;
  height: number;
};

type StockQuoteResponse = {
  success: boolean;
  error?: string;
  chain?: string;
  chainId?: number;
  side?: "buy" | "sell";
  tokenIn?: string;
  tokenOut?: string;
  stockAddress?: string;
  usdcAddress?: string;
  input?: {
    amount: string;
    amountRaw: string;
    decimals: number;
  };
  output?: {
    amount: string;
    amountRaw: string;
    minimumAmount: string;
    minimumAmountRaw: string;
    decimals: number;
  };
  route?: {
    protocol: string;
    type: string;
    fee: number;
    poolAddress: string;
    routerAddress: string;
    quoterAddress?: string;
    factoryAddress?: string;
    gasEstimate: string;
  };
  slippageBps?: number;
  slippagePercent?: string;
  verifiedCoinbaseListing?: boolean;
  verifiedBaseContracts?: boolean;
  executionReady?: boolean;
  warning?: string;
  updatedAt?: string;
};

type WalletHolding = {
  symbol: string;
  name: string;
  address: string;
  rawBalance: string;
};


const ASSETS_PER_PAGE = 12;

type AssetCategory = "all" | "other" | "etf" | "new" | "watchlist";

const CONFIRMED_ETF_CONTRACTS = new Set<string>(
  ["0xb200000000000000000000edd89a22daa6fc7810","0xb20000000000000000000054e32549296d805cb2","0xb2000000000000000000001462e04dd600c172fe","0xb200000000000000000000e8b282538c6cdebdd7","0xb200000000000000000000efd976d1442314ec82","0xb200000000000000000000568e6b6a8096aa847c","0xb200000000000000000000363b5ec76c4eddd308","0xb2000000000000000000007a1715f7c6cba6a3d9","0xb20000000000000000000048be148e888f416cb7","0xb2000000000000000000007f82332a8339284597","0xb20000000000000000000062f9450166b8366f3c"]
);

function isConfirmedEtf(stock: Stock): boolean {
  return CONFIRMED_ETF_CONTRACTS.has(
    stock.contract_address.toLowerCase()
  );
}

function isNewListing(stock: Stock, asOf: string): boolean {
  const mintedAt = Date.parse(stock.first_mint_date ?? "");
  const referenceTime = Date.parse(asOf);

  if (
    !Number.isFinite(mintedAt) ||
    !Number.isFinite(referenceTime)
  ) {
    return false;
  }

  const age = referenceTime - mintedAt;

  return age >= 0 && age <= 30 * 24 * 60 * 60 * 1000;
}


const balanceOfAbi = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

function finiteValue(
  value: number | null | undefined
): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleString("en-US");
}

function formatUsd(value: number | null | undefined) {
  if (!finiteValue(value)) return "Unavailable";

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: value >= 1000000 ? "compact" : "standard",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatCompactUsd(value: number | null | undefined) {
  if (!finiteValue(value)) return "Unavailable";

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatPercent(value: number | null | undefined) {
  if (!finiteValue(value)) return "Unavailable";

  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function formatSupply(value: number | string | undefined) {
  if (value === undefined || value === null || value === "") {
    return "Unavailable";
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) return "Unavailable";

  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 8,
  }).format(parsed);
}

function shortenAddress(address: string) {
  if (!address) return "Unavailable";

  return `${address.slice(0, 8)}...${address.slice(-6)}`;
}

function changeColor(change: number | null | undefined) {
  if (!finiteValue(change) || change === 0) {
    return "text-slate-400";
  }

  return change > 0
    ? "text-emerald-400"
    : "text-rose-400";
}

function tableUsd(
  value: number | null | undefined,
  compact = false
) {
  return finiteValue(value)
    ? compact
      ? formatCompactUsd(value)
      : formatUsd(value)
    : "—";
}

function sortNumber(
  stock: Stock,
  sort: SortOption
): number | null {
  switch (sort) {
    case "supply": {
      if (stock.total_supply == null || stock.total_supply === "") {
        return null;
      }

      const amount = Number(stock.total_supply);

      return Number.isFinite(amount) ? amount : null;
    }

    case "volume":
      return stock.market_data?.volume_24h_usd ?? null;

    case "liquidity":
      return stock.market_data?.liquidity_usd ?? null;

    case "gainers":
    case "losers":
      return stock.market_data?.change_24h ?? null;

    case "price":
      return stock.market_data?.price_usd ?? null;

    case "marketCap":
      return stock.market_data?.market_cap_usd ?? null;

    default:
      return null;
  }
}

function buildStockTreemap(
  stocks: Stock[]
): StockTreemapTile[] {
  const items = stocks
    .filter(
      (stock) =>
        finiteValue(stock.market_data?.market_cap_usd) &&
        stock.market_data.market_cap_usd > 0
    )
    .sort(
      (a, b) =>
        (b.market_data.market_cap_usd ?? 0) -
        (a.market_data.market_cap_usd ?? 0)
    );

  const tiles: StockTreemapTile[] = [];

  function layout(
    group: Stock[],
    x: number,
    y: number,
    width: number,
    height: number
  ) {
    if (group.length === 0) return;

    if (group.length === 1) {
      tiles.push({
        stock: group[0],
        x,
        y,
        width,
        height,
      });

      return;
    }

    const total = group.reduce(
      (sum, stock) =>
        sum + (stock.market_data.market_cap_usd ?? 0),
      0
    );

    let splitIndex = 0;
    let accumulated = 0;

    for (let i = 0; i < group.length - 1; i++) {
      accumulated += group[i].market_data.market_cap_usd ?? 0;
      splitIndex = i + 1;

      if (accumulated >= total / 2) break;
    }

    splitIndex = Math.max(
      1,
      Math.min(splitIndex, group.length - 1)
    );

    const firstGroup = group.slice(0, splitIndex);
    const secondGroup = group.slice(splitIndex);

    const firstValue = firstGroup.reduce(
      (sum, stock) =>
        sum + (stock.market_data.market_cap_usd ?? 0),
      0
    );

    const ratio = Math.max(
      0,
      Math.min(1, firstValue / total)
    );

    if (width >= height) {
      const firstWidth = width * ratio;

      layout(firstGroup, x, y, firstWidth, height);

      layout(
        secondGroup,
        x + firstWidth,
        y,
        width - firstWidth,
        height
      );
    } else {
      const firstHeight = height * ratio;

      layout(firstGroup, x, y, width, firstHeight);

      layout(
        secondGroup,
        x,
        y + firstHeight,
        width,
        height - firstHeight
      );
    }
  }

  layout(items, 0, 0, 100, 100);

  return tiles;
}

/* ======================================================
   REUSABLE UI COMPONENTS
====================================================== */

function Panel({
  title,
  subtitle,
  children,
  action,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-[#223047] bg-[#101927] shadow-[0_6px_24px_rgba(0,0,0,0.13)]">
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold tracking-tight text-slate-100">
            {title}
          </h2>

          {subtitle && (
            <p className="mt-1 text-xs leading-5 text-slate-400">
              {subtitle}
            </p>
          )}
        </div>

        {action}
      </div>

      {children}
    </section>
  );
}

function Metric({
  label,
  value,
  detail,
  accent,
}: {
  label: string;
  value: string;
  detail?: string;
  accent?: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-white/[0.06] bg-[#0b1320] p-3">
      <p className="text-[11px] font-medium text-slate-400">
        {label}
      </p>

      <p
        className={`mt-2 break-words text-base font-semibold tabular-nums ${
          accent || "text-white"
        }`}
      >
        {value}
      </p>

      {detail && (
        <p className="mt-1 text-[11px] leading-4 text-slate-400">
          {detail}
        </p>
      )}
    </div>
  );
}

function StockLogo({
  stock,
  size = "h-9 w-9",
}: {
  stock: Stock;
  size?: string;
}) {
  return (
    <div
      className={`flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-white/[0.06]`}
    >
      {stock.icon_url ? (
        <img
          src={stock.icon_url}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
        />
      ) : (
        <Building2 className="h-4 w-4 text-slate-400" />
      )}
    </div>
  );
}

function CoveragePill({
  available,
  label,
}: {
  available: boolean;
  label: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-medium ${
        available
          ? "border-emerald-500/20 bg-emerald-500/[0.08] text-emerald-300"
          : "border-white/[0.07] bg-white/[0.03] text-slate-500"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          available ? "bg-emerald-400" : "bg-slate-600"
        }`}
      />

      {label}
    </span>
  );
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex justify-between gap-3 text-xs">
      <span className="text-slate-400">{label}</span>
      <span className="break-all text-right font-medium text-slate-200">
        {value}
      </span>
    </div>
  );
}

/* ======================================================
   TOKENIZED STOCKS PAGE
====================================================== */

export default function TokenizedStocksPage() {
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [selectedAddress, setSelectedAddress] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortOption>("volume");
  const [coverageFilter, setCoverageFilter] =
    useState<CoverageFilter>("all");

  const [assetPage, setAssetPage] = useState(1);

  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [watchlistReady, setWatchlistReady] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(
        "basepulse-stock-watchlist"
      );

      if (stored) {
        const parsed: unknown = JSON.parse(stored);

        if (Array.isArray(parsed)) {
          setWatchlist(
            [...new Set(
              parsed
                .filter(
                  (item): item is string =>
                    typeof item === "string" &&
                    /^0x[0-9a-fA-F]{40}$/.test(item)
                )
                .map(item => item.toLowerCase())
            )]
          );
        }
      }
    } catch {
      setWatchlist([]);
    } finally {
      setWatchlistReady(true);
    }
  }, []);

  useEffect(() => {
    if (!watchlistReady) return;

    try {
      localStorage.setItem(
        "basepulse-stock-watchlist",
        JSON.stringify(watchlist)
      );
    } catch {
      // Storage may be unavailable in private browsing.
    }
  }, [watchlist, watchlistReady]);
  const [assetCategory, setAssetCategory] =
    useState<AssetCategory>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState("");
  const [hasMore, setHasMore] = useState(false);

  const [dexBatches, setDexBatches] = useState<
    StockApiResponse["dexBatches"] | null
  >(null);

  const [ticketTab, setTicketTab] =
    useState<"buy" | "sell" | "borrow">("buy");

  const [orderAmount, setOrderAmount] = useState("");
  const [quoteData, setQuoteData] =
    useState<StockQuoteResponse | null>(null);

  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");

  const { address, isConnected, chainId } = useAccount();

  const {
    connectors,
    connect,
    isPending: isConnecting,
  } = useConnect();

  const { disconnect } = useDisconnect();

  const {
    switchChain,
    isPending: isSwitching,
  } = useSwitchChain();

  const publicClient = usePublicClient({
    chainId: base.id,
  });

  const [walletScanRunning, setWalletScanRunning] =
    useState(false);

  const [walletScanProgress, setWalletScanProgress] =
    useState(0);

  const [walletScanChecked, setWalletScanChecked] =
    useState(0);

  const [walletScanErrors, setWalletScanErrors] =
    useState(0);

  const [walletScanResults, setWalletScanResults] =
    useState<WalletHolding[]>([]);

  const [walletScanCompletedAt, setWalletScanCompletedAt] =
    useState("");

  const [walletScanError, setWalletScanError] =
    useState("");

  const [walletScanDone, setWalletScanDone] =
    useState(false);

  /* ====================================================
     LOAD STOCK MARKET DATA
  ==================================================== */

  async function loadStocks() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/stocks", {
        cache: "no-store",
      });

      const data =
        (await response.json()) as StockApiResponse;

      if (
        !response.ok ||
        !data.success ||
        !Array.isArray(data.stocks)
      ) {
        throw new Error(
          data.error || "Unable to load tokenized stocks."
        );
      }

      setStocks(data.stocks);
      setHasMore(data.hasMore === true);
      setDexBatches(data.dexBatches ?? null);

      setUpdatedAt(
        data.updatedAt || new Date().toISOString()
      );

      setSelectedAddress((current) => {
        if (
          current &&
          data.stocks.some(
            (stock) =>
              stock.contract_address.toLowerCase() ===
              current.toLowerCase()
          )
        ) {
          return current;
        }

        const preferredStock = [...data.stocks]
          .filter(
            (stock) =>
              stock.data_availability?.dex_market &&
              finiteValue(stock.market_data?.price_usd) &&
              stock.market_data.price_usd > 0 &&
              finiteValue(stock.market_data?.liquidity_usd) &&
              stock.market_data.liquidity_usd > 0
          )
          .sort(
            (a, b) =>
              (b.market_data.volume_24h_usd ?? 0) -
              (a.market_data.volume_24h_usd ?? 0)
          )[0];

        return preferredStock?.contract_address ||
          data.stocks[0]?.contract_address ||
          "";
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load tokenized stocks."
      );
    } finally {
      setLoading(false);
    }
  }

  /* ====================================================
     REQUEST VERIFIED ON-CHAIN QUOTE
  ==================================================== */

  async function requestStockQuote() {
    if (ticketTab === "borrow") {
      setQuoteError("Borrow integration is not available.");
      return;
    }

    if (!selectedStock) {
      setQuoteError("Select a stock first.");
      return;
    }

    if (!isConnected || !address) {
      setQuoteError(
        "Connect your wallet before requesting a quote."
      );
      return;
    }

    if (chainId !== base.id) {
      setQuoteError(
        "Switch to Base Mainnet before requesting a quote."
      );
      return;
    }

    if (
      !orderAmount.trim() ||
      !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(orderAmount) ||
      !Number.isFinite(Number(orderAmount)) ||
      Number(orderAmount) <= 0
    ) {
      setQuoteError("Enter a valid positive amount.");
      return;
    }

    setQuoteLoading(true);
    setQuoteError("");
    setQuoteData(null);

    try {
      const response = await fetch(
        "/api/tokenized-stocks/quote",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          cache: "no-store",
          body: JSON.stringify({
            contractAddress: selectedStock.contract_address,
            side: ticketTab,
            amount: orderAmount,
          }),
        }
      );

      const data =
        (await response.json()) as StockQuoteResponse;

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to generate a stock quote."
        );
      }

      if (data.chainId !== base.id) {
        throw new Error(
          "The quote did not return Base Mainnet data."
        );
      }

      if (
        data.stockAddress &&
        data.stockAddress.toLowerCase() !==
          selectedStock.contract_address.toLowerCase()
      ) {
        throw new Error(
          "The returned quote asset does not match the selected stock."
        );
      }

      if (data.side && data.side !== ticketTab) {
        throw new Error(
          "The returned quote side does not match your order."
        );
      }

      if (!data.input || !data.output || !data.route) {
        throw new Error(
          "The quote response is incomplete."
        );
      }

      setQuoteData(data);
    } catch (err) {
      setQuoteError(
        err instanceof Error
          ? err.message
          : "Unable to generate a stock quote."
      );
    } finally {
      setQuoteLoading(false);
    }
  }

  /* ====================================================
     WALLET HOLDINGS VERIFICATION
  ==================================================== */

  async function scanWalletHoldings() {
    if (!address || !isConnected) {
      setWalletScanError(
        "Connect a wallet before scanning."
      );
      return;
    }

    if (chainId !== base.id) {
      setWalletScanError(
        "Switch to Base Mainnet before scanning."
      );
      return;
    }

    if (!publicClient) {
      setWalletScanError(
        "Base Mainnet RPC client is unavailable."
      );
      return;
    }

    if (stocks.length === 0) {
      setWalletScanError(
        "Stock data is not loaded yet."
      );
      return;
    }

    setWalletScanRunning(true);
    setWalletScanProgress(0);
    setWalletScanChecked(0);
    setWalletScanErrors(0);
    setWalletScanResults([]);
    setWalletScanCompletedAt("");
    setWalletScanError("");
    setWalletScanDone(false);

    let checked = 0;
    let errors = 0;

    const holdings: WalletHolding[] = [];

    try {
      const batchSize = 8;

      for (
        let start = 0;
        start < stocks.length;
        start += batchSize
      ) {
        const batch = stocks.slice(
          start,
          start + batchSize
        );

        const responses = await Promise.all(
          batch.map(async (stock) => {
            try {
              const balance =
                await publicClient.readContract({
                  address:
                    stock.contract_address as `0x${string}`,
                  abi: balanceOfAbi,
                  functionName: "balanceOf",
                  args: [address],
                });

              return {
                success: true as const,
                stock,
                balance: balance.toString(),
              };
            } catch {
              return {
                success: false as const,
                stock,
              };
            }
          })
        );

        for (const result of responses) {
          if (!result.success) {
            errors++;
            continue;
          }

          checked++;

          if (BigInt(result.balance) > BigInt(0)) {
            holdings.push({
              symbol: result.stock.symbol,
              name: result.stock.name,
              address: result.stock.contract_address,
              rawBalance: result.balance,
            });
          }
        }

        setWalletScanProgress(
          Math.min(start + batch.length, stocks.length)
        );

        setWalletScanChecked(checked);
        setWalletScanErrors(errors);
        setWalletScanResults([...holdings]);
      }

      setWalletScanCompletedAt(
        new Date().toISOString()
      );

      setWalletScanDone(true);
    } catch (err) {
      setWalletScanError(
        err instanceof Error
          ? err.message
          : "Wallet scan failed."
      );
    } finally {
      setWalletScanRunning(false);
    }
  }

  useEffect(() => {
    void loadStocks();
  }, []);

  useEffect(() => {
    setQuoteData(null);
    setQuoteError("");
  }, [selectedAddress, ticketTab]);

  /* ====================================================
     MARKET ANALYTICS
  ==================================================== */

  const filteredStocks = useMemo(() => {
    const query = search.trim().toLowerCase();

    const result = stocks.filter((stock) => {
      const matchesQuery =
        !query ||
        stock.symbol.toLowerCase().includes(query) ||
        stock.name.toLowerCase().includes(query) ||
        stock.contract_address.toLowerCase().includes(query);

      const matchesCoverage =
        coverageFilter === "all" ||
        (coverageFilter === "dex" &&
          stock.data_availability?.dex_market) ||
        (coverageFilter === "nav" &&
          stock.data_availability?.nav) ||
        (coverageFilter === "unmatched" &&
          !stock.data_availability?.dex_market);

      const matchesCategory =
        assetCategory === "all" || (assetCategory === "watchlist" && watchlist.includes(stock.contract_address.toLowerCase())) ||
        (assetCategory === "other" && !isConfirmedEtf(stock)) ||
        (assetCategory === "etf" && isConfirmedEtf(stock)) ||
        (assetCategory === "new" && isNewListing(stock, updatedAt));

      return matchesQuery && matchesCoverage && matchesCategory;
    });

    return [...result].sort((a, b) => {
      if (sort === "symbol") {
        return a.symbol.localeCompare(b.symbol);
      }

      if (sort === "name") {
        return a.name.localeCompare(b.name);
      }

      const av = sortNumber(a, sort);
      const bv = sortNumber(b, sort);

      if (!finiteValue(av)) {
        return finiteValue(bv)
          ? 1
          : a.name.localeCompare(b.name);
      }

      if (!finiteValue(bv)) return -1;

      return (
        (sort === "losers" ? av - bv : bv - av) ||
        a.name.localeCompare(b.name)
      );
    });
  }, [stocks, search, sort, coverageFilter, assetCategory, updatedAt, watchlist]);

  const pageCount = Math.max(
    1,
    Math.ceil(filteredStocks.length / ASSETS_PER_PAGE)
  );

  const currentPage = Math.min(assetPage, pageCount);

  const pageStart =
    (currentPage - 1) * ASSETS_PER_PAGE;

  const visibleStocks = filteredStocks.slice(
    pageStart,
    pageStart + ASSETS_PER_PAGE
  );

  const selectedStock = useMemo(
    () =>
      stocks.find(
        (stock) =>
          stock.contract_address.toLowerCase() ===
          selectedAddress.toLowerCase()
      ) || null,
    [stocks, selectedAddress]
  );

  const listedCount = stocks.length;

  const marketStocks = useMemo(
    () =>
      stocks.filter(
        (stock) => stock.data_availability?.dex_market
      ),
    [stocks]
  );

  const totalDexVolume = marketStocks.reduce(
    (total, stock) =>
      total +
      (finiteValue(stock.market_data?.volume_24h_usd)
        ? stock.market_data.volume_24h_usd
        : 0),
    0
  );

  const totalDexLiquidity = marketStocks.reduce(
    (total, stock) =>
      total +
      (finiteValue(stock.market_data?.liquidity_usd)
        ? stock.market_data.liquidity_usd
        : 0),
    0
  );

  const volumeCount = marketStocks.filter(
    (stock) =>
      finiteValue(stock.market_data?.volume_24h_usd)
  ).length;

  const liquidityCount = marketStocks.filter(
    (stock) =>
      finiteValue(stock.market_data?.liquidity_usd)
  ).length;

  const flatCount = marketStocks.filter(
    (stock) => stock.market_data?.change_24h === 0
  ).length;

  const stocksWithMarketCap = useMemo(
    () =>
      stocks.filter(
        (stock) =>
          finiteValue(stock.market_data?.market_cap_usd) &&
          stock.market_data.market_cap_usd > 0
      ),
    [stocks]
  );

  const mostTraded = [...marketStocks]
    .filter(
      (stock) =>
        finiteValue(stock.market_data?.volume_24h_usd) &&
        stock.market_data.volume_24h_usd > 0
    )
    .sort(
      (a, b) =>
        (b.market_data.volume_24h_usd ?? 0) -
        (a.market_data.volume_24h_usd ?? 0)
    )
    .slice(0, 7);

  const gainers = marketStocks.filter(
    (stock) => (stock.market_data?.change_24h ?? 0) > 0
  ).length;

  const losers = marketStocks.filter(
    (stock) => (stock.market_data?.change_24h ?? 0) < 0
  ).length;

  const breadthCount = gainers + losers + flatCount;

  const navAvailable = stocks.filter(
    (stock) => stock.data_availability?.nav
  ).length;

  const heatmapTiles = useMemo(
    () => buildStockTreemap(stocksWithMarketCap),
    [stocksWithMarketCap]
  );

  const quoteOutputSymbol =
    ticketTab === "buy"
      ? selectedStock?.symbol || "STOCK"
      : "USDC";

  const quoteFeePercent = quoteData?.route
    ? (quoteData.route.fee / 10000).toFixed(2)
    : null;

  /* ====================================================
     PROFESSIONAL MARKET DASHBOARD
  ==================================================== */

  return (
    <main className="min-h-screen bg-[#080f1b] px-3 py-5 text-slate-100 sm:px-6 lg:px-8 lg:py-7">
      <div className="mx-auto max-w-[1740px] space-y-5">

        {/* PAGE HEADER */}

        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-blue-400">
              <Activity className="h-4 w-4" />
              BasePulse AI
              <span className="text-slate-600">/</span>
              Markets
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Tokenized Stocks
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Explore listed equities on Base, compare DEX
              market data and reference NAV, and preview
              on-chain quotes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#101927] px-3 py-2.5 text-xs font-medium text-slate-300">
              <span className="h-2 w-2 rounded-full bg-blue-500" />
              Base Mainnet
              <span className="text-slate-500">8453</span>
            </div>

            <button
              type="button"
              onClick={() => void loadStocks()}
              disabled={
                loading ||
                quoteLoading ||
                walletScanRunning
              }
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  loading ? "animate-spin" : ""
                }`}
              />

              {loading ? "Refreshing..." : "Refresh data"}
            </button>
          </div>
        </header>

        {/* DATA STATUS */}

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#223047] pb-3 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                loading
                  ? "animate-pulse bg-blue-400"
                  : error || hasMore || dexBatches?.partial
                    ? "bg-amber-400"
                    : updatedAt
                      ? "bg-emerald-400"
                      : "bg-slate-600"
              }`}
            />

            <span>
              {loading
                ? "Loading market data"
                : error
                  ? updatedAt
                    ? "Refresh failed. Showing previous data"
                    : "Market data unavailable"
                  : hasMore || dexBatches?.partial
                    ? "Partial market data"
                    : updatedAt
                      ? "Market data retrieved"
                      : "Awaiting market data"}
            </span>

            {updatedAt && (
              <span className="text-slate-500">
                · Updated {formatDateTime(updatedAt)}
              </span>
            )}
          </div>

          <span>Coinbase · DexScreener · Base</span>
        </div>

        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] p-4 text-sm text-rose-300"
          >
            <span>{error}</span>

            <button
              type="button"
              onClick={() => void loadStocks()}
              disabled={
                loading ||
                quoteLoading ||
                walletScanRunning
              }
              className="font-semibold underline underline-offset-4 disabled:opacity-50"
            >
              Try again
            </button>
          </div>
        )}

        {(hasMore || dexBatches?.partial) && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-4 text-xs leading-5 text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />

            <div>
              <p className="font-semibold">
                Market coverage is incomplete
              </p>

              {hasMore && (
                <p>
                  Additional stock listings may not be included
                  because the pagination limit was reached.
                </p>
              )}

              {dexBatches?.partial && (
                <p>
                  {dexBatches.failed} of {dexBatches.total} DEX
                  batches failed. Volume, liquidity and market
                  coverage may be understated.
                </p>
              )}
            </div>
          </div>
        )}

        {/* MARKET OVERVIEW */}

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: "Listed Assets",
              value: updatedAt ? String(listedCount) : "—",
              detail: "Coinbase API listings",
              icon: Building2,
              color: "text-blue-400",
            },
            {
              label: "24h DEX Volume",
              value: volumeCount
                ? formatCompactUsd(totalDexVolume)
                : "—",
              detail: `${volumeCount} assets reporting volume`,
              icon: BarChart3,
              color: "text-cyan-400",
            },
            {
              label: "DEX Liquidity",
              value: liquidityCount
                ? formatCompactUsd(totalDexLiquidity)
                : "—",
              detail: `${liquidityCount} assets reporting liquidity`,
              icon: Activity,
              color: "text-emerald-400",
            },
            {
              label: "Reference NAV Coverage",
              value: updatedAt
                ? `${navAvailable} / ${listedCount}`
                : "—",
              detail: "Matched by contract address",
              icon: ShieldCheck,
              color: "text-violet-400",
            },
          ].map((metric) => {
            const Icon = metric.icon;

            return (
              <div
                key={metric.label}
                className="min-w-0 rounded-2xl border border-[#223047] bg-[#101927] p-4 sm:p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium leading-5 text-slate-400 sm:text-sm">
                    {metric.label}
                  </p>

                  <Icon
                    className={`h-4 w-4 shrink-0 ${metric.color}`}
                  />
                </div>

                <p className="mt-4 break-words text-xl font-semibold tracking-tight tabular-nums text-white sm:text-2xl xl:text-3xl">
                  {metric.value}
                </p>

                <p className="mt-2 text-[11px] leading-4 text-slate-400">
                  {metric.detail}
                </p>
              </div>
            );
          })}
        </section>

        {/* MARKET BREADTH */}

        <section className="flex flex-col gap-4 rounded-xl border border-[#223047] bg-[#101927] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <p className="text-sm font-medium text-slate-200">
              24h Market Breadth
            </p>

            <p className="mt-1 text-[11px] text-slate-500">
              {breadthCount} assets with reported price movement
            </p>
          </div>

          <div className="min-w-0 flex-1 sm:max-w-[490px]">
            {breadthCount > 0 ? (
              <>
                <div className="flex h-2 overflow-hidden rounded-full bg-[#263348]">
                  <div
                    className="bg-emerald-500"
                    style={{
                      width: `${gainers / breadthCount * 100}%`,
                    }}
                  />

                  <div
                    className="bg-slate-500"
                    style={{
                      width: `${flatCount / breadthCount * 100}%`,
                    }}
                  />

                  <div
                    className="bg-rose-500"
                    style={{
                      width: `${losers / breadthCount * 100}%`,
                    }}
                  />
                </div>

                <div className="mt-2 flex flex-wrap justify-between gap-2 text-[11px] font-medium tabular-nums">
                  <span className="text-emerald-400">
                    {gainers} advancing
                  </span>

                  <span className="text-slate-400">
                    {flatCount} unchanged
                  </span>

                  <span className="text-rose-400">
                    {losers} declining
                  </span>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">
                Price-change data unavailable
              </p>
            )}
          </div>

          <p className="text-xs text-slate-400">
            <span className="font-semibold text-white">
              {marketStocks.length}
            </span>{" "}
            DEX-matched assets
          </p>
        </section>

        {/* HEATMAP AND MOST TRADED */}

        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Panel
            title="Market Heatmap"
            subtitle="Reported market capitalization and 24h price movement"
            action={
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-emerald-500" />
                  Gainers
                </span>

                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-rose-500" />
                  Losers
                </span>
              </div>
            }
          >
            <div className="p-3">
              <div className="relative h-[310px] w-full overflow-hidden rounded-lg border border-white/[0.05] bg-[#0a111d] sm:h-[400px]">
                {heatmapTiles.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                    <BarChart3 className="h-8 w-8 text-slate-500" />

                    <p className="mt-3 text-sm text-slate-400">
                      Market-cap heatmap unavailable
                    </p>

                    <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">
                      Missing market-cap values are not estimated.
                    </p>
                  </div>
                ) : (
                  heatmapTiles.map((tile) => {
                    const stock = tile.stock;

                    const change =
                      stock.market_data.change_24h;

                    const selected =
                      selectedAddress.toLowerCase() ===
                      stock.contract_address.toLowerCase();

                    const intensity =
                      change == null
                        ? 0
                        : Math.min(Math.abs(change) / 5, 1);

                    const backgroundColor =
                      change == null || change === 0
                        ? "rgba(113,113,122,0.22)"
                        : change > 0
                          ? `rgba(16,185,129,${0.16 + intensity * 0.48})`
                          : `rgba(239,68,68,${0.16 + intensity * 0.48})`;

                    const borderColor =
                      change == null || change === 0
                        ? "rgba(161,161,170,0.25)"
                        : change > 0
                          ? "rgba(52,211,153,0.35)"
                          : "rgba(248,113,113,0.35)";

                    return (
                      <button
                        key={stock.contract_address}
                        type="button"
                        disabled={quoteLoading}
                        aria-pressed={selected}
                        onClick={() =>
                          setSelectedAddress(
                            stock.contract_address
                          )
                        }
                        title={`${stock.name} | Market cap: ${formatUsd(stock.market_data.market_cap_usd)} | Price: ${formatUsd(stock.market_data.price_usd)} | 24h: ${formatPercent(change)}`}
                        className={`absolute flex flex-col items-center justify-center overflow-hidden border p-1 text-center transition hover:z-10 hover:brightness-125 ${
                          selected
                            ? "z-20 ring-2 ring-inset ring-blue-400"
                            : ""
                        }`}
                        style={{
                          left: `${tile.x}%`,
                          top: `${tile.y}%`,
                          width: `${tile.width}%`,
                          height: `${tile.height}%`,
                          backgroundColor,
                          borderColor,
                        }}
                      >
                        {stock.icon_url &&
                          tile.width > 9 &&
                          tile.height > 18 && (
                            <img
                              src={stock.icon_url}
                              alt=""
                              className="mb-1 h-5 w-5 rounded-full object-cover sm:h-7 sm:w-7"
                            />
                          )}

                        <span className="max-w-full truncate text-[11px] font-bold text-white sm:text-xs">
                          {stock.symbol}
                        </span>

                        {tile.width > 8 &&
                          tile.height > 15 && (
                            <span
                              className={`mt-1 text-xs font-semibold ${
                                change == null || change === 0
                                  ? "text-slate-300"
                                  : change > 0
                                    ? "text-emerald-200"
                                    : "text-red-200"
                              }`}
                            >
                              {formatPercent(change)}
                            </span>
                          )}

                        {tile.width > 12 &&
                          tile.height > 22 && (
                            <span className="mt-1 max-w-full truncate text-[11px] text-white/70">
                              {formatUsd(
                                stock.market_data.price_usd
                              )}
                            </span>
                          )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  {heatmapTiles.length} assets with reported
                  market cap
                </span>
                <span>Tile size = Market cap</span>
                <span>Color = 24h change</span>
              </div>
            </div>
          </Panel>

          <Panel
            title="Most Traded"
            subtitle="Ranked by reported 24h DEX volume"
            action={
              <TrendingUp className="h-4 w-4 text-blue-400" />
            }
          >
            <div className="divide-y divide-white/[0.05]">
              {mostTraded.length === 0 && (
                <p className="p-4 text-xs text-slate-500">
                  {loading
                    ? "Loading market data..."
                    : "No volume data available."}
                </p>
              )}

              {mostTraded.map((stock, index) => {
                const selected =
                  selectedAddress.toLowerCase() ===
                  stock.contract_address.toLowerCase();

                return (
                  <button
                    key={stock.contract_address}
                    type="button"
                    disabled={quoteLoading}
                    aria-pressed={selected}
                    onClick={() =>
                      setSelectedAddress(
                        stock.contract_address
                      )
                    }
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition ${
                      selected
                        ? "bg-blue-500/[0.08]"
                        : "hover:bg-white/[0.035]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-4 text-[11px] text-slate-500">
                        {index + 1}
                      </span>

                      <StockLogo stock={stock} />

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {stock.symbol}
                        </p>

                        <p className="truncate text-[11px] text-slate-500">
                          {stock.name}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-xs font-medium tabular-nums">
                        {formatCompactUsd(
                          stock.market_data.volume_24h_usd
                        )}
                      </p>

                      <p
                        className={`mt-1 text-[11px] tabular-nums ${changeColor(
                          stock.market_data.change_24h
                        )}`}
                      >
                        {formatPercent(
                          stock.market_data.change_24h
                        )}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </Panel>
        </div>

        {/* ASSET EXPLORER AND TRADING TERMINAL */}

        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="contents xl:block xl:min-w-0 xl:space-y-5">
            <StockPriceHistory
  stock={selectedStock}
/>
<Panel
              title="Asset Explorer"
              subtitle="Compare tokenized equities across DEX markets"
              action={
                <a
                  href="#stock-trade"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-blue-500/20 bg-blue-500/[0.08] px-3 py-2 text-xs font-medium text-blue-300 hover:bg-blue-500/15"
                >
                  Quote
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              }
            >
              <div className="space-y-3 px-4 py-4 sm:px-5">

  <div className="rounded-xl border border-white/[0.08] bg-[#0b1320] p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs font-semibold text-slate-300">
        Asset Categories
      </p>

      <span className="text-[11px] text-slate-500">
        Base Mainnet
      </span>
    </div>

    <div className="mt-3 flex flex-wrap gap-2">
      {([
        ["all", "All Assets", stocks.length], ["watchlist", "Watchlist", stocks.filter(stock => watchlist.includes(stock.contract_address.toLowerCase())).length],
        ["other", "Stocks & Other", stocks.filter(stock => !isConfirmedEtf(stock)).length],
        ["etf", "iShares ETFs", stocks.filter(isConfirmedEtf).length],
        ["new", "New Listings", stocks.filter(stock => isNewListing(stock, updatedAt)).length],
      ] as const).map(([key, label, count]) => (
        <button
          key={key}
          type="button"
          aria-pressed={assetCategory === key}
          onClick={() => {
            setAssetCategory(key);
            setAssetPage(1);
          }}
          className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
            assetCategory === key
              ? "border-blue-500/40 bg-blue-500/15 text-blue-200"
              : "border-white/[0.06] text-slate-400 hover:bg-white/[0.04] hover:text-white"
          }`}
        >
          {label}
          <span className="ml-2 tabular-nums opacity-70">
            {count}
          </span>
        </button>
      ))}
    </div>

    <p className="mt-3 text-[11px] leading-5 text-slate-500">
      ETF category covers the 11 confirmed iShares listings.
      New listings use verified first-mint dates within the
      last 30 days. Unknown dates are excluded.
    </p>
  </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />

                    <input
                      aria-label="Search stocks"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setAssetPage(1);
                      }}
                      placeholder="Search ticker, company or contract"
                      className="w-full rounded-lg border border-[#2a384d] bg-[#0a111d] py-2.5 pl-10 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-500"
                    />
                  </div>

                  <div className="relative shrink-0">
                    <ArrowDownUp className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />

                    <select
                      aria-label="Sort stocks"
                      value={sort}
                      onChange={(event) => {
                        setSort(
                          event.target.value as SortOption
                        );

                        setAssetPage(1);
                      }}
                      className="w-full rounded-lg border border-[#2a384d] bg-[#0a111d] py-2.5 pl-10 pr-3 text-sm text-slate-200 outline-none focus:border-blue-500 sm:w-48"
                    >
                      <option value="volume">
                        24h Volume
                      </option>

                      <option value="liquidity">
                        Liquidity
                      </option>

                      <option value="marketCap">
                        Market Cap
                      </option>

                      <option value="gainers">
                        Top Gainers
                      </option>

                      <option value="losers">
                        Top Losers
                      </option>

                      <option value="price">
                        Highest Price
                      </option>

                      <option value="name">
                        Name A-Z
                      </option>

                      <option value="symbol">
                        Ticker A-Z
                      </option>

                      <option value="supply">
                        Token Supply
                      </option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ["all", "All Assets", listedCount],
                        ["dex", "DEX Data", marketStocks.length],
                        ["nav", "NAV Data", navAvailable],
                        [
                          "unmatched",
                          "No DEX Match",
                          listedCount - marketStocks.length,
                        ],
                      ] as const
                    ).map(([key, label, count]) => (
                      <button
                        type="button"
                        key={key}
                        aria-pressed={
                          coverageFilter === key
                        }
                        onClick={() => {
                          setCoverageFilter(key);
                          setAssetPage(1);
                        }}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                          coverageFilter === key
                            ? "border-blue-500/35 bg-blue-500/15 text-blue-200"
                            : "border-transparent text-slate-400 hover:bg-white/[0.05] hover:text-white"
                        }`}
                      >
                        {label}

                        <span className="ml-1 tabular-nums opacity-70">
                          {count}
                        </span>
                      </button>
                    ))}
                  </div>

                  <span className="text-xs text-slate-500">
                    {filteredStocks.length} matching
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto border-y border-white/[0.07]">
                <table className="w-full min-w-[900px] text-left text-xs">
                  <thead className="bg-[#0b1320] text-[11px] font-medium text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">
                        Asset
                      </th>

                      {[
                        "DEX Price",
                        "24h Change",
                        "NAV",
                        "24h Volume",
                        "Liquidity",
                        "Market Cap",
                      ].map((column) => (
                        <th
                          key={column}
                          className="whitespace-nowrap px-3 py-3 text-right font-medium"
                        >
                          {column}
                        </th>
                      ))}

                      <th className="px-3 py-3 font-medium">
                        Coverage
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-white/[0.05]">
                    {visibleStocks.map((stock) => {
                      const selected =
                        stock.contract_address.toLowerCase() ===
                        selectedAddress.toLowerCase();

                      const market = stock.market_data;

                      return (
                        <tr
                          key={stock.contract_address}
                          className={`transition ${
                            selected
                              ? "bg-blue-500/[0.09]"
                              : "hover:bg-white/[0.025]"
                          }`}
                        >
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              disabled={quoteLoading}
                              aria-pressed={selected}
                              onClick={() =>
                                setSelectedAddress(
                                  stock.contract_address
                                )
                              }
                              className="flex w-full min-w-[145px] max-w-[220px] items-center gap-3 rounded-lg text-left disabled:opacity-70"
                            >
                              <StockLogo stock={stock} />

                              <span className="min-w-0">
                                <span
                                  className={`block truncate text-sm font-semibold ${
                                    selected
                                      ? "text-blue-300"
                                      : "text-slate-100"
                                  }`}
                                >
                                  {stock.symbol}
                                </span>

                                <span
                                  title={stock.name}
                                  className="mt-0.5 block truncate text-[11px] text-slate-400"
                                >
                                  {stock.name}
                                </span>
                              </span>
                            </button>
                          </td>

                          <td className="whitespace-nowrap px-3 py-3 text-right font-medium tabular-nums text-slate-200">
                            {tableUsd(market?.price_usd)}
                          </td>

                          <td
                            className={`whitespace-nowrap px-3 py-3 text-right font-medium tabular-nums ${changeColor(
                              market?.change_24h
                            )}`}
                          >
                            {finiteValue(market?.change_24h)
                              ? formatPercent(
                                  market.change_24h
                                )
                              : "—"}
                          </td>

                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-blue-300">
                            {tableUsd(stock.nav_price)}
                          </td>

                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-slate-300">
                            {tableUsd(
                              market?.volume_24h_usd,
                              true
                            )}
                          </td>

                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-slate-300">
                            {tableUsd(
                              market?.liquidity_usd,
                              true
                            )}
                          </td>

                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-slate-300">
                            {tableUsd(
                              market?.market_cap_usd,
                              true
                            )}
                          </td>

                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1">
                              <CoveragePill
                                available={Boolean(
                                  stock.data_availability
                                    ?.dex_market
                                )}
                                label="DEX"
                              />

                              <CoveragePill
                                available={Boolean(
                                  stock.data_availability?.nav
                                )}
                                label="NAV"
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {visibleStocks.length === 0 && (
                      <tr>
                        <td
                          colSpan={8}
                          className="px-5 py-16 text-center text-sm text-slate-400"
                        >
                          {loading
                            ? "Loading listed assets..."
                            : "No assets match your search."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* PAGINATION */}

              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <p className="text-xs text-slate-400">
                  {filteredStocks.length
                    ? `${pageStart + 1}-${Math.min(
                        pageStart + ASSETS_PER_PAGE,
                        filteredStocks.length
                      )} of ${filteredStocks.length}`
                    : "0 assets"}

                  <span className="ml-3 text-slate-500">
                    — = Unavailable
                  </span>
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous page"
                    disabled={currentPage <= 1}
                    onClick={() =>
                      setAssetPage(currentPage - 1)
                    }
                    className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/[0.06] disabled:opacity-30"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  <span className="text-xs tabular-nums text-slate-400">
                    {currentPage} / {pageCount}
                  </span>

                  <button
                    type="button"
                    aria-label="Next page"
                    disabled={currentPage >= pageCount}
                    onClick={() =>
                      setAssetPage(currentPage + 1)
                    }
                    className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/[0.06] disabled:opacity-30"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <p className="border-t border-white/[0.05] px-4 py-3 text-[11px] leading-5 text-slate-400">
                Select an asset to inspect its contract or
                request a quote. NAV is a reference value,
                not an executable DEX price.
              </p>
            </Panel>
          
<div className="order-3 grid min-w-0 items-start gap-5 2xl:grid-cols-2">
          <Panel
            title="Wallet Holdings"
            subtitle="Verify token balances directly on Base Mainnet"
            action={
              <ShieldCheck className="h-4 w-4 text-blue-400" />
            }
          >
            <div className="space-y-4 p-4">
              {!isConnected ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-white/[0.06] bg-[#0b1320] p-4">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <Wallet className="h-4 w-4 text-blue-400" />

                      Connect Your Wallet
                    </p>

                    <p className="mt-2 text-xs leading-5 text-slate-400">
                      Connect a wallet to verify your
                      tokenized stock balances on Base.
                    </p>
                  </div>

                  {connectors.map((connector) => (
                    <button
                      key={connector.uid}
                      type="button"
                      disabled={isConnecting}
                      onClick={() => connect({ connector })}
                      className="w-full rounded-xl border border-blue-500/20 bg-blue-500/[0.08] px-3 py-3 text-sm font-medium text-blue-300 hover:bg-blue-500/[0.14] disabled:opacity-50"
                    >
                      {isConnecting
                        ? "Connecting..."
                        : `Connect ${connector.name}`}
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-white/[0.06] bg-[#0b1320] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-400">
                        Connected Wallet
                      </span>

                      <span className="text-xs text-emerald-400">
                        Connected
                      </span>
                    </div>

                    <p className="mt-3 break-all font-mono text-xs text-slate-300">
                      {address}
                    </p>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-400">
                        Network:{" "}
                        {chainId === base.id
                          ? "Base Mainnet"
                          : `Chain ${chainId ?? "Unknown"}`}
                      </span>

                      <button
                        type="button"
                        onClick={() => disconnect()}
                        className="text-xs text-slate-400 underline hover:text-white"
                      >
                        Disconnect
                      </button>
                    </div>
                  </div>

                  {chainId !== base.id ? (
                    <button
                      type="button"
                      disabled={isSwitching}
                      onClick={() =>
                        switchChain({ chainId: base.id })
                      }
                      className="w-full rounded-xl border border-amber-500/20 bg-amber-500/[0.08] px-3 py-3 text-sm font-semibold text-amber-300 disabled:opacity-50"
                    >
                      {isSwitching
                        ? "Switching Network..."
                        : "Switch to Base Mainnet"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void scanWalletHoldings()
                      }
                      disabled={
                        walletScanRunning ||
                        loading ||
                        stocks.length === 0
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${
                          walletScanRunning
                            ? "animate-spin"
                            : ""
                        }`}
                      />

                      {walletScanRunning
                        ? "Scanning Balances..."
                        : `Scan ${stocks.length} Stock Balances`}
                    </button>
                  )}

                  {(walletScanRunning || walletScanDone) && (
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs text-slate-400">
                        <span>Scan Progress</span>

                        <span>
                          {walletScanProgress} / {stocks.length}
                        </span>
                      </div>

                      <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="h-full rounded-full bg-blue-500 transition-all"
                          style={{
                            width: `${
                              stocks.length
                                ? walletScanProgress /
                                  stocks.length *
                                  100
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Metric
                      label="Checked"
                      value={String(walletScanChecked)}
                      detail="Successful calls"
                    />

                    <Metric
                      label="Positive Holdings"
                      value={String(
                        walletScanResults.length
                      )}
                      accent="text-emerald-400"
                      detail="Non-zero balances"
                    />

                    <Metric
                      label="Zero Balances"
                      value={String(
                        Math.max(
                          0,
                          walletScanChecked -
                            walletScanResults.length
                        )
                      )}
                    />

                    <Metric
                      label="RPC Errors"
                      value={String(walletScanErrors)}
                      accent={
                        walletScanErrors > 0
                          ? "text-amber-300"
                          : "text-slate-300"
                      }
                    />
                  </div>

                  {walletScanError && (
                    <p className="rounded-xl border border-red-500/20 bg-red-500/[0.06] p-3 text-xs text-red-300">
                      {walletScanError}
                    </p>
                  )}

                  {walletScanDone && (
                    <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/[0.04] p-3">
                      <p className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                        <CheckCircle2 className="h-4 w-4" />

                        Scan Completed
                      </p>

                      <p className="mt-2 text-xs text-slate-400">
                        {walletScanChecked} contracts checked
                        successfully. {walletScanErrors} calls
                        failed.
                      </p>

                      <p className="mt-1 text-[11px] text-slate-500">
                        Completed:{" "}
                        {formatDateTime(
                          walletScanCompletedAt
                        )}
                      </p>
                    </div>
                  )}

                  {walletScanResults.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-400">
                        Detected Holdings
                      </p>

                      <div className="max-h-64 space-y-2 overflow-y-auto">
                        {walletScanResults.map((holding) => (
                          <div
                            key={holding.address}
                            className="rounded-xl border border-white/[0.06] bg-[#0b1320] p-3"
                          >
                            <div className="flex justify-between gap-2">
                              <p className="text-sm font-semibold">
                                {holding.symbol}
                              </p>

                              <span className="text-xs text-emerald-400">
                                Balance Detected
                              </span>
                            </div>

                            <p className="mt-1 text-xs text-slate-400">
                              {holding.name}
                            </p>

                            <p className="mt-2 break-all font-mono text-xs text-slate-300">
                              Raw balance: {holding.rawBalance}
                            </p>

                            <a
                              href={`https://basescan.org/address/${holding.address}`}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2 inline-flex items-center gap-1 text-xs text-blue-400"
                            >
                              View Contract

                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] leading-5 text-slate-500">
                    Balances are raw on-chain balanceOf
                    results. B20 multiplier and decimal
                    normalization are not applied. USD
                    valuation is not inferred from NAV or
                    DEX prices.
                  </p>
                </>
              )}
            </div>
          </Panel>

          {/* CREDIT LEDGER */}

          <Panel
            title="Credit Ledger"
            subtitle="Aave and Morpho collateral market coverage"
            action={
              <span className="rounded-md border border-amber-500/20 bg-amber-500/[0.06] px-2 py-1 text-[10px] text-amber-300">
                Integration Pending
              </span>
            }
          >
            <div className="space-y-4 p-4">
              <div className="grid grid-cols-2 gap-2">
                <Metric
                  label="Stock Collateral"
                  value="Unavailable"
                  detail="No linked position feed"
                />

                <Metric
                  label="USDC Supplied"
                  value="Unavailable"
                  detail="Lending data not connected"
                />

                <Metric
                  label="Borrow APR"
                  value="Unavailable"
                  detail="No verified rate source"
                />

                <Metric
                  label="Maximum LTV"
                  value="Unavailable"
                  detail="Risk parameters not verified"
                />
              </div>

              <div className="overflow-x-auto rounded-lg border border-white/[0.06]">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead className="bg-[#0b1320] text-slate-400">
                    <tr>
                      {[
                        "Protocol",
                        "Asset",
                        "Max LTV",
                        "Borrow APR",
                        "Supplied",
                      ].map((label) => (
                        <th
                          key={label}
                          className="px-3 py-3 font-medium"
                        >
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {["Aave", "Morpho"].map((protocol) => (
                      <tr
                        key={protocol}
                        className="border-t border-white/[0.06] text-slate-400"
                      >
                        <td className="px-3 py-3 font-semibold text-white">
                          {protocol}
                        </td>

                        <td className="px-3 py-3">
                          Tokenized Stocks
                        </td>

                        <td className="px-3 py-3">
                          Unavailable
                        </td>

                        <td className="px-3 py-3">
                          Unavailable
                        </td>

                        <td className="px-3 py-3">
                          Unavailable
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="flex items-start gap-2 text-[11px] leading-5 text-slate-500">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />

                Lending markets, collateral eligibility, LTV
                and borrow rates require separate verified
                protocol data. A stock listing does not imply
                lending availability.
              </p>
            </div>
          </Panel>
        </div>
</div>

          {/* TRADE TICKET */}

          <aside id="stock-trade" className="order-2 min-w-0 scroll-mt-28 space-y-5 xl:order-none xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7rem)] xl:overflow-y-auto xl:pr-1 [scrollbar-width:thin]"
          >
            <Panel
              title="Trade Ticket"
              subtitle="On-chain quote preview"
              action={
                <Lock className="h-4 w-4 text-slate-500" />
              }
            >
              <div className="grid grid-cols-3 gap-1 border-b border-white/[0.06] p-3">
                {(
                  ["buy", "sell", "borrow"] as const
                ).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    disabled={quoteLoading}
                    aria-pressed={ticketTab === tab}
                    onClick={() => {
                      setTicketTab(tab);
                      setOrderAmount("");
                      setQuoteData(null);
                      setQuoteError("");
                    }}
                    className={`rounded-lg px-2 py-2 text-xs font-medium capitalize transition ${
                      ticketTab === tab
                        ? "bg-blue-500/15 text-blue-300"
                        : "text-slate-500 hover:bg-white/[0.04] hover:text-slate-300"
                    }`}
                  >
                    {tab === "borrow" ? "Borrow USDC" : tab}
                  </button>
                ))}
              </div>

              <div className="space-y-4 p-4">
                <div>
                  <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Selected Asset
                  </p>

                  <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0b1320] p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {selectedStock ? (
                        <StockLogo stock={selectedStock} />
                      ) : (
                        <Building2 className="h-7 w-7 text-slate-500" />
                      )}

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {selectedStock?.symbol ||
                            "Select Asset"}
                        </p>

                        <p className="truncate text-[11px] text-slate-500">
                          {selectedStock?.name ||
                            "No asset selected"}
                        </p>
                      </div>
                    </div>

                    <span className="text-[11px] text-blue-400">
                      Base
                    </span>
                  </div>
                </div>

                {ticketTab === "borrow" ? (
                  <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.05] p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                      <Lock className="h-4 w-4" />
                      Borrow Unavailable
                    </div>

                    <p className="mt-2 text-[11px] leading-5 text-slate-400">
                      Verified tokenized stock collateral
                      eligibility, protocol risk parameters
                      and lending routes are not yet integrated.
                      Borrowing remains disabled.
                    </p>
                  </div>
                ) : (
                  <>
                    <div>
                      <label
                        htmlFor="stock-order-amount"
                        className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-slate-400"
                      >
                        {ticketTab === "buy"
                          ? "USDC Amount to Spend"
                          : "Stock Amount to Sell"}
                      </label>

                      <div className="rounded-xl border border-white/[0.08] bg-[#0b1320] p-4">
                        <div className="flex items-center gap-2">
                          <input
                            id="stock-order-amount"
                            type="number"
                            min="0"
                            step="any"
                            disabled={quoteLoading}
                            value={orderAmount}
                            onChange={(event) => {
                              setOrderAmount(
                                event.target.value
                              );

                              setQuoteData(null);
                              setQuoteError("");
                            }}
                            placeholder="0.00"
                            className="min-w-0 flex-1 bg-transparent text-2xl font-semibold text-white outline-none placeholder:text-slate-600"
                          />

                          <span className="shrink-0 rounded-md bg-white/[0.06] px-2 py-1 text-xs text-slate-400">
                            {ticketTab === "buy"
                              ? "USDC"
                              : selectedStock?.symbol ||
                                "STOCK"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3 rounded-xl border border-white/[0.06] bg-[#0b1320] p-3">
                      <DetailRow
                        label="Market reference price"
                        value={formatUsd(
                          selectedStock?.market_data?.price_usd
                        )}
                      />

                      <DetailRow
                        label="Estimated receive"
                        value={
                          quoteData?.output ? (
                            <span className="text-emerald-300">
                              {quoteData.output.amount}{" "}
                              {quoteOutputSymbol}
                            </span>
                          ) : (
                            "Unavailable"
                          )
                        }
                      />

                      <DetailRow
                        label="Minimum receive"
                        value={
                          quoteData?.output
                            ? `${quoteData.output.minimumAmount} ${quoteOutputSymbol}`
                            : "Unavailable"
                        }
                      />

                      <DetailRow
                        label="Slippage tolerance"
                        value={
                          quoteData?.slippagePercent
                            ? `${quoteData.slippagePercent}%`
                            : "Not quoted"
                        }
                      />

                      <DetailRow
                        label="Route"
                        value={
                          quoteData?.route?.protocol ||
                          "Not available"
                        }
                      />

                      <DetailRow
                        label="Pool fee tier"
                        value={
                          quoteFeePercent
                            ? `${quoteFeePercent}%`
                            : "Unavailable"
                        }
                      />

                      {quoteData?.route?.poolAddress && (
                        <div className="border-t border-white/[0.06] pt-3">
                          <p className="text-[11px] text-slate-500">
                            Quoted Pool
                          </p>

                          <a
                            href={`https://basescan.org/address/${quoteData.route.poolAddress}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-xs text-blue-400"
                          >
                            {shortenAddress(
                              quoteData.route.poolAddress
                            )}

                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      )}
                    </div>

                    {quoteError && (
                      <div className="rounded-lg border border-red-500/20 bg-red-500/[0.06] p-3 text-xs text-red-300">
                        {quoteError}
                      </div>
                    )}

                    {quoteData?.warning && (
                      <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.05] p-3 text-xs text-amber-300">
                        {quoteData.warning}
                      </div>
                    )}

                    {!isConnected && (
                      <p className="text-xs text-amber-300">
                        Connect your wallet to request a quote.
                      </p>
                    )}

                    {isConnected && chainId !== base.id && (
                      <p className="text-xs text-amber-300">
                        Switch your wallet to Base Mainnet.
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => void requestStockQuote()}
                      disabled={
                        quoteLoading ||
                        !selectedStock ||
                        !isConnected ||
                        chainId !== base.id ||
                        !orderAmount.trim()
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${
                          quoteLoading
                            ? "animate-spin"
                            : ""
                        }`}
                      />

                      {quoteLoading
                        ? "Getting On-chain Quote..."
                        : ticketTab === "buy"
                          ? "Get Buy Quote"
                          : "Get Sell Quote"}
                    </button>

                    {quoteData && (
                      <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/[0.04] p-3">
                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                          <CheckCircle2 className="h-4 w-4" />

                          On-chain Quote Received
                        </div>

                        <p className="mt-2 text-[11px] leading-5 text-slate-400">
                          Quote preview only. No token
                          approval, wallet signature or
                          transaction has been requested.
                        </p>

                        <div className="mt-3 space-y-2">
                          <DetailRow
                            label="Coinbase listing verified"
                            value={
                              quoteData.verifiedCoinbaseListing
                                ? "Yes"
                                : "Not confirmed"
                            }
                          />

                          <DetailRow
                            label="Base contracts verified"
                            value={
                              quoteData.verifiedBaseContracts
                                ? "Yes"
                                : "Not confirmed"
                            }
                          />

                          <DetailRow
                            label="Execution enabled"
                            value="No"
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </Panel>

            {/* SELECTED ASSET DETAILS */}

            <Panel
              title="Asset Details"
              subtitle="Market data, NAV and contract metadata"
              action={
  <button
    type="button"
    disabled={!selectedStock}
    aria-pressed={
      selectedStock
        ? watchlist.includes(
            selectedStock.contract_address.toLowerCase()
          )
        : false
    }
    onClick={() => {
      if (!selectedStock) return;

      const contract =
        selectedStock.contract_address.toLowerCase();

      setWatchlist(current =>
        current.includes(contract)
          ? current.filter(item => item !== contract)
          : [...current, contract]
      );
    }}
    className="rounded-lg border border-blue-500/20 bg-blue-500/[0.08] px-3 py-2 text-xs font-medium text-blue-300 transition hover:bg-blue-500/15 disabled:opacity-40"
  >
    {selectedStock &&
    watchlist.includes(selectedStock.contract_address.toLowerCase())
      ? "Saved"
      : "+ Watchlist"}
  </button>
}
            >
              {selectedStock ? (
                <div className="space-y-4 p-4">
                  <div className="flex items-center gap-3">
                    <StockLogo
                      stock={selectedStock}
                      size="h-12 w-12"
                    />

                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold">
                        {selectedStock.name}
                      </h3>

                      <p className="mt-1 text-xs text-slate-500">
                        {selectedStock.symbol}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Metric
                      label="DEX Price"
                      value={formatUsd(
                        selectedStock.market_data?.price_usd
                      )}
                    />

                    <Metric
                      label="24h Change"
                      value={formatPercent(
                        selectedStock.market_data?.change_24h
                      )}
                      accent={changeColor(
                        selectedStock.market_data?.change_24h
                      )}
                    />

                    <Metric
                      label="24h Volume"
                      value={formatCompactUsd(
                        selectedStock.market_data
                          ?.volume_24h_usd
                      )}
                    />

                    <Metric
                      label="Liquidity"
                      value={formatCompactUsd(
                        selectedStock.market_data
                          ?.liquidity_usd
                      )}
                    />
                  </div>

                  <div className="rounded-xl border border-blue-500/20 bg-blue-500/[0.04] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-400">
                        Coinbase Reference NAV
                      </p>

                      <span className="rounded-full bg-blue-500/10 px-2 py-1 text-[10px] text-blue-300">
                        Reference Only
                      </span>
                    </div>

                    <p className="mt-3 text-2xl font-semibold tabular-nums">
                      {formatUsd(selectedStock.nav_price)}
                    </p>

                    <p className="mt-2 text-[11px] leading-5 text-slate-500">
                      NAV is a reference total-return value,
                      not an executable market price or
                      guaranteed trade price.
                    </p>

                    {formatDateTime(
                      selectedStock.nav_price_updated_at
                    ) && (
                      <p className="mt-2 text-[11px] text-slate-500">
                        Updated:{" "}
                        {formatDateTime(
                          selectedStock.nav_price_updated_at
                        )}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-3">
                      {selectedStock.nav_feed_address && (
                        <a
                          href={`https://basescan.org/address/${selectedStock.nav_feed_address}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-blue-400"
                        >
                          NAV Feed

                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}

                      {selectedStock.market_data
                        ?.pair_address && (
                        <a
                          href={`https://dexscreener.com/base/${selectedStock.market_data.pair_address}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-blue-400"
                        >
                          DEX Pair

                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <DetailRow
                      label="Token Supply"
                      value={formatSupply(
                        selectedStock.total_supply
                      )}
                    />

                    <DetailRow
                      label="Decimals"
                      value={
                        selectedStock.decimals ??
                        "Unavailable"
                      }
                    />

                    <DetailRow
                      label="Multiplier"
                      value={
                        selectedStock.multiplier ??
                        "Unavailable"
                      }
                    />

                    <p className="text-[11px] leading-5 text-slate-400">
                      Token quantities are not necessarily
                      equivalent to underlying share quantities.
                    </p>

                    <DetailRow
                      label="Network"
                      value="Base Mainnet"
                    />
                  </div>

                  <div className="rounded-xl border border-white/[0.07] bg-[#0a111d] p-3">
                    <p className="mb-2 text-xs text-slate-500">
                      Contract Address
                    </p>

                    <p className="break-all font-mono text-[11px] text-slate-300">
                      {selectedStock.contract_address}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-3">
                      <a
                        href={`https://basescan.org/address/${selectedStock.contract_address}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-blue-400"
                      >
                        View on BaseScan

                        <ExternalLink className="h-3 w-3" />
                      </a>

                      <button
                        type="button"
                        onClick={() =>
                          void navigator.clipboard.writeText(
                            selectedStock.contract_address
                          )
                        }
                        className="text-xs text-slate-400 hover:text-white"
                      >
                        Copy Address
                      </button>
                    </div>
                  </div>

                  <div className="rounded-lg border border-emerald-500/15 bg-emerald-500/[0.04] p-3">
                    <p className="flex items-center gap-2 text-xs font-medium text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />

                      Coinbase API Listing Match
                    </p>

                    <p className="mt-2 text-[11px] leading-5 text-slate-400">
                      This contract matches a Coinbase API
                      listing. This is not an independent
                      audit or a guarantee of trading safety.
                    </p>
                  </div>

                  {selectedStock.isin && (
                    <DetailRow
                      label="ISIN"
                      value={selectedStock.isin}
                    />
                  )}

                  {selectedStock.description && (
  <details className="rounded-xl border border-white/[0.07] bg-[#0b1320] p-3">
    <summary className="cursor-pointer text-xs font-semibold text-slate-300 transition hover:text-blue-400">
      Asset Description
    </summary>

    <p className="mt-3 max-h-60 overflow-y-auto pr-2 text-[11px] leading-5 text-slate-400">
      {selectedStock.description}
    </p>
  </details>
)}

                  <div className="rounded-lg border border-amber-500/15 bg-amber-500/[0.04] p-3">
                    <p className="flex items-center gap-2 text-xs font-medium text-amber-300">
                      <Info className="h-4 w-4" />

                      Trading Status Not Confirmed
                    </p>

                    <p className="mt-2 text-[11px] leading-5 text-slate-400">
                      A live DEX route and sufficient liquidity
                      must be checked separately before trading
                      is enabled.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-slate-500">
                  Select a stock to inspect its details.
                </div>
              )}
            </Panel>
          </aside>
        </div>

        

        

        {/* MARKET COVERAGE AND DATA METHODOLOGY */}

        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
          <Panel
            title="Market Coverage"
            subtitle="Data availability from connected sources"
          >
            <div className="grid grid-cols-2 gap-3 p-4">
              <Metric
                label="DEX Market Data"
                value={`${marketStocks.length} / ${listedCount}`}
                detail="DexScreener matches"
              />

              <Metric
                label="NAV Available"
                value={`${navAvailable} / ${listedCount}`}
                detail="Coinbase NAV feeds"
              />

              <Metric
                label="DEX Coverage Gap"
                value={String(
                  Math.max(
                    0,
                    listedCount - marketStocks.length
                  )
                )}
                detail="Without matched DEX data"
              />

              <Metric
                label="Network"
                value="Base"
                detail="Chain ID 8453"
              />
            </div>
          </Panel>

          <Panel
            title="Data Sources & Methodology"
            subtitle="Connected sources and data interpretation"
            action={
              <Info className="h-4 w-4 text-slate-500" />
            }
          >
            <div className="space-y-4 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  {
                    title: "Coinbase Tokenized Stocks API",
                    value: String(listedCount),
                    detail: "Listed stock records",
                    color: "bg-blue-400",
                    description:
                      "Provides stock names, symbols, contract addresses and token metadata.",
                  },
                  {
                    title: "Coinbase NAV Feeds",
                    value: `${navAvailable} / ${listedCount}`,
                    detail: "Reference NAV coverage",
                    color: "bg-violet-400",
                    description:
                      "Provides reference NAV where a matching feed is available.",
                  },
                  {
                    title: "DexScreener",
                    value: `${marketStocks.length} / ${listedCount}`,
                    detail: "Matched DEX records",
                    color: "bg-emerald-400",
                    description:
                      "Provides reported prices, volume, liquidity and market data.",
                  },
                ].map((source) => (
                  <div
                    key={source.title}
                    className="rounded-xl border border-white/[0.06] bg-[#0b1320] p-3"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${source.color}`}
                      />

                      <p className="text-xs font-semibold text-slate-200">
                        {source.title}
                      </p>
                    </div>

                    <p className="mt-3 text-xl font-semibold tabular-nums">
                      {source.value}
                    </p>

                    <p className="mt-1 text-[11px] text-slate-500">
                      {source.detail}
                    </p>

                    <p className="mt-3 text-[11px] leading-5 text-slate-400">
                      {source.description}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-white/[0.06] bg-[#0b1320] p-4">
                <h3 className="text-sm font-semibold text-slate-200">
                  Methodology & Limitations
                </h3>

                <ul className="mt-3 list-disc space-y-2 pl-4 text-[11px] leading-5 text-slate-400">
                  <li>
                    Contract identity is matched by address,
                    not ticker alone.
                  </li>

                  <li>
                    Missing market data is displayed as
                    unavailable and is not estimated.
                  </li>

                  <li>
                    NAV is a reference value, not a
                    guaranteed execution or trading price.
                  </li>

                  <li>
                    A token listing does not confirm an
                    active trading route or sufficient
                    liquidity.
                  </li>

                  <li>
                    Market sums use matched assets only and
                    may not cover all markets.
                  </li>

                  <li>
                    DEX liquidity does not establish
                    collateral eligibility or lending
                    availability.
                  </li>
                </ul>
              </div>
            </div>
          </Panel>
        </div>

        {/* FOOTER */}

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#223047] pt-4 text-xs text-slate-400">
          <span>
            Sources: Coinbase Tokenized Stocks API,
            Coinbase NAV Feeds, DexScreener
          </span>

          <span>
            {updatedAt
              ? `Last updated: ${formatDateTime(updatedAt)}`
              : "Waiting for market data"}
          </span>
        </footer>
      </div>
    </main>
  );
}