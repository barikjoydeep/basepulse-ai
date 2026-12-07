
import { NextResponse } from "next/server";
import { clearWalletSession } from "@/lib/auth/session";

export async function POST() {
  try {
    await clearWalletSession();

    return NextResponse.json(
      {
        success: true,
        message: "Wallet session cleared successfully.",
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to clear wallet session." },
      { status: 500 }
    );
  }
}
