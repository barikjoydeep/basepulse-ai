
export type TokenPrice = {
  priceUsd: number;
  liquidityUsd: number;
  dexId: string;
  pairUrl: string;
};

type DexScreenerPair = {
  chainId?: string;
  dexId?: string;
  url?: string;
  priceUsd?: string;
  liquidity?: {
    usd?: number;
  };
  baseToken?: {
    address?: string;
  };
};

const DEXSCREENER_API =
  "https://api.dexscreener.com/tokens/v1/base";

const MIN_LIQUIDITY_USD = 10000;
const MAX_ADDRESSES_PER_REQUEST = 30;

export async function getTokenPrices(
  tokenAddresses: string[]
): Promise<Record<string, TokenPrice>> {
  const prices: Record<string, TokenPrice> = {};

  const uniqueAddresses = [
    ...new Set(
      tokenAddresses
        .filter((address) => /^0x[a-fA-F0-9]{40}$/.test(address))
        .map((address) => address.toLowerCase())
    ),
  ];

  for (
    let index = 0;
    index < uniqueAddresses.length;
    index += MAX_ADDRESSES_PER_REQUEST
  ) {
    const batch = uniqueAddresses.slice(
      index,
      index + MAX_ADDRESSES_PER_REQUEST
    );

    try {
      const response = await fetch(
        `${DEXSCREENER_API}/${batch.join(",")}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
          cache: "no-store",
        }
      );

      if (!response.ok) {
        continue;
      }

      const pairs =
        (await response.json()) as DexScreenerPair[];

      if (!Array.isArray(pairs)) {
        continue;
      }

      for (const pair of pairs) {
        if (
          pair.chainId !== "base" ||
          !pair.baseToken?.address ||
          !pair.priceUsd ||
          !pair.liquidity?.usd
        ) {
          continue;
        }

        const address = pair.baseToken.address.toLowerCase();
        const priceUsd = Number(pair.priceUsd);
        const liquidityUsd = Number(pair.liquidity.usd);

        if (
          !batch.includes(address) ||
          !Number.isFinite(priceUsd) ||
          priceUsd <= 0 ||
          !Number.isFinite(liquidityUsd) ||
          liquidityUsd < MIN_LIQUIDITY_USD
        ) {
          continue;
        }

        const existing = prices[address];

        if (
          existing &&
          existing.liquidityUsd >= liquidityUsd
        ) {
          continue;
        }

        prices[address] = {
          priceUsd,
          liquidityUsd,
          dexId: pair.dexId || "Unknown DEX",
          pairUrl: pair.url || "",
        };
      }
    } catch {
      continue;
    }
  }

  return prices;
}
