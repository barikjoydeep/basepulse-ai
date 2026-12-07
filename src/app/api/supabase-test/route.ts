
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase/client";

export async function GET() {
  try {
    const { error } = await supabase
      .from("verified_assets")
      .select("id")
      .limit(1);

    if (error) {
      return NextResponse.json(
        {
          connected: false,
          message: error.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      connected: true,
      message: "Supabase connection successful.",
    });
  } catch {
    return NextResponse.json(
      {
        connected: false,
        message: "Unable to connect to Supabase.",
      },
      { status: 500 }
    );
  }
}
