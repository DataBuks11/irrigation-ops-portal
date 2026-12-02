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
      { error: CLOUD_NOT_CONFIGURED_MESSAGE, reminders: [] },
      { status: 503 }
    );
  }

  const { data, error } = await supabase
    .from("task_reminders")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: toFriendlyCloudError(error), reminders: [] },
      { status: 500 }
    );
  }

  return NextResponse.json({ reminders: data ?? [] });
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
    const title = String(body.title ?? "").trim();
    const sector = String(body.sector ?? "").trim();
    const scheduledTime = String(body.scheduled_time ?? "").trim();
    const assignedTo = String(body.assigned_to ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const whatsappEnabled =
      body.whatsapp_enabled !== undefined ? Boolean(body.whatsapp_enabled) : true;

    if (!title || !sector || !scheduledTime || !assignedTo || !phone) {
      return NextResponse.json(
        { error: "Please fill in title, sector, time, assigned operator, and phone." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("task_reminders")
      .insert({
        title,
        sector,
        scheduled_time: scheduledTime,
        assigned_to: assignedTo,
        phone,
        whatsapp_enabled: whatsappEnabled,
        status: "Scheduled",
      })
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: toFriendlyCloudError(error) },
        { status: 500 }
      );
    }

    return NextResponse.json({ reminder: data }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Unable to create reminder right now." },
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
        { error: "Reminder identifier is required." },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};
    if (body.whatsapp_enabled !== undefined) {
      updates.whatsapp_enabled = Boolean(body.whatsapp_enabled);
    }
    if (body.status !== undefined && String(body.status).trim()) {
      updates.status = String(body.status).trim();
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "No valid reminder fields provided to update." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("task_reminders")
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

    return NextResponse.json({ reminder: data });
  } catch {
    return NextResponse.json(
      { error: "Unable to update reminder." },
      { status: 400 }
    );
  }
}
