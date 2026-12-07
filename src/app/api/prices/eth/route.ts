
import { NextResponse } from "next/server";

const WETH_ADDRESS =
  "0x4200000000000000000000000000000000000006";

const MIN_LIQUIDITY_USD = 10000;

type DexPair = {
  chainId?: string;
  priceUsd?: string;
  liquidity?: {
    usd?: number;
  };
  baseToken?: {
    address?: string;
  };
};

export async function GET() {
  try {
    const response = await fetch(
      `https://api.dexscreener.com/tokens/v1/base/${WETH_ADDRESS}`,
      {
        headers: {
          Accept: "application/json",
        },
        cache: "no-store",
      }
    );

    if (!response.ok) {
      return NextResponse.json(
        { error: "Unable to fetch ETH market price" },
        { status: 502 }
      );
    }

    const pairs = (await response.json()) as DexPair[];

    if (!Array.isArray(pairs)) {
      throw new Error("Invalid market data");
    }

    const validPairs = pairs.filter((pair) => {
      const price = Number(pair.priceUsd);
      const liquidity = Number(pair.liquidity?.usd);

      return (
        pair.chainId === "base" &&
        pair.baseToken?.address?.toLowerCase() ===
          WETH_ADDRESS.toLowerCase() &&
        Number.isFinite(price) &&
        price > 0 &&
        Number.isFinite(liquidity) &&
        liquidity >= MIN_LIQUIDITY_USD
      );
    });

    validPairs.sort(
      (a, b) =>
        Number(b.liquidity?.usd || 0) -
        Number(a.liquidity?.usd || 0)
    );

    const bestPair = validPairs[0];

    if (!bestPair) {
      return NextResponse.json(
        { priceUsd: null, source: "DexScreener" }
      );
    }

    return NextResponse.json(
      {
        priceUsd: Number(bestPair.priceUsd),
        liquidityUsd: bestPair.liquidity?.usd ?? null,
        source: "DexScreener",
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to retrieve ETH market price" },
      { status: 502 }
    );
  }
}
