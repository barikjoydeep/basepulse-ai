
import { NextResponse } from "next/server";
import { getWalletSession } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET() {
  try {
    const session = await getWalletSession();

    if (!session) {
      return NextResponse.json(
        { error: "Wallet authentication required." },
        { status: 401 }
      );
    }

    const { data, error } = await supabaseServer
      .from("portfolio_snapshots")
      .select(
        "id, wallet_address, chain_id, eth_balance, eth_price_usd, eth_value_usd, token_value_usd, total_value_usd, token_count, priced_token_count, captured_at"
      )
      .eq("wallet_address", session.walletAddress.toLowerCase())
      .eq("chain_id", 8453)
      .order("captured_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("Snapshot history query failed:", error.message);

      return NextResponse.json(
        { error: "Unable to load portfolio history." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        walletAddress: session.walletAddress,
        snapshots: data ?? [],
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to process the snapshot request." },
      { status: 500 }
    );
  }
}

export async function POST() {
  const session = await getWalletSession();

  if (!session) {
    return NextResponse.json(
      { error: "Wallet authentication required." },
      { status: 401 }
    );
  }

  return NextResponse.json(
    {
      error:
        "Snapshot creation is not enabled yet. Server-side portfolio valuation must be implemented first.",
    },
    { status: 501 }
  );
}
