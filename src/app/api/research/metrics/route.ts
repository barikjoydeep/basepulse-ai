

import { connection, NextResponse } from "next/server";

import { getBaseTvl } from "@/lib/research/defillama";

export async function GET() {
  await connection();

  try {
    const data = await getBaseTvl();

    return NextResponse.json({
      success: true,
      metric: "Base Total Value Locked",
      data: {
        network: data.name,
        tvlUsd: data.tvlUsd,
        source: data.source,
        fetchedAt: data.fetchedAt,
      },
      verification: {
        sourceType: "Independent analytics API",
        provider: "DeFiLlama",
        independentlyCrossChecked: false,
      },
    });
  } catch (error) {
    console.error("Base TVL request failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve Base TVL data.",
      },
      { status: 502 }
    );
  }
}