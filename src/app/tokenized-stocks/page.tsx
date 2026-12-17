
"use client";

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

type SortOption = "name" | "supply" | "symbol";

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

function formatDateTime(value: string | null | undefined) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toLocaleString("en-US");
}

function formatUsd(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: value >= 1000000 ? "compact" : "standard",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatCompactUsd(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatPercent(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }

  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function formatSupply(value: number | string | undefined) {
  if (value === undefined || value === null || value === "") {
    return "Unavailable";
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return "Unavailable";
  }

  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 8,
  }).format(parsed);
}

function shortenAddress(address: string) {
  if (!address) return "Unavailable";
  return `${address.slice(0, 8)}...${address.slice(-6)}`;
}

function buildStockTreemap(stocks: Stock[]): StockTreemapTile[] {
  const items = stocks
    .filter(
      (stock) =>
        typeof stock.market_data?.market_cap_usd === "number" &&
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
      (sum, stock) => sum + (stock.market_data.market_cap_usd ?? 0),
      0
    );

    let splitIndex = 0;
    let accumulated = 0;

    for (let i = 0; i < group.length - 1; i++) {
      accumulated += group[i].market_data.market_cap_usd ?? 0;
      splitIndex = i + 1;

      if (accumulated >= total / 2) break;
    }

    splitIndex = Math.max(1, Math.min(splitIndex, group.length - 1));

    const firstGroup = group.slice(0, splitIndex);
    const secondGroup = group.slice(splitIndex);

    const firstValue = firstGroup.reduce(
      (sum, stock) => sum + (stock.market_data.market_cap_usd ?? 0),
      0
    );

    const ratio = Math.max(0, Math.min(1, firstValue / total));

    if (width >= height) {
      const firstWidth = width * ratio;

      layout(firstGroup, x, y, firstWidth, height);
      layout(secondGroup, x + firstWidth, y, width - firstWidth, height);
    } else {
      const firstHeight = height * ratio;

      layout(firstGroup, x, y, width, firstHeight);
      layout(secondGroup, x, y + firstHeight, width, height - firstHeight);
    }
  }

  layout(items, 0, 0, 100, 100);

  return tiles;
}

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
    <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#101722]">
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
          {subtitle && (
            <p className="mt-1 text-[11px] text-zinc-500">{subtitle}</p>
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
    <div className="rounded-lg border border-white/[0.06] bg-[#0b111b] p-3">
      <p className="text-[10px] uppercase tracking-wider text-zinc-500">
        {label}
      </p>
      <p className={`mt-2 text-lg font-semibold tabular-nums ${accent || "text-white"}`}>
        {value}
      </p>
      {detail && <p className="mt-1 text-[10px] text-zinc-500">{detail}</p>}
    </div>
  );
}

type WalletHolding = {
  symbol: string;
  name: string;
  address: string;
  rawBalance: string;
};

const balanceOfAbi = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

const BASE_USDC_ADDRESS =
  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

export default function TokenizedStocksPage() {
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [selectedAddress, setSelectedAddress] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortOption>("name");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [dexBatches, setDexBatches] =
    useState<StockApiResponse["dexBatches"] | null>(null);

  const [ticketTab, setTicketTab] = useState<"buy" | "sell" | "borrow">("buy");
  const [orderAmount, setOrderAmount] = useState("");
  const [quoteData, setQuoteData] = useState<StockQuoteResponse | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");

  const { address, isConnected, chainId } = useAccount();
  const { connectors, connect, isPending: isConnecting } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const publicClient = usePublicClient({ chainId: base.id });

  const [walletScanRunning, setWalletScanRunning] = useState(false);
  const [walletScanProgress, setWalletScanProgress] = useState(0);
  const [walletScanChecked, setWalletScanChecked] = useState(0);
  const [walletScanErrors, setWalletScanErrors] = useState(0);
  const [walletScanResults, setWalletScanResults] = useState<WalletHolding[]>([]);
  const [walletScanCompletedAt, setWalletScanCompletedAt] = useState("");
  const [walletScanError, setWalletScanError] = useState("");
  const [walletScanDone, setWalletScanDone] = useState(false);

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
      setQuoteError("Connect your wallet before requesting a quote.");
      return;
    }

    if (chainId !== base.id) {
      setQuoteError("Switch to Base Mainnet before requesting a quote.");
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
      const response = await fetch("/api/tokenized-stocks/quote", {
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
      });

      const data = (await response.json()) as StockQuoteResponse;

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to generate a stock quote.");
      }

      if (data.chainId !== base.id) {
        throw new Error("The quote did not return Base Mainnet data.");
      }

      if (
        data.stockAddress &&
        data.stockAddress.toLowerCase() !==
          selectedStock.contract_address.toLowerCase()
      ) {
        throw new Error("The returned quote asset does not match the selected stock.");
      }

      if (data.side && data.side !== ticketTab) {
        throw new Error("The returned quote side does not match your order.");
      }

      if (!data.input || !data.output || !data.route) {
        throw new Error("The quote response is incomplete.");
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

  async function scanWalletHoldings() {
    if (!address || !isConnected) {
      setWalletScanError("Connect a wallet before scanning.");
      return;
    }

    if (chainId !== base.id) {
      setWalletScanError("Switch to Base Mainnet before scanning.");
      return;
    }

    if (!publicClient) {
      setWalletScanError("Base Mainnet RPC client is unavailable.");
      return;
    }

    if (stocks.length === 0) {
      setWalletScanError("Stock data is not loaded yet.");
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

      for (let start = 0; start < stocks.length; start += batchSize) {
        const batch = stocks.slice(start, start + batchSize);

        const responses = await Promise.all(
          batch.map(async (stock) => {
            try {
              const balance = await publicClient.readContract({
                address: stock.contract_address as `0x${string}`,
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

        setWalletScanProgress(Math.min(start + batch.length, stocks.length));
        setWalletScanChecked(checked);
        setWalletScanErrors(errors);
        setWalletScanResults([...holdings]);
      }

      setWalletScanCompletedAt(new Date().toISOString());
      setWalletScanDone(true);
    } catch (err) {
      setWalletScanError(
        err instanceof Error ? err.message : "Wallet scan failed."
      );
    } finally {
      setWalletScanRunning(false);
    }
  }

  async function loadStocks() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/stocks", {
        cache: "no-store",
      });

      const data = (await response.json()) as StockApiResponse;

      if (!response.ok || !data.success || !Array.isArray(data.stocks)) {
        throw new Error(data.error || "Unable to load tokenized stocks.");
      }

      setStocks(data.stocks);
      setHasMore(data.hasMore === true);
      setDexBatches(data.dexBatches ?? null);
      setUpdatedAt(data.updatedAt || new Date().toISOString());

      setSelectedAddress((current) => {
        if (
          current &&
          data.stocks.some(
            (stock) =>
              stock.contract_address.toLowerCase() === current.toLowerCase()
          )
        ) {
          return current;
        }

        return data.stocks[0]?.contract_address || "";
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

  useEffect(() => {
    void loadStocks();
  }, []);

  useEffect(() => {
    setQuoteData(null);
    setQuoteError("");
  }, [selectedAddress, ticketTab]);

  const filteredStocks = useMemo(() => {
    const query = search.trim().toLowerCase();

    const result = stocks.filter((stock) => {
      return (
        !query ||
        stock.symbol.toLowerCase().includes(query) ||
        stock.name.toLowerCase().includes(query) ||
        stock.contract_address.toLowerCase().includes(query)
      );
    });

    return [...result].sort((a, b) => {
      if (sort === "symbol") {
        return a.symbol.localeCompare(b.symbol);
      }

      if (sort === "supply") {
        return Number(b.total_supply || 0) - Number(a.total_supply || 0);
      }

      return a.name.localeCompare(b.name);
    });
  }, [stocks, search, sort]);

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
    () => stocks.filter((stock) => stock.data_availability?.dex_market),
    [stocks]
  );

  const totalDexVolume = marketStocks.reduce(
    (total, stock) => total + (stock.market_data?.volume_24h_usd ?? 0),
    0
  );

  const totalDexLiquidity = marketStocks.reduce(
    (total, stock) => total + (stock.market_data?.liquidity_usd ?? 0),
    0
  );

  const stocksWithMarketCap = stocks.filter(
    (stock) =>
      typeof stock.market_data?.market_cap_usd === "number" &&
      stock.market_data.market_cap_usd > 0
  );

  const mostTraded = [...marketStocks]
    .filter(
      (stock) =>
        typeof stock.market_data?.volume_24h_usd === "number" &&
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

  const navAvailable = stocks.filter(
    (stock) => stock.data_availability?.nav
  ).length;

  const heatmapTiles = useMemo(
    () => buildStockTreemap(stocksWithMarketCap),
    [stocksWithMarketCap]
  );

  const quoteOutputSymbol =
    ticketTab === "buy" ? selectedStock?.symbol || "STOCK" : "USDC";

  const quoteFeePercent = quoteData?.route
    ? (quoteData.route.fee / 10000).toFixed(2)
    : null;

  return (
    <main className="min-h-screen bg-[#080b12] px-3 py-4 text-white sm:px-5 lg:px-7">
      <div className="mx-auto max-w-[1800px] space-y-4">
        <header className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-4 lg:flex-row lg:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-blue-400">
              <Activity className="h-3.5 w-3.5" />
              Base Ecosystem Intelligence
            </div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Tokenized Stock Terminal
            </h1>
            <p className="mt-1 text-xs text-zinc-500">
              Market intelligence for tokenized US equities on Base.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-blue-500/20 bg-blue-500/[0.07] px-3 py-2 text-xs text-blue-300">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
              Base Mainnet
              <span className="text-blue-400/60">8453</span>
            </div>
            <span className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[11px] text-zinc-400">
              {marketStocks.length} assets with DEX data
            </span>
            <button
              type="button"
              onClick={() => void loadStocks()}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-zinc-200 transition hover:bg-white/[0.08] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>
        </header>

        {error && (
          <div className="rounded-lg border border-red-500/20 bg-red-500/[0.06] p-3 text-xs text-red-300">
            {error}
            <button
              type="button"
              onClick={() => void loadStocks()}
              className="ml-3 underline underline-offset-4"
            >
              Try again
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[280px_minmax(0,1fr)_310px]">
          {/* LEFT COLUMN */}
          <aside className="space-y-4">
            <Panel
              title="Wallet Holdings Verification"
              subtitle="On-chain balanceOf verification for listed Base stock contracts"
              action={<ShieldCheck className="h-4 w-4 text-blue-400" />}
            >
              <div className="space-y-3 p-3">
                {!isConnected ? (
                  <div className="space-y-3">
                    <div className="rounded-lg border border-white/[0.06] bg-[#0b111b] p-3">
                      <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                        <Wallet className="h-4 w-4 text-blue-400" />
                        Connect your wallet
                      </div>
                      <p className="mt-2 text-[10px] leading-5 text-zinc-500">
                        Connect a wallet to verify your tokenized stock balances on Base.
                      </p>
                    </div>

                    {connectors.map((connector) => (
                      <button
                        key={connector.uid}
                        type="button"
                        disabled={isConnecting}
                        onClick={() => connect({ connector })}
                        className="w-full rounded-lg border border-blue-500/20 bg-blue-500/[0.08] px-3 py-2.5 text-xs font-medium text-blue-300 hover:bg-blue-500/[0.14] disabled:opacity-50"
                      >
                        {isConnecting ? "Connecting..." : `Connect ${connector.name}`}
                      </button>
                    ))}
                  </div>
                ) : (
                  <>
                    <div className="rounded-lg border border-white/[0.06] bg-[#0b111b] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-zinc-500">
                          Connected wallet
                        </span>
                        <span className="text-[10px] text-emerald-400">
                          Connected
                        </span>
                      </div>
                      <p className="mt-2 break-all font-mono text-[10px] text-zinc-300">
                        {address}
                      </p>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-[10px] text-zinc-500">
                          Network: {chainId === base.id ? "Base Mainnet" : `Chain ${chainId ?? "Unknown"}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => disconnect()}
                          className="text-[10px] text-zinc-400 underline hover:text-white"
                        >
                          Disconnect
                        </button>
                      </div>
                    </div>

                    {chainId !== base.id ? (
                      <button
                        type="button"
                        disabled={isSwitching}
                        onClick={() => switchChain({ chainId: base.id })}
                        className="w-full rounded-lg border border-amber-500/20 bg-amber-500/[0.08] px-3 py-3 text-xs font-semibold text-amber-300 disabled:opacity-50"
                      >
                        {isSwitching ? "Switching network..." : "Switch to Base Mainnet"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void scanWalletHoldings()}
                        disabled={walletScanRunning || loading || stocks.length === 0}
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-500/20 bg-blue-500/[0.12] px-3 py-3 text-xs font-semibold text-blue-300 hover:bg-blue-500/[0.18] disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${walletScanRunning ? "animate-spin" : ""}`} />
                        {walletScanRunning ? "Scanning balances..." : "Scan 236 Stock Balances"}
                      </button>
                    )}

                    {(walletScanRunning || walletScanDone) && (
                      <div className="space-y-2">
                        <div className="flex justify-between text-[10px] text-zinc-400">
                          <span>Scan progress</span>
                          <span>{walletScanProgress} / {stocks.length}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            className="h-full rounded-full bg-blue-500 transition-all"
                            style={{
                              width: `${stocks.length ? (walletScanProgress / stocks.length) * 100 : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <Metric
                        label="Checked"
                        value={walletScanChecked.toString()}
                        detail="Successful on-chain calls"
                      />
                      <Metric
                        label="Positive holdings"
                        value={walletScanResults.length.toString()}
                        detail="Non-zero raw balances"
                        accent="text-emerald-400"
                      />
                      <Metric
                        label="Zero balances"
                        value={Math.max(0, walletScanChecked - walletScanResults.length).toString()}
                        detail="Successful calls returning zero"
                      />
                      <Metric
                        label="RPC errors"
                        value={walletScanErrors.toString()}
                        detail="Calls requiring retry"
                        accent={walletScanErrors > 0 ? "text-amber-300" : "text-zinc-300"}
                      />
                    </div>

                    {walletScanError && (
                      <p className="rounded-lg border border-red-500/20 bg-red-500/[0.06] p-3 text-[10px] leading-5 text-red-300">
                        {walletScanError}
                      </p>
                    )}

                    {walletScanDone && (
                      <div className="rounded-lg border border-emerald-500/15 bg-emerald-500/[0.04] p-3">
                        <div className="flex items-center gap-2 text-[10px] font-medium text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Scan completed
                        </div>
                        <p className="mt-2 text-[10px] leading-5 text-zinc-400">
                          {walletScanChecked} contracts checked successfully. {walletScanErrors} calls failed.
                        </p>
                        <p className="mt-1 text-[10px] text-zinc-500">
                          Completed: {formatDateTime(walletScanCompletedAt)}
                        </p>
                      </div>
                    )}

                    {walletScanResults.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          Detected holdings
                        </p>
                        <div className="max-h-64 space-y-2 overflow-y-auto">
                          {walletScanResults.map((holding) => (
                            <div
                              key={holding.address}
                              className="rounded-lg border border-white/[0.06] bg-[#0b111b] p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-white">
                                  {holding.symbol}
                                </span>
                                <span className="text-[9px] text-emerald-400">
                                  Balance detected
                                </span>
                              </div>
                              <p className="mt-1 text-[10px] text-zinc-500">
                                {holding.name}
                              </p>
                              <p className="mt-2 break-all font-mono text-[10px] text-zinc-300">
                                Raw balance: {holding.rawBalance}
                              </p>
                              <a
                                href={`https://basescan.org/address/${holding.address}`}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-2 inline-flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-300"
                              >
                                View contract
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <p className="text-[10px] leading-5 text-zinc-600">
                      Balances are raw on-chain balanceOf results. B20 multiplier and decimal normalization are not applied. USD valuation is not inferred from NAV or DEX prices.
                    </p>
                  </>
                )}
              </div>
            </Panel>

            <Panel
              title="Market Overview"
              subtitle="Tokenized US equities on Base"
            >
              <div className="space-y-3 p-3">
                {hasMore && (
                  <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.06] p-3 text-xs leading-5 text-amber-300">
                    The API pagination limit was reached. Additional tokenized stocks may not be included in this dataset.
                  </div>
                )}
                <Metric
                  label="Stocks on Base"
                  value={loading && stocks.length === 0 ? "..." : listedCount.toString()}
                  detail="Coinbase API listings"
                />
                <div className="grid grid-cols-2 gap-2">
                  <Metric
                    label="Up today"
                    value={gainers.toString()}
                    detail="Matched DEX markets"
                    accent="text-emerald-400"
                  />
                  <Metric
                    label="Down today"
                    value={losers.toString()}
                    detail="Matched DEX markets"
                    accent="text-red-400"
                  />
                </div>
                <Metric
                  label="24h DEX volume"
                  value={formatCompactUsd(totalDexVolume)}
                  detail={`Across ${marketStocks.length} matched assets`}
                />
                <Metric
                  label="DEX liquidity"
                  value={formatCompactUsd(totalDexLiquidity)}
                  detail="Combined reported pool liquidity"
                />
                <Metric
                  label="Stocks with NAV"
                  value={`${navAvailable} / ${listedCount}`}
                  detail="Coinbase reference NAV coverage"
                />
              </div>
            </Panel>

            <Panel
              title="Most Traded Today"
              subtitle="Ranked by reported 24h DEX volume"
              action={<TrendingUp className="h-4 w-4 text-zinc-500" />}
            >
              <div className="divide-y divide-white/[0.05]">
                {mostTraded.length === 0 && (
                  <p className="p-4 text-xs text-zinc-500">
                    {loading ? "Loading market data..." : "No volume data available."}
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
                      onClick={() => setSelectedAddress(stock.contract_address)}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-3 text-left transition ${
                        selected ? "bg-blue-500/[0.08]" : "hover:bg-white/[0.035]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-4 text-[10px] text-zinc-600">
                          {index + 1}
                        </span>
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-white/[0.05]">
                          {stock.icon_url ? (
                            <img
                              src={stock.icon_url}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Building2 className="h-4 w-4 text-zinc-500" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold">
                            {stock.symbol}
                          </p>
                          <p className="truncate text-[10px] text-zinc-500">
                            {stock.name}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-medium tabular-nums">
                          {formatCompactUsd(stock.market_data.volume_24h_usd)}
                        </p>
                        <p
                          className={`mt-1 text-[10px] tabular-nums ${stock.market_data.change_24h == null ? "text-zinc-500" : stock.market_data.change_24h >= 0 ? "text-emerald-400" : "text-red-400"}`}
                        >
                          {formatPercent(stock.market_data.change_24h)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Panel>

            <Panel title="Asset Explorer" subtitle="Search listed stock contracts">
              <div className="space-y-3 p-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search name, ticker or address"
                    className="w-full rounded-lg border border-white/10 bg-[#080d16] py-2.5 pl-9 pr-3 text-xs text-white outline-none placeholder:text-zinc-600 focus:border-blue-500/50"
                  />
                </div>

                <div className="relative">
                  <ArrowDownUp className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 text-zinc-500" />
                  <select
                    value={sort}
                    onChange={(event) =>
                      setSort(event.target.value as SortOption)
                    }
                    className="w-full appearance-none rounded-lg border border-white/10 bg-[#080d16] py-2.5 pl-9 pr-3 text-xs text-zinc-300 outline-none focus:border-blue-500/50"
                  >
                    <option value="name">Sort by name</option>
                    <option value="symbol">Sort by ticker</option>
                    <option value="supply">Sort by supply</option>
                  </select>
                </div>

                <p className="text-[10px] text-zinc-500">
                  {filteredStocks.length} of {listedCount} listed stocks
                </p>

                <div className="max-h-[420px] space-y-1 overflow-y-auto pr-1">
                  {filteredStocks.map((stock) => {
                    const selected =
                      selectedAddress.toLowerCase() ===
                      stock.contract_address.toLowerCase();

                    return (
                      <button
                        key={stock.contract_address}
                        type="button"
                        onClick={() => setSelectedAddress(stock.contract_address)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left ${
                          selected
                            ? "border border-blue-500/20 bg-blue-500/[0.09]"
                            : "border border-transparent hover:bg-white/[0.04]"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium">
                            {stock.symbol}
                          </p>
                          <p className="truncate text-[10px] text-zinc-500">
                            {stock.name}
                          </p>
                        </div>
                        <ArrowUpRight className="h-3 w-3 shrink-0 text-zinc-600" />
                      </button>
                    );
                  })}
                  {!loading && filteredStocks.length === 0 && (
                    <p className="py-5 text-center text-xs text-zinc-500">
                      No stocks found.
                    </p>
                  )}
                </div>
              </div>
            </Panel>
          </aside>

          {/* CENTER COLUMN */}
          <section className="min-w-0 space-y-4">
            <Panel
              title="Market Intelligence"
              subtitle="Market-cap weighted tokenized stock heatmap"
              action={
                <div className="flex items-center gap-3 text-[10px] text-zinc-500">
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-sm bg-emerald-500" />
                    Gainers
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-sm bg-red-500" />
                    Losers
                  </span>
                </div>
              }
            >
              <div className="p-3">
                <div className="relative h-[440px] w-full overflow-hidden rounded-lg border border-white/[0.05] bg-[#080d16] sm:h-[520px]">
                  {heatmapTiles.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                      <BarChart3 className="h-8 w-8 text-zinc-600" />
                      <p className="mt-3 text-sm text-zinc-400">
                        Market-cap heatmap unavailable
                      </p>
                      <p className="mt-1 max-w-sm text-xs leading-5 text-zinc-600">
                        No matched assets currently have a reported market-cap
                        value. Missing values are not estimated.
                      </p>
                    </div>
                  ) : (
                    heatmapTiles.map((tile) => {
                      const stock = tile.stock;
                      const change = stock.market_data.change_24h;
                      const selected =
                        selectedAddress.toLowerCase() ===
                        stock.contract_address.toLowerCase();

                      const intensity =
                        change === null || change === undefined
                          ? 0
                          : Math.min(Math.abs(change) / 5, 1);

                      const backgroundColor =
                        change === null || change === undefined
                          ? "rgba(113, 113, 122, 0.22)"
                          : change > 0
                            ? `rgba(16, 185, 129, ${0.16 + intensity * 0.48})`
                            : change < 0
                              ? `rgba(239, 68, 68, ${0.16 + intensity * 0.48})`
                              : "rgba(113, 113, 122, 0.22)";

                      const borderColor =
                        change === null || change === undefined
                          ? "rgba(161, 161, 170, 0.25)"
                          : change > 0
                            ? "rgba(52, 211, 153, 0.35)"
                            : change < 0
                              ? "rgba(248, 113, 113, 0.35)"
                              : "rgba(161, 161, 170, 0.25)";

                      const showDetails = tile.width > 8 && tile.height > 15;
                      const showPrice = tile.width > 12 && tile.height > 22;

                      return (
                        <button
                          key={stock.contract_address}
                          type="button"
                          onClick={() => setSelectedAddress(stock.contract_address)}
                          title={`${stock.name} | Market cap: ${formatUsd(stock.market_data.market_cap_usd)} | Price: ${formatUsd(stock.market_data.price_usd)} | 24h: ${formatPercent(change)}`}
                          className={`absolute flex flex-col items-center justify-center overflow-hidden border p-1 text-center transition hover:z-10 hover:brightness-125 ${
                            selected ? "z-20 ring-2 ring-inset ring-blue-400" : ""
                          }`}
                          style={{
                            left: `${tile.x}%`,
                            top: `${tile.y}%`,
                            width: `${tile.width}%`,
                            height: `${tile.height}%`,
                            backgroundColor,
                            borderColor,
                            borderWidth: "2px",
                          }}
                        >
                          {stock.icon_url && tile.width > 9 && tile.height > 18 && (
                            <img
                              src={stock.icon_url}
                              alt=""
                              className="mb-1 h-5 w-5 rounded-full object-cover sm:h-7 sm:w-7"
                            />
                          )}
                          <span className="max-w-full truncate text-[10px] font-bold text-white sm:text-xs">
                            {stock.symbol}
                          </span>
                          {showDetails && (
                            <span
                              className={`mt-1 text-[10px] font-semibold tabular-nums sm:text-xs ${
                                change === null || change === undefined
                                  ? "text-zinc-300"
                                  : change > 0
                                    ? "text-emerald-200"
                                    : change < 0
                                      ? "text-red-200"
                                      : "text-zinc-300"
                              }`}
                            >
                              {formatPercent(change)}
                            </span>
                          )}
                          {showPrice && (
                            <span className="mt-1 max-w-full truncate text-[9px] text-white/70 sm:text-[10px]">
                              {formatUsd(stock.market_data.price_usd)}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-500">
                  <span>
                    {heatmapTiles.length} assets with reported market cap
                  </span>
                  <span>Tile size = reported market cap</span>
                  <span>Color = reported 24h change</span>
                </div>
              </div>
            </Panel>

            <Panel
              title="Credit Ledger"
              subtitle="Aave and Morpho collateral market coverage"
              action={
                <span className="rounded-md border border-amber-500/20 bg-amber-500/[0.06] px-2 py-1 text-[9px] text-amber-300">
                  Integration pending
                </span>
              }
            >
              <div className="p-3">
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <Metric label="Stock collateral" value="Unavailable" detail="No linked position feed" />
                  <Metric label="USDC supplied" value="Unavailable" detail="Lending data not connected" />
                  <Metric label="Borrow APR" value="Unavailable" detail="No live rate source" />
                  <Metric label="Max LTV" value="Unavailable" detail="No verified risk parameters" />
                </div>

                <div className="mt-3 overflow-x-auto rounded-lg border border-white/[0.06]">
                  <table className="w-full min-w-[560px] text-left text-xs">
                    <thead className="bg-[#0b111b] text-[10px] uppercase tracking-wider text-zinc-500">
                      <tr>
                        <th className="px-3 py-3 font-medium">Protocol</th>
                        <th className="px-3 py-3 font-medium">Asset</th>
                        <th className="px-3 py-3 text-right font-medium">Max LTV</th>
                        <th className="px-3 py-3 text-right font-medium">Borrow APR</th>
                        <th className="px-3 py-3 text-right font-medium">Supplied</th>
                      </tr>
                    </thead>
                    <tbody>
                      {["Aave", "Morpho"].map((protocol) => (
                        <tr
                          key={protocol}
                          className="border-t border-white/[0.05] text-zinc-400"
                        >
                          <td className="px-3 py-3 font-medium text-zinc-200">
                            {protocol}
                          </td>
                          <td className="px-3 py-3">Tokenized stocks</td>
                          <td className="px-3 py-3 text-right">Unavailable</td>
                          <td className="px-3 py-3 text-right">Unavailable</td>
                          <td className="px-3 py-3 text-right">Unavailable</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <p className="mt-3 flex items-start gap-2 text-[10px] leading-5 text-zinc-500">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  Lending markets, collateral eligibility, LTV and borrow rates
                  require separate verified protocol data. No lending
                  availability is implied by a stock listing.
                </p>
              </div>
            </Panel>

            <Panel
              title="Market Coverage"
              subtitle="Data availability from connected sources"
            >
              <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-4">
                {dexBatches?.partial && (
                  <div className="col-span-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] p-3 text-xs leading-5 text-amber-300 sm:col-span-4">
                    DexScreener returned incomplete batch data ({dexBatches.failed} of {dexBatches.total} batches failed). DEX coverage, volume and liquidity metrics may be understated.
                  </div>
                )}
                <Metric
                  label="DEX market data"
                  value={`${marketStocks.length} / ${listedCount}`}
                  detail="DexScreener matches"
                />
                <Metric
                  label="NAV available"
                  value={`${navAvailable} / ${listedCount}`}
                  detail="Coinbase NAV feeds"
                />
                <Metric
                  label="DEX coverage gap"
                  value={Math.max(0, listedCount - marketStocks.length).toString()}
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
              subtitle="Connected sources, coverage and interpretation"
              action={<Info className="h-4 w-4 text-zinc-500" />}
            >
              <div className="space-y-3 p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="rounded-lg border border-white/[0.06] bg-[#0b111b] p-3">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-blue-400" />
                      <p className="text-xs font-semibold text-zinc-200">
                        Coinbase Tokenized Stocks API
                      </p>
                    </div>
                    <p className="mt-3 text-xl font-semibold tabular-nums">
                      {listedCount}
                    </p>
                    <p className="mt-1 text-[10px] text-zinc-500">
                      Listed stock records
                    </p>
                    <p className="mt-3 text-[10px] leading-5 text-zinc-400">
                      Source for stock names, symbols, contract addresses and
                      token metadata.
                    </p>
                  </div>

                  <div className="rounded-lg border border-white/[0.06] bg-[#0b111b] p-3">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-violet-400" />
                      <p className="text-xs font-semibold text-zinc-200">
                        Coinbase NAV Feeds
                      </p>
                    </div>
                    <p className="mt-3 text-xl font-semibold tabular-nums">
                      {navAvailable}
                      <span className="text-xs font-normal text-zinc-500">
                        {" "}/ {listedCount}
                      </span>
                    </p>
                    <p className="mt-1 text-[10px] text-zinc-500">
                      Reference NAV coverage
                    </p>
                    <p className="mt-3 text-[10px] leading-5 text-zinc-400">
                      Provides reference NAV values where a matching feed is
                      available. NAV is not an executable market price.
                    </p>
                  </div>

                  <div className="rounded-lg border border-white/[0.06] bg-[#0b111b] p-3">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      <p className="text-xs font-semibold text-zinc-200">
                        DexScreener
                      </p>
                    </div>
                    <p className="mt-3 text-xl font-semibold tabular-nums">
                      {marketStocks.length}
                      <span className="text-xs font-normal text-zinc-500">
                        {" "}/ {listedCount}
                      </span>
                    </p>
                    <p className="mt-1 text-[10px] text-zinc-500">
                      Matched DEX market records
                    </p>
                    <p className="mt-3 text-[10px] leading-5 text-zinc-400">
                      Provides matched DEX price, volume, liquidity and market
                      data where available.
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-white/[0.06] bg-[#0b111b] p-3">
                  <h3 className="text-xs font-semibold text-zinc-200">
                    Methodology & Limitations
                  </h3>
                  <ul className="mt-2 space-y-2 text-[10px] leading-5 text-zinc-400">
                    <li>
                      • Contract identity is matched by address, not ticker alone.
                    </li>
                    <li>
                      • Missing market data is displayed as unavailable and is
                      not estimated.
                    </li>
                    <li>
                      • NAV is a reference value, not a guaranteed execution or
                      trading price.
                    </li>
                    <li>
                      • A token listing does not confirm an active trading route
                      or sufficient liquidity.
                    </li>
                    <li>
                      • DEX liquidity does not establish collateral eligibility
                      or lending availability.
                    </li>
                  </ul>
                </div>
              </div>
            </Panel>
          </section>

          {/* RIGHT COLUMN */}
          <aside className="space-y-4">
            <Panel
              title="Trade & Collateral Ticket"
              subtitle="Base Mainnet on-chain quote preview"
              action={<Lock className="h-4 w-4 text-zinc-500" />}
            >
              <div className="grid grid-cols-3 gap-1 border-b border-white/[0.06] p-2">
                {(["buy", "sell", "borrow"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setTicketTab(tab);
                      setOrderAmount("");
                      setQuoteData(null);
                      setQuoteError("");
                    }}
                    className={`rounded-md px-2 py-2 text-[11px] font-medium capitalize transition ${
                      ticketTab === tab
                        ? "bg-blue-500/15 text-blue-300"
                        : "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-300"
                    }`}
                  >
                    {tab === "borrow" ? "Borrow USDC" : tab}
                  </button>
                ))}
              </div>

              <div className="space-y-4 p-3">
                <div>
                  <label className="mb-2 block text-[10px] uppercase tracking-wider text-zinc-500">
                    Selected asset
                  </label>
                  <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#0b111b] p-3">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-white/[0.06]">
                        {selectedStock?.icon_url ? (
                          <img
                            src={selectedStock.icon_url}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Building2 className="h-4 w-4 text-zinc-500" />
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-semibold">
                          {selectedStock?.symbol || "Select asset"}
                        </p>
                        <p className="text-[10px] text-zinc-500">
                          {selectedStock?.name || "No asset selected"}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] text-zinc-500">Base</span>
                  </div>
                </div>

                {ticketTab === "borrow" ? (
                  <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.05] p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                      <Lock className="h-4 w-4" />
                      Borrow unavailable
                    </div>
                    <p className="mt-2 text-[10px] leading-5 text-zinc-400">
                      Verified tokenized stock collateral eligibility,
                      protocol risk parameters and lending routes are not yet
                      integrated. Borrowing remains disabled.
                    </p>
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="mb-2 block text-[10px] uppercase tracking-wider text-zinc-500">
                        {ticketTab === "buy"
                          ? "USDC amount to spend"
                          : "Stock amount to sell"}
                      </label>
                      <div className="rounded-lg border border-white/[0.08] bg-[#0b111b] p-3">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={orderAmount}
                            onChange={(event) => {
                              setOrderAmount(event.target.value);
                              setQuoteData(null);
                              setQuoteError("");
                            }}
                            placeholder="0.00"
                            className="min-w-0 flex-1 bg-transparent text-xl font-semibold text-white outline-none placeholder:text-zinc-600"
                          />
                          <span className="shrink-0 rounded-md bg-white/[0.06] px-2 py-1 text-[10px] text-zinc-400">
                            {ticketTab === "buy"
                              ? "USDC"
                              : selectedStock?.symbol || "STOCK"}
                          </span>
                        </div>
                        <p className="mt-2 text-[10px] text-zinc-600">
                          {ticketTab === "buy"
                            ? "Enter the amount of USDC you want to spend."
                            : "Enter the stock token amount you want to sell."}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 rounded-lg border border-white/[0.06] bg-[#0b111b] p-3">
                      <div className="flex justify-between gap-2 text-[11px]">
                        <span className="text-zinc-500">Market reference price</span>
                        <span className="text-zinc-300">
                          {formatUsd(selectedStock?.market_data?.price_usd)}
                        </span>
                      </div>

                      <div className="flex justify-between gap-2 text-[11px]">
                        <span className="text-zinc-500">Estimated receive</span>
                        <span className="font-medium text-emerald-300">
                          {quoteData?.output
                            ? `${quoteData.output.amount} ${quoteOutputSymbol}`
                            : "Unavailable"}
                        </span>
                      </div>

                      <div className="flex justify-between gap-2 text-[11px]">
                        <span className="text-zinc-500">Minimum receive</span>
                        <span className="text-zinc-300">
                          {quoteData?.output
                            ? `${quoteData.output.minimumAmount} ${quoteOutputSymbol}`
                            : "Unavailable"}
                        </span>
                      </div>

                      <div className="flex justify-between gap-2 text-[11px]">
                        <span className="text-zinc-500">Slippage tolerance</span>
                        <span className="text-zinc-300">
                          {quoteData?.slippagePercent
                            ? `${quoteData.slippagePercent}%`
                            : "Not quoted"}
                        </span>
                      </div>

                      <div className="flex justify-between gap-2 text-[11px]">
                        <span className="text-zinc-500">Route</span>
                        <span className="text-zinc-300">
                          {quoteData?.route?.protocol || "Not available"}
                        </span>
                      </div>

                      <div className="flex justify-between gap-2 text-[11px]">
                        <span className="text-zinc-500">Pool fee tier</span>
                        <span className="text-zinc-300">
                          {quoteFeePercent ? `${quoteFeePercent}%` : "Unavailable"}
                        </span>
                      </div>

                      {quoteData?.route?.poolAddress && (
                        <div className="border-t border-white/[0.06] pt-2">
                          <p className="text-[10px] text-zinc-500">
                            Uniswap V3 pool
                          </p>
                          <a
                            href={`https://basescan.org/address/${quoteData.route.poolAddress}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-flex items-center gap-1 break-all text-[10px] text-blue-400 hover:text-blue-300"
                          >
                            {shortenAddress(quoteData.route.poolAddress)}
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        </div>
                      )}
                    </div>

                    {quoteError && (
                      <div className="rounded-lg border border-red-500/20 bg-red-500/[0.06] p-3 text-[10px] leading-5 text-red-300">
                        {quoteError}
                      </div>
                    )}

                    {quoteData?.warning && (
                      <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.05] p-3">
                        <div className="flex items-center gap-2 text-[10px] font-semibold text-amber-300">
                          <Info className="h-3.5 w-3.5" />
                          Quote warning
                        </div>
                        <p className="mt-2 text-[10px] leading-5 text-zinc-400">
                          {quoteData.warning}
                        </p>
                      </div>
                    )}

                    {!isConnected && (
                      <p className="text-[10px] text-amber-300">
                        Connect your wallet to request a quote.
                      </p>
                    )}

                    {isConnected && chainId !== base.id && (
                      <p className="text-[10px] text-amber-300">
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
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-500/25 bg-blue-500/[0.12] px-4 py-3 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/[0.18] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${quoteLoading ? "animate-spin" : ""}`}
                      />
                      {quoteLoading
                        ? "Getting on-chain quote..."
                        : ticketTab === "buy"
                          ? "Get Buy Quote"
                          : "Get Sell Quote"}
                    </button>

                    {quoteData && (
                      <div className="rounded-lg border border-emerald-500/15 bg-emerald-500/[0.04] p-3">
                        <div className="flex items-center gap-2 text-[10px] font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          On-chain quote received
                        </div>
                        <p className="mt-2 text-[10px] leading-5 text-zinc-400">
                          Quote preview only. No token approval, wallet
                          signature or transaction has been requested.
                        </p>
                        <div className="mt-3 space-y-1 text-[10px] text-zinc-500">
                          <p>
                            Coinbase listing verified:{" "}
                            {quoteData.verifiedCoinbaseListing ? "Yes" : "Not confirmed"}
                          </p>
                          <p>
                            Base contracts verified:{" "}
                            {quoteData.verifiedBaseContracts ? "Yes" : "Not confirmed"}
                          </p>
                          <p>
                            Execution enabled: No
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </Panel>

            <Panel
              title="Selected Asset"
              subtitle="Contract and market details"
              action={<Info className="h-4 w-4 text-zinc-500" />}
            >
              {selectedStock ? (
                <div className="space-y-4 p-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-white/[0.06]">
                      {selectedStock.icon_url ? (
                        <img
                          src={selectedStock.icon_url}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Building2 className="h-5 w-5 text-zinc-500" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold">
                        {selectedStock.name}
                      </h3>
                      <p className="mt-1 text-xs text-zinc-500">
                        {selectedStock.symbol}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Metric
                      label="Price"
                      value={formatUsd(selectedStock.market_data?.price_usd)}
                    />
                    <Metric
                      label="24h change"
                      value={formatPercent(selectedStock.market_data?.change_24h)}
                      accent={
                        selectedStock.market_data?.change_24h == null
                          ? "text-zinc-500"
                          : selectedStock.market_data.change_24h >= 0
                            ? "text-emerald-400"
                            : "text-red-400"
                      }
                    />
                    <Metric
                      label="Volume"
                      value={formatCompactUsd(selectedStock.market_data?.volume_24h_usd)}
                    />
                    <Metric
                      label="Liquidity"
                      value={formatCompactUsd(selectedStock.market_data?.liquidity_usd)}
                    />
                  </div>

                  <div className="rounded-lg border border-blue-500/20 bg-blue-500/[0.04] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-medium text-zinc-400">
                        Coinbase Reference NAV
                      </p>
                      <span className="rounded-full bg-blue-500/10 px-2 py-1 text-[9px] text-blue-300">
                        Reference only
                      </span>
                    </div>
                    <p className="mt-2 text-lg font-semibold tabular-nums">
                      {formatUsd(selectedStock.nav_price)}
                    </p>
                    <p className="mt-2 text-[10px] leading-5 text-zinc-500">
                      NAV is a reference total-return value, not an executable
                      market price or guaranteed trade price.
                    </p>
                    {formatDateTime(selectedStock.nav_price_updated_at) && (
                      <p className="mt-2 text-[10px] text-zinc-500">
                        Updated:{" "}
                        {formatDateTime(selectedStock.nav_price_updated_at)}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-3">
                      {selectedStock.nav_feed_address && (
                        <a
                          href={`https://basescan.org/address/${selectedStock.nav_feed_address}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-300"
                        >
                          NAV Feed
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {selectedStock.market_data?.pair_address && (
                        <a
                          href={`https://dexscreener.com/base/${selectedStock.market_data.pair_address}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-300"
                        >
                          DEX Pair
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between gap-2 text-[11px]">
                      <span className="text-zinc-500">Token supply</span>
                      <span className="text-zinc-300">
                        {formatSupply(selectedStock.total_supply)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 text-[11px]">
                      <span className="text-zinc-500">Decimals</span>
                      <span className="text-zinc-300">
                        {selectedStock.decimals ?? "Unavailable"}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 text-[11px]">
                      <span className="text-zinc-500">Multiplier</span>
                      <span className="text-zinc-300">
                        {selectedStock.multiplier ?? "Unavailable"}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 text-[11px]">
                      <span className="text-zinc-500">Network</span>
                      <span className="text-zinc-300">Base</span>
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/[0.07] bg-[#080d16] p-3">
                    <p className="mb-2 text-[10px] text-zinc-500">
                      Contract Address
                    </p>
                    <p className="break-all font-mono text-[10px] text-zinc-300">
                      {selectedStock.contract_address}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      <a
                        href={`https://basescan.org/address/${selectedStock.contract_address}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-300"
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
                        className="text-[10px] text-zinc-400 hover:text-white"
                      >
                        Copy address
                      </button>
                    </div>
                  </div>

                  <div className="rounded-lg border border-emerald-500/15 bg-emerald-500/[0.04] p-3">
                    <div className="flex items-center gap-2 text-[10px] font-medium text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Coinbase API listing match
                    </div>
                    <p className="mt-2 text-[10px] leading-5 text-zinc-500">
                      This contract address matches a record returned by the
                      Coinbase Tokenized Stocks API. This is an API identity
                      match, not an independent audit or guarantee of trading
                      safety.
                    </p>
                  </div>

                  {selectedStock.isin && (
                    <p className="text-[10px] text-zinc-500">
                      ISIN: {selectedStock.isin}
                    </p>
                  )}

                  {selectedStock.description && (
                    <div>
                      <p className="mb-1 text-[10px] font-medium text-zinc-400">
                        Description
                      </p>
                      <p className="text-[10px] leading-5 text-zinc-500">
                        {selectedStock.description}
                      </p>
                    </div>
                  )}

                  <div className="rounded-lg border border-amber-500/15 bg-amber-500/[0.04] p-3">
                    <div className="flex items-center gap-2 text-[10px] font-medium text-amber-300">
                      <Info className="h-3.5 w-3.5" />
                      Trading status not confirmed
                    </div>
                    <p className="mt-2 text-[10px] leading-5 text-zinc-500">
                      A live DEX route and sufficient liquidity must be checked
                      separately before trading is enabled.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-zinc-500">
                  Select a stock to inspect its details.
                </div>
              )}
            </Panel>
          </aside>
        </div>

        <footer className="flex flex-col gap-2 border-t border-white/[0.07] pt-4 text-[10px] text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Sources: Coinbase Tokenized Stocks API, Coinbase NAV Feeds,
            DexScreener
          </span>
          <span>
            {formatDateTime(updatedAt)
              ? `Last updated: ${formatDateTime(updatedAt)}`
              : "Waiting for stock data"}
          </span>
        </footer>
      </div>
    </main>
  );
}
