import { connection, NextResponse } from "next/server";

import { getBaseMorphoData } from "@/lib/research/morpho";

export async function GET() {
  await connection();

  try {
    const morphoData = await getBaseMorphoData();

    return NextResponse.json(
      {
        success: true,
        data: morphoData,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("[Morpho API]", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve Base Morpho market data.",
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