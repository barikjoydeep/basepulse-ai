
const MORPHO_API = "https://api.morpho.org/v0";
const BASE_CHAIN_ID = 8453;
const REQUEST_TIMEOUT_MS = 20000;
const CONCURRENCY_LIMIT = 6;
const MAX_MARKET_PAGES = 20;
const MARKET_PAGE_SIZE = 1000;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const APY_OUTLIER_THRESHOLD = 1;

type ApiResponse<T> = {
  data: T;
};

type MorphoMarketRecord = {
  chain_id: number;
  market_id: string;
  loan_token: string;
  collateral_token: string;
  oracle_address: string;
  irm_address: string;
  lltv_wad: string;
  creation_block_number: string;
  creation_timestamp: number;
};

type MorphoMarketState = {
  total_supply_assets: string;
  total_borrow_assets: string;
  last_indexed_block: string;
  last_accrual_timestamp: number;
};

type MorphoLiquidity = {
  market_liquidity: string;
  reallocatable_liquidity: string;
  borrow_amount_to_target_utilization: string;
};

type MorphoApy = {
  supply_apy_averages: Record<string, number>;
  borrow_apy_averages: Record<string, number>;
};

type MorphoToken = {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  logo_uri: string | null;
};

type MorphoTokenPrice = {
  price: number;
  timestamp: string;
  provider: string;
};

type MorphoMarketsResponse = {
  data: MorphoMarketRecord[];
  cursor?: string | null;
};

export type MorphoTokenInfo = {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  logoUri: string | null;
  priceUsd: number | null;
  priceTimestamp: string | null;
  priceProvider: string | null;
};

export type MorphoMarket = {
  marketId: string;
  chainId: number;
  loanToken: MorphoTokenInfo;
  collateralToken: MorphoTokenInfo;
  oracleAddress: string;
  irmAddress: string;
  lltv: number;
  creationTimestamp: number;
  creationBlockNumber: string;
  supplyAssets: number | null;
  borrowAssets: number | null;
  liquidityAssets: number | null;
  utilizationRate: number | null;
  supplyUsd: number | null;
  borrowUsd: number | null;
  liquidityUsd: number | null;
  supplyApy: Record<string, number | null>;
  borrowApy: Record<string, number | null>;
  lastIndexedBlock: string | null;
  lastAccrualTimestamp: number | null;
  dataAvailable: boolean;
  error: string | null;
};

export type WeightedApySummary = {
  values: Record<string, number | null>;
  marketCounts: Record<string, number>;
  outlierCounts: Record<string, number>;
};

export type MorphoBaseData = {
  network: string;
  chainId: number;
  provider: string;

  marketCount: number;
  successfulMarketCount: number;
  failedMarketCount: number;

  paginationComplete: boolean;
  pagesFetched: number;
  nextCursor: string | null;

  totalSupplyUsd: number | null;
  totalBorrowUsd: number | null;
  totalLiquidityUsd: number | null;

  weightedSupplyApy: WeightedApySummary;
  weightedBorrowApy: WeightedApySummary;

  source: string;
  fetchedAt: string;
  methodologyNote: string;
  markets: MorphoMarket[];
};

const APY_PERIODS = ["6h", "24h", "7d", "30d", "90d", "1y"];

const tokenCache = new Map<
  string,
  Promise<MorphoTokenInfo | null>
>();

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
    headers: {
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(
      `Morpho API request failed: ${response.status}`
    );
  }

  return (await response.json()) as T;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isZeroAddress(address: string): boolean {
  return address.toLowerCase() === ZERO_ADDRESS;
}

function shortenAddress(address: string): string {
  if (address.length < 12) {
    return address;
  }

  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function createFallbackToken(
  address: string,
  label = "Unknown Token"
): MorphoTokenInfo {
  return {
    address,
    name: label,
    symbol: shortenAddress(address),
    decimals: 18,
    logoUri: null,
    priceUsd: null,
    priceTimestamp: null,
    priceProvider: null,
  };
}

function createNoCollateralToken(): MorphoTokenInfo {
  return {
    address: ZERO_ADDRESS,
    name: "No collateral",
    symbol: "No collateral",
    decimals: 0,
    logoUri: null,
    priceUsd: null,
    priceTimestamp: null,
    priceProvider: null,
  };
}

function parseRawAmount(
  rawAmount: string,
  decimals: number
): number | null {
  if (!/^\d+$/.test(rawAmount)) {
    return null;
  }

  const amount = Number(rawAmount) / Math.pow(10, decimals);

  return Number.isFinite(amount) ? amount : null;
}

function calculateUsd(
  amount: number | null,
  priceUsd: number | null
): number | null {
  if (
    amount === null ||
    priceUsd === null ||
    !Number.isFinite(amount) ||
    !Number.isFinite(priceUsd) ||
    priceUsd <= 0
  ) {
    return null;
  }

  const result = amount * priceUsd;

  return Number.isFinite(result) ? result : null;
}

function calculateUtilization(
  supplyAssets: number | null,
  borrowAssets: number | null
): number | null {
  if (
    supplyAssets === null ||
    borrowAssets === null ||
    !Number.isFinite(supplyAssets) ||
    !Number.isFinite(borrowAssets) ||
    supplyAssets <= 0 ||
    borrowAssets < 0
  ) {
    return null;
  }

  const utilization = borrowAssets / supplyAssets;

  return Number.isFinite(utilization) ? utilization : null;
}

function normalizeApy(
  values: Record<string, number> | undefined
): Record<string, number | null> {
  const result: Record<string, number | null> = {};

  for (const period of APY_PERIODS) {
    const value = values?.[period];

    result[period] = isFiniteNumber(value) ? value : null;
  }

  return result;
}

type ApyField = "supplyApy" | "borrowApy";
type ApyWeightField = "supplyUsd" | "borrowUsd";

function calculateWeightedApy(
  markets: MorphoMarket[],
  apyField: ApyField,
  weightField: ApyWeightField
): WeightedApySummary {
  const values: Record<string, number | null> = {};
  const marketCounts: Record<string, number> = {};
  const outlierCounts: Record<string, number> = {};

  for (const period of APY_PERIODS) {
    const eligibleMarkets = markets.filter((market) => {
      const apy = market[apyField][period];
      const weight = market[weightField];

      return (
        typeof apy === "number" &&
        Number.isFinite(apy) &&
        typeof weight === "number" &&
        Number.isFinite(weight) &&
        weight > 0
      );
    });

    const totalWeight = eligibleMarkets.reduce(
      (total, market) => total + (market[weightField] ?? 0),
      0
    );

    const weightedTotal = eligibleMarkets.reduce(
      (total, market) =>
        total +
        (market[apyField][period] ?? 0) *
          (market[weightField] ?? 0),
      0
    );

    values[period] =
      totalWeight > 0 ? weightedTotal / totalWeight : null;

    marketCounts[period] = eligibleMarkets.length;

    outlierCounts[period] = eligibleMarkets.filter(
      (market) =>
        Math.abs(market[apyField][period] ?? 0) >
        APY_OUTLIER_THRESHOLD
    ).length;
  }

  return {
    values,
    marketCounts,
    outlierCounts,
  };
}

async function getTokenInfo(
  tokenAddress: string
): Promise<MorphoTokenInfo | null> {
  if (isZeroAddress(tokenAddress)) {
    return createNoCollateralToken();
  }

  const cacheKey = tokenAddress.toLowerCase();
  const cached = tokenCache.get(cacheKey);

  if (cached) {
    return cached;
  }

  const request = (async (): Promise<MorphoTokenInfo | null> => {
    try {
      const selector = `${BASE_CHAIN_ID}:${tokenAddress}`;

      const [tokenResponse, priceResponse] = await Promise.allSettled([
        fetchJson<ApiResponse<MorphoToken>>(
          `${MORPHO_API}/tokens/${selector}`
        ),
        fetchJson<ApiResponse<MorphoTokenPrice>>(
          `${MORPHO_API}/tokens/${selector}/price`
        ),
      ]);

      if (tokenResponse.status !== "fulfilled") {
        return null;
      }

      const token = tokenResponse.value.data;

      if (
        !token ||
        typeof token.address !== "string" ||
        typeof token.name !== "string" ||
        typeof token.symbol !== "string" ||
        !Number.isInteger(token.decimals) ||
        token.decimals < 0 ||
        token.decimals > 36
      ) {
        return null;
      }

      const priceData =
        priceResponse.status === "fulfilled"
          ? priceResponse.value.data
          : null;

      const validPrice =
        priceData &&
        isFiniteNumber(priceData.price) &&
        priceData.price > 0;

      const priceUsd = validPrice
        ? priceData.price
        : null;

      return {
        address: token.address,
        name: token.name,
        symbol: token.symbol,
        decimals: token.decimals,
        logoUri:
          typeof token.logo_uri === "string"
            ? token.logo_uri
            : null,
        priceUsd,
        priceTimestamp:
          validPrice && typeof priceData.timestamp === "string"
            ? priceData.timestamp
            : null,
        priceProvider:
          validPrice && typeof priceData.provider === "string"
            ? priceData.provider
            : null,
      };
    } catch {
      return null;
    }
  })();

  tokenCache.set(cacheKey, request);

  return request;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (true) {
      const currentIndex = nextIndex++;

      if (currentIndex >= items.length) {
        return;
      }

      results[currentIndex] = await mapper(items[currentIndex]);
    }
  }

  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    () => worker()
  );

  await Promise.all(workers);

  return results;
}

async function getMarketData(
  market: MorphoMarketRecord
): Promise<MorphoMarket> {
  const hasNoCollateral = isZeroAddress(market.collateral_token);

  const baseMarket: MorphoMarket = {
    marketId: market.market_id,
    chainId: market.chain_id,
    loanToken: createFallbackToken(market.loan_token),
    collateralToken: hasNoCollateral
      ? createNoCollateralToken()
      : createFallbackToken(market.collateral_token),
    oracleAddress: market.oracle_address,
    irmAddress: market.irm_address,
    lltv: Number(market.lltv_wad) / 1e18,
    creationTimestamp: market.creation_timestamp,
    creationBlockNumber: market.creation_block_number,
    supplyAssets: null,
    borrowAssets: null,
    liquidityAssets: null,
    utilizationRate: null,
    supplyUsd: null,
    borrowUsd: null,
    liquidityUsd: null,
    supplyApy: normalizeApy(undefined),
    borrowApy: normalizeApy(undefined),
    lastIndexedBlock: null,
    lastAccrualTimestamp: null,
    dataAvailable: false,
    error: null,
  };

  try {
    const selector = `${BASE_CHAIN_ID}:${market.market_id}`;

    const [
      stateResult,
      apyResult,
      liquidityResult,
      loanToken,
      collateralToken,
    ] = await Promise.allSettled([
      fetchJson<ApiResponse<MorphoMarketState>>(
        `${MORPHO_API}/blue/markets/${selector}/state`
      ),
      fetchJson<ApiResponse<MorphoApy>>(
        `${MORPHO_API}/blue/markets/${selector}/apy-averages`
      ),
      fetchJson<ApiResponse<MorphoLiquidity>>(
        `${MORPHO_API}/blue/markets/${selector}/liquidity`
      ),
      getTokenInfo(market.loan_token),
      hasNoCollateral
        ? Promise.resolve(createNoCollateralToken())
        : getTokenInfo(market.collateral_token),
    ]);

    const resolvedLoanToken =
      loanToken.status === "fulfilled"
        ? loanToken.value
        : null;

    const loanTokenAvailable = resolvedLoanToken !== null;

    if (resolvedLoanToken !== null) {
      baseMarket.loanToken = resolvedLoanToken;
    }

    if (
      collateralToken.status === "fulfilled" &&
      collateralToken.value !== null
    ) {
      baseMarket.collateralToken = collateralToken.value;
    }

    if (stateResult.status === "fulfilled") {
      const state = stateResult.value.data;

      baseMarket.lastIndexedBlock = state.last_indexed_block;
      baseMarket.lastAccrualTimestamp =
        state.last_accrual_timestamp;

      if (resolvedLoanToken !== null) {
        baseMarket.supplyAssets = parseRawAmount(
          state.total_supply_assets,
          resolvedLoanToken.decimals
        );

        baseMarket.borrowAssets = parseRawAmount(
          state.total_borrow_assets,
          resolvedLoanToken.decimals
        );

        baseMarket.utilizationRate = calculateUtilization(
          baseMarket.supplyAssets,
          baseMarket.borrowAssets
        );

        baseMarket.supplyUsd = calculateUsd(
          baseMarket.supplyAssets,
          resolvedLoanToken.priceUsd
        );

        baseMarket.borrowUsd = calculateUsd(
          baseMarket.borrowAssets,
          resolvedLoanToken.priceUsd
        );
      }
    }

    if (apyResult.status === "fulfilled") {
      baseMarket.supplyApy = normalizeApy(
        apyResult.value.data.supply_apy_averages
      );

      baseMarket.borrowApy = normalizeApy(
        apyResult.value.data.borrow_apy_averages
      );
    }

    if (
      liquidityResult.status === "fulfilled" &&
      resolvedLoanToken !== null
    ) {
      baseMarket.liquidityAssets = parseRawAmount(
        liquidityResult.value.data.market_liquidity,
        resolvedLoanToken.decimals
      );

      baseMarket.liquidityUsd = calculateUsd(
        baseMarket.liquidityAssets,
        resolvedLoanToken.priceUsd
      );
    }

    const coreDataAvailable =
      stateResult.status === "fulfilled" &&
      apyResult.status === "fulfilled" &&
      liquidityResult.status === "fulfilled" &&
      loanTokenAvailable;

    baseMarket.dataAvailable = coreDataAvailable;

    if (!coreDataAvailable) {
      baseMarket.error =
        "Core market data or loan token metadata is unavailable.";
    } else if (
      baseMarket.supplyUsd === null ||
      baseMarket.borrowUsd === null ||
      baseMarket.liquidityUsd === null
    ) {
      baseMarket.error =
        "Market data is available, but some USD valuations are unavailable.";
    }

    return baseMarket;
  } catch {
    return {
      ...baseMarket,
      error: "Unable to retrieve this market's data.",
    };
  }
}

async function fetchAllMarketRecords(): Promise<{
  records: MorphoMarketRecord[];
  paginationComplete: boolean;
  pagesFetched: number;
  nextCursor: string | null;
}> {
  const records: MorphoMarketRecord[] = [];
  const seenCursors = new Set<string>();
  const seenMarketIds = new Set<string>();

  let cursor: string | null = null;
  let pagesFetched = 0;
  let paginationComplete = false;

  while (pagesFetched < MAX_MARKET_PAGES) {
    const url = new URL(`${MORPHO_API}/blue/markets`);

    url.searchParams.set("chain_id", String(BASE_CHAIN_ID));
    url.searchParams.set("listed", "true");
    url.searchParams.set("limit", String(MARKET_PAGE_SIZE));

    if (cursor) {
      url.searchParams.set("cursor", cursor);
    }

    const response = await fetchJson<MorphoMarketsResponse>(
      url.toString()
    );

    if (!Array.isArray(response.data)) {
      throw new Error("Invalid Morpho markets response.");
    }

    for (const market of response.data) {
      if (
        market.chain_id !== BASE_CHAIN_ID ||
        typeof market.market_id !== "string" ||
        typeof market.loan_token !== "string" ||
        typeof market.collateral_token !== "string"
      ) {
        continue;
      }

      const marketId = market.market_id.toLowerCase();

      if (seenMarketIds.has(marketId)) {
        continue;
      }

      seenMarketIds.add(marketId);
      records.push(market);
    }

    pagesFetched += 1;

    const nextCursor =
      typeof response.cursor === "string" &&
      response.cursor.length > 0
        ? response.cursor
        : null;

    if (!nextCursor) {
      paginationComplete = true;
      cursor = null;
      break;
    }

    if (seenCursors.has(nextCursor)) {
      console.error(
        "[Morpho] Repeated pagination cursor detected."
      );

      cursor = nextCursor;
      paginationComplete = false;
      break;
    }

    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }

  if (pagesFetched >= MAX_MARKET_PAGES && cursor !== null) {
    paginationComplete = false;
  }

  return {
    records,
    paginationComplete,
    pagesFetched,
    nextCursor: cursor,
  };
}

export async function getBaseMorphoData(): Promise<MorphoBaseData> {
  tokenCache.clear();

  const pagination = await fetchAllMarketRecords();

  const marketRecords = pagination.records;

  if (marketRecords.length === 0) {
    throw new Error("No Base Morpho markets were returned.");
  }

  const markets = await mapWithConcurrency(
    marketRecords,
    CONCURRENCY_LIMIT,
    getMarketData
  );

  const successfulMarkets = markets.filter(
    (market) => market.dataAvailable
  );

  const failedMarketCount =
    markets.length - successfulMarkets.length;

  const totalSupplyUsd =
    pagination.paginationComplete &&
    markets.every((market) => market.supplyUsd !== null)
      ? markets.reduce(
          (total, market) => total + (market.supplyUsd ?? 0),
          0
        )
      : null;

  const totalBorrowUsd =
    pagination.paginationComplete &&
    markets.every((market) => market.borrowUsd !== null)
      ? markets.reduce(
          (total, market) => total + (market.borrowUsd ?? 0),
          0
        )
      : null;

  const totalLiquidityUsd =
    pagination.paginationComplete &&
    markets.every((market) => market.liquidityUsd !== null)
      ? markets.reduce(
          (total, market) => total + (market.liquidityUsd ?? 0),
          0
        )
      : null;

  const weightedSupplyApy = calculateWeightedApy(
    markets,
    "supplyApy",
    "supplyUsd"
  );

  const weightedBorrowApy = calculateWeightedApy(
    markets,
    "borrowApy",
    "borrowUsd"
  );

  return {
    network: "Base",
    chainId: BASE_CHAIN_ID,
    provider: "Morpho",

    marketCount: markets.length,
    successfulMarketCount: successfulMarkets.length,
    failedMarketCount,

    paginationComplete: pagination.paginationComplete,
    pagesFetched: pagination.pagesFetched,
    nextCursor: pagination.nextCursor,

    totalSupplyUsd,
    totalBorrowUsd,
    totalLiquidityUsd,

    weightedSupplyApy,
    weightedBorrowApy,

    source: `${MORPHO_API}/blue/markets`,
    fetchedAt: new Date().toISOString(),

    methodologyNote:
      "USD values use Morpho token prices and verified token decimals. Zero-address collateral is displayed as No collateral. Missing token metadata never uses guessed decimals for amount calculations. Utilization is calculated as borrowed assets divided by supplied assets when both values are valid. Aggregate market values may overlap due to shared liquidity and must not be interpreted as unique capital. APY values are historical averages returned as decimal fractions. Weighted supply APY uses supply USD as its weight; weighted borrow APY uses borrow USD as its weight. Markets with missing APY or invalid USD weights are excluded from that period's weighted calculation. Negative and extreme APY values are preserved. APY outliers are counted when their absolute decimal value exceeds 1 (100%). Missing prices or market data are represented as null. Aggregate USD totals are unavailable when market pagination is incomplete.",

    markets,
  };
}

