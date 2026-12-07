
import { connection, NextResponse } from "next/server";
import { createHash, randomBytes } from "crypto";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET() {
  await connection();

  try {
    const nonce = randomBytes(32).toString("hex");

    const nonceHash = createHash("sha256")
      .update(nonce)
      .digest("hex");

    const expiresAt = new Date(
      Date.now() + 5 * 60 * 1000
    ).toISOString();

    const { error } = await supabaseServer
      .from("wallet_auth_nonces")
      .insert({
        nonce_hash: nonceHash,
        expires_at: expiresAt,
      });

    if (error) {
      console.error("Nonce storage failed:", error.message);

      return NextResponse.json(
        { error: "Unable to create authentication nonce." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { nonce },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
          Pragma: "no-cache",
        },
      }
    );
  } catch (error) {
    console.error("Nonce generation failed:", error);

    return NextResponse.json(
      { error: "Unable to generate authentication nonce." },
      { status: 500 }
    );
  }
}
