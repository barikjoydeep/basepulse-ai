import { connection, NextResponse } from "next/server";

const API = "https://api.geckoterminal.com/api/v2";
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

const PERIODS = {
  "24h": { timeframe: "hour", limit: 24, step: 3600 },
  "7d": { timeframe: "hour", limit: 168, step: 3600 },
  "30d": { timeframe: "day", limit: 30, step: 86400 },
} as const;

function fail(error: string, status: number) {
  return NextResponse.json(
    { success: false, error },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

export async function GET(request: Request) {
  await connection();

  const params = new URL(request.url).searchParams;
  const token = (params.get("token") ?? "").toLowerCase();
  const pool = (params.get("pool") ?? "").toLowerCase();
  const period = params.get("period") ?? "24h";

  if (!ADDRESS.test(token) || !ADDRESS.test(pool)) {
    return fail("Invalid token or pool address.", 400);
  }

  if (!Object.prototype.hasOwnProperty.call(PERIODS, period)) {
    return fail("Invalid chart period.", 400);
  }

  const config = PERIODS[period as keyof typeof PERIODS];

  try {
    const poolResponse = await fetch(
      `${API}/networks/base/pools/${pool}`,
      {
        headers: {
          Accept: "application/json;version=20230203",
        },
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(15000),
      }
    );

    if (poolResponse.status === 429) {
      return fail("Chart provider rate limit. Try again later.", 429);
    }

    if (!poolResponse.ok) {
      return fail("DEX pool information unavailable.", 502);
    }

    const poolData = await poolResponse.json();

    const baseId =
      poolData.data?.relationships?.base_token?.data?.id;

    const quoteId =
      poolData.data?.relationships?.quote_token?.data?.id;

    const expectedToken = `base_${token}`;

    const orientation =
      typeof baseId === "string" &&
      baseId.toLowerCase() === expectedToken
        ? "base"
        : typeof quoteId === "string" &&
          quoteId.toLowerCase() === expectedToken
          ? "quote"
          : null;

    if (!orientation) {
      return fail("Selected token does not match the DEX pool.", 422);
    }

    const query = new URLSearchParams({
      aggregate: "1",
      limit: String(config.limit + 1),
      currency: "usd",
      token: orientation,
      include_empty_intervals: "false",
    });

    const response = await fetch(
      `${API}/networks/base/pools/${pool}/ohlcv/${config.timeframe}?${query}`,
      {
        headers: {
          Accept: "application/json;version=20230203",
        },
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(15000),
      }
    );

    if (response.status === 429) {
      return fail("Chart provider rate limit. Try again later.", 429);
    }

    if (!response.ok) {
      return fail("Historical DEX prices unavailable.", 502);
    }

    const payload = await response.json();
    const rows = payload.data?.attributes?.ohlcv_list;

    if (!Array.isArray(rows)) {
      return fail("Invalid chart response.", 502);
    }

    const now = Math.floor(Date.now() / 1000);
    const end = Math.floor(now / config.step) * config.step;
    const start = end - (config.limit - 1) * config.step;

    const candles = new Map<number, number>();

    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 6) continue;

      const time = row[0];
      const close = row[4];

      if (
        typeof time === "number" &&
        Number.isInteger(time) &&
        time >= start &&
        time <= end &&
        time % config.step === 0 &&
        typeof close === "number" &&
        Number.isFinite(close) &&
        close > 0
      ) {
        candles.set(time, close);
      }
    }

    const points = Array.from(
      { length: config.limit },
      (_, index) => {
        const time = start + index * config.step;

        return {
          time: time * 1000,
          price: candles.get(time) ?? null,
        };
      }
    );

    return NextResponse.json(
      {
        success: true,
        chainId: 8453,
        token,
        pool,
        period,
        source: "GeckoTerminal",
        candleCount: candles.size,
        points,
      },
      {
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch {
    return fail("Unable to retrieve historical prices.", 502);
  }
}