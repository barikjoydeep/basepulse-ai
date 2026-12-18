"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  Activity,
  ArrowDownUp,
  ArrowUpRight,
  BrainCircuit,
  ChartNoAxesCombined,
  CircleDollarSign,
  ShieldCheck,
  Wallet,
  RefreshCw,
  ChevronDown,
  ChartCandlestick,
  Layers,
  Compass,
} from "lucide-react";

import { useAccount, useBalance } from "wagmi";
import { base } from "wagmi/chains";
import { formatUnits } from "viem";

import TokenHoldings from "@/components/portfolio/token-holdings";
import AssetExplorer from "@/components/assets/asset-explorer";
import { ResearchAgent } from "@/components/research/research-agent";

type EthPriceResponse = {
  priceUsd: number | null;
  liquidityUsd: number | null;
  source: string;
};

type DeFiPosition = {
  chain_id: number;
  market_id: string;
  supply_shares: string;
  borrow_shares: string;
  collateral_assets: string;
  valuationAvailable?: boolean;
  valuationError?: string | null;

  market?: {
    uniqueKey?: string;
    loanToken?: {
      address?: string;
      symbol?: string;
      decimals?: number;
    };
    collateralToken?: {
      address?: string;
      symbol?: string;
      decimals?: number;
    };
  };

  loanToken?: {
    address?: string;
    symbol?: string;
    decimals?: number;
    priceUsd?: string | null;
  };

  collateralToken?: {
    address?: string;
    symbol?: string;
    decimals?: number;
    priceUsd?: string | null;
  };

  supplyAssets?: string | null;
  borrowAssets?: string | null;
  collateralAmount?: string | null;
  supplyUsd?: string | null;
  borrowUsd?: string | null;
  collateralUsd?: string | null;
};

type DeFiPositionsResponse = {
  success: boolean;
  source?: string;
  priceSource?: string;
  chainId?: number;
  walletAddress?: string;
  positionCount?: number;
  valuation?: {
    supplyUsd?: string;
    borrowUsd?: string;
    collateralUsd?: string;
  };
  positions?: DeFiPosition[];
  hasMore?: boolean;
  error?: string;
};

type AaveAssetPosition = {
  market?: {
    name?: string;
    chain?: {
      chainId?: number;
    };
  };
  currency?: {
    symbol?: string;
    name?: string;
    address?: string;
  };
  balance?: {
    amount?: {
      value?: string | number;
    };
    usd?: number | string | null;
  };
  debt?: {
    amount?: {
      value?: string | number;
    };
    usd?: number | string | null;
  };
  apy?: {
    formatted?: string;
  };
  isCollateral?: boolean;
  canBeCollateral?: boolean;
};

type AavePositionsResponse = {
  success: boolean;
  protocol?: string;
  chainId?: number;
  supplyCount?: number;
  borrowCount?: number;
  positionCount?: number;
  supplies?: AaveAssetPosition[];
  borrows?: AaveAssetPosition[];
  error?: string;
};

type CompoundCollateral = {
  tokenAddress: string;
  symbol: string;
  decimals: number;
  amount: string;
  rawAmount: string;
  priceUsd?: string;
  usdValue?: string;
  borrowCollateralFactor: string;
  liquidateCollateralFactor: string;
};

type CompoundPositionsResponse = {
  success: boolean;
  source?: string;
  priceSource?: string;
  priceDecimals?: number;
  protocol?: string;
  chainId?: number;
  walletAddress?: string;
  cometAddress?: string;

  baseAsset?: {
    address: string;
    symbol: string;
    decimals: number;
    priceFeed?: string;
    priceUsd?: string;
    supplyAmount: string;
    supplyRaw: string;
    supplyUsd?: string;
    borrowAmount: string;
    borrowRaw: string;
    borrowUsd?: string;
  };

  collaterals?: CompoundCollateral[];
  collateralUsdTotal?: string;
  isBorrowCollateralized?: boolean;
  supplyCount?: number;
  borrowCount?: number;
  collateralCount?: number;
  positionCount?: number;
  error?: string;
};

type MoonwellPosition = {
  marketAddress: string;
  tokenAddress: string;
  symbol: string;
  name: string;
  decimals: number;
  marketTokenDecimals: number;
  marketTokenBalance: string;
  exchangeRate: string;
  supplyRaw: string;
  borrowRaw: string;
  supplyAmount: string;
  borrowAmount: string;
  supplyUsd: string | null;
  borrowUsd: string | null;
  priceUsd: string | null;
  isCollateral: boolean;
  valuationAvailable: boolean;
};

type MoonwellPositionsResponse = {
  success: boolean;
  source?: string;
  priceSource?: string;
  protocol?: string;
  chainId?: number;
  walletAddress?: string;
  comptrollerAddress?: string;
  oracleAddress?: string;
  marketCount?: number;
  checkedMarketCount?: number;
  failedMarketCount?: number;
  positionCount?: number;
  supplyCount?: number;
  borrowCount?: number;
  positions?: MoonwellPosition[];

  valuation?: {
    supplyUsd: string | null;
    borrowUsd: string | null;
    complete: boolean;
  };

  marketErrors?: Array<{
    marketAddress: string;
    error: string;
  }>;

  error?: string;
  details?: string;
};

function SectionHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="mb-5">
      <h2 className="text-lg font-semibold tracking-tight text-white">
        {title}
      </h2>
      <p className="mt-1 text-sm text-zinc-500">
        {description}
      </p>
    </div>
  );
}

function formatEthBalance(value: bigint, decimals: number) {
  const formatted = formatUnits(value, decimals);

  const [whole, fraction = ""] = formatted.split(".");

  const formattedWhole = BigInt(whole).toLocaleString("en-US");

  const formattedFraction = fraction
    .slice(0, 6)
    .replace(/0+$/, "");

  return formattedFraction
    ? `${formattedWhole}.${formattedFraction}`
    : formattedWhole;
}

function formatUsd(value: number | null) {
  if (value === null || !Number.isFinite(value)) {
    return "Unavailable";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatAaveUsd(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") {
    return "Unavailable";
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return "Unavailable";
  }

  return formatUsd(parsed);
}

function formatAaveAmount(value: string | number | undefined) {
  if (value === undefined || value === null || value === "") {
    return "Unavailable";
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return "Unavailable";
  }

  return parsed.toLocaleString("en-US", {
    maximumFractionDigits: 8,
  });
}

function formatRawAmount(value: string) {
  if (!/^\d+$/.test(value)) {
    return "Unavailable";
  }

  try {
    return BigInt(value).toLocaleString("en-US");
  } catch {
    return "Unavailable";
  }
}

function formatMorphoAmount(value: string | null | undefined) {
  if (value === null || value === undefined || value === "") {
    return "Unavailable";
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return "Unavailable";
  }

  return parsed.toLocaleString("en-US", {
    maximumFractionDigits: 8,
  });
}

function formatMorphoUsd(value: string | null | undefined) {
  if (value === null || value === undefined || value === "") {
    return "Unavailable";
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return "Unavailable";
  }

  return formatUsd(parsed);
}

function formatCompoundAmount(value: string | undefined) {
  if (value === undefined || value === "") {
    return "Unavailable";
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return "Unavailable";
  }

  return parsed.toLocaleString("en-US", {
    maximumFractionDigits: 8,
  });
}

function formatCompoundUsd(value: string | undefined) {
  if (value === undefined || value === "") {
    return "Unavailable";
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return "Unavailable";
  }

  return formatUsd(parsed);
}

function WalletWorkspace({
  ethPrice,
  ethPriceLoading,
  ethPriceError,
}: {
  ethPrice: number | null;
  ethPriceLoading: boolean;
  ethPriceError: boolean;
}) {
  const { address, isConnected, chain } = useAccount();

  const isBaseMainnet = chain?.id === base.id;

  const {
    data: balance,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useBalance({
    address,
    chainId: base.id,
    query: {
      enabled: Boolean(isConnected && address && isBaseMainnet),
      refetchInterval: 15000,
    },
  });

  const [tokenUsdValue, setTokenUsdValue] =
    useState<number | null>(null);

  const [defiPositions, setDefiPositions] =
    useState<DeFiPosition[]>([]);

  const [defiPositionsLoading, setDefiPositionsLoading] =
    useState(Boolean(isConnected && address && isBaseMainnet));

  const [defiPositionsError, setDefiPositionsError] =
    useState(false);

  const [defiPositionsPartial, setDefiPositionsPartial] =
    useState(false);

  const [aaveSupplies, setAaveSupplies] =
    useState<AaveAssetPosition[]>([]);

  const [aaveBorrows, setAaveBorrows] =
    useState<AaveAssetPosition[]>([]);

  const [aaveLoading, setAaveLoading] =
    useState(Boolean(isConnected && address && isBaseMainnet));

  const [aaveError, setAaveError] = useState(false);

  const [compoundData, setCompoundData] =
    useState<CompoundPositionsResponse | null>(null);

  const [compoundLoading, setCompoundLoading] =
    useState(Boolean(isConnected && address && isBaseMainnet));

  const [compoundError, setCompoundError] = useState(false);

  const [moonwellData, setMoonwellData] =
    useState<MoonwellPositionsResponse | null>(null);

  const [moonwellLoading, setMoonwellLoading] =
    useState(Boolean(isConnected && address && isBaseMainnet));

  const [moonwellError, setMoonwellError] = useState(false);

  useEffect(() => {
    let isActive = true;
    let interval: number | undefined;
    let controller: AbortController | null = null;

    setDefiPositions([]);

    async function fetchDeFiPositions() {
      if (!isConnected || !address || !isBaseMainnet) {
        setDefiPositions([]);
        setDefiPositionsLoading(false);
        setDefiPositionsError(false);
        return;
      }

      controller?.abort();

      const requestController = new AbortController();
      controller = requestController;

      setDefiPositionsLoading(true);
      setDefiPositionsError(false);

      try {
        const response = await fetch(
          `/api/defi/positions?address=${encodeURIComponent(address)}`,
          {
            cache: "no-store",
            signal: requestController.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Unable to fetch DeFi positions.");
        }

        const data =
          (await response.json()) as DeFiPositionsResponse;

        if (!data.success || !Array.isArray(data.positions)) {
          throw new Error("Invalid DeFi positions response.");
        }

        if (isActive && !requestController.signal.aborted) {
          const basePositions = data.positions.filter(
            (position) =>
              position.chain_id === base.id &&
              typeof position.market_id === "string"
          );

          setDefiPositions(basePositions);
          setDefiPositionsPartial(data.hasMore === true);
          setDefiPositionsError(false);
        }
      } catch (error) {
        if (
          isActive &&
          !(error instanceof Error && error.name === "AbortError")
        ) {
          setDefiPositions([]);
          setDefiPositionsError(true);
        }
      } finally {
        if (isActive && !requestController.signal.aborted) {
          setDefiPositionsLoading(false);
        }
      }
    }

    if (isConnected && address && isBaseMainnet) {
      void fetchDeFiPositions();

      interval = window.setInterval(
        fetchDeFiPositions,
        60000
      );
    } else {
      setDefiPositionsLoading(false);
      setDefiPositionsError(false);
    }

    return () => {
      isActive = false;
      controller?.abort();

      if (interval !== undefined) {
        window.clearInterval(interval);
      }
    };
  }, [address, isConnected, isBaseMainnet]);

  useEffect(() => {
    let isActive = true;
    let interval: number | undefined;
    let controller: AbortController | null = null;

    setAaveSupplies([]);
    setAaveBorrows([]);

    async function fetchAavePositions() {
      if (!isConnected || !address || !isBaseMainnet) {
        setAaveSupplies([]);
        setAaveBorrows([]);
        setAaveLoading(false);
        setAaveError(false);
        return;
      }

      controller?.abort();

      const requestController = new AbortController();
      controller = requestController;

      setAaveLoading(true);
      setAaveError(false);

      try {
        const response = await fetch(
          `/api/defi/aave?address=${encodeURIComponent(address)}`,
          {
            cache: "no-store",
            signal: requestController.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Unable to fetch Aave positions.");
        }

        const data =
          (await response.json()) as AavePositionsResponse;

        if (
          !data.success ||
          data.chainId !== base.id ||
          !Array.isArray(data.supplies) ||
          !Array.isArray(data.borrows)
        ) {
          throw new Error("Invalid Aave positions response.");
        }

        if (isActive && !requestController.signal.aborted) {
          setAaveSupplies(data.supplies);
          setAaveBorrows(data.borrows);
          setAaveError(false);
        }
      } catch (error) {
        if (
          isActive &&
          !(error instanceof Error && error.name === "AbortError")
        ) {
          setAaveSupplies([]);
          setAaveBorrows([]);
          setAaveError(true);
        }
      } finally {
        if (isActive && !requestController.signal.aborted) {
          setAaveLoading(false);
        }
      }
    }

    if (isConnected && address && isBaseMainnet) {
      void fetchAavePositions();

      interval = window.setInterval(
        fetchAavePositions,
        60000
      );
    } else {
      setAaveLoading(false);
      setAaveError(false);
    }

    return () => {
      isActive = false;
      controller?.abort();

      if (interval !== undefined) {
        window.clearInterval(interval);
      }
    };
  }, [address, isConnected, isBaseMainnet]);

  useEffect(() => {
    let isActive = true;
    let interval: number | undefined;
    let controller: AbortController | null = null;

    setCompoundData(null);

    async function fetchCompoundPositions() {
      if (!isConnected || !address || !isBaseMainnet) {
        setCompoundData(null);
        setCompoundLoading(false);
        setCompoundError(false);
        return;
      }

      controller?.abort();

      const requestController = new AbortController();
      controller = requestController;

      setCompoundLoading(true);
      setCompoundError(false);

      try {
        const response = await fetch(
          `/api/defi/compound?address=${encodeURIComponent(address)}`,
          {
            cache: "no-store",
            signal: requestController.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Unable to fetch Compound positions.");
        }

        const data =
          (await response.json()) as CompoundPositionsResponse;

        if (
          !data.success ||
          data.chainId !== base.id ||
          !data.baseAsset ||
          !Array.isArray(data.collaterals)
        ) {
          throw new Error("Invalid Compound positions response.");
        }

        if (isActive && !requestController.signal.aborted) {
          setCompoundData(data);
          setCompoundError(false);
        }
      } catch (error) {
        if (
          isActive &&
          !(error instanceof Error && error.name === "AbortError")
        ) {
          setCompoundData(null);
          setCompoundError(true);
        }
      } finally {
        if (isActive && !requestController.signal.aborted) {
          setCompoundLoading(false);
        }
      }
    }

    if (isConnected && address && isBaseMainnet) {
      void fetchCompoundPositions();

      interval = window.setInterval(
        fetchCompoundPositions,
        60000
      );
    } else {
      setCompoundLoading(false);
      setCompoundError(false);
    }

    return () => {
      isActive = false;
      controller?.abort();

      if (interval !== undefined) {
        window.clearInterval(interval);
      }
    };
  }, [address, isConnected, isBaseMainnet]);

  useEffect(() => {
    let isActive = true;
    let interval: number | undefined;
    let controller: AbortController | null = null;

    setMoonwellData(null);

    async function fetchMoonwellPositions() {
      if (!isConnected || !address || !isBaseMainnet) {
        setMoonwellData(null);
        setMoonwellLoading(false);
        setMoonwellError(false);
        return;
      }

      controller?.abort();

      const requestController = new AbortController();
      controller = requestController;

      setMoonwellLoading(true);
      setMoonwellError(false);

      try {
        const response = await fetch(
          `/api/defi/moonwell?address=${encodeURIComponent(address)}`,
          {
            cache: "no-store",
            signal: requestController.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Unable to fetch Moonwell positions.");
        }

        const data =
          (await response.json()) as MoonwellPositionsResponse;

        if (
          !data.success ||
          data.chainId !== base.id ||
          !Array.isArray(data.positions)
        ) {
          throw new Error("Invalid Moonwell positions response.");
        }

        if (isActive && !requestController.signal.aborted) {
          setMoonwellData(data);
          setMoonwellError(false);
        }
      } catch (error) {
        if (
          isActive &&
          !(error instanceof Error && error.name === "AbortError")
        ) {
          setMoonwellData(null);
          setMoonwellError(true);
        }
      } finally {
        if (isActive && !requestController.signal.aborted) {
          setMoonwellLoading(false);
        }
      }
    }

    if (isConnected && address && isBaseMainnet) {
      void fetchMoonwellPositions();

      interval = window.setInterval(
        fetchMoonwellPositions,
        60000
      );
    } else {
      setMoonwellLoading(false);
      setMoonwellError(false);
    }

    return () => {
      isActive = false;
      controller?.abort();

      if (interval !== undefined) {
        window.clearInterval(interval);
      }
    };
  }, [address, isConnected, isBaseMainnet]);

  const ethBalance =
    isConnected &&
    isBaseMainnet &&
    !isError &&
    balance &&
    typeof balance.value === "bigint"
      ? formatEthBalance(balance.value, balance.decimals)
      : null;

  const ethAmount =
    isConnected &&
    isBaseMainnet &&
    !isError &&
    balance &&
    typeof balance.value === "bigint"
      ? Number(formatUnits(balance.value, balance.decimals))
      : null;

  const ethUsdValue =
    ethAmount !== null &&
    ethPrice !== null &&
    Number.isFinite(ethAmount * ethPrice)
      ? ethAmount * ethPrice
      : null;

  const totalPortfolioValue =
    ethUsdValue !== null &&
    tokenUsdValue !== null &&
    Number.isFinite(ethUsdValue + tokenUsdValue)
      ? ethUsdValue + tokenUsdValue
      : null;

  const compoundPositionCount =
    compoundData?.positionCount ??
    (
      (compoundData?.supplyCount ?? 0) +
      (compoundData?.borrowCount ?? 0) +
      (compoundData?.collateralCount ?? 0)
    );

  const moonwellPositionCount =
    moonwellData?.positionCount ?? 0;

  const totalDeFiPositionCount =
    defiPositions.length +
    aaveSupplies.length +
    aaveBorrows.length +
    compoundPositionCount +
    moonwellPositionCount;

  const someDeFiSourcesIncomplete =
    defiPositionsError ||
    defiPositionsPartial ||
    aaveError ||
    compoundError ||
    moonwellError ||
    (moonwellData?.failedMarketCount ?? 0) > 0;

  const allDeFiSourcesFailed =
    defiPositionsError &&
    aaveError &&
    compoundError &&
    moonwellError;

  const balanceStatus = !isConnected
    ? "Connect wallet to load balance"
    : !isBaseMainnet
      ? "Switch to Base Mainnet"
      : isLoading
        ? "Loading wallet balance..."
        : isError
          ? "Unable to load balance"
          : ethBalance !== null
            ? "Live Base Mainnet balance"
            : "Waiting for balance data...";

  const defiPositionValue =
    !isConnected || !isBaseMainnet
      ? "Unavailable"
      : defiPositionsLoading ||
          aaveLoading ||
          compoundLoading ||
          moonwellLoading
        ? "Loading..."
        : allDeFiSourcesFailed
          ? "Unavailable"
          : String(totalDeFiPositionCount);

  const defiPositionDescription = !isConnected
    ? "Connect wallet to view positions"
    : !isBaseMainnet
      ? "Switch to Base Mainnet"
      : allDeFiSourcesFailed
        ? "Unable to load protocol positions"
        : someDeFiSourcesIncomplete
          ? "Partial coverage · one or more sources incomplete"
          : "Morpho Blue + Aave V3 + Compound V3 + Moonwell";

  const walletAvailable = Boolean(
    isConnected && address && isBaseMainnet
  );

  const totalValue = !walletAvailable
    ? "Unavailable"
    : totalPortfolioValue !== null
      ? formatUsd(totalPortfolioValue)
      : isLoading || ethPriceLoading
        ? "Loading…"
        : "Unavailable";

  return (
    <section id="portfolio" className="scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-white">
            Your portfolio
          </h2>

          <p className="mt-1 text-xs text-slate-400">
            {walletAvailable && address
              ? `${address.slice(0, 6)}…${address.slice(-4)} · Base Mainnet`
              : isConnected
                ? "Switch to Base Mainnet to inspect your wallet."
                : "Connect your wallet using the navigation above."}
          </p>
        </div>

        <Link href="/portfolio" className={linkClass}>
          Open portfolio
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <OverviewMetric
          label="Known wallet value"
          value={totalValue}
          detail="ETH + priced ERC-20 holdings"
          icon={CircleDollarSign}
        />

        <OverviewMetric
          label="ETH balance"
          value={
            ethBalance !== null
              ? `${ethBalance} ETH`
              : !walletAvailable
                ? "Unavailable"
                : isLoading
                  ? "Loading…"
                  : "Unavailable"
          }
          detail={
            ethUsdValue !== null
              ? formatUsd(ethUsdValue)
              : balanceStatus
          }
          icon={Wallet}
        />

        <OverviewMetric
          label="Priced ERC-20 value"
          value={
            walletAvailable && tokenUsdValue !== null
              ? formatUsd(tokenUsdValue)
              : "Unavailable"
          }
          detail="Unpriced tokens excluded"
          icon={Layers}
        />

        <OverviewMetric
          label="DeFi positions"
          value={defiPositionValue}
          detail={defiPositionDescription}
          icon={ArrowDownUp}
        />
      </div>

      {walletAvailable && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            Wallet values are estimates; DeFi positions and liabilities
            are not included in known wallet value.
          </span>

          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className={linkClass}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                isFetching ? "animate-spin" : ""
              }`}
            />

            {isFetching
              ? "Refreshing wallet…"
              : "Refresh ETH balance"}
          </button>
        </div>
      )}

      {walletAvailable && isError && (
        <p className="text-xs text-rose-400">
          ETH balance request failed. Check your RPC connection.
        </p>
      )}

      {walletAvailable && ethPriceError && (
        <p className="text-xs text-amber-300">
          ETH price is unavailable; USD wallet valuation is incomplete.
        </p>
      )}

      <details className={panelClass}>
        <summary className={summaryClass}>
          <span className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-blue-400" />
            Token holdings
          </span>

          <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
        </summary>

        <div className="border-t border-white/[0.06] p-3 sm:p-4">
          {walletAvailable ? (
            <TokenHoldings onValuationChange={setTokenUsdValue} />
          ) : (
            <p className="text-sm text-slate-400">
              {isConnected
                ? "Switch to Base Mainnet."
                : "Connect a wallet to inspect token holdings."}
            </p>
          )}
        </div>
      </details>

      <details className={panelClass}>
        <summary className={summaryClass}>
          <span className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-blue-400" />
            Protocol positions
          </span>

          <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
        </summary>

        <div className="border-t border-white/[0.06] p-3 sm:p-4">
          <SectionHeading
            title="DeFi Positions"
            description="Read-only wallet positions from Morpho Blue, Aave V3, Compound V3 and Moonwell on Base Mainnet."
          />

          {!walletAvailable ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#0b1320] p-4">
              <p className="text-sm text-slate-300">
                {!isConnected
                  ? "Connect your wallet to inspect DeFi positions."
                  : "Switch to Base Mainnet to inspect your positions."}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <ProtocolPositionPanel
                name="Morpho Blue"
                count={defiPositions.length}
                loading={
                  defiPositionsLoading && defiPositions.length === 0
                }
                error={defiPositionsError}
                empty={defiPositions.length === 0}
              >
                {defiPositions.map((position, index) => (
                  <PositionCard
                    key={`${position.market_id}-${index}`}
                    title={
                      position.loanToken?.symbol &&
                      position.collateralToken?.symbol
                        ? `${position.loanToken.symbol} / ${position.collateralToken.symbol}`
                        : "Morpho Blue Market"
                    }
                    subtitle={`Market ID: ${position.market_id}`}
                    badge="Base Mainnet"
                    values={[
                      {
                        label: "Supplied",
                        amount: `${formatMorphoAmount(
                          position.supplyAssets
                        )} ${position.loanToken?.symbol ?? ""}`,
                        value: formatMorphoUsd(position.supplyUsd),
                        accent: "text-emerald-400",
                      },
                      {
                        label: "Borrowed",
                        amount: `${formatMorphoAmount(
                          position.borrowAssets
                        )} ${position.loanToken?.symbol ?? ""}`,
                        value: formatMorphoUsd(position.borrowUsd),
                        accent: "text-amber-400",
                      },
                      {
                        label: "Collateral",
                        amount: `${formatMorphoAmount(
                          position.collateralAmount
                        )} ${position.collateralToken?.symbol ?? ""}`,
                        value: formatMorphoUsd(position.collateralUsd),
                        accent: "text-emerald-400",
                      },
                    ]}
                  >
                    {position.loanToken?.priceUsd && (
                      <p>
                        {position.loanToken.symbol} price:{" "}
                        {formatMorphoUsd(position.loanToken.priceUsd)}
                      </p>
                    )}

                    {position.collateralToken?.priceUsd && (
                      <p>
                        {position.collateralToken.symbol} price:{" "}
                        {formatMorphoUsd(
                          position.collateralToken.priceUsd
                        )}
                      </p>
                    )}

                    {position.valuationError && (
                      <p className="text-amber-400">
                        Valuation unavailable: {position.valuationError}
                      </p>
                    )}

                    <p>
                      Supply shares:{" "}
                      {formatRawAmount(position.supply_shares)}
                    </p>

                    <p>
                      Borrow shares:{" "}
                      {formatRawAmount(position.borrow_shares)}
                    </p>

                    {!position.supplyAssets &&
                      !position.borrowAssets &&
                      !position.collateralAmount && (
                        <p>
                          Raw protocol units are shown because token
                          amounts are unavailable.
                        </p>
                      )}
                  </PositionCard>
                ))}

                {defiPositionsPartial && (
                  <p className="text-xs text-amber-400">
                    Morpho results are incomplete.
                  </p>
                )}
              </ProtocolPositionPanel>

              <ProtocolPositionPanel
                name="Aave V3"
                count={aaveSupplies.length + aaveBorrows.length}
                loading={
                  aaveLoading &&
                  aaveSupplies.length === 0 &&
                  aaveBorrows.length === 0
                }
                error={aaveError}
                empty={
                  aaveSupplies.length === 0 &&
                  aaveBorrows.length === 0
                }
              >
                {aaveSupplies.map((position, index) => (
                  <PositionCard
                    key={`aave-supply-${
                      position.currency?.address ??
                      position.currency?.symbol ??
                      index
                    }-${index}`}
                    title={
                      position.currency?.symbol ?? "Unknown Asset"
                    }
                    subtitle={
                      position.currency?.name ??
                      "Asset name unavailable"
                    }
                    badge="Supplied"
                    values={[
                      {
                        label: "Supplied amount",
                        amount: formatAaveAmount(
                          position.balance?.amount?.value
                        ),
                      },
                      {
                        label: "USD Value",
                        amount: formatAaveUsd(position.balance?.usd),
                        accent: "text-emerald-400",
                      },
                      {
                        label: "Supply APY",
                        amount: position.apy?.formatted
                          ? `${position.apy.formatted}%`
                          : "Unavailable",
                      },
                    ]}
                  >
                    <p>
                      Collateral:{" "}
                      {position.isCollateral ? "Enabled" : "Disabled"}
                    </p>

                    <p>
                      Can be collateral:{" "}
                      {position.canBeCollateral ? "Yes" : "No"}
                    </p>

                    {position.currency?.address && (
                      <p className="break-all">
                        Token: {position.currency.address}
                      </p>
                    )}
                  </PositionCard>
                ))}

                {aaveBorrows.map((position, index) => (
                  <PositionCard
                    key={`aave-borrow-${
                      position.currency?.address ??
                      position.currency?.symbol ??
                      index
                    }-${index}`}
                    title={
                      position.currency?.symbol ?? "Unknown Asset"
                    }
                    subtitle={
                      position.currency?.name ??
                      "Asset name unavailable"
                    }
                    badge="Borrowed"
                    values={[
                      {
                        label: "Borrowed amount",
                        amount: formatAaveAmount(
                          position.debt?.amount?.value
                        ),
                      },
                      {
                        label: "USD Value",
                        amount: formatAaveUsd(position.debt?.usd),
                        accent: "text-amber-400",
                      },
                      {
                        label: "Borrow APY",
                        amount: position.apy?.formatted
                          ? `${position.apy.formatted}%`
                          : "Unavailable",
                      },
                    ]}
                  >
                    {position.currency?.address && (
                      <p className="break-all">
                        Token: {position.currency.address}
                      </p>
                    )}
                  </PositionCard>
                ))}
              </ProtocolPositionPanel>

              <ProtocolPositionPanel
                name="Compound V3"
                count={compoundPositionCount}
                loading={compoundLoading && !compoundData}
                error={compoundError}
                empty={!compoundData || compoundPositionCount === 0}
              >
                {compoundData && (
                  <>
                    <PositionCard
                      title={compoundData.baseAsset?.symbol ?? "Base Asset"}
                      subtitle="Compound V3 · Base Mainnet"
                      badge="Onchain read"
                      values={[
                        {
                          label: "Supplied",
                          amount: `${formatCompoundAmount(
                            compoundData.baseAsset?.supplyAmount
                          )} ${compoundData.baseAsset?.symbol ?? ""}`,
                          value: formatCompoundUsd(
                            compoundData.baseAsset?.supplyUsd
                          ),
                          accent: "text-emerald-400",
                        },
                        {
                          label: "Borrowed",
                          amount: `${formatCompoundAmount(
                            compoundData.baseAsset?.borrowAmount
                          )} ${compoundData.baseAsset?.symbol ?? ""}`,
                          value: formatCompoundUsd(
                            compoundData.baseAsset?.borrowUsd
                          ),
                          accent: "text-amber-400",
                        },
                        {
                          label: "Oracle price",
                          amount: formatCompoundUsd(
                            compoundData.baseAsset?.priceUsd
                          ),
                        },
                      ]}
                    >
                      <p>
                        Price source:{" "}
                        {compoundData.priceSource ??
                          "Compound Comet Oracle"}
                      </p>

                      {Number(
                        compoundData.baseAsset?.borrowAmount ?? 0
                      ) > 0 &&
                        typeof compoundData.isBorrowCollateralized ===
                          "boolean" && (
                          <p
                            className={
                              compoundData.isBorrowCollateralized
                                ? "text-emerald-400"
                                : "text-rose-400"
                            }
                          >
                            {compoundData.isBorrowCollateralized
                              ? "Borrow collateralized"
                              : "Borrow not collateralized"}
                          </p>
                        )}

                      {compoundData.baseAsset?.address && (
                        <p className="break-all">
                          Base asset: {compoundData.baseAsset.address}
                        </p>
                      )}
                    </PositionCard>

                    {(compoundData.collaterals ?? []).map(
                      (collateral) => (
                        <PositionCard
                          key={collateral.tokenAddress}
                          title={collateral.symbol || "Unknown Asset"}
                          subtitle="Compound collateral"
                          badge="Collateral"
                          values={[
                            {
                              label: "Collateral amount",
                              amount: `${formatCompoundAmount(
                                collateral.amount
                              )} ${collateral.symbol}`,
                            },
                            {
                              label: "USD Value",
                              amount: formatCompoundUsd(
                                collateral.usdValue
                              ),
                              accent: "text-emerald-400",
                            },
                            {
                              label: "Oracle price",
                              amount: formatCompoundUsd(
                                collateral.priceUsd
                              ),
                            },
                          ]}
                        >
                          <p className="break-all">
                            Token: {collateral.tokenAddress}
                          </p>
                        </PositionCard>
                      )
                    )}

                    {(compoundData.collaterals ?? []).length > 0 && (
                      <div className="rounded-xl border border-emerald-500/10 bg-emerald-500/[0.04] p-4">
                        <p className="text-xs text-slate-300">
                          Total collateral USD value
                        </p>

                        <p className="mt-2 text-lg font-semibold text-emerald-400">
                          {formatCompoundUsd(
                            compoundData.collateralUsdTotal
                          )}
                        </p>
                      </div>
                    )}
                  </>
                )}
              </ProtocolPositionPanel>

              <ProtocolPositionPanel
                name="Moonwell"
                count={moonwellPositionCount}
                loading={moonwellLoading && !moonwellData}
                error={moonwellError}
                empty={!moonwellData}
              >
                {moonwellData && (
                  <>
                    {(moonwellData.positions ?? []).length === 0 && (
                      <p className="text-xs text-slate-400">
                        No Moonwell positions detected among checked
                        markets.
                      </p>
                    )}

                    {(moonwellData.positions ?? []).map((position) => (
                      <PositionCard
                        key={position.marketAddress}
                        title={position.symbol || "Unknown Asset"}
                        subtitle={position.name || "Moonwell Market"}
                        badge={
                          [
                            Number(position.supplyAmount) > 0
                              ? "Supplied"
                              : "",
                            Number(position.borrowAmount) > 0
                              ? "Borrowed"
                              : "",
                            position.isCollateral ? "Collateral" : "",
                          ]
                            .filter(Boolean)
                            .join(" · ") || "Onchain position"
                        }
                        values={[
                          {
                            label: "Supplied",
                            amount: `${formatCompoundAmount(
                              position.supplyAmount
                            )} ${position.symbol}`,
                            value: position.valuationAvailable
                              ? formatMorphoUsd(position.supplyUsd)
                              : "USD value unavailable",
                            accent: "text-emerald-400",
                          },
                          {
                            label: "Borrowed",
                            amount: `${formatCompoundAmount(
                              position.borrowAmount
                            )} ${position.symbol}`,
                            value: position.valuationAvailable
                              ? formatMorphoUsd(position.borrowUsd)
                              : "USD value unavailable",
                            accent: "text-amber-400",
                          },
                          {
                            label: "Oracle price",
                            amount: formatMorphoUsd(position.priceUsd),
                          },
                        ]}
                      >
                        <p>
                          Source:{" "}
                          {moonwellData.priceSource ??
                            "Moonwell Protocol Oracle"}
                        </p>

                        <p className="break-all">
                          Underlying token: {position.tokenAddress}
                        </p>

                        <p className="break-all">
                          Market: {position.marketAddress}
                        </p>

                        <p>
                          Market token balance:{" "}
                          {position.marketTokenBalance}
                        </p>
                      </PositionCard>
                    ))}

                    {(moonwellData.failedMarketCount ?? 0) > 0 && (
                      <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-4">
                        <p className="text-sm font-medium text-amber-400">
                          Partial market check
                        </p>

                        <p className="mt-1 text-xs text-slate-300">
                          {moonwellData.failedMarketCount} of{" "}
                          {moonwellData.marketCount ?? 0} markets
                          could not be checked.
                        </p>

                        {moonwellData.marketErrors
                          ?.slice(0, 3)
                          .map((item) => (
                            <p
                              key={item.marketAddress}
                              className="mt-2 break-all text-[11px] text-slate-400"
                            >
                              {item.marketAddress}: {item.error}
                            </p>
                          ))}
                      </div>
                    )}

                    <div className="rounded-xl border border-white/[0.06] bg-[#0b1320] p-4">
                      <p className="text-xs text-slate-400">
                        Market coverage
                      </p>

                      <p className="mt-2 text-sm font-semibold text-white">
                        {moonwellData.checkedMarketCount ?? 0} /{" "}
                        {moonwellData.marketCount ?? 0} markets checked
                      </p>

                      <p className="mt-1 text-[11px] text-slate-400">
                        Source:{" "}
                        {moonwellData.source ??
                          "Moonwell Comptroller Onchain Read"}
                      </p>

                      <p className="mt-1 text-[11px] text-slate-400">
                        {moonwellData.valuation?.complete
                          ? "Reported valuation is complete for checked positions."
                          : "Some valuation data may be incomplete."}
                      </p>
                    </div>
                  </>
                )}
              </ProtocolPositionPanel>
            </div>
          )}

          <p className="mt-4 text-[11px] leading-5 text-slate-400">
            Sources: Morpho Read API, Aave V3 API, Compound V3 Comet
            onchain reads and Moonwell Comptroller onchain reads.
            This view covers these four protocols only, not every DeFi
            protocol on Base. USD values are estimates.
          </p>
        </div>
      </details>
    </section>
  );
}

function ProtocolPositionPanel({
  name,
  count,
  loading,
  error,
  empty,
  children,
}: {
  name: string;
  count: number;
  loading: boolean;
  error: boolean;
  empty: boolean;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-white">
          {name}
        </h3>

        <span className="text-xs text-slate-400">
          {count} positions
        </span>
      </div>

      {loading ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#0b1320] p-4 text-sm text-slate-400">
          Loading {name} positions...
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.04] p-4 text-sm text-rose-400">
          Unable to retrieve {name} positions. Please try again later.
        </div>
      ) : empty ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#0b1320] p-4">
          <p className="text-sm font-medium text-white">
            No {name} positions detected
          </p>

          <p className="mt-1 text-xs text-slate-400">
            No supported positions were returned for this wallet on Base.
          </p>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

function PositionCard({
  title,
  subtitle,
  badge,
  values,
  children,
}: {
  title: string;
  subtitle: string;
  badge: string;
  values: Array<{
    label: string;
    amount: string;
    value?: string;
    accent?: string;
  }>;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#0b1320] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">
            {title}
          </p>

          <p className="mt-1 break-all text-xs text-slate-400">
            {subtitle}
          </p>
        </div>

        <span className="rounded-md border border-blue-400/15 bg-blue-500/[0.08] px-2.5 py-1 text-[11px] text-blue-300">
          {badge}
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {values.map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-white/[0.06] bg-[#111b2b] p-3"
          >
            <p className="text-xs text-slate-400">
              {item.label}
            </p>

            <p className="mt-2 break-all text-sm font-semibold text-white">
              {item.amount}
            </p>

            {item.value && (
              <p
                className={`mt-1 text-sm font-medium ${
                  item.accent ?? "text-slate-200"
                }`}
              >
                {item.value}
              </p>
            )}
          </div>
        ))}
      </div>

      {children && (
        <div className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-3 text-[11px] leading-5 text-slate-400">
          {children}
        </div>
      )}
    </div>
  );
}

const panelClass =
  "group min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101925]";

const linkClass =
  "inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.10] bg-white/[0.035] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-blue-400/40 hover:bg-blue-500/10 hover:text-blue-200 focus-visible:outline-2 focus-visible:outline-blue-400 disabled:opacity-50";

const summaryClass =
  "flex cursor-pointer list-none items-center justify-between gap-3 p-4 text-sm font-semibold text-white transition hover:bg-white/[0.025] focus-visible:outline-2 focus-visible:outline-blue-400 [&::-webkit-details-marker]:hidden";

type Feed<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  receivedAt: string | null;
};

type TvlFeed = {
  tvlUsd: number;
  fetchedAt: string | null;
};

type DailyVolume = {
  timestamp: number;
  volumeUsd: number;
};

type DexFeed = {
  volume24hUsd: number;
  volume7dUsd: number;
  volume30dUsd: number;
  dailyHistory: DailyVolume[];
  fetchedAt: string | null;
};

type LendingProtocol = {
  name: string;
  slug: string;
  tvlUsd: number;
};

type LendingFeed = {
  protocolCount: number;
  aggregateProtocolTvlUsd: number;
  protocols: LendingProtocol[];
  fetchedAt: string | null;
};

type StockMarket = {
  address: string;
  symbol: string;
  name: string;
  priceUsd: number | null;
  change24h: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  matched: boolean;
};

type StocksFeed = {
  count: number;
  matched: number;
  catalogPartial: boolean;
  dexPartial: boolean;
  stocks: StockMarket[];
  fetchedAt: string | null;
};

function objectValue(value: unknown): Record<string, unknown> {
  return typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function realNumber(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isFinite(value)
    ? value
    : null;
}

function nonnegative(value: unknown): number | null {
  const n = realNumber(value);
  return n !== null && n >= 0 ? n : null;
}

function positive(value: unknown): number | null {
  const n = realNumber(value);
  return n !== null && n > 0 ? n : null;
}

function requireNumber(value: unknown, key: string): number {
  const number = nonnegative(value);

  if (number === null) {
    throw new Error(`Invalid ${key}`);
  }

  return number;
}

function dateString(value: unknown): string | null {
  return typeof value === "string" &&
    Number.isFinite(Date.parse(value))
    ? value
    : null;
}

function nonempty(value: unknown): string | null {
  return typeof value === "string" && value.trim()
    ? value.trim()
    : null;
}

function baseEnvelope(value: unknown) {
  const root = objectValue(value);
  const data = objectValue(root.data);

  if (
    root.success !== true ||
    typeof data.network !== "string" ||
    data.network.toLowerCase() !== "base"
  ) {
    throw new Error("Invalid Base data response");
  }

  return data;
}

function parseEth(value: unknown): EthPriceResponse {
  const data = objectValue(value);
  const priceUsd = positive(data.priceUsd);

  if (priceUsd === null) {
    throw new Error("ETH price unavailable");
  }

  return {
    priceUsd,
    liquidityUsd: nonnegative(data.liquidityUsd),
    source: nonempty(data.source) ?? "ETH price API",
  };
}

function parseTvl(value: unknown): TvlFeed {
  const data = baseEnvelope(value);
  const tvlUsd = positive(data.tvlUsd);

  if (tvlUsd === null) {
    throw new Error("Invalid Base TVL");
  }

  return {
    tvlUsd,
    fetchedAt: dateString(data.fetchedAt),
  };
}

function parseDex(value: unknown): DexFeed {
  const data = baseEnvelope(value);
  const unique = new Map<number, number>();

  const daily = Array.isArray(data.dailyHistory)
    ? data.dailyHistory
    : [];

  for (const input of daily) {
    const row = objectValue(input);
    const timestamp = nonnegative(row.timestamp);
    const volumeUsd = nonnegative(row.volumeUsd);

    if (
      timestamp === null ||
      !Number.isInteger(timestamp) ||
      timestamp < 1_000_000_000 ||
      timestamp > Math.floor(Date.now() / 1000) + 86400 ||
      volumeUsd === null
    ) {
      continue;
    }

    const day = Math.floor(timestamp / 86400) * 86400;

    unique.set(day, volumeUsd);
  }

  return {
    volume24hUsd: requireNumber(
      data.volume24hUsd,
      "24h volume"
    ),
    volume7dUsd: requireNumber(
      data.volume7dUsd,
      "7d volume"
    ),
    volume30dUsd: requireNumber(
      data.volume30dUsd,
      "30d volume"
    ),
    dailyHistory: Array.from(
      unique,
      ([timestamp, volumeUsd]) => ({
        timestamp,
        volumeUsd,
      })
    ).sort((a, b) => a.timestamp - b.timestamp),

    fetchedAt: dateString(data.fetchedAt),
  };
}

function parseLending(value: unknown): LendingFeed {
  const data = baseEnvelope(value);

  if (!Array.isArray(data.protocols)) {
    throw new Error("Lending protocol list unavailable");
  }

  const unique = new Map<string, LendingProtocol>();

  for (const input of data.protocols) {
    const row = objectValue(input);

    const name = nonempty(row.name);
    const slug = nonempty(row.slug);
    const tvlUsd = nonnegative(row.tvlUsd);

    if (!name || !slug || tvlUsd === null) {
      continue;
    }

    unique.set(slug, {
      name,
      slug,
      tvlUsd,
    });
  }

  const protocols = Array.from(unique.values()).sort(
    (a, b) => b.tvlUsd - a.tvlUsd
  );

  const protocolCount = requireNumber(
    data.protocolCount,
    "protocol count"
  );

  if (
    !Number.isInteger(protocolCount) ||
    protocols.length !== protocolCount
  ) {
    throw new Error("Incomplete protocol coverage");
  }

  return {
    protocolCount,

    aggregateProtocolTvlUsd: requireNumber(
      data.aggregateProtocolTvlUsd,
      "aggregate lending TVL"
    ),

    protocols,
    fetchedAt: dateString(data.fetchedAt),
  };
}

function parseStocks(value: unknown): StocksFeed {
  const root = objectValue(value);

  if (
    root.success !== true ||
    root.chainId !== 8453 ||
    !Array.isArray(root.stocks)
  ) {
    throw new Error("Tokenized stock data unavailable");
  }

  const unique = new Map<string, StockMarket>();

  for (const input of root.stocks) {
    const row = objectValue(input);

    const address =
      nonempty(row.contract_address)?.toLowerCase();

    const symbol = nonempty(row.symbol);

    if (
      !address ||
      !/^0x[0-9a-f]{40}$/.test(address) ||
      !symbol
    ) {
      continue;
    }

    const market = objectValue(row.market_data);
    const availability = objectValue(row.data_availability);

    const matched = availability.dex_market === true;

    unique.set(address, {
      address,
      symbol,
      name: nonempty(row.name) ?? symbol,

      priceUsd: matched
        ? positive(market.price_usd)
        : null,

      change24h: matched
        ? realNumber(market.change_24h)
        : null,

      volume24hUsd: matched
        ? nonnegative(market.volume_24h_usd)
        : null,

      liquidityUsd: matched
        ? nonnegative(market.liquidity_usd)
        : null,

      matched,
    });
  }

  const stocks = Array.from(unique.values());
  const dexBatches = objectValue(root.dexBatches);

  return {
    count: stocks.length,

    matched: stocks.filter(
      (stock) => stock.matched
    ).length,

    catalogPartial:
      root.hasMore !== false ||
      root.count !== stocks.length ||
      root.stocks.length !== stocks.length,

    dexPartial:
      dexBatches.partial === true ||
      (nonnegative(dexBatches.failed) ?? 0) > 0,

    stocks,

    fetchedAt: dateString(root.updatedAt),
  };
}

function useFeed<T>(
  url: string,
  parse: (value: unknown) => T,
  refresh: number,
  intervalMs = 0,
  timeoutMs = 35000
): Feed<T> {
  const [feed, setFeed] = useState<Feed<T>>({
    data: null,
    loading: true,
    error: null,
    receivedAt: null,
  });

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    let timeout: number | undefined;
    let controller: AbortController | null = null;

    async function load() {
      if (!active) return;

      controller = new AbortController();

      const request = controller;

      setFeed((current) => ({
        ...current,
        loading: true,
        error: null,
      }));

      timeout = window.setTimeout(
        () => request.abort(),
        timeoutMs
      );

      try {
        const response = await fetch(url, {
          cache: "no-store",
          signal: request.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const raw: unknown = await response.json();

        const data = parse(raw);

        if (request.signal.aborted) {
          throw new Error("Request timed out");
        }

        if (active) {
          setFeed({
            data,
            loading: false,
            error: null,
            receivedAt: new Date().toISOString(),
          });
        }
      } catch {
        if (active) {
          setFeed((current) => ({
            ...current,
            loading: false,
            error: request.signal.aborted
              ? "Request timed out"
              : "Data request failed",
          }));
        }
      } finally {
        if (timeout !== undefined) {
          window.clearTimeout(timeout);
        }

        if (active && intervalMs > 0) {
          timer = window.setTimeout(
            () => void load(),
            intervalMs
          );
        }
      }
    }

    void load();

    return () => {
      active = false;
      controller?.abort();

      if (timer !== undefined) {
        window.clearTimeout(timer);
      }

      if (timeout !== undefined) {
        window.clearTimeout(timeout);
      }
    };
  }, [url, parse, refresh, intervalMs, timeoutMs]);

  return feed;
}

function compactUsd(value: number | null | undefined) {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return "Unavailable";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

function assetPrice(value: number | null) {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  if (value > 0 && value < 0.000001) {
    return "<$0.000001";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value < 1 ? 6 : 2,
  }).format(value);
}

function localDate(value: string | null | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) {
    return "Not reported";
  }

  return new Intl.DateTimeFormat("en-IN", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function metricText<T>(feed: Feed<T>, value: string) {
  return feed.data
    ? value
    : feed.loading
      ? "Loading…"
      : "Unavailable";
}

function feedDescription<T>(
  feed: Feed<T>,
  description: string
) {
  if (feed.error) {
    return feed.data
      ? "Refresh failed · previous data"
      : "Data source unavailable";
  }

  if (feed.loading && feed.data) {
    return "Refreshing · previous data";
  }

  return description;
}

function OverviewMetric({
  label,
  value,
  detail,
  icon: Icon,
  accent = "text-blue-400",
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof Activity;
  accent?: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-white/[0.08] bg-[#101925] px-4 py-4 sm:px-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-400">
          {label}
        </p>

        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] ${accent}`}
        >
          <Icon
            className="h-4 w-4"
            aria-hidden="true"
          />
        </span>
      </div>

      <p className="mt-3 break-words text-[22px] font-semibold leading-tight tracking-tight text-white tabular-nums sm:text-2xl">
        {value}
      </p>

      <p className="mt-1.5 text-[11px] leading-4 text-slate-400">
        {detail}
      </p>
    </div>
  );
}

function PanelHeading({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] p-4 sm:px-5">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold tracking-tight text-white sm:text-base">
          {title}
        </h2>

        <p className="mt-1 text-xs leading-5 text-slate-400">
          {subtitle}
        </p>
      </div>

      {children}
    </div>
  );
}

function EmptyMarket({ text }: { text: string }) {
  return (
    <div className="flex min-h-36 items-center justify-center p-5 text-center text-sm text-slate-400">
      {text}
    </div>
  );
}

function FeedStatus({
  label,
  provider,
  feed,
  fetchedAt,
  partial = false,
}: {
  label: string;
  provider: string;
  feed: Feed<unknown>;
  fetchedAt?: string | null;
  partial?: boolean;
}) {
  const status = feed.error
    ? feed.data
      ? "Previous data"
      : "Unavailable"
    : feed.loading
      ? feed.data
        ? "Refreshing"
        : "Loading"
      : partial
        ? "Partial"
        : feed.data
          ? "Retrieved"
          : "Unavailable";

  const color =
    feed.error || partial
      ? "text-amber-300 bg-amber-400/[0.08]"
      : feed.loading
        ? "text-blue-300 bg-blue-400/[0.08]"
        : feed.data
          ? "text-emerald-300 bg-emerald-400/[0.08]"
          : "text-slate-400 bg-white/[0.04]";

  return (
    <div className="flex items-start justify-between gap-3 border-b border-white/[0.05] px-4 py-3 last:border-0 sm:px-5">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-slate-200">
          {label}
        </p>

        <p className="mt-1 text-[11px] leading-4 text-slate-400">
          {provider}
        </p>

        {feed.receivedAt && (
          <p className="mt-1 text-[10px] text-slate-500">
            As of {localDate(fetchedAt ?? feed.receivedAt)}
          </p>
        )}
      </div>

      <span
        className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold ${color}`}
      >
        {status}
      </span>
    </div>
  );
}

function DexHistory({ feed }: { feed: Feed<DexFeed> }) {
  const [days, setDays] = useState<7 | 30>(30);

  const points = useMemo(() => {
    const history = feed.data?.dailyHistory ?? [];

    if (history.length === 0) {
      return [];
    }

    const latest = history[history.length - 1].timestamp;

    const values = new Map(
      history.map((row) => [
        row.timestamp,
        row.volumeUsd,
      ])
    );

    return Array.from(
      { length: days },
      (_, index) => {
        const stamp =
          latest - (days - 1 - index) * 86400;

        const time = stamp * 1000;

        return {
          time,

          date: new Intl.DateTimeFormat("en-US", {
            month: "short",
            day: "numeric",
            timeZone: "UTC",
          }).format(new Date(time)),

          volumeUsd: values.get(stamp) ?? null,
        };
      }
    );
  }, [feed.data, days]);

  const reported = points.filter(
    (point) => point.volumeUsd !== null
  ).length;

  return (
    <section className={panelClass}>
      <PanelHeading
        title="DEX trading activity"
        subtitle="Base daily trading volume · DeFiLlama"
      >
        <div
          className="flex gap-1 rounded-lg border border-white/[0.06] bg-[#0b111c] p-1"
          aria-label="Chart period"
        >
          {([7, 30] as const).map((period) => (
            <button
              key={period}
              type="button"
              aria-pressed={days === period}
              onClick={() => setDays(period)}
              className={`rounded-md px-3 py-1.5 text-[11px] font-semibold transition focus-visible:outline-2 focus-visible:outline-blue-400 ${
                days === period
                  ? "bg-blue-500/20 text-blue-200"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {period}D
            </button>
          ))}
        </div>
      </PanelHeading>

      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-slate-400">
              24h DEX volume
            </p>

            <p className="mt-1 text-3xl font-semibold tracking-tight text-white tabular-nums">
              {metricText(
                feed,
                compactUsd(feed.data?.volume24hUsd)
              )}
            </p>

            <p className="mt-1 text-[11px] text-slate-400">
              {feedDescription(
                feed,
                "Provider-reported rolling 24h volume"
              )}
            </p>
          </div>

          <div className="flex flex-wrap gap-5 text-right">
            <div>
              <p className="text-[11px] text-slate-400">
                7d volume
              </p>

              <p className="mt-1 font-semibold text-white tabular-nums">
                {metricText(
                  feed,
                  compactUsd(feed.data?.volume7dUsd)
                )}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-slate-400">
                30d volume
              </p>

              <p className="mt-1 font-semibold text-white tabular-nums">
                {metricText(
                  feed,
                  compactUsd(feed.data?.volume30dUsd)
                )}
              </p>
            </div>
          </div>
        </div>

        {reported > 0 ? (
          <div className="mt-5 h-[255px] min-w-0 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={points}
                margin={{
                  top: 6,
                  right: 6,
                  left: 0,
                  bottom: 0,
                }}
                barCategoryGap="22%"
              >
                <CartesianGrid
                  vertical={false}
                  stroke="#243246"
                  strokeDasharray="3 4"
                />

                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: "#94a3b8",
                    fontSize: 10,
                  }}
                  minTickGap={18}
                />

                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={65}
                  tick={{
                    fill: "#94a3b8",
                    fontSize: 10,
                  }}
                  tickFormatter={(n: number) =>
                    compactUsd(n)
                  }
                />

                <Tooltip
                  cursor={{
                    fill: "rgba(59,130,246,0.08)",
                  }}
                  contentStyle={{
                    backgroundColor: "#101925",
                    border: "1px solid #334155",
                    borderRadius: 10,
                    color: "#f1f5f9",
                  }}
                  formatter={(value) =>
                    [
                      typeof value === "number"
                        ? formatUsd(value)
                        : "Unavailable",
                      "DEX volume",
                    ] as [string, string]
                  }
                />

                <Bar
                  dataKey="volumeUsd"
                  fill="#4384ff"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyMarket
            text={
              feed.loading
                ? "Loading reported trading history…"
                : "Daily trading history is unavailable."
            }
          />
        )}

        <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-white/[0.06] pt-3 text-[11px] text-slate-400">
          <span>
            {reported > 0
              ? `${reported} / ${days} UTC days reported · missing days not filled`
              : "No synthetic historical data"}
          </span>

          <span>Source: DeFiLlama</span>
        </div>
      </div>
    </section>
  );
}

function LendingRankings({
  feed,
}: {
  feed: Feed<LendingFeed>;
}) {
  const rankings =
    feed.data?.protocols.slice(0, 5) ?? [];

  const total =
    feed.data?.aggregateProtocolTvlUsd ?? 0;

  return (
    <section className={panelClass}>
      <PanelHeading
        title="Top lending protocols"
        subtitle="Reported Base protocol TVL"
      >
        <Link
          href="/defi-intelligence"
          className={linkClass}
        >
          Explore
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </PanelHeading>

      {rankings.length ? (
        <div className="space-y-4 p-4 sm:p-5">
          <div>
            <p className="text-xs text-slate-400">
              Aggregate lending TVL
            </p>

            <p className="mt-1 text-2xl font-semibold tabular-nums text-white">
              {compactUsd(
                feed.data?.aggregateProtocolTvlUsd
              )}
            </p>

            <p className="mt-1 text-[11px] text-slate-400">
              {feed.data?.protocolCount} detected protocols
            </p>
          </div>

          {rankings.map((protocol, index) => {
            const share =
              total > 0
                ? Math.min(
                    100,
                    (protocol.tvlUsd / total) * 100
                  )
                : 0;

            return (
              <div
                key={protocol.slug}
                className="space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-500/[0.10] text-[10px] font-semibold text-blue-300">
                      {String(index + 1).padStart(2, "0")}
                    </span>

                    <a
                      href={`https://defillama.com/protocol/${encodeURIComponent(
                        protocol.slug
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate text-xs font-medium text-slate-200 hover:text-blue-300"
                      title={protocol.name}
                    >
                      {protocol.name}
                    </a>
                  </div>

                  <span className="shrink-0 text-xs font-semibold text-white tabular-nums">
                    {compactUsd(protocol.tvlUsd)}
                  </span>
                </div>

                <div
                  className="h-1.5 rounded-full bg-white/[0.07]"
                  role="img"
                  aria-label={`${share.toFixed(
                    1
                  )}% of reported aggregate lending TVL`}
                >
                  <div
                    className="h-full rounded-full bg-blue-500"
                    style={{
                      width: `${share}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}

          <p className="border-t border-white/[0.06] pt-3 text-[11px] leading-5 text-slate-400">
            Protocol TVL can overlap across integrations
            and is not unique capital.

            {feed.error &&
              " Showing previous retrieved data."}
          </p>
        </div>
      ) : (
        <EmptyMarket
          text={
            feed.loading
              ? "Loading lending markets…"
              : "Lending market rankings unavailable."
          }
        />
      )}
    </section>
  );
}

function TokenizedMarket({
  feed,
}: {
  feed: Feed<StocksFeed>;
}) {
  const top = useMemo(
    () =>
      (feed.data?.stocks ?? [])
        .filter(
          (stock) =>
            stock.matched &&
            stock.volume24hUsd !== null &&
            stock.volume24hUsd > 0
        )
        .sort(
          (a, b) =>
            (b.volume24hUsd ?? 0) -
            (a.volume24hUsd ?? 0)
        )
        .slice(0, 6),
    [feed.data]
  );

  const count = feed.data?.count ?? 0;
  const matched = feed.data?.matched ?? 0;

  const percentage =
    count > 0 ? (matched / count) * 100 : 0;

  return (
    <section className={panelClass}>
      <PanelHeading
        title="Tokenized stock market"
        subtitle="Most traded among matched DEX pairs · 24h"
      >
        <Link
          href="/tokenized-stocks"
          className={linkClass}
        >
          All assets
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </PanelHeading>

      {feed.data ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
            <div className="flex items-center gap-4 sm:gap-6">
              <div>
                <p className="text-[11px] text-slate-400">
                  Positive-supply listings
                </p>

                <p className="mt-1 text-xl font-semibold text-white tabular-nums">
                  {count}
                </p>
              </div>

              <div>
                <p className="text-[11px] text-slate-400">
                  Matched DEX markets
                </p>

                <p className="mt-1 text-xl font-semibold text-white tabular-nums">
                  {matched}
                </p>
              </div>
            </div>

            <div className="w-full max-w-40">
              <div className="mb-1.5 flex justify-between gap-2 text-[11px] text-slate-400">
                <span>DEX coverage</span>

                <span>
                  {count > 0
                    ? `${percentage.toFixed(1)}%`
                    : "—"}
                </span>
              </div>

              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-blue-500"
                  style={{
                    width: `${percentage}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {top.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead className="border-y border-white/[0.06] bg-[#0c1420] text-[11px] text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium sm:px-5">
                      Asset
                    </th>

                    <th className="px-3 py-3 text-right font-medium">
                      DEX price
                    </th>

                    <th className="px-3 py-3 text-right font-medium">
                      24h
                    </th>

                    <th className="px-4 py-3 text-right font-medium sm:px-5">
                      24h volume
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {top.map((stock) => (
                    <tr
                      key={stock.address}
                      className="border-b border-white/[0.05] last:border-0 hover:bg-white/[0.025]"
                    >
                      <td className="px-4 py-3 sm:px-5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-400/10 bg-blue-500/[0.08] text-[10px] font-bold text-blue-200">
                            {stock.symbol
                              .slice(0, 2)
                              .toUpperCase()}
                          </span>

                          <div className="min-w-0">
                            <p className="font-semibold text-white">
                              {stock.symbol}
                            </p>

                            <p
                              className="mt-0.5 max-w-[180px] truncate text-[11px] text-slate-400"
                              title={stock.name}
                            >
                              {stock.name}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3 text-right font-medium text-slate-200 tabular-nums">
                        {assetPrice(stock.priceUsd)}
                      </td>

                      <td
                        className={`px-3 py-3 text-right font-medium tabular-nums ${
                          stock.change24h === null ||
                          stock.change24h === 0
                            ? "text-slate-400"
                            : stock.change24h > 0
                              ? "text-emerald-400"
                              : "text-rose-400"
                        }`}
                      >
                        {stock.change24h === null
                          ? "—"
                          : `${
                              stock.change24h > 0
                                ? "+"
                                : ""
                            }${stock.change24h.toFixed(2)}%`}
                      </td>

                      <td className="px-4 py-3 text-right font-semibold text-slate-200 tabular-nums sm:px-5">
                        {compactUsd(stock.volume24hUsd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyMarket text="No positive 24h volume available among matched pairs." />
          )}

          <p className="border-t border-white/[0.06] px-4 py-3 text-[11px] leading-5 text-slate-400 sm:px-5">
            Coinbase catalog · DexScreener selected pool per
            matched asset. This ranking does not represent
            total onchain stock trading.

            {feed.data.catalogPartial &&
              " Catalog coverage is incomplete."}

            {feed.data.dexPartial &&
              " Some DEX batches failed."}

            {feed.error &&
              " Showing previously retrieved data."}
          </p>
        </>
      ) : (
        <EmptyMarket
          text={
            feed.loading
              ? "Loading tokenized assets…"
              : "Tokenized stock feed unavailable."
          }
        />
      )}
    </section>
  );
}

export default function Home() {
  const { address, isConnected, chain } = useAccount();

  const [refresh, setRefresh] = useState(0);

  const eth = useFeed(
    "/api/prices/eth",
    parseEth,
    refresh,
    60000,
    20000
  );

  const tvl = useFeed(
    "/api/research/metrics",
    parseTvl,
    refresh
  );

  const dex = useFeed(
    "/api/research/dex-volume",
    parseDex,
    refresh
  );

  const lending = useFeed(
    "/api/defi",
    parseLending,
    refresh
  );

  const stocks = useFeed(
    "/api/stocks",
    parseStocks,
    refresh,
    0,
    120000
  );

  const busy =
    tvl.loading ||
    dex.loading ||
    lending.loading ||
    stocks.loading;

  const walletKey = `${
    isConnected
      ? address?.toLowerCase() ?? "connecting"
      : "disconnected"
  }:${chain?.id ?? "unknown"}`;

  const stockPartial = Boolean(
    stocks.data?.catalogPartial ||
    stocks.data?.dexPartial
  );

  return (
    <main className="min-h-screen bg-[#080e19] text-slate-100 selection:bg-blue-400/30">
      <div className="mx-auto max-w-[1800px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 xl:py-8">

        {/* Market overview header */}

        <header
          id="overview"
          className="scroll-mt-24 flex flex-wrap items-end justify-between gap-4"
        >
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-semibold text-blue-300">
              <span
                className="h-2 w-2 rounded-sm bg-blue-500"
                aria-hidden="true"
              />

              Base Mainnet · Chain ID 8453
            </p>

            <h1 className="text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
              Market Overview
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Network liquidity, trading activity, lending
              markets and tokenized assets on Base.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              setRefresh((current) => current + 1)
            }
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-blue-300 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${
                busy ? "animate-spin" : ""
              }`}
            />

            {busy
              ? "Updating market data…"
              : "Refresh market data"}
          </button>
        </header>

        {/* Live ecosystem metrics */}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          <OverviewMetric
            label="Base total value locked"
            value={metricText(
              tvl,
              compactUsd(tvl.data?.tvlUsd)
            )}
            detail={feedDescription(
              tvl,
              "DeFiLlama chain TVL"
            )}
            icon={Layers}
          />

          <OverviewMetric
            label="24h DEX volume"
            value={metricText(
              dex,
              compactUsd(dex.data?.volume24hUsd)
            )}
            detail={feedDescription(
              dex,
              "All reported Base DEXs"
            )}
            icon={Activity}
            accent="text-cyan-400"
          />

          <OverviewMetric
            label="Lending protocols"
            value={metricText(
              lending,
              String(lending.data?.protocolCount ?? 0)
            )}
            detail={feedDescription(
              lending,
              "Detected in DeFiLlama"
            )}
            icon={ArrowDownUp}
            accent="text-violet-400"
          />

          <OverviewMetric
            label="Tokenized assets"
            value={metricText(
              stocks,
              String(stocks.data?.count ?? 0)
            )}
            detail={feedDescription(
              stocks,
              stocks.data?.catalogPartial
                ? "Partial Coinbase catalog"
                : "Coinbase positive-supply listings"
            )}
            icon={ChartCandlestick}
          />

          <OverviewMetric
            label="ETH reference price"
            value={metricText(
              eth,
              formatUsd(eth.data?.priceUsd ?? null)
            )}
            detail={feedDescription(
              eth,
              "Base market price"
            )}
            icon={CircleDollarSign}
            accent="text-emerald-400"
          />
        </div>

        {/* Market intelligence panels */}

        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <DexHistory feed={dex} />

          <LendingRankings feed={lending} />

          <TokenizedMarket feed={stocks} />

          {/* Data Health Monitor */}

          <section className={panelClass}>
            <PanelHeading
              title="Data health"
              subtitle="Source status and latest retrieval"
            >
              <ShieldCheck
                className="h-4 w-4 text-blue-400"
                aria-hidden="true"
              />
            </PanelHeading>

            <FeedStatus
              label="Chain TVL"
              provider="DeFiLlama"
              feed={tvl}
              fetchedAt={tvl.data?.fetchedAt}
            />

            <FeedStatus
              label="DEX trading activity"
              provider="DeFiLlama"
              feed={dex}
              fetchedAt={dex.data?.fetchedAt}
            />

            <FeedStatus
              label="Lending markets"
              provider="DeFiLlama"
              feed={lending}
              fetchedAt={lending.data?.fetchedAt}
            />

            <FeedStatus
              label="Tokenized stock markets"
              provider="Coinbase · DexScreener"
              feed={stocks}
              fetchedAt={stocks.data?.fetchedAt}
              partial={stockPartial}
            />

            <FeedStatus
              label="ETH reference price"
              provider={
                eth.data?.source ??
                "Base ETH price API"
              }
              feed={eth}
            />

            <p className="px-4 py-3 text-[11px] leading-5 text-slate-400 sm:px-5">
              API retrieval status does not guarantee
              complete or real-time upstream coverage.
              Missing values are not estimated.
            </p>
          </section>
        </div>

        {/* Wallet Workspace */}

        <WalletWorkspace
          key={walletKey}
          ethPrice={
            eth.error
              ? null
              : eth.data?.priceUsd ?? null
          }
          ethPriceLoading={eth.loading}
          ethPriceError={Boolean(eth.error)}
        />

        {/* Research Workspace */}

        <section
          id="research"
          className="scroll-mt-24 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-white">
                Research workspace
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Analyze markets and explore Base assets.
              </p>
            </div>
          </div>

          <details className={panelClass}>
            <summary className={summaryClass}>
              <span className="flex items-center gap-2">
                <BrainCircuit className="h-4 w-4 text-blue-400" />

                AI research
              </span>

              <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
            </summary>

            <div className="border-t border-white/[0.06] p-3 sm:p-4">
              <ResearchAgent />
            </div>
          </details>

          <details className={panelClass}>
            <summary className={summaryClass}>
              <span className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-blue-400" />

                Asset explorer
              </span>

              <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
            </summary>

            <div className="border-t border-white/[0.06] p-3 sm:p-4">
              <AssetExplorer />
            </div>
          </details>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/research"
              className={linkClass}
            >
              Open research
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>

            <Link
              href="/asset-explorer"
              className={linkClass}
            >
              Open asset explorer
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>

            <Link
              href="/portfolio"
              className={linkClass}
            >
              Portfolio history
              <ChartNoAxesCombined className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
