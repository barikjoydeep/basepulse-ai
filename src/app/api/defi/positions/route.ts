
import { NextRequest, NextResponse } from "next/server";
import { formatUnits, isAddress } from "viem";

const MORPHO_API = "https://api.morpho.org";
const BASE_CHAIN_ID = 8453;
const PAGE_LIMIT = 100;
const MAX_PAGES = 5;
const REQUEST_TIMEOUT = 15000;

type MorphoPosition = {
  chain_id: number;
  market_id: string;
  supply_shares: string;
  borrow_shares: string;
  collateral_assets: string;
};

type MorphoResponse = {
  cursor: string | null;
  data: MorphoPosition[];
};

type MarketResponse = {
  data: {
    chain_id: number;
    market_id: string;
    loan_token: string;
    collateral_token: string;
    oracle_address: string;
    irm_address: string;
    lltv_wad: string;
  };
};

type UserMarketPositionResponse = {
  data: {
    chain_id: number;
    market_id: string;
    user_address: string;
    supply_assets: string;
    borrow_assets: string;
    collateral_assets: string;
  };
};

type TokenResponse = {
  data: {
    address: string;
    symbol?: string;
    decimals: number;
  };
};

type TokenPriceResponse = {
  data: {
    price: number | null;
    provider?: string;
    timestamp?: string;
  };
};

type TokenInfo = {
  address: string;
  symbol: string;
  decimals: number;
  priceUsd: number | null;
  priceProvider: string | null;
};

type EnrichedPosition = MorphoPosition & {
  valuationAvailable: boolean;
  valuationError?: string;
  market?: {
    marketId: string;
    oracleAddress: string;
    lltvWad: string;
  };
  loanToken?: TokenInfo;
  collateralToken?: TokenInfo;
  supplyAssets?: string;
  borrowAssets?: string;
  collateralAmount?: string;
  supplyUsd: string | null;
  borrowUsd: string | null;
  collateralUsd: string | null;
};

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT),
  });

  if (!response.ok) {
    throw new Error(
      `Morpho API returned status ${response.status}.`
    );
  }

  return (await response.json()) as T;
}

async function getTokenInfo(
  tokenAddress: string
): Promise<TokenInfo> {
  const tokenSelector = `${BASE_CHAIN_ID}:${tokenAddress}`;

  const [tokenResult, priceResult] = await Promise.all([
    fetchJson<TokenResponse>(
      `${MORPHO_API}/v0/tokens/${tokenSelector}`
    ),
    fetchJson<TokenPriceResponse>(
      `${MORPHO_API}/v0/tokens/${tokenSelector}/price`
    ).catch(() => null),
  ]);

  const decimals = tokenResult.data.decimals;

  if (
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > 255
  ) {
    throw new Error("Invalid token decimals.");
  }

  const price = priceResult?.data?.price;

  return {
    address: tokenResult.data.address,
    symbol: tokenResult.data.symbol || "UNKNOWN",
    decimals,
    priceUsd:
      typeof price === "number" &&
      Number.isFinite(price) &&
      price > 0
        ? price
        : null,
    priceProvider: priceResult?.data?.provider || null,
  };
}

function formatTokenAmount(
  rawAmount: string,
  decimals: number
): string {
  return formatUnits(BigInt(rawAmount), decimals);
}

function calculateUsdValue(
  amount: string,
  priceUsd: number | null
): string | null {
  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount) || numericAmount < 0) {
    return null;
  }

  if (numericAmount === 0) {
    return "0.00";
  }

  if (
    priceUsd === null ||
    !Number.isFinite(priceUsd) ||
    priceUsd <= 0
  ) {
    return null;
  }

  const value = numericAmount * priceUsd;

  if (!Number.isFinite(value)) {
    return null;
  }

  return value.toFixed(2);
}

function sumUsdValues(
  values: Array<string | null>
): string | null {
  if (values.some((value) => value === null)) {
    return null;
  }

  const total = values.reduce(
    (sum, value) => sum + Number(value),
    0
  );

  if (!Number.isFinite(total)) {
    return null;
  }

  return total.toFixed(2);
}

async function enrichPosition(
  position: MorphoPosition,
  walletAddress: string
): Promise<EnrichedPosition> {
  const marketSelector =
    `${BASE_CHAIN_ID}:${position.market_id}`;

  try {
    const [marketResult, userPositionResult] =
      await Promise.all([
        fetchJson<MarketResponse>(
          `${MORPHO_API}/v0/blue/markets/${marketSelector}`
        ),
        fetchJson<UserMarketPositionResponse>(
          `${MORPHO_API}/v0/blue/markets/${marketSelector}` +
            `/users/${walletAddress}/position`
        ),
      ]);

    const market = marketResult.data;
    const userPosition = userPositionResult.data;

    if (
      market.chain_id !== BASE_CHAIN_ID ||
      userPosition.chain_id !== BASE_CHAIN_ID ||
      market.market_id.toLowerCase() !==
        position.market_id.toLowerCase() ||
      userPosition.market_id.toLowerCase() !==
        position.market_id.toLowerCase() ||
      userPosition.user_address.toLowerCase() !==
        walletAddress.toLowerCase()
    ) {
      throw new Error("Morpho position identity mismatch.");
    }

    const [loanToken, collateralToken] = await Promise.all([
      getTokenInfo(market.loan_token),
      getTokenInfo(market.collateral_token),
    ]);

    const supplyAmount = formatTokenAmount(
      userPosition.supply_assets,
      loanToken.decimals
    );

    const borrowAmount = formatTokenAmount(
      userPosition.borrow_assets,
      loanToken.decimals
    );

    const collateralAmount = formatTokenAmount(
      userPosition.collateral_assets,
      collateralToken.decimals
    );

    const supplyUsd = calculateUsdValue(
      supplyAmount,
      loanToken.priceUsd
    );

    const borrowUsd = calculateUsdValue(
      borrowAmount,
      loanToken.priceUsd
    );

    const collateralUsd = calculateUsdValue(
      collateralAmount,
      collateralToken.priceUsd
    );

    const valuationAvailable =
      supplyUsd !== null &&
      borrowUsd !== null &&
      collateralUsd !== null;

    return {
      ...position,

      valuationAvailable,

      market: {
        marketId: position.market_id,
        oracleAddress: market.oracle_address,
        lltvWad: market.lltv_wad,
      },

      loanToken,
      collateralToken,

      supplyAssets: supplyAmount,
      borrowAssets: borrowAmount,
      collateralAmount,

      supplyUsd,
      borrowUsd,
      collateralUsd,
    };
  } catch (error) {
    console.error(
      "[Morpho Position Valuation]",
      position.market_id,
      error
    );

    return {
      ...position,
      valuationAvailable: false,
      valuationError: "Market valuation unavailable.",
      supplyUsd: null,
      borrowUsd: null,
      collateralUsd: null,
    };
  }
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
    const walletAddress = address.toLowerCase();

    const positions: MorphoPosition[] = [];
    let cursor: string | null = null;
    let pagesFetched = 0;

    do {
      const params = new URLSearchParams({
        chain_ids: String(BASE_CHAIN_ID),
        active_only: "true",
        limit: String(PAGE_LIMIT),
      });

      if (cursor) {
        params.set("cursor", cursor);
      }

      const url =
        `${MORPHO_API}/v0/blue/users/` +
        `${walletAddress}/positions?${params.toString()}`;

      const result = await fetchJson<MorphoResponse>(url);

      if (!Array.isArray(result.data)) {
        throw new Error("Invalid Morpho API response.");
      }

      const basePositions = result.data.filter(
        (position) =>
          position.chain_id === BASE_CHAIN_ID
      );

      positions.push(...basePositions);

      cursor = result.cursor;
      pagesFetched += 1;
    } while (cursor && pagesFetched < MAX_PAGES);

    const enrichedPositions = await Promise.all(
      positions.map((position) =>
        enrichPosition(position, walletAddress)
      )
    );

    const supplyUsd = sumUsdValues(
      enrichedPositions.map((position) => position.supplyUsd)
    );

    const borrowUsd = sumUsdValues(
      enrichedPositions.map((position) => position.borrowUsd)
    );

    const collateralUsd = sumUsdValues(
      enrichedPositions.map((position) => position.collateralUsd)
    );

    const valuationComplete =
      enrichedPositions.every(
        (position) => position.valuationAvailable
      );

    const unavailableValuationCount =
      enrichedPositions.filter(
        (position) => !position.valuationAvailable
      ).length;

    return NextResponse.json(
      {
        success: true,
        source: "Morpho Read API",
        priceSource: "Morpho Token Price API",
        chainId: BASE_CHAIN_ID,
        walletAddress: address,
        positionCount: enrichedPositions.length,

        valuation: {
          supplyUsd,
          borrowUsd,
          collateralUsd,
          complete: valuationComplete,
          unavailablePositionCount: unavailableValuationCount,
        },

        positions: enrichedPositions,
        hasMore: Boolean(cursor),
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("[Morpho Positions API]", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve Morpho positions.",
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
