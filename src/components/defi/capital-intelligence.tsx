
"use client";

import { useMemo } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Coins,
  Droplets,
  Gauge,
  Layers,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

type TokenInfo = {
  address: string;
  name: string;
  symbol: string;
  priceUsd: number | null;
};

type Market = {
  marketId: string;
  loanToken: TokenInfo;
  collateralToken: TokenInfo;
  lltv: number;
  supplyUsd: number | null;
  borrowUsd: number | null;
  liquidityUsd: number | null;
  utilizationRate: number | null;
  supplyApy: Record<string, number | null>;
  borrowApy: Record<string, number | null>;
  dataAvailable: boolean;
};

type Props = {
  markets: Market[];
  paginationComplete?: boolean;
};

const LOW_LIQUIDITY_USD = 100_000;
const CRITICAL_LIQUIDITY_USD = 10_000;
const HIGH_UTILIZATION = 0.9;
const APY_OUTLIER = 1;

function usd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "Unavailable";

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

function percent(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "Unavailable";
  return `${(value * 100).toFixed(2)}%`;
}

function shortAddress(value: string): string {
  return `${value.slice(0, 8)}...${value.slice(-6)}`;
}

function Section({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-white/[0.07] bg-[#101116] p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="mt-0.5 text-blue-400">{icon}</span>
        <div>
          <h2 className="text-lg font-semibold text-white">{title}</h2>
          <p className="mt-1 text-sm text-zinc-500">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-2 break-words text-xl font-semibold text-white">
        {value}
      </p>
      {detail && <p className="mt-1 text-xs text-zinc-500">{detail}</p>}
    </div>
  );
}

function MarketTable({
  title,
  markets,
  value,
  valueLabel,
}: {
  title: string;
  markets: Market[];
  value: (market: Market) => number | null;
  valueLabel: string;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.07]">
      <div className="border-b border-white/[0.07] bg-white/[0.02] px-4 py-3">
        <h3 className="text-sm font-semibold text-zinc-200">{title}</h3>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left">
          <thead>
            <tr className="border-b border-white/[0.06] text-xs text-zinc-500">
              <th className="p-3 font-medium">Market</th>
              <th className="p-3 text-right font-medium">{valueLabel}</th>
              <th className="p-3 text-right font-medium">Utilization</th>
            </tr>
          </thead>
          <tbody>
            {markets.map((market) => (
              <tr
                key={market.marketId}
                className="border-b border-white/[0.05] last:border-0"
              >
                <td className="p-3">
                  <p className="text-sm font-medium text-white">
                    {market.loanToken.symbol} / {market.collateralToken.symbol}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-zinc-600">
                    {shortAddress(market.marketId)}
                  </p>
                </td>
                <td className="p-3 text-right text-sm font-medium tabular-nums text-zinc-200">
                  {usd(value(market))}
                </td>
                <td className="p-3 text-right text-sm tabular-nums text-zinc-400">
                  {percent(market.utilizationRate)}
                </td>
              </tr>
            ))}
            {markets.length === 0 && (
              <tr>
                <td colSpan={3} className="p-6 text-center text-sm text-zinc-500">
                  No market data available.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CapitalIntelligence({
  markets,
  paginationComplete = true,
}: Props) {
  const analytics = useMemo(() => {
    const pricedSupply = markets.filter(
      (market) => market.supplyUsd != null && Number.isFinite(market.supplyUsd)
    );

    const pricedBorrow = markets.filter(
      (market) => market.borrowUsd != null && Number.isFinite(market.borrowUsd)
    );

    const pricedLiquidity = markets.filter(
      (market) =>
        market.liquidityUsd != null && Number.isFinite(market.liquidityUsd)
    );

    const supplyTotal = pricedSupply.reduce(
      (sum, market) => sum + (market.supplyUsd ?? 0),
      0
    );

    const borrowTotal = pricedBorrow.reduce(
      (sum, market) => sum + (market.borrowUsd ?? 0),
      0
    );

    const liquidityTotal = pricedLiquidity.reduce(
      (sum, market) => sum + (market.liquidityUsd ?? 0),
      0
    );

    const topSupply = [...pricedSupply]
      .sort((a, b) => (b.supplyUsd ?? 0) - (a.supplyUsd ?? 0))
      .slice(0, 10);

    const topBorrow = [...pricedBorrow]
      .sort((a, b) => (b.borrowUsd ?? 0) - (a.borrowUsd ?? 0))
      .slice(0, 10);

    const topLiquidity = [...pricedLiquidity]
      .sort((a, b) => (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0))
      .slice(0, 10);

    const criticalLiquidity = pricedLiquidity.filter(
      (market) => (market.liquidityUsd ?? Infinity) < CRITICAL_LIQUIDITY_USD
    );

    const lowLiquidity = pricedLiquidity.filter(
      (market) =>
        (market.liquidityUsd ?? Infinity) >= CRITICAL_LIQUIDITY_USD &&
        (market.liquidityUsd ?? Infinity) < LOW_LIQUIDITY_USD
    );

    const highUtilization = markets.filter(
      (market) =>
        market.utilizationRate != null &&
        Number.isFinite(market.utilizationRate) &&
        market.utilizationRate >= HIGH_UTILIZATION
    );

    const supplyApys = markets
      .map((market) => ({
        market,
        apy: market.supplyApy["24h"],
      }))
      .filter(
        (item): item is { market: Market; apy: number } =>
          item.apy != null && Number.isFinite(item.apy)
      );

    const borrowApys = markets
      .map((market) => ({
        market,
        apy: market.borrowApy["24h"],
      }))
      .filter(
        (item): item is { market: Market; apy: number } =>
          item.apy != null && Number.isFinite(item.apy)
      );

    const highestSupply = [...supplyApys].sort(
      (a, b) => b.apy - a.apy
    )[0] ?? null;

    const lowestSupply = [...supplyApys].sort(
      (a, b) => a.apy - b.apy
    )[0] ?? null;

    const highestBorrow = [...borrowApys].sort(
      (a, b) => b.apy - a.apy
    )[0] ?? null;

    const lowestBorrow = [...borrowApys].sort(
      (a, b) => a.apy - b.apy
    )[0] ?? null;

    const apyOutliers = [
      ...supplyApys.filter((item) => Math.abs(item.apy) > APY_OUTLIER),
      ...borrowApys.filter((item) => Math.abs(item.apy) > APY_OUTLIER),
    ];

    const collateralMap = new Map<
      string,
      { symbol: string; name: string; count: number; supply: number; borrow: number }
    >();

    const loanMap = new Map<
      string,
      { symbol: string; name: string; count: number; supply: number; borrow: number }
    >();

    for (const market of markets) {
      const collateralKey = market.collateralToken.address.toLowerCase();
      const collateral = collateralMap.get(collateralKey) ?? {
        symbol: market.collateralToken.symbol,
        name: market.collateralToken.name,
        count: 0,
        supply: 0,
        borrow: 0,
      };

      collateral.count += 1;
      collateral.supply += market.supplyUsd ?? 0;
      collateral.borrow += market.borrowUsd ?? 0;
      collateralMap.set(collateralKey, collateral);

      const loanKey = market.loanToken.address.toLowerCase();
      const loan = loanMap.get(loanKey) ?? {
        symbol: market.loanToken.symbol,
        name: market.loanToken.name,
        count: 0,
        supply: 0,
        borrow: 0,
      };

      loan.count += 1;
      loan.supply += market.supplyUsd ?? 0;
      loan.borrow += market.borrowUsd ?? 0;
      loanMap.set(loanKey, loan);
    }

    const collateralExposure = [...collateralMap.values()].sort(
      (a, b) => b.borrow - a.borrow
    );

    const loanExposure = [...loanMap.values()].sort(
      (a, b) => b.borrow - a.borrow
    );

    const lltvGroups = {
      conservative: markets.filter((market) => market.lltv > 0 && market.lltv <= 0.75).length,
      moderate: markets.filter((market) => market.lltv > 0.75 && market.lltv <= 0.9).length,
      high: markets.filter((market) => market.lltv > 0.9 && market.lltv <= 0.95).length,
      veryHigh: markets.filter((market) => market.lltv > 0.95).length,
      unavailable: markets.filter((market) => !Number.isFinite(market.lltv) || market.lltv <= 0).length,
    };

    const topTenSupplyValue = topSupply.reduce(
      (sum, market) => sum + (market.supplyUsd ?? 0),
      0
    );

    const topTenBorrowValue = topBorrow.reduce(
      (sum, market) => sum + (market.borrowUsd ?? 0),
      0
    );

    return {
      pricedSupplyCount: pricedSupply.length,
      pricedBorrowCount: pricedBorrow.length,
      pricedLiquidityCount: pricedLiquidity.length,
      supplyTotal,
      borrowTotal,
      liquidityTotal,
      topSupply,
      topBorrow,
      topLiquidity,
      criticalLiquidity,
      lowLiquidity,
      highUtilization,
      highestSupply,
      lowestSupply,
      highestBorrow,
      lowestBorrow,
      apyOutliers,
      supplyApyCount: supplyApys.length,
      borrowApyCount: borrowApys.length,
      collateralExposure,
      loanExposure,
      lltvGroups,
      topTenSupplyShare:
        supplyTotal > 0 ? (topTenSupplyValue / supplyTotal) * 100 : null,
      topTenBorrowShare:
        borrowTotal > 0 ? (topTenBorrowValue / borrowTotal) * 100 : null,
    };
  }, [markets]);

  const complete = paginationComplete;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-blue-500/15 bg-[#101116] p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-blue-400" />
            <h2 className="text-lg font-semibold text-white">
              Base DeFi Capital Intelligence
            </h2>
          </div>
          <span
            className={`w-fit rounded-lg border px-3 py-1.5 text-xs ${
              complete
                ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-300"
                : "border-amber-500/20 bg-amber-500/5 text-amber-300"
            }`}
          >
            {complete ? "Market pagination complete" : "Partial market coverage"}
          </span>
        </div>

        <p className="mt-2 text-sm leading-6 text-zinc-500">
          Market-level supply, borrowing, liquidity, APY and collateral
          configuration analytics from the returned Morpho market dataset.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat
            label="Markets with supply valuation"
            value={`${analytics.pricedSupplyCount} / ${markets.length}`}
          />
          <Stat
            label="Markets with borrow valuation"
            value={`${analytics.pricedBorrowCount} / ${markets.length}`}
          />
          <Stat
            label="Markets with liquidity valuation"
            value={`${analytics.pricedLiquidityCount} / ${markets.length}`}
          />
          <Stat
            label="Markets with high utilization"
            value={String(analytics.highUtilization.length)}
            detail="At or above 90%"
          />
        </div>
      </section>

      <Section
        title="Capital Concentration"
        description="Top markets ranked by known USD supply, borrow and reported liquidity."
        icon={<Layers className="h-5 w-5" />}
      >
        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Stat
            label="Top 10 supply concentration"
            value={percent(
              analytics.topTenSupplyShare == null
                ? null
                : analytics.topTenSupplyShare / 100
            )}
            detail="Share of markets with known supply USD"
          />
          <Stat
            label="Top 10 borrow concentration"
            value={percent(
              analytics.topTenBorrowShare == null
                ? null
                : analytics.topTenBorrowShare / 100
            )}
            detail="Share of markets with known borrow USD"
          />
          <Stat
            label="Known market liquidity"
            value={usd(analytics.liquidityTotal)}
            detail={`${analytics.pricedLiquidityCount} markets valued`}
          />
        </div>

        {!complete && (
          <p className="mb-4 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-300">
            Concentration percentages represent only the markets returned
            by the API. Pagination is incomplete, so network-wide ranking
            and shares may be understated.
          </p>
        )}

        <div className="grid gap-4 xl:grid-cols-2">
          <MarketTable
            title="Top 10 Markets by Supply"
            markets={analytics.topSupply}
            value={(market) => market.supplyUsd}
            valueLabel="Supply"
          />
          <MarketTable
            title="Top 10 Markets by Borrow"
            markets={analytics.topBorrow}
            value={(market) => market.borrowUsd}
            valueLabel="Borrow"
          />
        </div>

        <div className="mt-4">
          <MarketTable
            title="Largest Available Liquidity Pools"
            markets={analytics.topLiquidity}
            value={(market) => market.liquidityUsd}
            valueLabel="Liquidity"
          />
        </div>
      </Section>

      <Section
        title="Liquidity Stress Monitor"
        description="Liquidity and utilization screening indicators. These are not withdrawal guarantees."
        icon={<Droplets className="h-5 w-5" />}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Stat
            label="Critical liquidity"
            value={String(analytics.criticalLiquidity.length)}
            detail="Below $10,000"
          />
          <Stat
            label="Low liquidity"
            value={String(analytics.lowLiquidity.length)}
            detail="$10,000 to below $100,000"
          />
          <Stat
            label="High utilization"
            value={String(analytics.highUtilization.length)}
            detail="90% utilization or higher"
          />
        </div>

        <div className="mt-5 space-y-3">
          {analytics.criticalLiquidity.map((market) => (
            <div
              key={market.marketId}
              className="flex flex-col justify-between gap-2 rounded-xl border border-red-500/20 bg-red-500/[0.04] p-4 sm:flex-row sm:items-center"
            >
              <div>
                <p className="text-sm font-semibold text-white">
                  {market.loanToken.symbol} / {market.collateralToken.symbol}
                </p>
                <p className="mt-1 font-mono text-[10px] text-zinc-500">
                  {shortAddress(market.marketId)}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-sm font-semibold text-red-300">
                  {usd(market.liquidityUsd)}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Utilization: {percent(market.utilizationRate)}
                </p>
                <span className="mt-2 inline-flex items-center gap-1 text-xs text-red-300">
                  <AlertTriangle className="h-3 w-3" />
                  Critical liquidity
                </span>
              </div>
            </div>
          ))}

          {analytics.lowLiquidity.map((market) => (
            <div
              key={market.marketId}
              className="flex flex-col justify-between gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.03] p-4 sm:flex-row sm:items-center"
            >
              <div>
                <p className="text-sm font-semibold text-white">
                  {market.loanToken.symbol} / {market.collateralToken.symbol}
                </p>
                <p className="mt-1 font-mono text-[10px] text-zinc-500">
                  {shortAddress(market.marketId)}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-sm font-semibold text-amber-300">
                  {usd(market.liquidityUsd)}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Utilization: {percent(market.utilizationRate)}
                </p>
                <span className="mt-2 inline-flex items-center gap-1 text-xs text-amber-300">
                  <AlertTriangle className="h-3 w-3" />
                  Low liquidity
                </span>
              </div>
            </div>
          ))}

          {analytics.criticalLiquidity.length === 0 &&
            analytics.lowLiquidity.length === 0 && (
              <p className="rounded-xl border border-white/[0.07] bg-black/20 p-5 text-sm text-zinc-500">
                No markets currently fall below the configured liquidity
                thresholds among markets with known liquidity valuations.
              </p>
            )}
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-white/[0.07]">
          <table className="w-full min-w-[520px] text-left">
            <thead>
              <tr className="border-b border-white/[0.07] text-xs text-zinc-500">
                <th className="p-3 font-medium">High utilization market</th>
                <th className="p-3 text-right font-medium">Utilization</th>
                <th className="p-3 text-right font-medium">Liquidity</th>
              </tr>
            </thead>
            <tbody>
              {[...analytics.highUtilization]
                .sort(
                  (a, b) =>
                    (b.utilizationRate ?? 0) - (a.utilizationRate ?? 0)
                )
                .slice(0, 10)
                .map((market) => (
                  <tr
                    key={market.marketId}
                    className="border-b border-white/[0.05] last:border-0"
                  >
                    <td className="p-3 text-sm text-white">
                      {market.loanToken.symbol} / {market.collateralToken.symbol}
                    </td>
                    <td className="p-3 text-right text-sm text-amber-300">
                      {percent(market.utilizationRate)}
                    </td>
                    <td className="p-3 text-right text-sm text-zinc-300">
                      {usd(market.liquidityUsd)}
                    </td>
                  </tr>
                ))}
              {analytics.highUtilization.length === 0 && (
                <tr>
                  <td colSpan={3} className="p-5 text-center text-sm text-zinc-500">
                    No high-utilization markets detected.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="APY Intelligence"
        description="24-hour historical average APY comparisons across returned markets."
        icon={<TrendingUp className="h-5 w-5" />}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat
            label="Highest supply APY"
            value={percent(analytics.highestSupply?.apy)}
            detail={
              analytics.highestSupply
                ? `${analytics.highestSupply.market.loanToken.symbol} / ${analytics.highestSupply.market.collateralToken.symbol}`
                : "No APY data"
            }
          />
          <Stat
            label="Lowest supply APY"
            value={percent(analytics.lowestSupply?.apy)}
            detail={
              analytics.lowestSupply
                ? `${analytics.lowestSupply.market.loanToken.symbol} / ${analytics.lowestSupply.market.collateralToken.symbol}`
                : "No APY data"
            }
          />
          <Stat
            label="Highest borrow APY"
            value={percent(analytics.highestBorrow?.apy)}
            detail={
              analytics.highestBorrow
                ? `${analytics.highestBorrow.market.loanToken.symbol} / ${analytics.highestBorrow.market.collateralToken.symbol}`
                : "No APY data"
            }
          />
          <Stat
            label="Lowest borrow APY"
            value={percent(analytics.lowestBorrow?.apy)}
            detail={
              analytics.lowestBorrow
                ? `${analytics.lowestBorrow.market.loanToken.symbol} / ${analytics.lowestBorrow.market.collateralToken.symbol}`
                : "No APY data"
            }
          />
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Stat
            label="Supply APY observations"
            value={String(analytics.supplyApyCount)}
          />
          <Stat
            label="Borrow APY observations"
            value={String(analytics.borrowApyCount)}
          />
          <Stat
            label="APY outlier observations"
            value={String(analytics.apyOutliers.length)}
            detail="Absolute APY above 100%"
          />
        </div>

        <div className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <p className="text-sm font-medium text-amber-200">
              APY Outlier Screening
            </p>
          </div>
          <p className="mt-2 text-xs leading-5 text-zinc-400">
            {analytics.apyOutliers.length} APY observations exceed the
            configured absolute 100% threshold. Extreme APY can reflect
            market conditions, incentives, low liquidity or data anomalies.
            It is not a forecast or a recommendation.
          </p>
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-white/[0.07]">
          <table className="w-full min-w-[600px] text-left">
            <thead>
              <tr className="border-b border-white/[0.07] text-xs text-zinc-500">
                <th className="p-3 font-medium">Outlier market</th>
                <th className="p-3 text-right font-medium">Supply APY</th>
                <th className="p-3 text-right font-medium">Borrow APY</th>
              </tr>
            </thead>
            <tbody>
              {analytics.apyOutliers
                .filter(
                  (item, index, array) =>
                    array.findIndex(
                      (candidate) =>
                        candidate.market.marketId === item.market.marketId
                    ) === index
                )
                .slice(0, 20)
                .map((item) => (
                  <tr
                    key={item.market.marketId}
                    className="border-b border-white/[0.05] last:border-0"
                  >
                    <td className="p-3 text-sm text-white">
                      {item.market.loanToken.symbol} / {item.market.collateralToken.symbol}
                    </td>
                    <td className="p-3 text-right text-sm text-emerald-300">
                      {percent(item.market.supplyApy["24h"])}
                    </td>
                    <td className="p-3 text-right text-sm text-amber-300">
                      {percent(item.market.borrowApy["24h"])}
                    </td>
                  </tr>
                ))}
              {analytics.apyOutliers.length === 0 && (
                <tr>
                  <td colSpan={3} className="p-5 text-center text-sm text-zinc-500">
                    No APY outliers detected.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="Collateral and Asset Exposure"
        description="Market counts and associated loan capital grouped by token. This is not actual borrower collateral balance."
        icon={<Coins className="h-5 w-5" />}
      >
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="overflow-hidden rounded-xl border border-white/[0.07]">
            <div className="border-b border-white/[0.07] bg-white/[0.02] px-4 py-3">
              <h3 className="text-sm font-semibold text-zinc-200">
                Collateral Asset Exposure
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left">
                <thead>
                  <tr className="border-b border-white/[0.06] text-xs text-zinc-500">
                    <th className="p-3 font-medium">Collateral</th>
                    <th className="p-3 text-right font-medium">Markets</th>
                    <th className="p-3 text-right font-medium">Associated borrow</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.collateralExposure.slice(0, 15).map((item) => (
                    <tr
                      key={item.symbol + item.name}
                      className="border-b border-white/[0.05] last:border-0"
                    >
                      <td className="p-3">
                        <p className="text-sm font-medium text-white">{item.symbol}</p>
                        <p className="text-xs text-zinc-500">{item.name}</p>
                      </td>
                      <td className="p-3 text-right text-sm text-zinc-300">
                        {item.count}
                      </td>
                      <td className="p-3 text-right text-sm text-zinc-300">
                        {usd(item.borrow)}
                      </td>
                    </tr>
                  ))}
                  {analytics.collateralExposure.length === 0 && (
                    <tr>
                      <td colSpan={3} className="p-5 text-center text-sm text-zinc-500">
                        No collateral metadata available.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-white/[0.07]">
            <div className="border-b border-white/[0.07] bg-white/[0.02] px-4 py-3">
              <h3 className="text-sm font-semibold text-zinc-200">
                Loan Asset Concentration
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left">
                <thead>
                  <tr className="border-b border-white/[0.06] text-xs text-zinc-500">
                    <th className="p-3 font-medium">Loan asset</th>
                    <th className="p-3 text-right font-medium">Markets</th>
                    <th className="p-3 text-right font-medium">Borrow</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.loanExposure.slice(0, 15).map((item) => (
                    <tr
                      key={item.symbol + item.name}
                      className="border-b border-white/[0.05] last:border-0"
                    >
                      <td className="p-3">
                        <p className="text-sm font-medium text-white">{item.symbol}</p>
                        <p className="text-xs text-zinc-500">{item.name}</p>
                      </td>
                      <td className="p-3 text-right text-sm text-zinc-300">
                        {item.count}
                      </td>
                      <td className="p-3 text-right text-sm text-zinc-300">
                        {usd(item.borrow)}
                      </td>
                    </tr>
                  ))}
                  {analytics.loanExposure.length === 0 && (
                    <tr>
                      <td colSpan={3} className="p-5 text-center text-sm text-zinc-500">
                        No loan token metadata available.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-white/[0.07] bg-black/20 p-4">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-blue-400" />
            <h3 className="text-sm font-semibold text-white">
              LLTV Market Classification
            </h3>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            Grouped by configured market LLTV parameter, not actual borrower
            health or liquidation probability.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Stat label="Up to 75%" value={String(analytics.lltvGroups.conservative)} detail="Lower LLTV group" />
            <Stat label="75% to 90%" value={String(analytics.lltvGroups.moderate)} detail="Moderate LLTV group" />
            <Stat label="90% to 95%" value={String(analytics.lltvGroups.high)} detail="High LLTV group" />
            <Stat label="Above 95%" value={String(analytics.lltvGroups.veryHigh)} detail="Very high LLTV group" />
            <Stat label="Unavailable" value={String(analytics.lltvGroups.unavailable)} detail="Missing or invalid LLTV" />
          </div>
        </div>
      </Section>

            <Section
        title="Current Market Snapshot"
        description="Latest provider-reported Morpho market totals."
        icon={<TrendingUp className="h-5 w-5" />}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Stat label="Current supply snapshot" value={usd(analytics.supplyTotal)} />
          <Stat label="Current borrow snapshot" value={usd(analytics.borrowTotal)} />
          <Stat label="Current liquidity snapshot" value={usd(analytics.liquidityTotal)} />
        </div>
      </Section>

      <Section
        title="Analytics Methodology"
        description="Coverage, calculations and limitations."
        icon={<ShieldCheck className="h-5 w-5" />}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
            <div className="flex items-center gap-2">
              <ArrowUpRight className="h-4 w-4 text-blue-400" />
              <p className="text-sm font-medium text-white">Utilization</p>
            </div>
            <p className="mt-2 text-xs leading-5 text-zinc-500">
              Borrowed assets divided by supplied assets, using the
              provider-reported utilization rate. A high value indicates
              limited remaining market liquidity, not guaranteed withdrawal
              failure.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
            <div className="flex items-center gap-2">
              <ArrowDownRight className="h-4 w-4 text-blue-400" />
              <p className="text-sm font-medium text-white">Liquidity alerts</p>
            </div>
            <p className="mt-2 text-xs leading-5 text-zinc-500">
              Critical is below $10,000. Low is from $10,000 to below
              $100,000. Markets without a USD liquidity value are excluded
              from these counts.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-400" />
              <p className="text-sm font-medium text-white">APY screening</p>
            </div>
            <p className="mt-2 text-xs leading-5 text-zinc-500">
              APY values are 24-hour historical averages. An absolute APY
              above 100% is flagged for review. Historical APY does not
              guarantee future returns.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-400" />
              <p className="text-sm font-medium text-white">Data coverage</p>
            </div>
            <p className="mt-2 text-xs leading-5 text-zinc-500">
              USD-based rankings use markets with known USD valuations.
              Missing prices are excluded rather than treated as zero.
              Aggregate values can include related or overlapping market
              exposure.
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-white/[0.07] bg-black/20 p-4">
          <Activity className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
          <p className="text-xs leading-5 text-zinc-500">
            These analytics are informational research tools, not official
            Morpho risk ratings. Collateral grouping describes market
            configurations and associated loan capital, not the actual
            collateral deposited by individual borrowers. LLTV is a market
            parameter and does not establish wallet liquidation risk.
          </p>
        </div>
      </Section>
    </div>
  );
}

