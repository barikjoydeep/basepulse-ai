
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { SiweMessage } from "siwe";
import { supabaseServer } from "@/lib/supabase/server";
import { createWalletSession } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const message =
      typeof body.message === "string" ? body.message : "";

    const signature =
      typeof body.signature === "string" ? body.signature : "";

    if (!message || !signature) {
      return NextResponse.json(
        { error: "SIWE message and signature are required." },
        { status: 400 }
      );
    }

    const siteUrlValue = process.env.NEXT_PUBLIC_SITE_URL;

    if (!siteUrlValue) {
      return NextResponse.json(
        { error: "Authentication configuration is missing." },
        { status: 500 }
      );
    }

    const siteUrl = new URL(siteUrlValue);
    const siweMessage = new SiweMessage(message);

    if (
      siweMessage.chainId !== 8453 ||
      siweMessage.domain !== siteUrl.host ||
      new URL(siweMessage.uri).origin !== siteUrl.origin
    ) {
      return NextResponse.json(
        { error: "Invalid SIWE domain, URI or network." },
        { status: 401 }
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();

    if (
      !siweMessage.issuedAt ||
      !Number.isFinite(new Date(siweMessage.issuedAt).getTime()) ||
      new Date(siweMessage.issuedAt).getTime() > now.getTime() ||
      now.getTime() - new Date(siweMessage.issuedAt).getTime() >
        5 * 60 * 1000
    ) {
      return NextResponse.json(
        { error: "SIWE message has expired." },
        { status: 401 }
      );
    }

    const nonceHash = createHash("sha256")
      .update(siweMessage.nonce)
      .digest("hex");

    const { data: nonceRecord, error: nonceError } =
      await supabaseServer
        .from("wallet_auth_nonces")
        .select("id")
        .eq("nonce_hash", nonceHash)
        .is("consumed_at", null)
        .gt("expires_at", nowIso)
        .maybeSingle();

    if (nonceError || !nonceRecord) {
      return NextResponse.json(
        { error: "Invalid, expired or already used nonce." },
        { status: 401 }
      );
    }

    const verification = await siweMessage.verify({
      signature,
      domain: siteUrl.host,
      nonce: siweMessage.nonce,
      time: nowIso,
    });

    if (!verification.success) {
      return NextResponse.json(
        { error: "Wallet signature verification failed." },
        { status: 401 }
      );
    }

    const { data: consumedNonce, error: consumeError } =
      await supabaseServer
        .from("wallet_auth_nonces")
        .update({ consumed_at: nowIso })
        .eq("id", nonceRecord.id)
        .is("consumed_at", null)
        .gt("expires_at", nowIso)
        .select("id")
        .maybeSingle();

    if (consumeError || !consumedNonce) {
      return NextResponse.json(
        { error: "Nonce has already been used or expired." },
        { status: 401 }
      );
    }

    await createWalletSession(verification.data.address);

    return NextResponse.json(
      {
        verified: true,
        walletAddress: verification.data.address,
        chainId: verification.data.chainId,
        message: "Wallet authenticated successfully.",
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to verify wallet signature." },
      { status: 400 }
    );
  }
}
