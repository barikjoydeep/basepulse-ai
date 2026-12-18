"use client";

import { useEffect, useState } from "react";
import {
  LineChart,
  Line,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, RefreshCw } from "lucide-react";

type Stock = {
  symbol: string;
  name: string;
  contract_address: string;
  market_data?: {
    pair_address: string | null;
  } | null;
};

type Period = "24h" | "7d" | "30d";

type Point = {
  time: number;
  price: number | null;
};

type ChartResult = {
  success: boolean;
  candleCount?: number;
  points?: Point[];
  error?: string;
};

function formatPrice(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value < 1 ? 6 : 2,
  }).format(value);
}

export default function StockPriceHistory({
  stock,
}: {
  stock: Stock | null;
}) {
  const [period, setPeriod] = useState<Period>("24h");
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    data: ChartResult;
  } | null>(null);

  const token = stock?.contract_address ?? "";
  const pool = stock?.market_data?.pair_address ?? "";
  const key = `${token}:${pool}:${period}:${retry}`;

  useEffect(() => {
    if (!token || !pool) return;

    const controller = new AbortController();

    const query = new URLSearchParams({
      token,
      pool,
      period,
    });

    const timer = window.setTimeout(() => {
      void fetch(`/api/tokenized-stocks/chart?${query}`, {
        signal: controller.signal,
        cache: "no-store",
      })
        .then(async (response) => {
          const data: ChartResult = await response.json();

          if (!controller.signal.aborted) {
            setResult({ key, data });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setResult({
              key,
              data: {
                success: false,
                error: "Historical price request failed.",
              },
            });
          }
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [token, pool, period, key]);

  const data = result?.key === key ? result.data : null;
  const loading = Boolean(token && pool && !data);

  const points = data?.points ?? [];

  const validPoints = points.filter(
    (point) => point.price !== null
  );

  const latest = validPoints[validPoints.length - 1];

  return (
    <section className="min-w-0 rounded-2xl border border-white/[0.08] bg-[#101925]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] p-4">
        <div className="flex items-center gap-3">
          <Activity className="h-5 w-5 text-blue-400" />

          <div>
            <h2 className="text-sm font-semibold text-white">
              {stock ? `${stock.symbol} Price History` : "Price History"}
            </h2>

            <p className="mt-1 text-xs text-slate-500">
              Historical DEX prices · USD
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#0a111d] p-1">
          {(["24h", "7d", "30d"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setPeriod(value)}
              aria-pressed={period === value}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                period === value
                  ? "bg-blue-500/20 text-blue-300"
                  : "text-slate-500 hover:text-white"
              }`}
            >
              {value.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4">
        {!token || !pool ? (
          <div className="flex h-40 items-center justify-center text-xs text-slate-500">
            No verified DEX pool for this asset.
          </div>
        ) : loading ? (
          <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-400">
            <RefreshCw className="h-4 w-4 animate-spin" />
            Loading historical prices...
          </div>
        ) : !data?.success ? (
          <div className="flex h-40 flex-col items-center justify-center gap-3 text-center">
            <p className="text-xs text-slate-400">
              {data?.error ?? "Price history unavailable."}
            </p>

            <button
              type="button"
              onClick={() => setRetry((value) => value + 1)}
              className="rounded-lg bg-blue-500/15 px-4 py-2 text-xs text-blue-300"
            >
              Try again
            </button>
          </div>
        ) : validPoints.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-xs text-slate-500">
            No recorded prices in this period.
          </div>
        ) : (
          <>
            <p className="text-xs text-slate-500">
              Latest recorded candle
            </p>

            <p className="mt-1 text-2xl font-semibold text-white">
              {latest?.price != null
                ? formatPrice(latest.price)
                : "Unavailable"}
            </p>

            <div className="mt-4 h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points}>
                  <CartesianGrid
                    stroke="#253244"
                    strokeDasharray="3 4"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="time"
                    type="number"
                    domain={["dataMin", "dataMax"]}
                    tick={{ fill: "#8291a5", fontSize: 10 }}
                    tickFormatter={(value) =>
                      new Date(value).toLocaleString(
                        "en-US",
                        period === "24h"
                          ? { hour: "numeric", minute: "2-digit" }
                          : { month: "short", day: "numeric" }
                      )
                    }
                  />

                  <YAxis
                    domain={["auto", "auto"]}
                    tick={{ fill: "#8291a5", fontSize: 10 }}
                    tickFormatter={formatPrice}
                    width={76}
                  />

                  <Tooltip
                    labelFormatter={(value) =>
                      new Date(Number(value)).toLocaleString()
                    }
                    contentStyle={{
                      background: "#0b1320",
                      border: "1px solid #334155",
                      borderRadius: 8,
                    }}
                  />

                  <Line
                    type="linear"
                    dataKey="price"
                    name="USD price"
                    stroke="#60a5fa"
                    strokeWidth={2}
                    dot={validPoints.length < 8}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-white/[0.06] pt-3 text-[11px] text-slate-500">
              <span>Source: GeckoTerminal</span>
              <span>
                {validPoints.length} recorded candles
              </span>
            </div>
          </>
        )}
      </div>
    </section>
  );
}