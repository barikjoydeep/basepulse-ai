
import { connection, NextResponse } from "next/server";
import {
  createPublicClient,
  formatUnits,
  getAddress,
  http,
  isAddress,
  parseUnits,
} from "viem";
import { base } from "viem/chains";

type CoinbaseStock = {
  contract_address?: string;
};

type CoinbaseResponse = {
  tokens?: CoinbaseStock[];
  next_page_token?: string | null;
};

type QuoteResult = readonly [
  bigint,
  bigint,
  number,
  bigint
];

type ValidQuote = {
  fee: number;
  poolAddress: `0x${string}`;
  amountOut: bigint;
  gasEstimate: bigint;
};

const CHAIN_ID = 8453;

const USDC_ADDRESS = getAddress(
  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
);

const FACTORY_ADDRESS = getAddress(
  "0x33128a8fC17869897dcE68Ed026d694621f6FDfD"
);

const QUOTER_ADDRESS = getAddress(
  "0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a"
);

const SWAP_ROUTER_ADDRESS = getAddress(
  "0x2626664c2603336E57B271c5C0b26F421741e481"
);

const COINBASE_URL =
  "https://api.coinbase.com/v1/tokenized-stocks";

const PAGE_SIZE = 500;
const MAX_PAGES = 50;
const FEE_TIERS = [100, 500, 3000, 10000] as const;
const SLIPPAGE_BPS = 100;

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

const erc20Abi = [
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "", type: "uint8" },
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

const client = createPublicClient({
  chain: base,
  transport: http(
    process.env.BASE_RPC_URL || "https://mainnet.base.org",
    {
      timeout: 15_000,
      retryCount: 2,
    }
  ),
});

function errorResponse(
  message: string,
  status: number
) {
  return NextResponse.json(
    {
      success: false,
      error: message,
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

async function isCoinbaseListedStock(
  contractAddress: string
): Promise<boolean> {
  const target = contractAddress.toLowerCase();

  let pageToken: string | null = null;

  const seenCursors = new Set<string>();

  for (
    let page = 0;
    page < MAX_PAGES;
    page += 1
  ) {
    const params = new URLSearchParams({
      page_size: String(PAGE_SIZE),
      include_zero_supply: "false",
    });

    if (pageToken) {
      params.set("page_token", pageToken);
    }

    const response = await fetch(
      `${COINBASE_URL}?${params.toString()}`,
      {
        headers: {
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      }
    );

    if (!response.ok) {
      throw new Error(
        `Coinbase verification failed: ${response.status}`
      );
    }

    const data =
      (await response.json()) as CoinbaseResponse;

    if (!Array.isArray(data.tokens)) {
      throw new Error(
        "Invalid Coinbase tokenized stocks response."
      );
    }

    const found = data.tokens.some(
      (stock) =>
        typeof stock.contract_address === "string" &&
        stock.contract_address.toLowerCase() === target
    );

    if (found) {
      return true;
    }

    const nextToken = data.next_page_token;

    if (
      !nextToken ||
      seenCursors.has(nextToken)
    ) {
      return false;
    }

    seenCursors.add(nextToken);
    pageToken = nextToken;
  }

  return false;
}

export async function POST(request: Request) {
  await connection();

  try {
    const connectedChainId =
      await client.getChainId();

    if (connectedChainId !== CHAIN_ID) {
      return errorResponse(
        "The RPC connection is not on Base Mainnet.",
        503
      );
    }

    let body: {
      contractAddress?: string;
      side?: string;
      amount?: string;
    };

    try {
      body = await request.json();
    } catch {
      return errorResponse(
        "Invalid JSON request body.",
        400
      );
    }

    const {
      contractAddress,
      side,
      amount,
    } = body;

    if (
      typeof contractAddress !== "string" ||
      !isAddress(contractAddress)
    ) {
      return errorResponse(
        "A valid stock contract address is required.",
        400
      );
    }

    if (
      side !== "buy" &&
      side !== "sell"
    ) {
      return errorResponse(
        "Side must be buy or sell.",
        400
      );
    }

    if (
      typeof amount !== "string" ||
      amount.length > 78 ||
      !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount)
    ) {
      return errorResponse(
        "Enter a valid positive amount.",
        400
      );
    }

    const stockAddress =
      getAddress(contractAddress);

    if (
      stockAddress.toLowerCase() ===
      USDC_ADDRESS.toLowerCase()
    ) {
      return errorResponse(
        "The stock contract cannot be the USDC contract.",
        400
      );
    }

    const listed =
      await isCoinbaseListedStock(stockAddress);

    if (!listed) {
      return errorResponse(
        "This contract is not verified in the Coinbase tokenized stocks list.",
        403
      );
    }

    const [
      stockCode,
      usdcCode,
    ] = await Promise.all([
      client.getCode({
        address: stockAddress,
      }),
      client.getCode({
        address: USDC_ADDRESS,
      }),
    ]);

    if (
      !stockCode ||
      stockCode === "0x"
    ) {
      return errorResponse(
        "The stock contract has no deployed bytecode.",
        400
      );
    }

    if (
      !usdcCode ||
      usdcCode === "0x"
    ) {
      return errorResponse(
        "Native USDC contract verification failed.",
        503
      );
    }

    const [
      stockDecimals,
      usdcDecimals,
    ] = await Promise.all([
      client.readContract({
        address: stockAddress,
        abi: erc20Abi,
        functionName: "decimals",
      }),
      client.readContract({
        address: USDC_ADDRESS,
        abi: erc20Abi,
        functionName: "decimals",
      }),
    ]);

    if (
      stockDecimals > 36 ||
      usdcDecimals > 36
    ) {
      return errorResponse(
        "Unsupported token decimal configuration.",
        400
      );
    }

    const tokenIn =
      side === "buy"
        ? USDC_ADDRESS
        : stockAddress;

    const tokenOut =
      side === "buy"
        ? stockAddress
        : USDC_ADDRESS;

    const inputDecimals =
      side === "buy"
        ? usdcDecimals
        : stockDecimals;

    const outputDecimals =
      side === "buy"
        ? stockDecimals
        : usdcDecimals;

    let amountIn: bigint;

    try {
      amountIn = parseUnits(
        amount,
        inputDecimals
      );
    } catch {
      return errorResponse(
        "The amount has too many decimal places.",
        400
      );
    }

    if (amountIn <= BigInt(0)) {
      return errorResponse(
        "Amount must be greater than zero.",
        400
      );
    }

    const quotes: ValidQuote[] = [];

    for (const fee of FEE_TIERS) {
      try {
        const poolAddress =
          await client.readContract({
            address: FACTORY_ADDRESS,
            abi: factoryAbi,
            functionName: "getPool",
            args: [
              tokenIn,
              tokenOut,
              fee,
            ],
          });

        if (
          poolAddress.toLowerCase() ===
          "0x0000000000000000000000000000000000000000"
        ) {
          continue;
        }

        const poolCode =
          await client.getCode({
            address: poolAddress,
          });

        if (
          !poolCode ||
          poolCode === "0x"
        ) {
          continue;
        }

        const rawQuote =
          await client.readContract({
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

        const quote =
          rawQuote as unknown as QuoteResult;

        const amountOut = quote[0];
        const gasEstimate = quote[3];

        if (
          typeof amountOut !== "bigint" ||
          typeof gasEstimate !== "bigint" ||
          amountOut <= BigInt(0)
        ) {
          continue;
        }

        quotes.push({
          fee,
          poolAddress,
          amountOut,
          gasEstimate,
        });
      } catch {
        // A failed fee tier is not a valid quote.
        continue;
      }
    }

    if (quotes.length === 0) {
      return errorResponse(
        "No valid direct USDC/stock Uniswap V3 route was found. Trading is unavailable for this asset.",
        422
      );
    }

    quotes.sort((a, b) => {
      if (a.amountOut > b.amountOut) {
        return -1;
      }

      if (a.amountOut < b.amountOut) {
        return 1;
      }

      return 0;
    });

    const best = quotes[0];

    if (!best) {
      return errorResponse(
        "Unable to select a valid quote.",
        422
      );
    }

    const amountOutMinimum =
      (
        best.amountOut *
        BigInt(10000 - SLIPPAGE_BPS)
      ) / BigInt(10000);

    return NextResponse.json(
      {
        success: true,

        chain: "Base",
        chainId: CHAIN_ID,

        side,

        tokenIn,
        tokenOut,

        stockAddress,
        usdcAddress: USDC_ADDRESS,

        input: {
          amount,
          amountRaw: amountIn.toString(),
          decimals: inputDecimals,
        },

        output: {
          amount: formatUnits(
            best.amountOut,
            outputDecimals
          ),

          amountRaw:
            best.amountOut.toString(),

          minimumAmount: formatUnits(
            amountOutMinimum,
            outputDecimals
          ),

          minimumAmountRaw:
            amountOutMinimum.toString(),

          decimals: outputDecimals,
        },

        route: {
          protocol: "Uniswap V3",
          type: "Direct single-hop",

          fee: best.fee,

          poolAddress: best.poolAddress,

          routerAddress:
            SWAP_ROUTER_ADDRESS,

          quoterAddress:
            QUOTER_ADDRESS,

          factoryAddress:
            FACTORY_ADDRESS,

          gasEstimate:
            best.gasEstimate.toString(),
        },

        slippageBps: SLIPPAGE_BPS,
        slippagePercent: "1.00",

        verifiedCoinbaseListing: true,
        verifiedBaseContracts: true,

        executionReady: false,

        warning:
          "This is an on-chain simulated quote, not a guaranteed execution price. Re-quote, check token allowance, and simulate the transaction before requesting wallet approval.",

        updatedAt: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "Tokenized stock quote error:",
      error
    );

    return errorResponse(
      "Unable to verify an on-chain quote. Please try again.",
      502
    );
  }
}
