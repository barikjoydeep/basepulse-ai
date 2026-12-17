
import { timingSafeEqual } from "node:crypto";
import { connection, NextResponse } from "next/server";

import {
  getBaseMorphoData,
  type MorphoBaseData,
  type MorphoMarket,
} from "@/lib/research/morpho";

import { supabaseServer } from "@/lib/supabase/server";

const BASE_CHAIN_ID = 8453;
const INSERT_CHUNK_SIZE = 100;

function jsonError(message: string, status: number) {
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

function isAuthorized(request: Request): boolean {
  const expectedSecret = process.env.MORPHO_SNAPSHOT_SECRET;
  const authorization = request.headers.get("authorization");

  if (
    !expectedSecret ||
    expectedSecret.length < 32 ||
    !authorization?.startsWith("Bearer ")
  ) {
    return false;
  }

  const suppliedSecret = authorization.slice(7);

  const expectedBuffer = Buffer.from(expectedSecret);
  const suppliedBuffer = Buffer.from(suppliedSecret);

  if (expectedBuffer.length !== suppliedBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, suppliedBuffer);
}

function isFiniteNumber(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value)
  );
}

function validateApy(
  values: Record<string, number | null>
): boolean {
  return Object.values(values).every(
    (value) =>
      value === null || isFiniteNumber(value)
  );
}

function validateMarket(market: MorphoMarket): boolean {
  return (
    market.chainId === BASE_CHAIN_ID &&
    typeof market.marketId === "string" &&
    market.marketId.trim().length > 0 &&
    market.dataAvailable === true &&
    isFiniteNumber(market.supplyUsd) &&
    isFiniteNumber(market.borrowUsd) &&
    isFiniteNumber(market.liquidityUsd) &&
    validateApy(market.supplyApy) &&
    validateApy(market.borrowApy)
  );
}

function validateSnapshot(
  data: MorphoBaseData
): string | null {
  if (data.chainId !== BASE_CHAIN_ID) {
    return "Snapshot chain ID is not Base Mainnet.";
  }

  if (data.network.toLowerCase() !== "base") {
    return "Snapshot network is not Base.";
  }

  if (
    !data.paginationComplete ||
    data.nextCursor
  ) {
    return "Morpho pagination is incomplete. Snapshot rejected.";
  }

  if (
    data.marketCount <= 0 ||
    data.markets.length !== data.marketCount ||
    data.successfulMarketCount !== data.marketCount ||
    data.failedMarketCount !== 0
  ) {
    return "Market coverage is incomplete. Snapshot rejected.";
  }

  if (
    !isFiniteNumber(data.totalSupplyUsd) ||
    !isFiniteNumber(data.totalBorrowUsd) ||
    !isFiniteNumber(data.totalLiquidityUsd)
  ) {
    return "Aggregate USD valuation is incomplete.";
  }

  if (
    !Number.isFinite(Date.parse(data.fetchedAt))
  ) {
    return "Snapshot timestamp is invalid.";
  }

  const marketIds = new Set(
    data.markets.map((market) =>
      market.marketId.toLowerCase()
    )
  );

  if (marketIds.size !== data.markets.length) {
    return "Duplicate market IDs detected.";
  }

  if (!data.markets.every(validateMarket)) {
    return "One or more markets contain incomplete or invalid data.";
  }

  return null;
}

function mapMarketSnapshot(
  market: MorphoMarket,
  batchId: string
) {
  return {
    batch_id: batchId,
    chain_id: BASE_CHAIN_ID,
    market_id: market.marketId,

    loan_token_address: market.loanToken.address,
    loan_token_name: market.loanToken.name,
    loan_token_symbol: market.loanToken.symbol,
    loan_token_decimals: market.loanToken.decimals,

    collateral_token_address: market.collateralToken.address,
    collateral_token_name: market.collateralToken.name,
    collateral_token_symbol: market.collateralToken.symbol,
    collateral_token_decimals: market.collateralToken.decimals,

    oracle_address: market.oracleAddress,
    irm_address: market.irmAddress,
    lltv: market.lltv,

    creation_timestamp: market.creationTimestamp,
    creation_block_number: market.creationBlockNumber,

    supply_assets: market.supplyAssets,
    borrow_assets: market.borrowAssets,
    liquidity_assets: market.liquidityAssets,

    utilization_rate: market.utilizationRate,

    supply_usd: market.supplyUsd,
    borrow_usd: market.borrowUsd,
    liquidity_usd: market.liquidityUsd,

    supply_apy: market.supplyApy,
    borrow_apy: market.borrowApy,

    last_indexed_block: market.lastIndexedBlock,
    last_accrual_timestamp: market.lastAccrualTimestamp,

    data_available: market.dataAvailable,
  };
}

export async function POST(request: Request) {
  await connection();

  if (!isAuthorized(request)) {
    return jsonError(
      "Unauthorized snapshot request.",
      401
    );
  }

  let batchId: string | null = null;

  try {
    const data = await getBaseMorphoData();

    const validationError = validateSnapshot(data);

    if (validationError) {
      return jsonError(validationError, 422);
    }

    const fetchedAt = new Date(
      data.fetchedAt
    ).toISOString();

    const batchPayload = {
      chain_id: BASE_CHAIN_ID,
      network: data.network,
      provider: data.provider,
      source: data.source,

      fetched_at: fetchedAt,

      market_count: data.marketCount,
      successful_market_count: data.successfulMarketCount,
      failed_market_count: data.failedMarketCount,

      pagination_complete: data.paginationComplete,
      pages_fetched: data.pagesFetched,

      total_supply_usd: data.totalSupplyUsd,
      total_borrow_usd: data.totalBorrowUsd,
      total_liquidity_usd: data.totalLiquidityUsd,

      weighted_supply_apy: data.weightedSupplyApy,
      weighted_borrow_apy: data.weightedBorrowApy,

      methodology_note: data.methodologyNote,
    };

    const { data: insertedBatch, error: batchError } =
      await supabaseServer
        .from("morpho_snapshot_batches")
        .insert(batchPayload)
        .select("id")
        .single();

    if (batchError || !insertedBatch) {
      console.error(
        `[Morpho Snapshot] Batch insert failed | code=${batchError?.code ?? "none"} | message=${batchError?.message ?? "none"} | details=${batchError?.details ?? "none"} | hint=${batchError?.hint ?? "none"} | insertedBatchMissing=${!insertedBatch}`
      );

      return jsonError(
        "Unable to create snapshot batch.",
        500
      );
    }

    batchId = insertedBatch.id;

    const marketRows = data.markets.map((market) =>
      mapMarketSnapshot(market, insertedBatch.id)
    );

    for (
      let index = 0;
      index < marketRows.length;
      index += INSERT_CHUNK_SIZE
    ) {
      const chunk = marketRows.slice(
        index,
        index + INSERT_CHUNK_SIZE
      );

      const { error: marketError } =
        await supabaseServer
          .from("morpho_market_snapshots")
          .insert(chunk);

      if (marketError) {
        console.error(
          `[Morpho Snapshot] Market insert failed | code=${marketError.code} | message=${marketError.message} | details=${marketError.details} | hint=${marketError.hint}`
        );

        throw new Error(
          "Market snapshot insert failed."
        );
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: "Morpho market snapshot saved successfully.",
        data: {
          batchId,
          chainId: BASE_CHAIN_ID,
          fetchedAt,
          marketCount: data.marketCount,
          savedMarketCount: marketRows.length,
          pagesFetched: data.pagesFetched,
          totalSupplyUsd: data.totalSupplyUsd,
          totalBorrowUsd: data.totalBorrowUsd,
          totalLiquidityUsd: data.totalLiquidityUsd,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    const errorMessage =
      error instanceof Error
        ? error.message
        : String(error);

    console.error(
      `[Morpho Snapshot] Collector failed | message=${errorMessage}`
    );

    if (batchId) {
      const { error: cleanupError } =
        await supabaseServer
          .from("morpho_snapshot_batches")
          .delete()
          .eq("id", batchId);

      if (cleanupError) {
        console.error(
          `[Morpho Snapshot] Batch cleanup failed | code=${cleanupError.code} | message=${cleanupError.message} | details=${cleanupError.details} | hint=${cleanupError.hint}`
        );
      }
    }

    return jsonError(
      "Morpho snapshot collection failed.",
      500
    );
  }
}
