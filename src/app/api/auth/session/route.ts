
import { NextResponse } from "next/server";
import { getWalletSession } from "@/lib/auth/session";

export async function GET() {
  try {
    const session = await getWalletSession();

    if (!session) {
      return NextResponse.json(
        {
          authenticated: false,
          walletAddress: null,
        },
        {
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    return NextResponse.json(
      {
        authenticated: true,
        walletAddress: session.walletAddress,
        chainId: session.chainId,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to check wallet session." },
      { status: 500 }
    );
  }
}
