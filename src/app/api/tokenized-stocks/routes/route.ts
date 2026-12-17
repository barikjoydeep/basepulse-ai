
import { connection, NextResponse } from "next/server";
import {
  createPublicClient,
  erc20Abi,
  formatUnits,
  getAddress,
  http,
  isAddress,
  parseUnits,
  zeroAddress,
} from "viem";
import { base } from "viem/chains";

const COINBASE_API =
  "https://api.coinbase.com/v1/tokenized-stocks";

const BASE_RPC_URL =
  process.env.BASE_RPC_URL || "https://mainnet.base.org";

const USDC_ADDRESS = getAddress(
  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
);

const FACTORY_ADDRESS = getAddress(
  "0x33128a8fC17869897dcE68Ed026d694621f6FDfD"
);

const QUOTER_ADDRESS = getAddress(
  "0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a"
);

const FEE_TIERS = [100, 500, 3000, 10000] as const;

const PAGE_SIZE = 500;
const MAX_PAGES = 50;
const STOCK_CONCURRENCY = 4;

const BUY_PROBE_AMOUNT = "1";
const SELL_PROBE_AMOUNT = "0.001";

const factoryAbi = [
  {
    type: "function",
    name: "getPool",
    stateMutability: "view",
    inputs: [
      { name: "tokenA", type: "address" },
      { name: "tokenB", type: "address" },
      { name: "fee", type: "uint24" },
    ],
    outputs: [
      { name: "pool", type: "address" },
    ],
  },
] as const;

const quoterAbi = [
  {
    type: "function",
    name: "quoteExactInputSingle",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "params",
        type: "tuple",
        components: [
          { name: "tokenIn", type: "address" },
          { name: "tokenOut", type: "address" },
          { name: "amountIn", type: "uint256" },
          { name: "fee", type: "uint24" },
          { name: "sqrtPriceLimitX96", type: "uint160" },
        ],
      },
    ],
    outputs: [
      { name: "amountOut", type: "uint256" },
      { name: "sqrtPriceX96After", type: "uint160" },
      { name: "initializedTicksCrossed", type: "uint32" },
      { name: "gasEstimate", type: "uint256" },
    ],
  },
] as const;

type CoinbaseStock = {
  contract_address?: string;
  symbol?: string;
  name?: string;
};

type CoinbaseResponse = {
  tokens?: CoinbaseStock[];
  next_cursor?: string | null;
};

type DirectionResult = {
  poolFound: boolean;
  quoteAvailable: boolean;
  fee: number | null;
  poolAddress: string | null;
  probeAmount: string;
  estimatedOutput: string | null;
  gasEstimate: string | null;
  reason: string | null;
};

type AssetResult = {
  symbol: string;
  name: string;
  contractAddress: string;
  contractVerified: boolean;
  decimals: number | null;
  buy: DirectionResult;
  sell: DirectionResult;
  status: string;
  error: string | null;
};

const publicClient = createPublicClient({
  chain: base,
  transport: http(BASE_RPC_URL, {
    timeout: 15000,
    retryCount: 1,
  }),
});

function getSellProbeAmount(decimals: number): string {
  return decimals >= 3 ? SELL_PROBE_AMOUNT : "1";
}

function emptyDirection(
  probeAmount: string,
  reason: string
): DirectionResult {
  return {
    poolFound: false,
    quoteAvailable: false,
    fee: null,
    poolAddress: null,
    probeAmount,
    estimatedOutput: null,
    gasEstimate: null,
    reason,
  };
}

async function fetchCoinbaseStocks(): Promise<CoinbaseStock[]> {
  const allStocks: CoinbaseStock[] = [];
  const seenCursors = new Set<string>();

  let cursor: string | null = null;

  for (let page = 0; page < MAX_PAGES; page++) {
    const url = new URL(COINBASE_API);

    url.searchParams.set("page_size", String(PAGE_SIZE));
    url.searchParams.set("include_zero_supply", "false");

    if (cursor) {
      url.searchParams.set("cursor", cursor);
    }

    const response = await fetch(url.toString(), {
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
      throw new Error(
        `Coinbase API returned HTTP ${response.status}.`
      );
    }

    const data =
      (await response.json()) as CoinbaseResponse;

    if (!Array.isArray(data.tokens)) {
      throw new Error(
        "Coinbase API returned an invalid token list."
      );
    }

    allStocks.push(...data.tokens);

    const nextCursor = data.next_cursor;

    if (!nextCursor) {
      return allStocks;
    }

    if (seenCursors.has(nextCursor)) {
      throw new Error(
        "Coinbase pagination returned a repeated cursor."
      );
    }

    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }

  throw new Error(
    `Coinbase pagination exceeded the ${MAX_PAGES}-page safety limit.`
  );
}

async function discoverDirection(
  stockAddress: `0x${string}`,
  stockDecimals: number,
  direction: "buy" | "sell"
): Promise<DirectionResult> {
  const probeAmount =
    direction === "buy"
      ? BUY_PROBE_AMOUNT
      : getSellProbeAmount(stockDecimals);

  const inputDecimals =
    direction === "buy" ? 6 : stockDecimals;

  const amountIn = parseUnits(
    probeAmount,
    inputDecimals
  );

  const tokenIn =
    direction === "buy"
      ? USDC_ADDRESS
      : stockAddress;

  const tokenOut =
    direction === "buy"
      ? stockAddress
      : USDC_ADDRESS;

  const candidates: Array<{
    fee: number;
    poolAddress: `0x${string}`;
    amountOut: bigint;
    gasEstimate: bigint;
  }> = [];

  let poolFound = false;

  for (const fee of FEE_TIERS) {
    try {
      const poolAddress =
        await publicClient.readContract({
          address: FACTORY_ADDRESS,
          abi: factoryAbi,
          functionName: "getPool",
          args: [
            USDC_ADDRESS,
            stockAddress,
            fee,
          ],
        });

      if (
        !poolAddress ||
        poolAddress === zeroAddress
      ) {
        continue;
      }

      const normalizedPool = getAddress(poolAddress);

      const poolCode =
        await publicClient.getCode({
          address: normalizedPool,
        });

      if (!poolCode || poolCode === "0x") {
        continue;
      }

      poolFound = true;

      try {
        const quote =
          await publicClient.readContract({
            address: QUOTER_ADDRESS,
            abi: quoterAbi,
            functionName: "quoteExactInputSingle",
            args: [
              {
                tokenIn,
                tokenOut,
                amountIn,
                fee,
                sqrtPriceLimitX96: BigInt(0),
              },
            ],
          });

        const amountOut = quote[0];
        const gasEstimate = quote[3];

        if (amountOut > BigInt(0)) {
          candidates.push({
            fee,
            poolAddress: normalizedPool,
            amountOut,
            gasEstimate,
          });
        }
      } catch {
        // Continue when a pool cannot return a diagnostic quote.
      }
    } catch {
      // Continue checking other fee tiers.
    }
  }

  if (candidates.length === 0) {
    return {
      poolFound,
      quoteAvailable: false,
      fee: null,
      poolAddress: null,
      probeAmount,
      estimatedOutput: null,
      gasEstimate: null,
      reason: poolFound
        ? "Pool found, but the diagnostic quote failed for the probe amount."
        : "No verified direct Uniswap V3 pool found.",
    };
  }

  candidates.sort((a, b) => {
    if (a.amountOut > b.amountOut) return -1;
    if (a.amountOut < b.amountOut) return 1;
    return 0;
  });

  const best = candidates[0];

  if (!best) {
    return emptyDirection(
      probeAmount,
      "No usable quote candidate found."
    );
  }

  return {
    poolFound: true,
    quoteAvailable: true,
    fee: best.fee,
    poolAddress: best.poolAddress,
    probeAmount,
    estimatedOutput: formatUnits(
      best.amountOut,
      direction === "buy" ? stockDecimals : 6
    ),
    gasEstimate: best.gasEstimate.toString(),
    reason: null,
  };
}

async function scanStock(
  stock: CoinbaseStock
): Promise<AssetResult> {
  const symbol = stock.symbol || "UNKNOWN";
  const name = stock.name || symbol;
  const rawAddress = stock.contract_address;

  const invalidResult = (
    error: string
  ): AssetResult => ({
    symbol,
    name,
    contractAddress: rawAddress || "",
    contractVerified: false,
    decimals: null,
    buy: emptyDirection(
      BUY_PROBE_AMOUNT,
      error
    ),
    sell: emptyDirection(
      SELL_PROBE_AMOUNT,
      error
    ),
    status: "invalid",
    error,
  });

  if (!rawAddress || !isAddress(rawAddress)) {
    return invalidResult(
      "Invalid or missing contract address."
    );
  }

  let stockAddress: `0x${string}`;

  try {
    stockAddress = getAddress(rawAddress);
  } catch {
    return invalidResult(
      "Contract address checksum validation failed."
    );
  }

  if (stockAddress === USDC_ADDRESS) {
    return invalidResult(
      "Stock contract cannot be the USDC contract."
    );
  }

  try {
    const [stockCode, decimals] = await Promise.all([
      publicClient.getCode({
        address: stockAddress,
      }),
      publicClient.readContract({
        address: stockAddress,
        abi: erc20Abi,
        functionName: "decimals",
      }),
    ]);

    if (!stockCode || stockCode === "0x") {
      return invalidResult(
        "No contract bytecode found on Base Mainnet."
      );
    }

    if (
      !Number.isInteger(decimals) ||
      decimals < 0 ||
      decimals > 36
    ) {
      return invalidResult(
        "Unsupported ERC-20 decimals value."
      );
    }

    const [buy, sell] = await Promise.all([
      discoverDirection(
        stockAddress,
        decimals,
        "buy"
      ),
      discoverDirection(
        stockAddress,
        decimals,
        "sell"
      ),
    ]);

    let status = "no_direct_route";

    if (buy.quoteAvailable && sell.quoteAvailable) {
      status = "buy_and_sell_quote_available";
    } else if (buy.quoteAvailable) {
      status = "buy_quote_only";
    } else if (sell.quoteAvailable) {
      status = "sell_quote_only";
    } else if (buy.poolFound || sell.poolFound) {
      status = "pool_found_quote_unavailable";
    }

    return {
      symbol,
      name,
      contractAddress: stockAddress,
      contractVerified: true,
      decimals,
      buy,
      sell,
      status,
      error: null,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown contract verification error.";

    return {
      symbol,
      name,
      contractAddress: stockAddress,
      contractVerified: false,
      decimals: null,
      buy: emptyDirection(
        BUY_PROBE_AMOUNT,
        "Contract verification failed."
      ),
      sell: emptyDirection(
        SELL_PROBE_AMOUNT,
        "Contract verification failed."
      ),
      status: "verification_failed",
      error: message,
    };
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (true) {
      const index = nextIndex++;

      if (index >= items.length) {
        return;
      }

      results[index] = await worker(
        items[index],
        index
      );
    }
  }

  const workerCount = Math.min(
    limit,
    items.length
  );

  await Promise.all(
    Array.from(
      { length: workerCount },
      () => runWorker()
    )
  );

  return results;
}

export async function GET() {
  await connection();

  const startedAt = new Date().toISOString();

  try {
    const stocks = await fetchCoinbaseStocks();

    const uniqueStocks = Array.from(
      new Map(
        stocks
          .filter((stock) => stock.contract_address)
          .map((stock) => [
            stock.contract_address!.toLowerCase(),
            stock,
          ])
      ).values()
    );

    const assets = await mapWithConcurrency(
      uniqueStocks,
      STOCK_CONCURRENCY,
      async (stock) => scanStock(stock)
    );

    const buyAvailable = assets.filter(
      (asset) => asset.buy.quoteAvailable
    ).length;

    const sellAvailable = assets.filter(
      (asset) => asset.sell.quoteAvailable
    ).length;

    const bothDirectionsAvailable = assets.filter(
      (asset) =>
        asset.buy.quoteAvailable &&
        asset.sell.quoteAvailable
    ).length;

    const poolFound = assets.filter(
      (asset) =>
        asset.buy.poolFound ||
        asset.sell.poolFound
    ).length;

    const verifiedContracts = assets.filter(
      (asset) => asset.contractVerified
    ).length;

    const failedContracts =
      assets.length - verifiedContracts;

    const completedAt = new Date().toISOString();

    return NextResponse.json(
      {
        success: true,
        scanType: "Uniswap V3 Direct Route Discovery",
        chain: "Base",
        chainId: 8453,
        protocol: "Uniswap V3",
        quoteMode: "Read-only diagnostic probe",
        executionReady: false,

        probeAmounts: {
          buy: `${BUY_PROBE_AMOUNT} USDC`,
          sell: `${SELL_PROBE_AMOUNT} stock units when decimals support it, otherwise 1 stock unit`,
        },

        feeTiersChecked: [...FEE_TIERS],

        summary: {
          coinbaseListings: stocks.length,
          uniqueAssets: assets.length,
          verifiedContracts,
          failedContracts,
          assetsWithPools: poolFound,
          buyQuotesAvailable: buyAvailable,
          sellQuotesAvailable: sellAvailable,
          bothDirectionsAvailable,
          noBuyQuote: assets.length - buyAvailable,
          noSellQuote: assets.length - sellAvailable,
        },

        assets,

        disclaimer:
          "Pool discovery and diagnostic quotes do not guarantee sufficient liquidity, executable trade size, market availability, asset eligibility, or contract safety. Probe amounts are diagnostic only. No wallet approval, signature, or transaction is requested or submitted.",

        startedAt,
        completedAt,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        chain: "Base",
        chainId: 8453,
        executionReady: false,
        error:
          error instanceof Error
            ? error.message
            : "Route discovery failed.",
        updatedAt: new Date().toISOString(),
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
