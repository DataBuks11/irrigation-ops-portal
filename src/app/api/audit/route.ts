import { NextResponse } from "next/server";
import {
  CLOUD_NOT_CONFIGURED_MESSAGE,
  getSupabaseServerClient,
  toFriendlyCloudError,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: CLOUD_NOT_CONFIGURED_MESSAGE, entries: [] },
      { status: 503 }
    );
  }

  const { data, error } = await supabase
    .from("audit_trail")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json(
      { error: toFriendlyCloudError(error), entries: [] },
      { status: 500 }
    );
  }

  return NextResponse.json({ entries: data ?? [] });
}
