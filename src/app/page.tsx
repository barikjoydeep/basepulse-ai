"use client";

import { useEffect, useState } from "react";

import {
  Activity,
  ArrowDownUp,
  ArrowUpRight,
  BrainCircuit,
  ChartNoAxesCombined,
  CircleDollarSign,
  ShieldCheck,
  Wallet,
  Sparkles,
  RadioTower,
  Orbit,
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

const features = [
  {
    icon: ShieldCheck,
    title: "Verified Research",
    description: "Evidence-backed analysis with original source links.",
  },
  {
    icon: BrainCircuit,
    title: "AI Intelligence",
    description: "Understand onchain activity with AI-powered insights.",
  },
  {
    icon: Activity,
    title: "Onchain Analytics",
    description: "Explore portfolio activity and Base ecosystem data.",
  },
];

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
      <p className="mt-1 text-sm text-zinc-500">{description}</p>
    </div>
  );
}

function formatEthBalance(value: bigint, decimals: number) {
  const formatted = formatUnits(value, decimals);
  const [whole, fraction = ""] = formatted.split(".");
  const formattedWhole = BigInt(whole).toLocaleString("en-US");
  const formattedFraction = fraction.slice(0, 6).replace(/0+$/, "");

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

export default function Home() {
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

  const [ethPrice, setEthPrice] = useState<number | null>(null);
  const [ethPriceLoading, setEthPriceLoading] = useState(true);
  const [ethPriceError, setEthPriceError] = useState(false);
  const [tokenUsdValue, setTokenUsdValue] = useState<number | null>(null);

  const [defiPositions, setDefiPositions] = useState<DeFiPosition[]>([]);
  const [defiPositionsLoading, setDefiPositionsLoading] = useState(false);
  const [defiPositionsError, setDefiPositionsError] = useState(false);

  const [aaveSupplies, setAaveSupplies] = useState<AaveAssetPosition[]>([]);
  const [aaveBorrows, setAaveBorrows] = useState<AaveAssetPosition[]>([]);
  const [aaveLoading, setAaveLoading] = useState(false);
  const [aaveError, setAaveError] = useState(false);

  const [compoundData, setCompoundData] =
    useState<CompoundPositionsResponse | null>(null);
  const [compoundLoading, setCompoundLoading] = useState(false);
  const [compoundError, setCompoundError] = useState(false);

  const [moonwellData, setMoonwellData] =
    useState<MoonwellPositionsResponse | null>(null);
  const [moonwellLoading, setMoonwellLoading] = useState(false);
  const [moonwellError, setMoonwellError] = useState(false);

  useEffect(() => {
    let isActive = true;

    async function fetchEthPrice() {
      try {
        const response = await fetch("/api/prices/eth", {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Unable to fetch ETH price.");
        }

        const data = (await response.json()) as EthPriceResponse;

        if (
          !isActive ||
          typeof data.priceUsd !== "number" ||
          !Number.isFinite(data.priceUsd) ||
          data.priceUsd <= 0
        ) {
          if (isActive) {
            setEthPrice(null);
            setEthPriceError(true);
          }
          return;
        }

        setEthPrice(data.priceUsd);
        setEthPriceError(false);
      } catch {
        if (isActive) {
          setEthPrice(null);
          setEthPriceError(true);
        }
      } finally {
        if (isActive) {
          setEthPriceLoading(false);
        }
      }
    }

    void fetchEthPrice();

    const interval = window.setInterval(fetchEthPrice, 60000);

    return () => {
      isActive = false;
      window.clearInterval(interval);
    };
  }, []);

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
        if (
          isActive &&
          !requestController.signal.aborted
        ) {
          setDefiPositionsLoading(false);
        }
      }
    }

    if (isConnected && address && isBaseMainnet) {
      void fetchDeFiPositions();
      interval = window.setInterval(fetchDeFiPositions, 60000);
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
        if (
          isActive &&
          !requestController.signal.aborted
        ) {
          setAaveLoading(false);
        }
      }
    }

    if (isConnected && address && isBaseMainnet) {
      void fetchAavePositions();
      interval = window.setInterval(fetchAavePositions, 60000);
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
        if (
          isActive &&
          !requestController.signal.aborted
        ) {
          setCompoundLoading(false);
        }
      }
    }

    if (isConnected && address && isBaseMainnet) {
      void fetchCompoundPositions();
      interval = window.setInterval(fetchCompoundPositions, 60000);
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
        if (
          isActive &&
          !requestController.signal.aborted
        ) {
          setMoonwellLoading(false);
        }
      }
    }

    if (isConnected && address && isBaseMainnet) {
      void fetchMoonwellPositions();
      interval = window.setInterval(fetchMoonwellPositions, 60000);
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
    balance && typeof balance.value === "bigint"
      ? formatEthBalance(balance.value, balance.decimals)
      : null;

  const ethAmount =
    balance && typeof balance.value === "bigint"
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

  const defiPositionValue = !isConnected || !isBaseMainnet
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
        : "Morpho Blue + Aave V3 + Compound V3 + Moonwell";

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#060914] text-slate-100 selection:bg-cyan-400/25">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-0 bg-[radial-gradient(ellipse_at_15%_0%,rgba(37,99,235,0.13),transparent_34%),radial-gradient(ellipse_at_85%_35%,rgba(6,182,212,0.08),transparent_30%)]" />
      <div className="relative z-10 min-h-screen">


        <section className="min-w-0 bg-[linear-gradient(180deg,rgba(12,20,38,0.35),transparent_360px)]">




          <div className="w-full max-w-none space-y-9 px-4 py-6 sm:px-6 md:px-8 xl:px-10 2xl:px-12">
            <section
              id="overview"
              className="group relative isolate overflow-hidden rounded-[30px] border border-blue-400/20 bg-[radial-gradient(ellipse_at_78%_18%,rgba(34,211,238,0.18),transparent_28%),radial-gradient(ellipse_at_18%_0%,rgba(59,130,246,0.30),transparent_42%),linear-gradient(125deg,#101d39_0%,#0b1428_52%,#090f1d_100%)] p-7 shadow-[0_28px_100px_rgba(0,0,0,0.38)] ring-1 ring-white/[0.04] md:p-11 xl:p-14"
            >
              <div className="pointer-events-none absolute -right-24 -top-36 h-[520px] w-[520px] rounded-full border border-cyan-300/10 bg-blue-500/[0.06] shadow-[0_0_120px_rgba(37,99,235,0.18)]" />
              <div className="pointer-events-none absolute right-[8%] top-[12%] h-64 w-64 rounded-full border border-blue-300/15" />
              <div className="pointer-events-none absolute right-[13%] top-[20%] h-44 w-44 rounded-full border border-cyan-300/15" />

              <div className="relative grid items-center gap-10 xl:grid-cols-[1.25fr_0.75fr]">
              <div className="max-w-3xl">
                <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/[0.08] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-cyan-200">
                  <Sparkles className="h-3.5 w-3.5" />
                  Onchain intelligence · Base Mainnet
                </div>

                <h1 className="text-4xl font-bold leading-[1.06] tracking-[-0.045em] text-white md:text-6xl 2xl:text-7xl">
                  Understand your assets.
                  <span className="mt-2 block bg-gradient-to-r from-blue-300 via-cyan-300 to-blue-400 bg-clip-text text-transparent">
                    Think beyond the market.
                  </span>
                </h1>

                <p className="mt-6 max-w-2xl text-sm leading-7 text-slate-300/75 md:text-base md:leading-8">
                  One intelligence platform for onchain portfolios, verified
                  financial research, tokenized assets and DeFi analytics.
                </p>

                <div className="mt-8 flex flex-wrap gap-3">
                  <a
                    href="/portfolio"
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-5 py-3.5 text-sm font-semibold text-white shadow-[0_10px_30px_rgba(37,99,235,0.3)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(37,99,235,0.4)]"
                  >
                    Explore Dashboard
                    <ArrowUpRight className="h-4 w-4" />
                  </a>

                  <a
                    href="/research"
                    className="rounded-xl border border-white/15 bg-white/[0.035] px-5 py-3.5 text-sm font-medium text-zinc-200 transition hover:border-cyan-300/30 hover:bg-white/[0.07]"
                  >
                    Explore AI Research
                  </a>
                </div>
              </div>
              <div className="relative hidden xl:block">
                <div className="relative mx-auto max-w-[390px] rounded-[28px] border border-white/10 bg-[#07101f]/75 p-5 shadow-[0_30px_90px_rgba(0,0,0,0.4)] backdrop-blur-xl">
                  <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-200"><RadioTower className="h-4 w-4 text-cyan-300" /> BASE NETWORK</div>
                    <span className="flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> MAINNET</span>
                  </div>
                  <div className="relative flex h-44 items-center justify-center overflow-hidden">
                    <div className="absolute h-36 w-36 rounded-full border border-blue-400/20" />
                    <div className="absolute h-28 w-28 rounded-full border border-cyan-300/25" />
                    <div className="absolute h-20 w-20 rounded-full bg-gradient-to-br from-blue-400/25 to-cyan-300/10 shadow-[0_0_60px_rgba(34,211,238,0.2)]" />
                    <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-200/20 bg-gradient-to-br from-blue-500 to-indigo-700 shadow-[0_0_40px_rgba(59,130,246,0.45)]"><Orbit className="h-7 w-7 text-white" /></div>
                    <span className="absolute left-7 top-8 h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_15px_rgba(103,232,249,0.8)]" />
                    <span className="absolute bottom-8 right-10 h-1.5 w-1.5 rounded-full bg-blue-300" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.035] p-3.5"><p className="text-[10px] uppercase tracking-wider text-slate-500">Network</p><p className="mt-1.5 text-sm font-semibold text-white">Base · 8453</p></div>
                    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.035] p-3.5"><p className="text-[10px] uppercase tracking-wider text-slate-500">ETH price</p><p className="mt-1.5 text-sm font-semibold text-white">{ethPrice !== null ? formatUsd(ethPrice) : "Awaiting feed"}</p></div>
                  </div>
                  <div className="mt-3 flex items-center justify-between rounded-2xl border border-blue-400/15 bg-blue-500/[0.08] px-4 py-3"><span className="text-xs text-slate-400">Wallet connection</span><span className="text-xs font-semibold text-cyan-200">{isConnected && isBaseMainnet ? "Connected to Base" : isConnected ? "Switch network" : "Not connected"}</span></div>
                </div>
              </div>
              </div>
            </section>

            <section id="portfolio">
              <SectionHeading
                title="Portfolio Overview"
                description="Live Base Mainnet wallet balance and estimated market value."
              />

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="group relative overflow-hidden rounded-2xl border border-blue-400/25 bg-[radial-gradient(ellipse_at_top_right,rgba(34,211,238,0.13),transparent_45%),linear-gradient(145deg,rgba(30,64,175,0.28),rgba(13,20,34,0.98)_65%)] p-6 shadow-[0_18px_50px_rgba(0,0,0,0.24)] transition duration-300 hover:-translate-y-1 hover:border-cyan-300/35">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-400">
                      Base ETH Balance
                    </span>
                    <Wallet className="h-4 w-4 text-blue-400" />
                  </div>

                  <div className="mt-5 break-all text-2xl font-semibold tracking-tight text-white">
                    {ethBalance !== null
                      ? `${ethBalance} ${balance?.symbol || "ETH"}`
                      : isError
                        ? "Unavailable"
                        : "Unavailable"}
                  </div>

                  <div className="mt-2 text-sm font-medium text-emerald-400">
                    {ethUsdValue !== null
                      ? formatUsd(ethUsdValue)
                      : ethPriceLoading
                        ? "Loading ETH value..."
                        : "USD value unavailable"}
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">
                      {isFetching && !isLoading
                        ? "Updating balance..."
                        : balanceStatus}
                    </span>

                    {isConnected && isBaseMainnet && (
                      <button
                        type="button"
                        onClick={() => refetch()}
                        disabled={isFetching}
                        className="text-xs text-blue-400 hover:text-blue-300 disabled:opacity-50"
                      >
                        {isFetching ? "Loading..." : "Refresh"}
                      </button>
                    )}
                  </div>
                </div>

                {[
                  {
                    label: "24H Portfolio Change",
                    value: "Unavailable",
                    description: "Historical data not available yet",
                    icon: ChartNoAxesCombined,
                  },
                  {
                    label: "Total Portfolio Value",
                    value:
                      !isConnected || !isBaseMainnet
                        ? "Unavailable"
                        : totalPortfolioValue !== null
                          ? formatUsd(totalPortfolioValue)
                          : isLoading ||
                              ethPriceLoading ||
                              tokenUsdValue === null
                            ? "Loading..."
                            : "Unavailable",
                    description:
                      "ETH + priced ERC-20 estimates | Unpriced tokens excluded",
                    icon: CircleDollarSign,
                  },
                  {
                    label: "DeFi Positions",
                    value: defiPositionValue,
                    description: defiPositionDescription,
                    icon: ArrowDownUp,
                  },
                ].map((metric) => {
                  const Icon = metric.icon;

                  return (
                    <div
                      key={metric.label}
                      className="rounded-2xl border border-white/[0.07] bg-[linear-gradient(145deg,rgba(19,31,53,0.92),rgba(10,16,29,0.98))] shadow-[0_16px_45px_rgba(0,0,0,0.2)] p-5 transition duration-300 hover:-translate-y-1 hover:border-blue-400/25 hover:shadow-[0_20px_55px_rgba(0,0,0,0.28)]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-zinc-500">
                          {metric.label}
                        </span>
                        <Icon className="h-4 w-4 text-blue-400" />
                      </div>

                      <div className="mt-5 break-words text-2xl font-semibold tracking-tight text-white">
                        {metric.value}
                      </div>

                      <div className="mt-2 text-xs text-zinc-600">
                        {metric.description}
                      </div>
                    </div>
                  );
                })}
              </div>

              {isError && isConnected && isBaseMainnet && (
                <p className="mt-3 text-xs text-red-400">
                  Could not fetch your ETH balance. Check your RPC connection
                  and try again.
                </p>
              )}

              {ethPriceError && (
                <p className="mt-3 text-xs text-amber-400">
                  ETH market price is currently unavailable. Portfolio value
                  will appear when reliable price data is available.
                </p>
              )}

              <p className="mt-3 text-xs text-zinc-600">
                Total portfolio value combines Base ETH market value with
                priced ERC-20 holdings currently included in the Token
                Holdings display. Unpriced tokens are excluded. All values
                are estimates, not guaranteed liquidation values.
              </p>
            </section>

            <section>
              <SectionHeading
                title="DeFi Positions"
                description="Read-only wallet positions from Morpho Blue, Aave V3, Compound V3 and Moonwell on Base Mainnet."
              />

              {!isConnected || !isBaseMainnet ? (
                <div className="rounded-2xl border border-slate-800/80 bg-[#0d1422] shadow-[0_12px_35px_rgba(0,0,0,0.16)] p-6">
                  <p className="text-sm text-zinc-400">
                    {!isConnected
                      ? "Connect your wallet to inspect DeFi positions."
                      : "Switch to Base Mainnet to inspect your positions."}
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  <div>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold text-white">
                        Morpho Blue
                      </h3>
                      <span className="text-xs text-zinc-500">
                        {defiPositions.length} positions
                      </span>
                    </div>

                    {defiPositionsLoading && defiPositions.length === 0 ? (
                      <div className="rounded-2xl border border-slate-800/80 bg-[#0d1422] shadow-[0_12px_35px_rgba(0,0,0,0.16)] p-6">
                        <p className="text-sm text-zinc-400">
                          Loading Morpho positions...
                        </p>
                      </div>
                    ) : defiPositionsError ? (
                      <div className="rounded-2xl border border-red-500/20 bg-[#101116] p-6">
                        <p className="text-sm text-red-400">
                          Unable to retrieve Morpho positions. Please try again later.
                        </p>
                      </div>
                    ) : defiPositions.length === 0 ? (
                      <div className="rounded-2xl border border-slate-800/80 bg-[#0d1422] shadow-[0_12px_35px_rgba(0,0,0,0.16)] p-6">
                        <p className="text-sm font-medium text-white">
                          No Morpho Blue positions detected
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">
                          No supported positions were returned for this wallet on Base.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {defiPositions.map((position, index) => (
                          <div
                            key={`${position.market_id}-${index}`}
                            className="rounded-2xl border border-white/[0.07] bg-[linear-gradient(145deg,rgba(19,31,53,0.92),rgba(10,16,29,0.98))] shadow-[0_16px_45px_rgba(0,0,0,0.2)] p-5 transition duration-300 hover:-translate-y-1 hover:border-blue-400/25 hover:shadow-[0_20px_55px_rgba(0,0,0,0.28)]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold text-white">
                                  {position.loanToken?.symbol &&
                                  position.collateralToken?.symbol
                                    ? `${position.loanToken.symbol} / ${position.collateralToken.symbol}`
                                    : "Morpho Blue Market"}
                                </p>
                                <p className="mt-1 break-all text-xs text-zinc-500">
                                  Market ID: {position.market_id}
                                </p>
                              </div>

                              <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
                                Base Mainnet
                              </span>
                            </div>

                            <div className="mt-5 grid gap-3 sm:grid-cols-3">
                              <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                <p className="text-xs text-zinc-500">
                                  Supplied
                                </p>
                                <p className="mt-2 break-all text-sm font-semibold text-white">
                                  {formatMorphoAmount(position.supplyAssets)}{" "}
                                  {position.loanToken?.symbol || ""}
                                </p>
                                <p className="mt-2 text-sm font-medium text-emerald-400">
                                  {formatMorphoUsd(position.supplyUsd)}
                                </p>
                              </div>

                              <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                <p className="text-xs text-zinc-500">
                                  Borrowed
                                </p>
                                <p className="mt-2 break-all text-sm font-semibold text-white">
                                  {formatMorphoAmount(position.borrowAssets)}{" "}
                                  {position.loanToken?.symbol || ""}
                                </p>
                                <p className="mt-2 text-sm font-medium text-amber-400">
                                  {formatMorphoUsd(position.borrowUsd)}
                                </p>
                              </div>

                              <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                <p className="text-xs text-zinc-500">
                                  Collateral
                                </p>
                                <p className="mt-2 break-all text-sm font-semibold text-white">
                                  {formatMorphoAmount(position.collateralAmount)}{" "}
                                  {position.collateralToken?.symbol || ""}
                                </p>
                                <p className="mt-2 text-sm font-medium text-emerald-400">
                                  {formatMorphoUsd(position.collateralUsd)}
                                </p>
                              </div>
                            </div>

                            {position.loanToken?.priceUsd && (
                              <p className="mt-3 text-xs text-zinc-500">
                                {position.loanToken.symbol} price:{" "}
                                {formatMorphoUsd(position.loanToken.priceUsd)}
                              </p>
                            )}

                            {position.collateralToken?.priceUsd && (
                              <p className="mt-1 text-xs text-zinc-500">
                                {position.collateralToken.symbol} price:{" "}
                                {formatMorphoUsd(position.collateralToken.priceUsd)}
                              </p>
                            )}

                            {position.valuationError && (
                              <p className="mt-3 text-xs text-amber-400">
                                Valuation unavailable: {position.valuationError}
                              </p>
                            )}

                            <div className="mt-3 border-t border-white/[0.06] pt-3">
                              <p className="text-[11px] text-zinc-600">
                                Supply shares: {formatRawAmount(position.supply_shares)}
                              </p>
                              <p className="mt-1 text-[11px] text-zinc-600">
                                Borrow shares: {formatRawAmount(position.borrow_shares)}
                              </p>
                              {!position.supplyAssets &&
                                !position.borrowAssets &&
                                !position.collateralAmount && (
                                  <p className="mt-1 text-[11px] text-zinc-600">
                                    Raw protocol units are shown because token amounts are unavailable.
                                  </p>
                                )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold text-white">
                        Aave V3
                      </h3>
                      <span className="text-xs text-zinc-500">
                        {aaveSupplies.length + aaveBorrows.length} positions
                      </span>
                    </div>

                    {aaveLoading &&
                    aaveSupplies.length === 0 &&
                    aaveBorrows.length === 0 ? (
                      <div className="rounded-2xl border border-slate-800/80 bg-[#0d1422] shadow-[0_12px_35px_rgba(0,0,0,0.16)] p-6">
                        <p className="text-sm text-zinc-400">
                          Loading Aave positions...
                        </p>
                      </div>
                    ) : aaveError ? (
                      <div className="rounded-2xl border border-red-500/20 bg-[#101116] p-6">
                        <p className="text-sm text-red-400">
                          Unable to retrieve Aave positions. Please try again later.
                        </p>
                      </div>
                    ) : aaveSupplies.length === 0 &&
                      aaveBorrows.length === 0 ? (
                      <div className="rounded-2xl border border-slate-800/80 bg-[#0d1422] shadow-[0_12px_35px_rgba(0,0,0,0.16)] p-6">
                        <p className="text-sm font-medium text-white">
                          No Aave V3 positions detected
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">
                          The Aave API returned no supply or borrow positions for this wallet on Base.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {aaveSupplies.length > 0 && (
                          <div>
                            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                              Supplied Assets
                            </h4>

                            <div className="space-y-3">
                              {aaveSupplies.map((position, index) => (
                                <div
                                  key={`aave-supply-${position.currency?.address || position.currency?.symbol || index}`}
                                  className="rounded-2xl border border-white/[0.07] bg-[linear-gradient(145deg,rgba(19,31,53,0.92),rgba(10,16,29,0.98))] shadow-[0_16px_45px_rgba(0,0,0,0.2)] p-5 transition duration-300 hover:-translate-y-1 hover:border-blue-400/25 hover:shadow-[0_20px_55px_rgba(0,0,0,0.28)]"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                      <p className="text-sm font-semibold text-white">
                                        {position.currency?.symbol || "Unknown Asset"}
                                      </p>
                                      <p className="mt-1 text-xs text-zinc-500">
                                        {position.currency?.name || "Asset name unavailable"}
                                      </p>
                                    </div>

                                    <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
                                      Supplied
                                    </span>
                                  </div>

                                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                                    <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                      <p className="text-xs text-zinc-500">
                                        Supplied Amount
                                      </p>
                                      <p className="mt-2 break-all text-sm font-semibold text-white">
                                        {formatAaveAmount(position.balance?.amount?.value)}
                                      </p>
                                    </div>

                                    <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                      <p className="text-xs text-zinc-500">
                                        USD Value
                                      </p>
                                      <p className="mt-2 text-sm font-semibold text-white">
                                        {formatAaveUsd(position.balance?.usd)}
                                      </p>
                                    </div>

                                    <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                      <p className="text-xs text-zinc-500">
                                        Supply APY
                                      </p>
                                      <p className="mt-2 text-sm font-semibold text-white">
                                        {position.apy?.formatted
                                          ? `${position.apy.formatted}%`
                                          : "Unavailable"}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="mt-3 flex flex-wrap gap-2">
                                    <span className="rounded-lg bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-400">
                                      Collateral: {position.isCollateral ? "Enabled" : "Disabled"}
                                    </span>
                                    <span className="rounded-lg bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-400">
                                      Can be collateral: {position.canBeCollateral ? "Yes" : "No"}
                                    </span>
                                  </div>

                                  {position.currency?.address && (
                                    <p className="mt-3 break-all text-[11px] text-zinc-600">
                                      Token: {position.currency.address}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {aaveBorrows.length > 0 && (
                          <div>
                            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
                              Borrowed Assets
                            </h4>

                            <div className="space-y-3">
                              {aaveBorrows.map((position, index) => (
                                <div
                                  key={`aave-borrow-${position.currency?.address || position.currency?.symbol || index}`}
                                  className="rounded-2xl border border-white/[0.07] bg-[linear-gradient(145deg,rgba(19,31,53,0.92),rgba(10,16,29,0.98))] shadow-[0_16px_45px_rgba(0,0,0,0.2)] p-5 transition duration-300 hover:-translate-y-1 hover:border-blue-400/25 hover:shadow-[0_20px_55px_rgba(0,0,0,0.28)]"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                      <p className="text-sm font-semibold text-white">
                                        {position.currency?.symbol || "Unknown Asset"}
                                      </p>
                                      <p className="mt-1 text-xs text-zinc-500">
                                        {position.currency?.name || "Asset name unavailable"}
                                      </p>
                                    </div>

                                    <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs text-amber-400">
                                      Borrowed
                                    </span>
                                  </div>

                                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                                    <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                      <p className="text-xs text-zinc-500">
                                        Borrowed Amount
                                      </p>
                                      <p className="mt-2 break-all text-sm font-semibold text-white">
                                        {formatAaveAmount(position.debt?.amount?.value)}
                                      </p>
                                    </div>

                                    <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                      <p className="text-xs text-zinc-500">
                                        USD Value
                                      </p>
                                      <p className="mt-2 text-sm font-semibold text-white">
                                        {formatAaveUsd(position.debt?.usd)}
                                      </p>
                                    </div>

                                    <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                      <p className="text-xs text-zinc-500">
                                        Borrow APY
                                      </p>
                                      <p className="mt-2 text-sm font-semibold text-white">
                                        {position.apy?.formatted
                                          ? `${position.apy.formatted}%`
                                          : "Unavailable"}
                                      </p>
                                    </div>
                                  </div>

                                  {position.currency?.address && (
                                    <p className="mt-3 break-all text-[11px] text-zinc-600">
                                      Token: {position.currency.address}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold text-white">
                        Compound V3
                      </h3>
                      <span className="text-xs text-zinc-500">
                        {compoundData?.positionCount ?? 0} positions
                      </span>
                    </div>

                    {compoundLoading && !compoundData ? (
                      <div className="rounded-2xl border border-slate-800/80 bg-[#0d1422] shadow-[0_12px_35px_rgba(0,0,0,0.16)] p-6">
                        <p className="text-sm text-zinc-400">
                          Loading Compound positions...
                        </p>
                      </div>
                    ) : compoundError ? (
                      <div className="rounded-2xl border border-red-500/20 bg-[#101116] p-6">
                        <p className="text-sm text-red-400">
                          Unable to retrieve Compound V3 positions. Please try again later.
                        </p>
                      </div>
                    ) : !compoundData || compoundPositionCount === 0 ? (
                      <div className="rounded-2xl border border-slate-800/80 bg-[#0d1422] shadow-[0_12px_35px_rgba(0,0,0,0.16)] p-6">
                        <p className="text-sm font-medium text-white">
                          No Compound V3 positions detected
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">
                          No supply, borrow or collateral balances were returned for this wallet on Base.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="rounded-2xl border border-white/[0.07] bg-[linear-gradient(145deg,rgba(19,31,53,0.92),rgba(10,16,29,0.98))] shadow-[0_16px_45px_rgba(0,0,0,0.2)] p-5 transition duration-300 hover:-translate-y-1 hover:border-blue-400/25 hover:shadow-[0_20px_55px_rgba(0,0,0,0.28)]">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-white">
                                {compoundData.baseAsset?.symbol || "Base Asset"}
                              </p>
                              <p className="mt-1 text-xs text-zinc-500">
                                Compound V3 | Base Mainnet
                              </p>
                            </div>

                            <span className="rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-xs text-blue-400">
                              Onchain Read
                            </span>
                          </div>

                          <div className="mt-5 grid gap-3 sm:grid-cols-2">
                            <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                              <p className="text-xs text-zinc-500">
                                Supplied Amount
                              </p>
                              <p className="mt-2 break-all text-sm font-semibold text-white">
                                {formatCompoundAmount(
                                  compoundData.baseAsset?.supplyAmount
                                )}{" "}
                                {compoundData.baseAsset?.symbol}
                              </p>
                              <p className="mt-2 text-sm font-medium text-emerald-400">
                                {formatCompoundUsd(
                                  compoundData.baseAsset?.supplyUsd
                                )}
                              </p>
                            </div>

                            <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                              <p className="text-xs text-zinc-500">
                                Borrowed Amount
                              </p>
                              <p className="mt-2 break-all text-sm font-semibold text-white">
                                {formatCompoundAmount(
                                  compoundData.baseAsset?.borrowAmount
                                )}{" "}
                                {compoundData.baseAsset?.symbol}
                              </p>
                              <p className="mt-2 text-sm font-medium text-amber-400">
                                {formatCompoundUsd(
                                  compoundData.baseAsset?.borrowUsd
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3 rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                            <p className="text-xs text-zinc-500">
                              Compound Oracle Price
                            </p>
                            <p className="mt-2 text-sm font-semibold text-white">
                              {formatCompoundUsd(
                                compoundData.baseAsset?.priceUsd
                              )}{" "}
                              per {compoundData.baseAsset?.symbol}
                            </p>
                            <p className="mt-1 text-[11px] text-zinc-600">
                              Source: {compoundData.priceSource || "Compound Comet Oracle"}
                            </p>
                          </div>

                          {Number(compoundData.baseAsset?.borrowAmount ?? 0) > 0 &&
                            typeof compoundData.isBorrowCollateralized === "boolean" && (
                              <div className="mt-3">
                                <span
                                  className={`rounded-lg px-3 py-1.5 text-xs ${
                                    compoundData.isBorrowCollateralized
                                      ? "bg-emerald-500/10 text-emerald-400"
                                      : "bg-red-500/10 text-red-400"
                                  }`}
                                >
                                  {compoundData.isBorrowCollateralized
                                    ? "Borrow collateralized"
                                    : "Borrow not collateralized"}
                                </span>
                              </div>
                            )}

                          {compoundData.baseAsset?.address && (
                            <p className="mt-3 break-all text-[11px] text-zinc-600">
                              Base asset: {compoundData.baseAsset.address}
                            </p>
                          )}
                        </div>

                        {compoundData.collaterals &&
                          compoundData.collaterals.length > 0 && (
                            <div>
                              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                                Collateral Assets
                              </h4>

                              <div className="space-y-3">
                                {compoundData.collaterals.map((collateral) => (
                                  <div
                                    key={collateral.tokenAddress}
                                    className="rounded-2xl border border-white/[0.07] bg-[linear-gradient(145deg,rgba(19,31,53,0.92),rgba(10,16,29,0.98))] shadow-[0_16px_45px_rgba(0,0,0,0.2)] p-5 transition duration-300 hover:-translate-y-1 hover:border-blue-400/25 hover:shadow-[0_20px_55px_rgba(0,0,0,0.28)]"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                      <p className="text-sm font-semibold text-white">
                                        {collateral.symbol || "Unknown Asset"}
                                      </p>

                                      <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
                                        Collateral
                                      </span>
                                    </div>

                                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                      <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                        <p className="text-xs text-zinc-500">
                                          Collateral Amount
                                        </p>
                                        <p className="mt-2 break-all text-sm font-semibold text-white">
                                          {formatCompoundAmount(collateral.amount)}{" "}
                                          {collateral.symbol}
                                        </p>
                                      </div>

                                      <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                        <p className="text-xs text-zinc-500">
                                          USD Value
                                        </p>
                                        <p className="mt-2 text-sm font-semibold text-emerald-400">
                                          {formatCompoundUsd(collateral.usdValue)}
                                        </p>
                                      </div>
                                    </div>

                                    <p className="mt-3 text-xs text-zinc-500">
                                      Oracle Price: {formatCompoundUsd(collateral.priceUsd)}
                                    </p>

                                    <p className="mt-3 break-all text-[11px] text-zinc-600">
                                      Token: {collateral.tokenAddress}
                                    </p>
                                  </div>
                                ))}
                              </div>

                              <div className="mt-3 rounded-xl border border-emerald-500/10 bg-emerald-500/[0.04] p-4">
                                <p className="text-xs text-zinc-400">
                                  Total Collateral USD Value
                                </p>
                                <p className="mt-2 text-lg font-semibold text-emerald-400">
                                  {formatCompoundUsd(
                                    compoundData.collateralUsdTotal
                                  )}
                                </p>
                              </div>
                            </div>
                          )}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold text-white">
                        Moonwell
                      </h3>
                      <span className="text-xs text-zinc-500">
                        {moonwellData?.positionCount ?? 0} positions
                      </span>
                    </div>

                    {moonwellLoading && !moonwellData ? (
                      <div className="rounded-2xl border border-slate-800/80 bg-[#0d1422] shadow-[0_12px_35px_rgba(0,0,0,0.16)] p-6">
                        <p className="text-sm text-zinc-400">
                          Loading Moonwell positions...
                        </p>
                      </div>
                    ) : moonwellError ? (
                      <div className="rounded-2xl border border-red-500/20 bg-[#101116] p-6">
                        <p className="text-sm text-red-400">
                          Unable to retrieve Moonwell positions. Please try again later.
                        </p>
                      </div>
                    ) : !moonwellData ? (
                      <div className="rounded-2xl border border-slate-800/80 bg-[#0d1422] shadow-[0_12px_35px_rgba(0,0,0,0.16)] p-6">
                        <p className="text-sm text-zinc-400">
                          Moonwell data is not available.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {(moonwellData.positions ?? []).length === 0 ? (
                          <div className="rounded-2xl border border-slate-800/80 bg-[#0d1422] shadow-[0_12px_35px_rgba(0,0,0,0.16)] p-6">
                            <p className="text-sm font-medium text-white">
                              No Moonwell positions detected
                            </p>
                            <p className="mt-1 text-xs text-zinc-500">
                              Checked {moonwellData.checkedMarketCount ?? 0} of{" "}
                              {moonwellData.marketCount ?? 0} Moonwell markets on Base.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {(moonwellData.positions ?? []).map((position) => (
                              <div
                                key={position.marketAddress}
                                className="rounded-2xl border border-white/[0.07] bg-[linear-gradient(145deg,rgba(19,31,53,0.92),rgba(10,16,29,0.98))] shadow-[0_16px_45px_rgba(0,0,0,0.2)] p-5 transition duration-300 hover:-translate-y-1 hover:border-blue-400/25 hover:shadow-[0_20px_55px_rgba(0,0,0,0.28)]"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div>
                                    <p className="text-sm font-semibold text-white">
                                      {position.symbol || "Unknown Asset"}
                                    </p>
                                    <p className="mt-1 text-xs text-zinc-500">
                                      {position.name || "Moonwell Market"}
                                    </p>
                                  </div>

                                  <div className="flex flex-wrap gap-2">
                                    {Number(position.supplyAmount) > 0 && (
                                      <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
                                        Supplied
                                      </span>
                                    )}

                                    {Number(position.borrowAmount) > 0 && (
                                      <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs text-amber-400">
                                        Borrowed
                                      </span>
                                    )}

                                    {position.isCollateral && (
                                      <span className="rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-xs text-blue-400">
                                        Collateral
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                                  <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                    <p className="text-xs text-zinc-500">
                                      Supplied Amount
                                    </p>
                                    <p className="mt-2 break-all text-sm font-semibold text-white">
                                      {formatCompoundAmount(position.supplyAmount)}{" "}
                                      {position.symbol}
                                    </p>
                                    <p className="mt-2 text-sm font-medium text-emerald-400">
                                      {position.valuationAvailable
                                        ? formatMorphoUsd(position.supplyUsd)
                                        : "USD value unavailable"}
                                    </p>
                                  </div>

                                  <div className="rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                    <p className="text-xs text-zinc-500">
                                      Borrowed Amount
                                    </p>
                                    <p className="mt-2 break-all text-sm font-semibold text-white">
                                      {formatCompoundAmount(position.borrowAmount)}{" "}
                                      {position.symbol}
                                    </p>
                                    <p className="mt-2 text-sm font-medium text-amber-400">
                                      {position.valuationAvailable
                                        ? formatMorphoUsd(position.borrowUsd)
                                        : "USD value unavailable"}
                                    </p>
                                  </div>
                                </div>

                                <div className="mt-3 rounded-xl border border-slate-800/70 bg-[#111b2b] p-4">
                                  <p className="text-xs text-zinc-500">
                                    Moonwell Oracle Price
                                  </p>
                                  <p className="mt-2 text-sm font-semibold text-white">
                                    {formatMorphoUsd(position.priceUsd)} per{" "}
                                    {position.symbol}
                                  </p>
                                  <p className="mt-1 text-[11px] text-zinc-600">
                                    Source: {moonwellData.priceSource || "Moonwell Protocol Oracle"}
                                  </p>
                                </div>

                                <div className="mt-3 border-t border-white/[0.06] pt-3">
                                  <p className="break-all text-[11px] text-zinc-600">
                                    Underlying token: {position.tokenAddress}
                                  </p>
                                  <p className="mt-1 break-all text-[11px] text-zinc-600">
                                    Market: {position.marketAddress}
                                  </p>
                                  <p className="mt-1 text-[11px] text-zinc-600">
                                    Market token balance: {position.marketTokenBalance}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {(moonwellData.failedMarketCount ?? 0) > 0 && (
                          <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-4">
                            <p className="text-sm font-medium text-amber-400">
                              Partial market check
                            </p>
                            <p className="mt-1 text-xs text-zinc-400">
                              {moonwellData.failedMarketCount} of{" "}
                              {moonwellData.marketCount ?? 0} markets could not be checked.
                              The position result may be incomplete.
                            </p>

                            {moonwellData.marketErrors?.slice(0, 3).map((item) => (
                              <p
                                key={item.marketAddress}
                                className="mt-2 break-all text-[11px] text-zinc-500"
                              >
                                {item.marketAddress}: {item.error}
                              </p>
                            ))}
                          </div>
                        )}

                        <div className="rounded-xl border border-white/[0.06] bg-[#101116] p-4">
                          <p className="text-xs text-zinc-500">
                            Market coverage
                          </p>
                          <p className="mt-2 text-sm font-semibold text-white">
                            {moonwellData.checkedMarketCount ?? 0} /{" "}
                            {moonwellData.marketCount ?? 0} markets checked
                          </p>
                          <p className="mt-1 text-[11px] text-zinc-600">
                            Source: {moonwellData.source || "Moonwell Comptroller Onchain Read"}
                          </p>
                          <p className="mt-1 text-[11px] text-zinc-600">
                            {moonwellData.valuation?.complete
                              ? "Reported valuation is complete for the checked positions."
                              : "Some valuation data may be incomplete."}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <p className="mt-3 text-xs text-zinc-600">
                Data sources: Morpho Read API, Aave V3 API, Compound V3 Comet onchain reads and Moonwell Comptroller onchain reads. Compound and Moonwell USD valuations use their respective protocol oracles. This view covers these four protocols only, not every DeFi protocol on Base. Values are estimates, not guaranteed liquidation values.
              </p>
            </section>

            <TokenHoldings onValuationChange={setTokenUsdValue} />

            <div className="grid gap-6 xl:grid-cols-5">
              <section className="rounded-2xl border border-slate-800/80 bg-[#0d1422] shadow-[0_12px_35px_rgba(0,0,0,0.16)] p-6 xl:col-span-3">
                <SectionHeading
                  title="Portfolio Performance"
                  description="Historical portfolio value and allocation."
                />

                <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/[0.015] px-5 text-center">
                  <ChartNoAxesCombined className="mb-4 h-9 w-9 text-zinc-600" />

                  <p className="text-sm font-medium text-zinc-300">
                    Portfolio data not available yet
                  </p>

                  <p className="mt-2 max-w-sm text-xs leading-6 text-zinc-600">
                    Connect your wallet to generate portfolio history from
                    verified onchain data.
                  </p>
                </div>
              </section>

              <div className="xl:col-span-2">
                <ResearchAgent />
              </div>
            </div>

            <AssetExplorer />

            <section id="platform-features">
              <SectionHeading
                title="Explore the Platform"
                description="The core intelligence modules powering BasePulse AI."
              />

              <div className="grid gap-4 md:grid-cols-3">
                {features.map((feature) => {
                  const Icon = feature.icon;

                  return (
                    <div
                      key={feature.title}
                      className="rounded-2xl border border-white/[0.07] bg-[linear-gradient(145deg,rgba(19,31,53,0.92),rgba(10,16,29,0.98))] shadow-[0_16px_45px_rgba(0,0,0,0.2)] p-5 transition duration-300 hover:-translate-y-1 hover:border-blue-400/25 hover:shadow-[0_20px_55px_rgba(0,0,0,0.28)] transition hover:border-blue-500/30"
                    >
                      <div className="mb-4 inline-flex rounded-xl bg-blue-500/10 p-3">
                        <Icon className="h-5 w-5 text-blue-400" />
                      </div>

                      <h3 className="font-semibold text-white">
                        {feature.title}
                      </h3>

                      <p className="mt-2 text-sm leading-6 text-zinc-500">
                        {feature.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>

            <section
              id="defi"
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800/80 bg-[#0d1422] shadow-[0_12px_35px_rgba(0,0,0,0.16)] p-6 md:flex-row md:items-center"
            >
              <div>
                <h2 className="font-semibold">
                  Built on Base. Designed for transparency.
                </h2>

                <p className="mt-2 text-sm text-zinc-500">
                  Wallet ownership, data provenance and transaction safety
                  come first.
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Non-custodial by design
              </div>
            </section>

            <footer className="flex flex-col justify-between gap-2 border-t border-white/[0.07] pt-6 text-xs text-slate-500 sm:flex-row">
              <span>BasePulse AI (C) 2026</span>
              <span>Financial intelligence for the Base ecosystem</span>
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}

