import { NextResponse } from "next/server";
import { getSupabaseServerClient, isCloudStorageConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const checkedAt = new Date().toISOString();

  if (!isCloudStorageConfigured()) {
    return NextResponse.json({
      connected: false,
      configured: false,
      statusLabel: "Cloud Storage Setup Pending",
      totalRecords: 0,
      checkedAt,
    });
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({
      connected: false,
      configured: false,
      statusLabel: "Cloud Storage Setup Pending",
      totalRecords: 0,
      checkedAt,
    });
  }

  const { count, error } = await supabase
    .from("irrigation_logs")
    .select("id", { count: "exact", head: true });

  if (error) {
    return NextResponse.json({
      connected: false,
      configured: true,
      statusLabel: "Cloud Storage Reconnecting",
      totalRecords: 0,
      checkedAt,
    });
  }

  return NextResponse.json({
    connected: true,
    configured: true,
    statusLabel: "Cloud Storage Connected",
    totalRecords: count ?? 0,
    checkedAt,
  });
}
