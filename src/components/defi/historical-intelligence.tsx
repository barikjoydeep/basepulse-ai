
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Clock,
  Database,
  RefreshCw,
  TrendingUp,
  AlertTriangle,
} from "lucide-react";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type SnapshotBatch = {
  id: string;
  fetched_at: string;
  recorded_at: string;
  market_count: number;
  successful_market_count: number;
  failed_market_count: number;
  total_supply_usd: number | null;
  total_borrow_usd: number | null;
  total_liquidity_usd: number | null;
  weighted_supply_apy: Record<string, number | null> | null;
  weighted_borrow_apy: Record<string, number | null> | null;
};

type MarketSnapshot = {
  id: string;
  batch_id: string;
  market_id: string;
  loan_token_symbol: string;
  collateral_token_symbol: string;
  supply_usd: number | null;
  borrow_usd: number | null;
  liquidity_usd: number | null;
  utilization_rate: number | null;
  supply_apy: Record<string, number | null> | null;
  borrow_apy: Record<string, number | null> | null;
  data_available: boolean;
  fetched_at: string | null;
};

type HistoryResponse = {
  success: boolean;
  error?: string;
  data?: {
    network: string;
    chainId: number;
    periodDays: number;
    marketId: string | null;
    summary: {
      snapshotCount: number;
      marketHistoryCount: number;
      firstSnapshotAt: string | null;
      latestSnapshotAt: string | null;
      supplyChange: {
        absolute: number;
        percentage: number | null;
      } | null;
      borrowChange: {
        absolute: number;
        percentage: number | null;
      } | null;
      liquidityChange: {
        absolute: number;
        percentage: number | null;
      } | null;
    };
    batches: SnapshotBatch[];
    marketHistory: MarketSnapshot[];
    methodologyNote: string;
  };
};

type ChartRecord = {
  date: string;
  timestamp: number;
  supply: number | null;
  borrow: number | null;
  liquidity: number | null;
  supplyApy: number | null;
  borrowApy: number | null;
};

function formatUsd(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "N/A";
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
    return "N/A";
  }

  return `${(value * 100).toFixed(2)}%`;
}

function formatChange(
  change: { absolute: number; percentage: number | null } | null
) {
  if (!change) return "Waiting for next snapshot";

  if (change.percentage === null) {
    return formatUsd(change.absolute);
  }

  const sign = change.percentage > 0 ? "+" : "";

  return `${sign}${change.percentage.toFixed(2)}%`;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatMarketId(value: string) {
  if (value.length <= 18) return value;

  return `${value.slice(0, 10)}...${value.slice(-6)}`;
}

function MetricCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-2 text-xl font-semibold text-white">{value}</p>
      <p className="mt-1 text-xs text-zinc-500">{detail}</p>
    </div>
  );
}

export function HistoricalIntelligence() {
  const [history, setHistory] = useState<HistoryResponse["data"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  async function loadHistory(signal?: AbortSignal) {
    try {
      setError(null);

      const response = await fetch(
        "/api/defi/morpho/history?days=30",
        {
          method: "GET",
          cache: "no-store",
          signal,
        }
      );

      const result = (await response.json()) as HistoryResponse;

      if (!response.ok || !result.success || !result.data) {
        throw new Error(
          result.error ?? "Unable to load Morpho historical data."
        );
      }

      setHistory(result.data);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load historical intelligence."
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController();

    void loadHistory(controller.signal);

    return () => {
      controller.abort();
    };
  }, []);

  const chartData = useMemo<ChartRecord[]>(() => {
    if (!history) return [];

    return history.batches.map((batch) => {
      const timestamp = new Date(batch.fetched_at).getTime();

      return {
        date: new Date(batch.fetched_at).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
        timestamp,
        supply: batch.total_supply_usd,
        borrow: batch.total_borrow_usd,
        liquidity: batch.total_liquidity_usd,
        supplyApy: batch.weighted_supply_apy?.["24h"] ?? null,
        borrowApy: batch.weighted_borrow_apy?.["24h"] ?? null,
      };
    });
  }, [history]);

  const marketRows = useMemo(() => {
    if (!history) return [];

    const latestByMarket = new Map<string, MarketSnapshot>();

    for (const market of history.marketHistory) {
      if (!market.data_available) continue;

      const existing = latestByMarket.get(market.market_id);

      const currentTimestamp = market.fetched_at
        ? new Date(market.fetched_at).getTime()
        : -1;

      const existingTimestamp =
        existing?.fetched_at
          ? new Date(existing.fetched_at).getTime()
          : -1;

      if (!existing || currentTimestamp >= existingTimestamp) {
        latestByMarket.set(market.market_id, market);
      }
    }

    return Array.from(latestByMarket.values())
      .sort(
        (a, b) => (b.supply_usd ?? -1) - (a.supply_usd ?? -1)
      )
      .slice(0, 12);
  }, [history]);

  const snapshotCount = history?.summary.snapshotCount ?? 0;
  const hasMultipleSnapshots = snapshotCount >= 2;

  function refreshHistory() {
    setRefreshing(true);
    setLoading(false);
    void loadHistory();
  }

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-[#101116] p-5 sm:p-6">
      <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-2">
            <Activity className="h-5 w-5 text-blue-400" />
          </div>

          <div>
            <h2 className="text-lg font-semibold">
              Historical Intelligence
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              Base Morpho market history and capital trends
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={refreshHistory}
          disabled={loading || refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 transition hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Refresh history
        </button>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-24 animate-pulse rounded-xl bg-white/[0.04]"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-500/20 bg-red-500/[0.05] p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-red-300">
            <AlertTriangle className="h-4 w-4" />
            Historical data unavailable
          </div>
          <p className="mt-2 text-sm text-zinc-400">{error}</p>
          <button
            type="button"
            onClick={refreshHistory}
            className="mt-3 text-sm text-blue-400 hover:text-blue-300"
          >
            Try again
          </button>
        </div>
      ) : history ? (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/[0.07] px-3 py-1 text-xs text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Tracking connected
            </span>

            <span className="rounded-full border border-white/[0.08] px-3 py-1 text-xs text-zinc-400">
              Base Mainnet Â· Chain 8453
            </span>

            <span className="rounded-full border border-white/[0.08] px-3 py-1 text-xs text-zinc-400">
              Last 30 days
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Stored Snapshots"
              value={String(snapshotCount)}
              detail="Historical collection batches"
            />

            <MetricCard
              label="Market Records"
              value={String(history.summary.marketHistoryCount)}
              detail="Stored market observations"
            />

            <MetricCard
              label="First Snapshot"
              value={formatDate(history.summary.firstSnapshotAt)}
              detail="Collection start"
            />

            <MetricCard
              label="Latest Snapshot"
              value={formatDate(history.summary.latestSnapshotAt)}
              detail="Most recent recorded data"
            />
          </div>

          {!hasMultipleSnapshots && (
            <div className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/[0.05] p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-amber-300">
                <Clock className="h-4 w-4" />
                Historical baseline established
              </div>

              <p className="mt-2 text-sm leading-6 text-zinc-400">
                The first Morpho snapshot has been stored successfully.
                Historical changes and trends will become available after
                the next successful snapshot collection. No changes are
                estimated or fabricated.
              </p>
            </div>
          )}

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <MetricCard
              label="Supply Change"
              value={formatChange(history.summary.supplyChange)}
              detail="Selected historical period"
            />

            <MetricCard
              label="Borrow Change"
              value={formatChange(history.summary.borrowChange)}
              detail="Selected historical period"
            />

            <MetricCard
              label="Liquidity Change"
              value={formatChange(history.summary.liquidityChange)}
              detail="Selected historical period"
            />
          </div>

          <div className="mt-6 rounded-xl border border-white/[0.07] bg-black/20 p-4">
            <div className="mb-4 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-400" />
              <h3 className="font-semibold">Capital History</h3>
            </div>

            {chartData.length >= 2 ? (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chartData}
                    margin={{ top: 10, right: 12, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid
                      stroke="rgba(255,255,255,0.07)"
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: "#71717a", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(value) =>
                        `$${(value / 1_000_000).toFixed(0)}M`
                      }
                      tick={{ fill: "#71717a", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "#18181b",
                        border: "1px solid rgba(255,255,255,0.1)",
                        borderRadius: 10,
                      }}
                      formatter={(value) => formatUsd(Number(value))}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="supply"
                      name="Supply"
                      stroke="#34d399"
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="borrow"
                      name="Borrow"
                      stroke="#60a5fa"
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="liquidity"
                      name="Liquidity"
                      stroke="#fbbf24"
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex min-h-48 flex-col items-center justify-center text-center">
                <Database className="h-8 w-8 text-zinc-600" />
                <p className="mt-3 text-sm font-medium text-zinc-300">
                  Waiting for historical observations
                </p>
                <p className="mt-1 max-w-md text-xs leading-5 text-zinc-500">
                  At least two snapshots are required to display a meaningful
                  capital trend.
                </p>
              </div>
            )}
          </div>

          <div className="mt-5 rounded-xl border border-white/[0.07] bg-black/20 p-4">
            <h3 className="font-semibold">Weighted APY History</h3>
            <p className="mt-1 text-xs text-zinc-500">
              Provider-reported 24-hour weighted APY observations
            </p>

            {chartData.length >= 2 &&
            chartData.some(
              (item) =>
                item.supplyApy !== null || item.borrowApy !== null
            ) ? (
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chartData}
                    margin={{ top: 10, right: 12, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid
                      stroke="rgba(255,255,255,0.07)"
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: "#71717a", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(value) => `${(value * 100).toFixed(1)}%`}
                      tick={{ fill: "#71717a", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "#18181b",
                        border: "1px solid rgba(255,255,255,0.1)",
                        borderRadius: 10,
                      }}
                      formatter={(value) => formatPercent(Number(value))}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="supplyApy"
                      name="Supply APY"
                      stroke="#34d399"
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="borrowApy"
                      name="Borrow APY"
                      stroke="#f472b6"
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="mt-4 rounded-lg bg-white/[0.03] p-4 text-sm text-zinc-500">
                More snapshots with available weighted APY observations
                are required to display APY trends.
              </p>
            )}
          </div>

          <div className="mt-5 rounded-xl border border-white/[0.07] bg-black/20 p-4">
            <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-semibold">Market-Level History</h3>
                <p className="mt-1 text-xs text-zinc-500">
                  Latest stored observations, ranked by supply value
                </p>
              </div>

              <span className="text-xs text-zinc-500">
                Showing {marketRows.length} markets
              </span>
            </div>

            {marketRows.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-zinc-500">
                      <th className="px-3 py-3 font-medium">Market</th>
                      <th className="px-3 py-3 text-right font-medium">
                        Supply
                      </th>
                      <th className="px-3 py-3 text-right font-medium">
                        Borrow
                      </th>
                      <th className="px-3 py-3 text-right font-medium">
                        Liquidity
                      </th>
                      <th className="px-3 py-3 text-right font-medium">
                        Utilization
                      </th>
                      <th className="px-3 py-3 text-right font-medium">
                        Supply APY
                      </th>
                      <th className="px-3 py-3 text-right font-medium">
                        Borrow APY
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {marketRows.map((market) => (
                      <tr
                        key={market.id}
                        className="border-b border-white/[0.04] last:border-0"
                      >
                        <td className="px-3 py-3">
                          <div className="font-medium text-zinc-200">
                            {market.loan_token_symbol}
                            {" / "}
                            {market.collateral_token_symbol}
                          </div>
                          <div className="mt-1 font-mono text-[10px] text-zinc-500">
                            {formatMarketId(market.market_id)}
                          </div>
                        </td>

                        <td className="px-3 py-3 text-right text-zinc-300">
                          {formatUsd(market.supply_usd)}
                        </td>

                        <td className="px-3 py-3 text-right text-zinc-300">
                          {formatUsd(market.borrow_usd)}
                        </td>

                        <td className="px-3 py-3 text-right text-zinc-300">
                          {formatUsd(market.liquidity_usd)}
                        </td>

                        <td className="px-3 py-3 text-right text-zinc-300">
                          {formatPercent(market.utilization_rate)}
                        </td>

                        <td className="px-3 py-3 text-right text-emerald-400">
                          {formatPercent(market.supply_apy?.["24h"])}
                        </td>

                        <td className="px-3 py-3 text-right text-blue-400">
                          {formatPercent(market.borrow_apy?.["24h"])}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-8 text-center text-sm text-zinc-500">
                No market observations are available for this period.
              </p>
            )}
          </div>

          <div className="mt-5 flex items-start gap-2 border-t border-white/[0.06] pt-4 text-xs leading-5 text-zinc-500">
            <Database className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{history.methodologyNote}</p>
          </div>
        </>
      ) : (
        <p className="py-10 text-center text-sm text-zinc-500">
          No historical data is available.
        </p>
      )}
    </section>
  );
}

