import { connection, NextResponse } from "next/server";

import { getBaseLendingData } from "@/lib/research/lending";

export async function GET() {
  await connection();

  try {
    const lendingData = await getBaseLendingData();

    return NextResponse.json(
      {
        success: true,
        data: lendingData,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("[DeFi API]", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve Base lending data.",
      },
      {
        status: 502,
      }
    );
  }
}