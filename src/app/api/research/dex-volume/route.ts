
import { connection, NextResponse } from "next/server";

import { getBaseDexVolume } from "@/lib/research/dex-volume";

export async function GET() {
  await connection();

  try {
    const data = await getBaseDexVolume();

    return NextResponse.json({
      success: true,
      metric: "Base DEX Trading Volume",
      data,
      verification: {
        sourceType: "Independent analytics API",
        provider: "DeFiLlama",
        independentlyCrossChecked: false,
        note: "This is an independent analytics observation, not confirmation of any promotional trading volume claim.",
      },
    });
  } catch (error) {
    console.error("Base DEX volume request failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve Base DEX volume data.",
      },
      { status: 502 }
    );
  }
}