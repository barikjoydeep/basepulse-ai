import { connection, NextResponse } from "next/server";

type CoinbaseStock = {
  contract_address: string;
  symbol: string;
  name: string;
  decimals?: number;
  icon_url?: string;
  total_supply?: number | string;
  isin?: string;
  multiplier?: number | string;
  description?: string;
  first_mint_date?: string;
  adgm_isin?: string;
  nav_price?: number | string;
  nav_price_updated_at?: string;
};

type CoinbaseResponse = {
  tokens?: CoinbaseStock[];
  next_page_token?: string | null;
};

type NavFeed = {
  contract_address: string;
  nav_feed_address: string;
};

type NavFeedResponse = {
  nav_feeds?: NavFeed[];
};

type DexPair = {
  chainId?: string;
  dexId?: string;
  pairAddress?: string;
  baseToken?: {
    address?: string;
    symbol?: string;
  };
  priceUsd?: string;
  priceChange?: {
    h24?: number;
  };
  volume?: {
    h24?: number;
  };
  liquidity?: {
    usd?: number;
  };
  marketCap?: number;
};

type MarketData = {
  price_usd: number | null;
  change_24h: number | null;
  volume_24h_usd: number | null;
  liquidity_usd: number | null;
  market_cap_usd: number | null;
  dex: string | null;
  pair_address: string | null;
};

const COINBASE_URL =
  "https://api.coinbase.com/v1/tokenized-stocks";

const NAV_FEEDS_URL =
  "https://api.coinbase.com/v1/tokenized-stocks/nav-feeds";

const DEXSCREENER_URL =
  "https://api.dexscreener.com/tokens/v1/base";

const PAGE_SIZE = 500;
const MAX_PAGES = 50;
const DEX_BATCH_SIZE = 30;

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

export async function GET() {
  await connection();

  try {
    const stocks: CoinbaseStock[] = [];
    const seenCursors = new Set<string>();
    const seenContracts = new Set<string>();

    let pageToken: string | null = null;
    let pagesFetched = 0;

    // Fetch all Coinbase-listed stocks.
    while (pagesFetched < MAX_PAGES) {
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
        }
      );

      if (!response.ok) {
        throw new Error(
          `Coinbase API returned status ${response.status}`
        );
      }

      const data =
        (await response.json()) as CoinbaseResponse;

      if (!Array.isArray(data.tokens)) {
        throw new Error(
          "Invalid Coinbase stock API response."
        );
      }

      for (const stock of data.tokens) {
        if (
          !stock.contract_address ||
          !/^0x[a-fA-F0-9]{40}$/.test(
            stock.contract_address
          )
        ) {
          continue;
        }

        const contractKey =
          stock.contract_address.toLowerCase();

        if (seenContracts.has(contractKey)) {
          continue;
        }

        seenContracts.add(contractKey);
        stocks.push(stock);
      }

      pagesFetched += 1;

      const nextToken = data.next_page_token;

      if (!nextToken || seenCursors.has(nextToken)) {
        pageToken = null;
        break;
      }

      seenCursors.add(nextToken);
      pageToken = nextToken;
    }

    // Fetch official Coinbase NAV feed mappings.
    const navFeedMap = new Map<string, string>();

    try {
      const navResponse = await fetch(NAV_FEEDS_URL, {
        headers: {
          Accept: "application/json",
        },
        cache: "no-store",
      });

      if (navResponse.ok) {
        const navData =
          (await navResponse.json()) as NavFeedResponse;

        for (const feed of navData.nav_feeds ?? []) {
          if (
            feed.contract_address &&
            feed.nav_feed_address
          ) {
            navFeedMap.set(
              feed.contract_address.toLowerCase(),
              feed.nav_feed_address
            );
          }
        }
      }
    } catch (error) {
      console.error("NAV feed request failed:", error);
    }

    // Fetch DEX pairs in batches.
    const marketDataMap = new Map<string, {
      pair: DexPair;
      liquidity: number;
    }>();

    const addresses = stocks.map(
      (stock) => stock.contract_address
    );

    const dexBatchesTotal = Math.ceil(
      addresses.length / DEX_BATCH_SIZE
    );
    let dexBatchesSucceeded = 0;
    let dexBatchesFailed = 0;

    for (
      let i = 0;
      i < addresses.length;
      i += DEX_BATCH_SIZE
    ) {
      const batch = addresses.slice(
        i,
        i + DEX_BATCH_SIZE
      );

      try {
        const dexResponse = await fetch(
          `${DEXSCREENER_URL}/${batch.join(",")}`,
          {
            headers: {
              Accept: "application/json",
            },
            cache: "no-store",
          }
        );

        if (!dexResponse.ok) {
          dexBatchesFailed += 1;
          console.error(
            "DexScreener batch failed:",
            i,
            dexResponse.status
          );
          continue;
        }

        const pairs =
          (await dexResponse.json()) as DexPair[];

        if (!Array.isArray(pairs)) {
          dexBatchesFailed += 1;
          console.error(
            "DexScreener returned an invalid batch response:",
            i
          );
          continue;
        }

        dexBatchesSucceeded += 1;

        for (const pair of pairs) {
          if (
            pair.chainId?.toLowerCase() !== "base" ||
            !pair.baseToken?.address
          ) {
            continue;
          }

          const contractKey =
            pair.baseToken.address.toLowerCase();

          // Only accept exact Coinbase contract matches.
          if (!seenContracts.has(contractKey)) {
            continue;
          }

          const liquidity =
            toNumber(pair.liquidity?.usd) ?? 0;

          const existing =
            marketDataMap.get(contractKey);

          // Keep the pair with the highest reported liquidity.
          if (!existing || liquidity > existing.liquidity) {
            marketDataMap.set(contractKey, {
              pair,
              liquidity,
            });
          }
        }
      } catch (error) {
        dexBatchesFailed += 1;
        console.error(
          "DexScreener batch request failed:",
          i,
          error
        );
      }
    }

    // Combine source data without inventing missing values.
    const enrichedStocks = stocks.map((stock) => {
      const contractKey =
        stock.contract_address.toLowerCase();

      const matchedMarket =
        marketDataMap.get(contractKey);

      const pair = matchedMarket?.pair;

      const marketData: MarketData = {
        price_usd: toNumber(pair?.priceUsd),
        change_24h: toNumber(pair?.priceChange?.h24),
        volume_24h_usd: toNumber(pair?.volume?.h24),
        liquidity_usd: toNumber(pair?.liquidity?.usd),
        market_cap_usd: toNumber(pair?.marketCap),
        dex: pair?.dexId ?? null,
        pair_address: pair?.pairAddress ?? null,
      };

      return {
        ...stock,

        nav_price: toNumber(stock.nav_price),
        nav_price_updated_at:
          stock.nav_price_updated_at ?? null,

        nav_feed_address:
          navFeedMap.get(contractKey) ?? null,

        market_data: marketData,

        data_availability: {
          nav:
            toNumber(stock.nav_price) !== null,

          nav_feed:
            navFeedMap.has(contractKey),

          dex_market:
            Boolean(pair),

          liquidity:
            marketData.liquidity_usd !== null,
        },
      };
    });

    const navCount = enrichedStocks.filter(
      (stock) => stock.data_availability.nav
    ).length;

    const dexCount = enrichedStocks.filter(
      (stock) => stock.data_availability.dex_market
    ).length;

    return NextResponse.json(
      {
        success: true,
        source: {
          stocks: "Coinbase Tokenized Stocks API",
          nav: "Coinbase NAV Feeds",
          market: "DexScreener",
        },
        chain: "Base",
        chainId: 8453,
        count: enrichedStocks.length,
        pagesFetched,
        hasMore: Boolean(pageToken),

        dexBatches: {
          total: dexBatchesTotal,
          succeeded: dexBatchesSucceeded,
          failed: dexBatchesFailed,
          partial: dexBatchesFailed > 0,
        },

        coverage: {
          totalStocks: enrichedStocks.length,
          navAvailable: navCount,
          navUnavailable:
            enrichedStocks.length - navCount,
          navFeedsMatched: enrichedStocks.filter(
            (stock) => stock.data_availability.nav_feed
          ).length,
          dexMarketAvailable: dexCount,
          dexMarketUnavailable:
            enrichedStocks.length - dexCount,
        },

        stocks: enrichedStocks,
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
      "Tokenized stocks API error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error: "Unable to fetch tokenized stocks.",
      },
      { status: 502 }
    );
  }
}

