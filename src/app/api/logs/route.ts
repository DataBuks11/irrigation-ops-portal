import { NextResponse } from "next/server";
import {
  CLOUD_NOT_CONFIGURED_MESSAGE,
  getSupabaseServerClient,
  toFriendlyCloudError,
} from "@/lib/supabase";
import { getTodayDateIST } from "@/lib/formatters";
import type { IrrigationLog } from "@/types/irrigation";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: CLOUD_NOT_CONFIGURED_MESSAGE, logs: [] },
      { status: 503 }
    );
  }

  const { data, error } = await supabase
    .from("irrigation_logs")
    .select("*")
    .order("log_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: toFriendlyCloudError(error), logs: [] },
      { status: 500 }
    );
  }

  return NextResponse.json({ logs: data ?? [] });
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
    const sector = String(body.sector ?? "").trim();
    const valveId = String(body.valve_id ?? "").trim();
    const durationMins = Number(body.duration_mins);
    const pressureBar = Number(body.pressure_bar);
    const operatorName = String(body.operator_name ?? "Field Operator").trim() || "Field Operator";
    const actorName = String(body.actor_name ?? operatorName).trim() || operatorName;
    const logDate = String(body.log_date ?? "").trim() || getTodayDateIST();
    const notes = String(body.notes ?? "").trim();

    if (!sector || !valveId || !Number.isFinite(durationMins) || durationMins <= 0 || !Number.isFinite(pressureBar) || pressureBar <= 0) {
      return NextResponse.json(
        { error: "Please provide valid sector, valve, duration, and pressure values." },
        { status: 400 }
      );
    }

    const computedStatus =
      String(body.status ?? "").trim() ||
      (pressureBar > 6.0 || durationMins > 300 ? "Flagged" : "Verified");

    const now = new Date().toISOString();

    const { data: inserted, error: insertError } = await supabase
      .from("irrigation_logs")
      .insert({
        log_date: logDate,
        sector,
        valve_id: valveId,
        duration_mins: Math.round(durationMins),
        pressure_bar: Number(pressureBar.toFixed(2)),
        operator_name: operatorName,
        notes,
        status: computedStatus,
        revision: 1,
        updated_at: now,
      })
      .select("*")
      .single();

    if (insertError || !inserted) {
      return NextResponse.json(
        { error: toFriendlyCloudError(insertError) },
        { status: 500 }
      );
    }

    const summary = `Logged ${inserted.sector}, ${inserted.valve_id} for ${inserted.duration_mins} mins at ${inserted.pressure_bar} bar (${inserted.log_date})`;

    const { data: auditEntry, error: auditError } = await supabase
      .from("audit_trail")
      .insert({
        log_id: inserted.id,
        action_type: "CREATED",
        actor_name: actorName,
        summary,
        before_data: null,
        after_data: inserted,
      })
      .select("*")
      .single();

    if (auditError) {
      console.error("Audit log insert warning:", auditError.message);
    }

    return NextResponse.json(
      { log: inserted, audit: auditEntry ?? null },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to process irrigation log entry." },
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
    const targetId = String(body.id ?? body.log_id ?? "").trim();

    if (!targetId) {
      return NextResponse.json(
        { error: "Target record identifier is required for an update." },
        { status: 400 }
      );
    }

    const { data: existingData, error: fetchError } = await supabase
      .from("irrigation_logs")
      .select("*")
      .eq("id", targetId)
      .single();

    if (fetchError || !existingData) {
      return NextResponse.json(
        { error: "Could not find the irrigation log entry to update." },
        { status: 404 }
      );
    }

    const existing = existingData as IrrigationLog;
    const nextSector =
      body.sector !== undefined && String(body.sector).trim()
        ? String(body.sector).trim()
        : existing.sector;
    const nextValveId =
      body.valve_id !== undefined && String(body.valve_id).trim()
        ? String(body.valve_id).trim()
        : existing.valve_id;
    const nextDate =
      body.log_date !== undefined && String(body.log_date).trim()
        ? String(body.log_date).trim()
        : existing.log_date;
    const nextDuration =
      body.duration_mins !== undefined && Number.isFinite(Number(body.duration_mins))
        ? Math.round(Number(body.duration_mins))
        : existing.duration_mins;
    const nextPressure =
      body.pressure_bar !== undefined && Number.isFinite(Number(body.pressure_bar))
        ? Number(Number(body.pressure_bar).toFixed(2))
        : existing.pressure_bar;
    const nextOperator =
      body.operator_name !== undefined && String(body.operator_name).trim()
        ? String(body.operator_name).trim()
        : existing.operator_name;
    const nextNotes =
      body.notes !== undefined ? String(body.notes ?? "").trim() : (existing.notes ?? "");
    const nextStatus =
      body.status !== undefined && String(body.status).trim()
        ? String(body.status).trim()
        : nextPressure > 6.0 || nextDuration > 300
        ? "Flagged"
        : existing.status === "Flagged"
        ? "Verified"
        : existing.status;

    const nextRevision = (existing.revision ?? 1) + 1;
    const now = new Date().toISOString();

    const { data: updated, error: updateError } = await supabase
      .from("irrigation_logs")
      .update({
        log_date: nextDate,
        sector: nextSector,
        valve_id: nextValveId,
        duration_mins: nextDuration,
        pressure_bar: nextPressure,
        operator_name: nextOperator,
        notes: nextNotes,
        status: nextStatus,
        revision: nextRevision,
        updated_at: now,
      })
      .eq("id", targetId)
      .select("*")
      .single();

    if (updateError || !updated) {
      return NextResponse.json(
        { error: toFriendlyCloudError(updateError) },
        { status: 500 }
      );
    }

    const diffs: string[] = [];
    if (existing.sector !== updated.sector) {
      diffs.push(`sector ${existing.sector} -> ${updated.sector}`);
    }
    if (existing.valve_id !== updated.valve_id) {
      diffs.push(`valve ${existing.valve_id} -> ${updated.valve_id}`);
    }
    if (Number(existing.duration_mins) !== Number(updated.duration_mins)) {
      diffs.push(`duration ${existing.duration_mins} mins -> ${updated.duration_mins} mins`);
    }
    if (Number(existing.pressure_bar) !== Number(updated.pressure_bar)) {
      diffs.push(`pressure ${existing.pressure_bar} bar -> ${updated.pressure_bar} bar`);
    }
    if (existing.log_date !== updated.log_date) {
      diffs.push(`date ${existing.log_date} -> ${updated.log_date}`);
    }
    if ((existing.notes ?? "") !== (updated.notes ?? "")) {
      diffs.push(`notes updated`);
    }
    if (existing.operator_name !== updated.operator_name) {
      diffs.push(`operator ${existing.operator_name} -> ${updated.operator_name}`);
    }

    const actorName =
      String(body.actor_name ?? nextOperator ?? "Field Operator").trim() || "Field Operator";
    const summary =
      diffs.length > 0
        ? `Updated ${updated.sector}, ${updated.valve_id}: ${diffs.join(", ")} (v${updated.revision})`
        : `Updated ${updated.sector}, ${updated.valve_id} (v${updated.revision})`;

    const { data: auditEntry, error: auditError } = await supabase
      .from("audit_trail")
      .insert({
        log_id: updated.id,
        action_type: "UPDATED",
        actor_name: actorName,
        summary,
        before_data: existing,
        after_data: updated,
      })
      .select("*")
      .single();

    if (auditError) {
      console.error("Audit log insert warning:", auditError.message);
    }

    return NextResponse.json({ log: updated, audit: auditEntry ?? null });
  } catch {
    return NextResponse.json(
      { error: "Unable to process irrigation log update." },
      { status: 400 }
    );
  }
}
