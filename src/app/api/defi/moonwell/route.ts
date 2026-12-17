
import { NextRequest, NextResponse } from "next/server";
import {
  createPublicClient,
  formatUnits,
  http,
  isAddress,
} from "viem";
import { base } from "viem/chains";

const MOONWELL_COMPTROLLER =
  "0xfBb21d0380beE3312B33c4353c8936a0F13EF26C" as const;

const RPC_URL =
  process.env.BASE_RPC_URL || "https://mainnet.base.org";

const MAX_RETRIES = 4;
const RETRY_BASE_DELAY_MS = 700;
const MARKET_CONCURRENCY = 2;

const client = createPublicClient({
  chain: base,
  transport: http(RPC_URL, {
    timeout: 25000,
    retryCount: 0,
  }),
});

const ZERO = BigInt(0);
const USD_DECIMALS = 8;
const EXP_SCALE = BigInt(10) ** BigInt(36);
const USD_SCALE = BigInt(10) ** BigInt(USD_DECIMALS);

const comptrollerAbi = [
  {
    type: "function",
    name: "getAllMarkets",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address[]" }],
  },
  {
    type: "function",
    name: "oracle",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "function",
    name: "checkMembership",
    stateMutability: "view",
    inputs: [
      { name: "account", type: "address" },
      { name: "mToken", type: "address" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

const marketAbi = [
  {
    type: "function",
    name: "getAccountSnapshot",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [
      { name: "error", type: "uint256" },
      { name: "tokenBalance", type: "uint256" },
      { name: "borrowBalance", type: "uint256" },
      { name: "exchangeRateMantissa", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "underlying",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
] as const;

const erc20Abi = [
  {
    type: "function",
    name: "symbol",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
  },
  {
    type: "function",
    name: "name",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
] as const;

const oracleAbi = [
  {
    type: "function",
    name: "getUnderlyingPrice",
    stateMutability: "view",
    inputs: [{ name: "mToken", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();

  return [
    "429",
    "rate limit",
    "too many requests",
    "503",
    "502",
    "500",
    "504",
    "timeout",
    "timed out",
    "econnreset",
    "econnrefused",
    "network error",
    "socket",
    "fetch failed",
    "temporarily unavailable",
    "overloaded",
  ].some((term) => message.includes(term));
}

async function withRetry<T>(
  operation: () => Promise<T>
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      if (
        attempt >= MAX_RETRIES ||
        !isRetryableError(error)
      ) {
        throw error;
      }

      const delay =
        RETRY_BASE_DELAY_MS * Math.pow(2, attempt);

      await sleep(delay);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(String(lastError));
}

function errorMessage(error: unknown): string {
  return (
    error instanceof Error
      ? error.message
      : String(error)
  ).slice(0, 500);
}

function calculateUsdValue(
  rawAmount: bigint,
  priceRaw: bigint
): string | null {
  if (rawAmount === ZERO) {
    return "0.00";
  }

  if (priceRaw <= ZERO) {
    return null;
  }

  const usdRaw =
    (rawAmount * priceRaw * USD_SCALE) / EXP_SCALE;

  return formatUnits(usdRaw, USD_DECIMALS);
}

function calculateUnderlyingAmount(
  marketTokenBalance: bigint,
  exchangeRate: bigint,
  marketDecimals: number,
  underlyingDecimals: number
): bigint {
  const exponent =
    18 + underlyingDecimals - marketDecimals;

  if (exponent >= 0) {
    return (
      (marketTokenBalance * exchangeRate) /
      (BigInt(10) ** BigInt(exponent))
    );
  }

  return (
    marketTokenBalance *
    exchangeRate *
    (BigInt(10) ** BigInt(-exponent))
  );
}

async function getMarketPosition(
  marketAddress: `0x${string}`,
  oracleAddress: `0x${string}`,
  wallet: `0x${string}`
) {
  const snapshot = await withRetry(() =>
    client.readContract({
      address: marketAddress,
      abi: marketAbi,
      functionName: "getAccountSnapshot",
      args: [wallet],
    })
  );

  const [
    errorCode,
    marketTokenBalance,
    borrowBalance,
    exchangeRate,
  ] = snapshot;

  if (errorCode !== ZERO) {
    throw new Error(
      `Account snapshot returned error code ${errorCode.toString()}`
    );
  }

  if (
    marketTokenBalance === ZERO &&
    borrowBalance === ZERO
  ) {
    return null;
  }

  const [
    underlyingAddress,
    marketDecimals,
    isCollateral,
  ] = await Promise.all([
    withRetry(() =>
      client.readContract({
        address: marketAddress,
        abi: marketAbi,
        functionName: "underlying",
      })
    ),
    withRetry(() =>
      client.readContract({
        address: marketAddress,
        abi: erc20Abi,
        functionName: "decimals",
      })
    ),
    withRetry(() =>
      client.readContract({
        address: MOONWELL_COMPTROLLER,
        abi: comptrollerAbi,
        functionName: "checkMembership",
        args: [wallet, marketAddress],
      })
    ),
  ]);

  const [
    symbol,
    name,
    underlyingDecimals,
    priceRaw,
  ] = await Promise.all([
    withRetry(() =>
      client.readContract({
        address: underlyingAddress,
        abi: erc20Abi,
        functionName: "symbol",
      })
    ),
    withRetry(() =>
      client.readContract({
        address: underlyingAddress,
        abi: erc20Abi,
        functionName: "name",
      })
    ),
    withRetry(() =>
      client.readContract({
        address: underlyingAddress,
        abi: erc20Abi,
        functionName: "decimals",
      })
    ),
    withRetry(() =>
      client.readContract({
        address: oracleAddress,
        abi: oracleAbi,
        functionName: "getUnderlyingPrice",
        args: [marketAddress],
      })
    ),
  ]);

  const supplyRaw = calculateUnderlyingAmount(
    marketTokenBalance,
    exchangeRate,
    Number(marketDecimals),
    Number(underlyingDecimals)
  );

  const supplyAmount = formatUnits(
    supplyRaw,
    underlyingDecimals
  );

  const borrowAmount = formatUnits(
    borrowBalance,
    underlyingDecimals
  );

  return {
    marketAddress,
    tokenAddress: underlyingAddress,
    symbol,
    name,
    decimals: Number(underlyingDecimals),
    marketTokenDecimals: Number(marketDecimals),
    marketTokenBalance: marketTokenBalance.toString(),
    exchangeRate: exchangeRate.toString(),
    supplyRaw: supplyRaw.toString(),
    borrowRaw: borrowBalance.toString(),
    supplyAmount,
    borrowAmount,
    supplyUsd: calculateUsdValue(supplyRaw, priceRaw),
    borrowUsd: calculateUsdValue(borrowBalance, priceRaw),
    priceUsd:
      priceRaw > ZERO
        ? formatUnits(
            priceRaw,
            36 - Number(underlyingDecimals)
          )
        : null,
    isCollateral,
    valuationAvailable:
      priceRaw > ZERO ||
      (supplyRaw === ZERO && borrowBalance === ZERO),
  };
}

async function processMarkets(
  markets: readonly `0x${string}`[],
  oracleAddress: `0x${string}`,
  wallet: `0x${string}`
) {
  const results: Array<
    | {
        success: true;
        marketAddress: `0x${string}`;
        position: Awaited<ReturnType<typeof getMarketPosition>>;
      }
    | {
        success: false;
        marketAddress: `0x${string}`;
        error: string;
      }
  > = [];

  for (
    let index = 0;
    index < markets.length;
    index += MARKET_CONCURRENCY
  ) {
    const batch = markets.slice(
      index,
      index + MARKET_CONCURRENCY
    );

    const batchResults = await Promise.all(
      batch.map(async (marketAddress) => {
        try {
          return {
            success: true as const,
            marketAddress,
            position: await getMarketPosition(
              marketAddress,
              oracleAddress,
              wallet
            ),
          };
        } catch (error) {
          return {
            success: false as const,
            marketAddress,
            error: errorMessage(error),
          };
        }
      })
    );

    results.push(...batchResults);
  }

  return results;
}

export async function GET(request: NextRequest) {
  const address =
    request.nextUrl.searchParams.get("address");

  if (!address || !isAddress(address)) {
    return NextResponse.json(
      {
        success: false,
        error: "A valid wallet address is required.",
      },
      { status: 400 }
    );
  }

  try {
    const wallet = address as `0x${string}`;

    const [markets, oracleAddress] = await Promise.all([
      withRetry(() =>
        client.readContract({
          address: MOONWELL_COMPTROLLER,
          abi: comptrollerAbi,
          functionName: "getAllMarkets",
        })
      ),
      withRetry(() =>
        client.readContract({
          address: MOONWELL_COMPTROLLER,
          abi: comptrollerAbi,
          functionName: "oracle",
        })
      ),
    ]);

    const results = await processMarkets(
      markets,
      oracleAddress,
      wallet
    );

    const positions = results.flatMap((item) =>
      item.success && item.position
        ? [item.position]
        : []
    );

    const marketErrors = results
      .filter((item) => !item.success)
      .map((item) => ({
        marketAddress: item.marketAddress,
        error: item.error,
      }));

    const marketScanComplete =
      marketErrors.length === 0;

    const supplyUsdValues = positions.map(
      (item) => item.supplyUsd
    );

    const borrowUsdValues = positions.map(
      (item) => item.borrowUsd
    );

    const supplyUsdComplete =
      marketScanComplete &&
      supplyUsdValues.every((value) => value !== null);

    const borrowUsdComplete =
      marketScanComplete &&
      borrowUsdValues.every((value) => value !== null);

    const supplyUsdTotal = supplyUsdComplete
      ? supplyUsdValues.reduce(
          (total, value) => total + Number(value),
          0
        )
      : null;

    const borrowUsdTotal = borrowUsdComplete
      ? borrowUsdValues.reduce(
          (total, value) => total + Number(value),
          0
        )
      : null;

    const supplyCount = positions.filter(
      (item) => BigInt(item.supplyRaw) > ZERO
    ).length;

    const borrowCount = positions.filter(
      (item) => BigInt(item.borrowRaw) > ZERO
    ).length;

    const status = marketScanComplete
      ? "complete"
      : "partial";

    return NextResponse.json(
      {
        success: true,
        dataComplete: marketScanComplete,
        status,
        source: "Moonwell Comptroller Onchain Read",
        priceSource: "Moonwell Protocol Oracle",
        protocol: "Moonwell",
        chainId: 8453,
        walletAddress: wallet,
        comptrollerAddress: MOONWELL_COMPTROLLER,
        oracleAddress,
        marketCount: markets.length,
        checkedMarketCount: results.length,
        successfulMarketCount:
          results.length - marketErrors.length,
        failedMarketCount: marketErrors.length,
        positionCount: positions.length,
        supplyCount,
        borrowCount,
        positions,
        valuation: {
          supplyUsd:
            supplyUsdTotal === null
              ? null
              : supplyUsdTotal.toFixed(2),
          borrowUsd:
            borrowUsdTotal === null
              ? null
              : borrowUsdTotal.toFixed(2),
          complete:
            supplyUsdComplete && borrowUsdComplete,
        },
        scan: {
          totalMarkets: markets.length,
          successfulMarkets:
            results.length - marketErrors.length,
          failedMarkets: marketErrors.length,
          dataComplete: marketScanComplete,
          retryEnabled: true,
          maxRetries: MAX_RETRIES,
          marketConcurrency: MARKET_CONCURRENCY,
        },
        rpc: {
          provider: RPC_URL,
          retryEnabled: true,
          maxRetries: MAX_RETRIES,
          marketConcurrency: MARKET_CONCURRENCY,
        },
        marketErrors,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    const details = errorMessage(error);

    console.error("[Moonwell Positions API]", error);

    return NextResponse.json(
      {
        success: false,
        dataComplete: false,
        status: "error",
        error: "Unable to retrieve Moonwell positions.",
        details,
        rpc: {
          provider: RPC_URL,
          retryEnabled: true,
          maxRetries: MAX_RETRIES,
        },
      },
      {
        status: 502,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  }
}
