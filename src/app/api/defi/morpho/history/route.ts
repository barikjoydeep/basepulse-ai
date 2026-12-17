
import { connection, NextRequest, NextResponse } from "next/server";

import { supabaseServer } from "@/lib/supabase/server";

const BASE_CHAIN_ID = 8453;
const DEFAULT_DAYS = 30;
const MAX_DAYS = 365;
const MAX_BATCHES = 500;
const MAX_MARKET_ROWS = 500;

type SnapshotBatch = {
  id: string;
  chain_id: number;
  network: string;
  provider: string;
  source: string;
  fetched_at: string;
  recorded_at: string;
  market_count: number;
  successful_market_count: number;
  failed_market_count: number;
  pagination_complete: boolean;
  pages_fetched: number;
  total_supply_usd: number | null;
  total_borrow_usd: number | null;
  total_liquidity_usd: number | null;
  weighted_supply_apy: Record<string, number | null> | null;
  weighted_borrow_apy: Record<string, number | null> | null;
  methodology_note: string | null;
};

type MarketSnapshot = {
  id: string;
  batch_id: string;
  chain_id: number;
  market_id: string;
  loan_token_symbol: string;
  collateral_token_symbol: string;
  supply_usd: number | null;
  borrow_usd: number | null;
  liquidity_usd: number | null;
  utilization_rate: number | null;
  supply_apy: Record<string, number | null> | null;
  borrow_apy: Record<string, number | null> | null;
  data_available: boolean;
};

type MarketHistoryRecord = MarketSnapshot & {
  fetched_at: string | null;
};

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

function calculateChange(
  first: number | null,
  last: number | null
) {
  if (
    first === null ||
    last === null ||
    !Number.isFinite(first) ||
    !Number.isFinite(last)
  ) {
    return null;
  }

  return {
    absolute: last - first,
    percentage:
      first === 0
        ? null
        : ((last - first) / Math.abs(first)) * 100,
  };
}

export async function GET(request: NextRequest) {
  await connection();

  try {
    const searchParams = request.nextUrl.searchParams;

    const requestedDays = Number(
      searchParams.get("days") ?? DEFAULT_DAYS
    );

    const days = Number.isFinite(requestedDays)
      ? Math.min(
          MAX_DAYS,
          Math.max(1, Math.floor(requestedDays))
        )
      : DEFAULT_DAYS;

    const marketId =
      searchParams.get("marketId")?.trim() || null;

    if (marketId && marketId.length > 256) {
      return jsonError("Invalid market ID.", 400);
    }

    const since = new Date(
      Date.now() - days * 24 * 60 * 60 * 1000
    ).toISOString();

    // Retrieve historical snapshot batches.
    const { data: rawBatches, error: batchError } =
      await supabaseServer
        .from("morpho_snapshot_batches")
        .select(
          [
            "id",
            "chain_id",
            "network",
            "provider",
            "source",
            "fetched_at",
            "recorded_at",
            "market_count",
            "successful_market_count",
            "failed_market_count",
            "pagination_complete",
            "pages_fetched",
            "total_supply_usd",
            "total_borrow_usd",
            "total_liquidity_usd",
            "weighted_supply_apy",
            "weighted_borrow_apy",
            "methodology_note",
          ].join(",")
        )
        .eq("chain_id", BASE_CHAIN_ID)
        .gte("fetched_at", since)
        .order("fetched_at", { ascending: true })
        .limit(MAX_BATCHES);

    if (batchError) {
      console.error(
        "[Morpho History] Batch query failed:",
        batchError.message
      );

      return jsonError(
        "Unable to retrieve Morpho snapshot history.",
        500
      );
    }

    const batches = (
      rawBatches ?? []
    ) as unknown as SnapshotBatch[];

    const batchIds = batches.map((batch) => batch.id);

    let marketHistory: MarketHistoryRecord[] = [];

    // Retrieve market records for all batches.
    // Apply marketId filtering only when explicitly requested.
    if (batchIds.length > 0) {
      let marketQuery = supabaseServer
        .from("morpho_market_snapshots")
        .select(
          [
            "id",
            "batch_id",
            "chain_id",
            "market_id",
            "loan_token_symbol",
            "collateral_token_symbol",
            "supply_usd",
            "borrow_usd",
            "liquidity_usd",
            "utilization_rate",
            "supply_apy",
            "borrow_apy",
            "data_available",
          ].join(",")
        )
        .eq("chain_id", BASE_CHAIN_ID)
        .in("batch_id", batchIds)
        .order("created_at", { ascending: true })
        .limit(MAX_MARKET_ROWS);

      if (marketId) {
        marketQuery = marketQuery.eq(
          "market_id",
          marketId
        );
      }

      const {
        data: rawMarkets,
        error: marketError,
      } = await marketQuery;

      if (marketError) {
        console.error(
          "[Morpho History] Market query failed:",
          marketError.message
        );

        return jsonError(
          "Unable to retrieve Morpho market history.",
          500
        );
      }

      const batchTimeMap = new Map(
        batches.map((batch) => [
          batch.id,
          batch.fetched_at,
        ])
      );

      marketHistory = (
        (rawMarkets ?? []) as unknown as MarketSnapshot[]
      ).map((market) => ({
        ...market,
        fetched_at:
          batchTimeMap.get(market.batch_id) ?? null,
      }));
    }

    // Calculate aggregate changes only when at least
    // two historical snapshots are available.
    const firstBatch = batches[0] ?? null;
    const lastBatch =
      batches[batches.length - 1] ?? null;

    const summary = {
      snapshotCount: batches.length,
      marketHistoryCount: marketHistory.length,
      firstSnapshotAt:
        firstBatch?.fetched_at ?? null,
      latestSnapshotAt:
        lastBatch?.fetched_at ?? null,

      supplyChange:
        batches.length >= 2
          ? calculateChange(
              firstBatch?.total_supply_usd ?? null,
              lastBatch?.total_supply_usd ?? null
            )
          : null,

      borrowChange:
        batches.length >= 2
          ? calculateChange(
              firstBatch?.total_borrow_usd ?? null,
              lastBatch?.total_borrow_usd ?? null
            )
          : null,

      liquidityChange:
        batches.length >= 2
          ? calculateChange(
              firstBatch?.total_liquidity_usd ?? null,
              lastBatch?.total_liquidity_usd ?? null
            )
          : null,
    };

    return NextResponse.json(
      {
        success: true,
        data: {
          network: "Base",
          chainId: BASE_CHAIN_ID,
          periodDays: days,
          marketId,
          summary,
          batches,
          marketHistory,
          methodologyNote:
            "Historical changes compare the earliest and latest stored snapshots in the selected period. Missing snapshots are not interpolated. Market history includes only successfully retrieved database records.",
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : String(error);

    console.error(
      `[Morpho History] Request failed: ${message}`
    );

    return jsonError(
      "Unable to process Morpho history request.",
      500
    );
  }
}
