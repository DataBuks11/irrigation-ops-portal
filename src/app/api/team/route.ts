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
      { error: CLOUD_NOT_CONFIGURED_MESSAGE, members: [] },
      { status: 503 }
    );
  }

  const { data, error } = await supabase
    .from("team_members")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json(
      { error: toFriendlyCloudError(error), members: [] },
      { status: 500 }
    );
  }

  return NextResponse.json({ members: data ?? [] });
}

export async function POST(request: Request) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: CLOUD_NOT_CONFIGURED_MESSAGE },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const name = String(body.name ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const role = String(body.role ?? "Operator").trim() === "Admin" ? "Admin" : "Operator";

    if (!name || !phone) {
      return NextResponse.json(
        { error: "Please provide both member name and phone number." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("team_members")
      .insert({
        name,
        phone,
        role,
        is_active: true,
      })
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: toFriendlyCloudError(error) },
        { status: 500 }
      );
    }

    return NextResponse.json({ member: data }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Unable to add team member right now." },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: CLOUD_NOT_CONFIGURED_MESSAGE },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = String(body.id ?? "").trim();
    if (!id) {
      return NextResponse.json(
        { error: "Team member identifier is required." },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};
    if (body.is_active !== undefined) {
      updates.is_active = Boolean(body.is_active);
    }
    if (body.role !== undefined) {
      updates.role = String(body.role).trim() === "Admin" ? "Admin" : "Operator";
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "No valid team member fields provided to update." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("team_members")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: toFriendlyCloudError(error) },
        { status: 500 }
      );
    }

    return NextResponse.json({ member: data });
  } catch {
    return NextResponse.json(
      { error: "Unable to update team member." },
      { status: 400 }
    );
  }
}
