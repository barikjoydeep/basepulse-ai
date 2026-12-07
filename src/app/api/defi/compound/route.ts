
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

const client = createPublicClient({
  chain: base,
  transport: http("https://mainnet.base.org", {
    timeout: 20000,
    retryCount: 1,
  }),
});

const ZERO = BigInt(0);
const PRICE_DECIMALS = 8;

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

    const [
      baseToken,
      baseTokenPriceFeed,
      baseSupplyRaw,
      baseBorrowRaw,
      assetCount,
      isBorrowCollateralized,
    ] = await Promise.all([
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "baseToken",
      }),
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "baseTokenPriceFeed",
      }),
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "balanceOf",
        args: [wallet],
      }),
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "borrowBalanceOf",
        args: [wallet],
      }),
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "numAssets",
      }),
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "isBorrowCollateralized",
        args: [wallet],
      }),
    ]);

    const [
      baseSymbol,
      baseDecimals,
      basePriceRaw,
    ] = await Promise.all([
      client.readContract({
        address: baseToken,
        abi: erc20Abi,
        functionName: "symbol",
      }),
      client.readContract({
        address: baseToken,
        abi: erc20Abi,
        functionName: "decimals",
      }),
      client.readContract({
        address: COMPOUND_COMET,
        abi: cometAbi,
        functionName: "getPrice",
        args: [baseTokenPriceFeed],
      }),
    ]);

    if (basePriceRaw <= ZERO) {
      throw new Error("Invalid Compound base asset oracle price.");
    }

    const collateralResults = await Promise.all(
      Array.from({ length: Number(assetCount) }, async (_, index) => {
        const info = await client.readContract({
          address: COMPOUND_COMET,
          abi: cometAbi,
          functionName: "getAssetInfo",
          args: [index],
        });

        const rawBalance = await client.readContract({
          address: COMPOUND_COMET,
          abi: cometAbi,
          functionName: "collateralBalanceOf",
          args: [wallet, info.asset],
        });

        if (rawBalance === ZERO) {
          return null;
        }

        const decimals = info.scale.toString().length - 1;

        const [
          symbol,
          priceRaw,
        ] = await Promise.all([
          client.readContract({
            address: info.asset,
            abi: erc20Abi,
            functionName: "symbol",
          }),
          client.readContract({
            address: COMPOUND_COMET,
            abi: cometAbi,
            functionName: "getPrice",
            args: [info.priceFeed],
          }),
        ]);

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
          priceUsd: formatUnits(priceRaw, PRICE_DECIMALS),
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
      })
    );

    const collaterals = collateralResults.filter(
      (item): item is NonNullable<typeof item> => item !== null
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
      (total, item) => total + Number(item.usdValue),
      0
    );

    const supplyCount = Number(baseSupplyRaw > ZERO);
    const borrowCount = Number(baseBorrowRaw > ZERO);

    const positionCount =
      supplyCount + borrowCount + collaterals.length;

    return NextResponse.json(
      {
        success: true,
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
        collateralUsdTotal: collateralUsdTotal.toFixed(8),
        isBorrowCollateralized,
        supplyCount,
        borrowCount,
        collateralCount: collaterals.length,
        positionCount,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("[Compound V3 Positions API]", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve Compound V3 positions.",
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
