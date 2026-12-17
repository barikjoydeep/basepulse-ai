
import { NextRequest, NextResponse } from "next/server";
import {
  createPublicClient,
  formatUnits,
  http,
  isAddress,
} from "viem";
import { base } from "viem/chains";

const COMPOUND_COMET =
  "0xb125E6687d4313864e53df431d5425969c15Eb2F" as const;

const RPC_URL =
  process.env.BASE_RPC_URL || "https://mainnet.base.org";

const client = createPublicClient({
  chain: base,
  transport: http(RPC_URL, {
    timeout: 30000,
    retryCount: 0,
  }),
});

const ZERO = BigInt(0);
const PRICE_DECIMALS = 8;
const MAX_RETRIES = 4;
const ASSET_CONCURRENCY = 2;

const cometAbi = [
  {
    type: "function",
    name: "baseToken",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "function",
    name: "baseTokenPriceFeed",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "function",
    name: "getPrice",
    stateMutability: "view",
    inputs: [{ name: "priceFeed", type: "address" }],
    outputs: [{ name: "", type: "uint128" }],
  },
  {
    type: "function",
    name: "numAssets",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "borrowBalanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "collateralBalanceOf",
    stateMutability: "view",
    inputs: [
      { name: "account", type: "address" },
      { name: "asset", type: "address" },
    ],
    outputs: [{ name: "", type: "uint128" }],
  },
  {
    type: "function",
    name: "getAssetInfo",
    stateMutability: "view",
    inputs: [{ name: "i", type: "uint8" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "offset", type: "uint8" },
          { name: "asset", type: "address" },
          { name: "priceFeed", type: "address" },
          { name: "scale", type: "uint64" },
          { name: "borrowCollateralFactor", type: "uint64" },
          { name: "liquidateCollateralFactor", type: "uint64" },
          { name: "liquidationFactor", type: "uint64" },
          { name: "supplyCap", type: "uint128" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "isBorrowCollateralized",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "bool" }],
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
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
] as const;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorText(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;

  for (let i = 0; i < 5 && current; i++) {
    if (current instanceof Error) {
      parts.push(current.message);
      current = (current as Error & { cause?: unknown }).cause;
    } else {
      parts.push(String(current));
      break;
    }
  }

  return parts.join(" ").toLowerCase();
}

function isRetryableError(error: unknown): boolean {
  const message = getErrorText(error);

  return (
    message.includes("429") ||
    message.includes("too many requests") ||
    message.includes("rate limit") ||
    message.includes("503") ||
    message.includes("502") ||
    message.includes("500") ||
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("network") ||
    message.includes("fetch failed") ||
    message.includes("connection reset")
  );
}

async function readWithRetry<T>(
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

      const delay = Math.min(
        1000 * Math.pow(2, attempt),
        10000
      );

      console.warn(
        `[Compound RPC] Retry ${attempt + 1}/${MAX_RETRIES} after ${delay}ms`
      );

      await sleep(delay);
    }
  }

  throw lastError;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (true) {
      const index = nextIndex++;

      if (index >= items.length) {
        return;
      }

      results[index] = await worker(items[index], index);
    }
  }

  const workers = Array.from(
    {
      length: Math.min(concurrency, items.length),
    },
    () => runWorker()
  );

  await Promise.all(workers);

  return results;
}

function calculateUsdValue(
  rawAmount: bigint,
  tokenDecimals: number,
  priceRaw: bigint
): string {
  return formatUnits(
    rawAmount * priceRaw,
    tokenDecimals + PRICE_DECIMALS
  );
}

export async function GET(request: NextRequest) {
  const address = request.nextUrl.searchParams.get("address");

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

    // Read core Compound market information with controlled requests.
    const baseToken = await readWithRetry(() =>
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "baseToken",
      })
    );

    const baseTokenPriceFeed = await readWithRetry(() =>
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "baseTokenPriceFeed",
      })
    );

    const baseSupplyRaw = await readWithRetry(() =>
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "balanceOf",
        args: [wallet],
      })
    );

    const baseBorrowRaw = await readWithRetry(() =>
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "borrowBalanceOf",
        args: [wallet],
      })
    );

    const assetCount = await readWithRetry(() =>
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "numAssets",
      })
    );

    const isBorrowCollateralized = await readWithRetry(() =>
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "isBorrowCollateralized",
        args: [wallet],
      })
    );

    // Read base asset metadata and oracle price.
    const baseSymbol = await readWithRetry(() =>
      client.readContract({
        address: baseToken,
        abi: erc20Abi,
        functionName: "symbol",
      })
    );

    const baseDecimals = await readWithRetry(() =>
      client.readContract({
        address: baseToken,
        abi: erc20Abi,
        functionName: "decimals",
      })
    );

    const basePriceRaw = await readWithRetry(() =>
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "getPrice",
        args: [baseTokenPriceFeed],
      })
    );

    if (basePriceRaw <= ZERO) {
      throw new Error(
        "Invalid Compound base asset oracle price."
      );
    }

    // Scan collateral assets with limited concurrency.
    const assetIndexes = Array.from(
      { length: Number(assetCount) },
      (_, index) => index
    );

    const failedAssets: {
      index: number;
      error: string;
    }[] = [];

    const collateralResults = await mapWithConcurrency(
      assetIndexes,
      ASSET_CONCURRENCY,
      async (index) => {
        try {
          const info = await readWithRetry(() =>
            client.readContract({
              address: COMPOUND_COMET,
              abi: cometAbi,
              functionName: "getAssetInfo",
              args: [index],
            })
          );

          const rawBalance = await readWithRetry(() =>
            client.readContract({
              address: COMPOUND_COMET,
              abi: cometAbi,
              functionName: "collateralBalanceOf",
              args: [wallet, info.asset],
            })
          );

          if (rawBalance === ZERO) {
            return null;
          }

          const decimals =
            info.scale.toString().length - 1;

          const symbol = await readWithRetry(() =>
            client.readContract({
              address: info.asset,
              abi: erc20Abi,
              functionName: "symbol",
            })
          );

          const priceRaw = await readWithRetry(() =>
            client.readContract({
              address: COMPOUND_COMET,
              abi: cometAbi,
              functionName: "getPrice",
              args: [info.priceFeed],
            })
          );

          if (priceRaw <= ZERO) {
            throw new Error(
              `Invalid Compound oracle price for ${symbol}.`
            );
          }

          return {
            tokenAddress: info.asset,
            symbol,
            decimals,
            amount: formatUnits(rawBalance, decimals),
            rawAmount: rawBalance.toString(),
            priceUsd: formatUnits(
              priceRaw,
              PRICE_DECIMALS
            ),
            usdValue: calculateUsdValue(
              rawBalance,
              decimals,
              priceRaw
            ),
            borrowCollateralFactor: formatUnits(
              info.borrowCollateralFactor,
              18
            ),
            liquidateCollateralFactor: formatUnits(
              info.liquidateCollateralFactor,
              18
            ),
          };
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : "Unknown RPC error";

          console.error(
            `[Compound] Asset index ${index} failed:`,
            message
          );

          failedAssets.push({
            index,
            error: message,
          });

          return null;
        }
      }
    );

    const collaterals = collateralResults.filter(
      (
        item
      ): item is NonNullable<typeof item> =>
        item !== null
    );

    const supplyAmount = formatUnits(
      baseSupplyRaw,
      baseDecimals
    );

    const borrowAmount = formatUnits(
      baseBorrowRaw,
      baseDecimals
    );

    const supplyUsd = calculateUsdValue(
      baseSupplyRaw,
      baseDecimals,
      basePriceRaw
    );

    const borrowUsd = calculateUsdValue(
      baseBorrowRaw,
      baseDecimals,
      basePriceRaw
    );

    const collateralUsdTotal = collaterals.reduce(
      (total, item) =>
        total + Number(item.usdValue),
      0
    );

    const supplyCount = Number(baseSupplyRaw > ZERO);
    const borrowCount = Number(baseBorrowRaw > ZERO);

    const positionCount =
      supplyCount + borrowCount + collaterals.length;

    const dataComplete = failedAssets.length === 0;

    return NextResponse.json(
      {
        success: true,
        dataComplete,
        status: dataComplete
          ? "complete"
          : "partial",

        source: "Compound V3 Comet Onchain Read",
        priceSource: "Compound Comet Oracle",
        priceDecimals: PRICE_DECIMALS,

        protocol: "Compound V3",
        chainId: 8453,
        walletAddress: wallet,
        cometAddress: COMPOUND_COMET,

        baseAsset: {
          address: baseToken,
          symbol: baseSymbol,
          decimals: baseDecimals,
          priceFeed: baseTokenPriceFeed,
          priceUsd: formatUnits(
            basePriceRaw,
            PRICE_DECIMALS
          ),
          supplyAmount,
          supplyRaw: baseSupplyRaw.toString(),
          supplyUsd,
          borrowAmount,
          borrowRaw: baseBorrowRaw.toString(),
          borrowUsd,
        },

        collaterals,

        collateralUsdTotal:
          collateralUsdTotal.toFixed(8),

        isBorrowCollateralized,

        supplyCount,
        borrowCount,
        collateralCount: collaterals.length,
        positionCount,

        scan: {
          totalAssets: Number(assetCount),
          successfulAssets:
            Number(assetCount) - failedAssets.length,
          failedAssets,
          dataComplete,
        },

        rpc: {
          provider: RPC_URL,
          retryEnabled: true,
          maxRetries: MAX_RETRIES,
          assetConcurrency: ASSET_CONCURRENCY,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error(
      "[Compound V3 Positions API]",
      error
    );

    const message =
      error instanceof Error
        ? error.message
        : "Unknown RPC error";

    return NextResponse.json(
      {
        success: false,
        dataComplete: false,
        status: "unavailable",
        error:
          "Unable to retrieve complete Compound V3 position data.",
        details: message,
        retryable: isRetryableError(error),
      },
      {
        status: 502,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
