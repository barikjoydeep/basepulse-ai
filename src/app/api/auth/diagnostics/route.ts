
import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET() {
  try {
    const { data, error } = await supabaseServer
      .from("wallet_auth_nonces")
      .select("id")
      .limit(1);

    if (error) {
      console.error("Supabase diagnostics failed:", error.message);

      return NextResponse.json(
        {
          connected: false,
          error: error.message,
          code: error.code,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      connected: true,
      tableAvailable: true,
      rowsReturned: data.length,
    });
  } catch (error) {
    console.error("Diagnostics exception:", error);

    return NextResponse.json(
      { connected: false, error: "Diagnostic request failed." },
      { status: 500 }
    );
  }
}
