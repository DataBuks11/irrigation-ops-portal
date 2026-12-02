import { NextResponse } from "next/server";
import {
  CLOUD_NOT_CONFIGURED_MESSAGE,
  getSupabaseServerClient,
  toFriendlyCloudError,
} from "@/lib/supabase";
import { getTodayDateIST, sanitizeAssistantText } from "@/lib/formatters";
import type {
  AssistantIntent,
  AssistantResponsePayload,
  ChatAttachment,
  ChatMessage,
  IrrigationLog,
  ProposedRecord,
} from "@/types/irrigation";

export const dynamic = "force-dynamic";

const CONFIRMATION_QUESTION =
  "Does this look right? Would you like me to save this to Cloud Storage, or should I change or add anything else?";

const VALID_INTENTS: AssistantIntent[] = [
  "ASK_CLARIFICATION",
  "CONFIRM_CREATE",
  "CONFIRM_UPDATE",
  "ANSWER_QUERY",
  "ANOMALY_WARNING",
];

const DEFAULT_GATEWAY_URL = "https://tokenharbor.ai/v1";
const DEFAULT_DEEPSEEK_MODEL = "deepseek-v4.1-flash:free";

interface IncomingChatRequest {
  messages?: ChatMessage[];
  activeOperator?: string;
  language?: string;
}

type OpenAIContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

interface OpenAIMessage {
  role: "system" | "user" | "assistant";
  content: string | OpenAIContentPart[];
}

function buildLiveSummary(logs: IrrigationLog[], todayDate: string) {
  const bySectorToday: Record<string, { runs: number; totalMins: number; avgPressure: number }> = {};
  const bySectorAll: Record<string, { runs: number; totalMins: number; avgPressure: number }> = {};

  for (const row of logs) {
    const sector = row.sector || "Unspecified";
    if (!bySectorAll[sector]) {
      bySectorAll[sector] = { runs: 0, totalMins: 0, avgPressure: 0 };
    }
    bySectorAll[sector].runs += 1;
    bySectorAll[sector].totalMins += Number(row.duration_mins) || 0;
    bySectorAll[sector].avgPressure += Number(row.pressure_bar) || 0;

    if (row.log_date === todayDate) {
      if (!bySectorToday[sector]) {
        bySectorToday[sector] = { runs: 0, totalMins: 0, avgPressure: 0 };
      }
      bySectorToday[sector].runs += 1;
      bySectorToday[sector].totalMins += Number(row.duration_mins) || 0;
      bySectorToday[sector].avgPressure += Number(row.pressure_bar) || 0;
    }
  }

  for (const key of Object.keys(bySectorAll)) {
    bySectorAll[key].avgPressure = Number(
      (bySectorAll[key].avgPressure / bySectorAll[key].runs).toFixed(2)
    );
  }
  for (const key of Object.keys(bySectorToday)) {
    bySectorToday[key].avgPressure = Number(
      (bySectorToday[key].avgPressure / bySectorToday[key].runs).toFixed(2)
    );
  }

  return {
    todayDate,
    totalLogsLoaded: logs.length,
    todayBySector: bySectorToday,
    allLoadedBySector: bySectorAll,
  };
}

function userExplicitlyConfirmedAnomaly(messages: ChatMessage[]): boolean {
  if (messages.length < 2) return false;
  const lastUser = messages[messages.length - 1];
  const prevAssistant = [...messages]
    .slice(0, -1)
    .reverse()
    .find((m) => m.role === "assistant");

  if (!prevAssistant || prevAssistant.structured?.intent !== "ANOMALY_WARNING") {
    return false;
  }
  const text = lastUser.content.toLowerCase();
  return /\b(yes|keep|actual|correct|intentional|confirmed|proceed|sure|save it|haan|sahi hai)\b/.test(
    text
  );
}

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  const stripped = trimmed
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  try {
    return JSON.parse(stripped) as Record<string, unknown>;
  } catch {
    const start = stripped.indexOf("{");
    const end = stripped.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(stripped.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function normalizePayload(
  raw: Record<string, unknown>,
  logs: IrrigationLog[],
  todayDate: string,
  activeOperator: string,
  messages: ChatMessage[]
): AssistantResponsePayload {
  const logMap = new Map(logs.map((row) => [row.id, row]));

  let intent: AssistantIntent = VALID_INTENTS.includes(raw.intent as AssistantIntent)
    ? (raw.intent as AssistantIntent)
    : "ASK_CLARIFICATION";

  let reply = sanitizeAssistantText(String(raw.reply ?? "").trim());
  if (!reply) {
    reply = "Could you please share the sector, valve, duration, and pressure details?";
  }

  const rawHighlights = Array.isArray(raw.highlighted_log_ids)
    ? raw.highlighted_log_ids.map((v) => String(v))
    : [];
  let highlightedIds = rawHighlights.filter((id) => logMap.has(id));

  const rawProposed =
    raw.proposed_record && typeof raw.proposed_record === "object"
      ? (raw.proposed_record as Record<string, unknown>)
      : null;

  let proposedRecord: ProposedRecord | null = rawProposed
    ? {
        log_id: rawProposed.log_id ? String(rawProposed.log_id) : null,
        log_date: String(rawProposed.log_date ?? "").trim() || todayDate,
        sector: rawProposed.sector ? String(rawProposed.sector).trim() : null,
        valve_id: rawProposed.valve_id ? String(rawProposed.valve_id).trim() : null,
        duration_mins:
          rawProposed.duration_mins !== null &&
          rawProposed.duration_mins !== undefined &&
          Number.isFinite(Number(rawProposed.duration_mins))
            ? Math.round(Number(rawProposed.duration_mins))
            : null,
        pressure_bar:
          rawProposed.pressure_bar !== null &&
          rawProposed.pressure_bar !== undefined &&
          Number.isFinite(Number(rawProposed.pressure_bar))
            ? Number(Number(rawProposed.pressure_bar).toFixed(2))
            : null,
        operator_name:
          String(rawProposed.operator_name ?? "").trim() || activeOperator || "Field Operator",
        notes: String(rawProposed.notes ?? "").trim(),
      }
    : null;

  let beforeRecord: Partial<IrrigationLog> | null = null;
  const anomalyConfirmed = userExplicitlyConfirmedAnomaly(messages);

  if (intent === "CONFIRM_CREATE") {
    if (!proposedRecord) {
      intent = "ASK_CLARIFICATION";
    } else {
      const missing: string[] = [];
      if (!proposedRecord.sector) missing.push("sector");
      if (!proposedRecord.valve_id) missing.push("valve");
      if (!proposedRecord.duration_mins || proposedRecord.duration_mins <= 0)
        missing.push("duration in minutes");
      if (!proposedRecord.pressure_bar || proposedRecord.pressure_bar <= 0)
        missing.push("pressure in bar");

      if (missing.length > 0) {
        intent = "ASK_CLARIFICATION";
        proposedRecord = null;
        reply = `Could you please provide the ${missing.join(" and ")} for this irrigation run?`;
      } else if (
        !anomalyConfirmed &&
        ((proposedRecord.pressure_bar ?? 0) > 6.0 || (proposedRecord.duration_mins ?? 0) > 300)
      ) {
        intent = "ANOMALY_WARNING";
        if ((proposedRecord.pressure_bar ?? 0) > 6.0) {
          const p = proposedRecord.pressure_bar!;
          const swapped = Number(p.toFixed(1).split("").reverse().join(""));
          const suggestion =
            Number.isFinite(swapped) && swapped > 0 && swapped <= 6
              ? ` — did you mean ${swapped} bar?`
              : " — please double-check this pressure reading.";
          reply = `${p} bar looks unusually high for normal irrigation${suggestion} Please reply with the corrected pressure or confirm if this reading is intentional.`;
        } else {
          const d = proposedRecord.duration_mins!;
          reply = `${d} mins looks unusually long for a single valve run. Please confirm if this duration is accurate or reply with the corrected minutes.`;
        }
        proposedRecord = null;
      } else {
        proposedRecord.log_id = null;
        if (!reply.includes("Does this look right?")) {
          reply = `${reply} ${CONFIRMATION_QUESTION}`.trim();
        }
      }
    }
  } else if (intent === "CONFIRM_UPDATE") {
    if (!proposedRecord) {
      intent = "ASK_CLARIFICATION";
      reply = "Which irrigation log entry would you like to update?";
    } else {
      let targetRow = proposedRecord.log_id ? logMap.get(proposedRecord.log_id) : undefined;

      if (!targetRow && proposedRecord.sector && proposedRecord.valve_id) {
        const sectorNorm = proposedRecord.sector.toLowerCase();
        const valveNorm = proposedRecord.valve_id.toLowerCase();
        targetRow = logs.find(
          (row) =>
            row.sector.toLowerCase() === sectorNorm &&
            row.valve_id.toLowerCase() === valveNorm
        );
      }

      if (!targetRow) {
        intent = "ASK_CLARIFICATION";
        proposedRecord = null;
        reply =
          "I could not find a matching entry in Cloud Storage to update. Please check the sector and valve name, or tell me if you want to log a new run instead.";
      } else {
        proposedRecord = {
          log_id: targetRow.id,
          log_date: proposedRecord.log_date || targetRow.log_date,
          sector: proposedRecord.sector || targetRow.sector,
          valve_id: proposedRecord.valve_id || targetRow.valve_id,
          duration_mins:
            proposedRecord.duration_mins && proposedRecord.duration_mins > 0
              ? proposedRecord.duration_mins
              : targetRow.duration_mins,
          pressure_bar:
            proposedRecord.pressure_bar && proposedRecord.pressure_bar > 0
              ? proposedRecord.pressure_bar
              : Number(targetRow.pressure_bar),
          operator_name: proposedRecord.operator_name || targetRow.operator_name,
          notes:
            proposedRecord.notes !== undefined && proposedRecord.notes !== ""
              ? proposedRecord.notes
              : targetRow.notes ?? "",
        };

        if (
          !anomalyConfirmed &&
          ((proposedRecord.pressure_bar ?? 0) > 6.0 || (proposedRecord.duration_mins ?? 0) > 300)
        ) {
          intent = "ANOMALY_WARNING";
          if ((proposedRecord.pressure_bar ?? 0) > 6.0) {
            reply = `${proposedRecord.pressure_bar} bar looks unusually high. Please reply with the corrected value or confirm if this reading is intentional.`;
          } else {
            reply = `${proposedRecord.duration_mins} mins looks unusually long. Please reply with the corrected duration or confirm if this is intentional.`;
          }
          proposedRecord = null;
          beforeRecord = null;
        } else {
          beforeRecord = {
            id: targetRow.id,
            log_date: targetRow.log_date,
            sector: targetRow.sector,
            valve_id: targetRow.valve_id,
            duration_mins: targetRow.duration_mins,
            pressure_bar: Number(targetRow.pressure_bar),
            operator_name: targetRow.operator_name,
            notes: targetRow.notes ?? "",
            revision: targetRow.revision,
          };
          highlightedIds = Array.from(new Set([targetRow.id, ...highlightedIds]));
          if (!reply.includes("Does this look right?")) {
            reply = `${reply} ${CONFIRMATION_QUESTION}`.trim();
          }
        }
      }
    }
  } else if (intent === "ASK_CLARIFICATION" || intent === "ANOMALY_WARNING") {
    proposedRecord = null;
    beforeRecord = null;
  } else if (intent === "ANSWER_QUERY") {
    proposedRecord = null;
    beforeRecord = null;
  }

  return {
    reply,
    intent,
    highlighted_log_ids: highlightedIds,
    proposed_record: proposedRecord,
    before_record: beforeRecord,
  };
}

function buildAttachmentText(attachments: ChatAttachment[] | undefined): string {
  if (!attachments || attachments.length === 0) return "";
  const blocks: string[] = [];
  for (const att of attachments) {
    if (att.extractedText) {
      blocks.push(`[Uploaded ${att.kind}: ${att.name}]\n${att.extractedText}`);
    } else if (att.kind === "image") {
      blocks.push(`[Uploaded image: ${att.name}]`);
    }
  }
  return blocks.join("\n\n");
}

function formatOpenAIMessages(
  rawMessages: ChatMessage[],
  systemPrompt: string
): OpenAIMessage[] {
  const firstUserIdx = rawMessages.findIndex((m) => m.role === "user");
  const relevantHistory = firstUserIdx >= 0 ? rawMessages.slice(firstUserIdx) : rawMessages;

  const formatted: OpenAIMessage[] = [{ role: "system", content: systemPrompt }];

  for (let idx = 0; idx < relevantHistory.length; idx += 1) {
    const msg = relevantHistory[idx];
    const role: "user" | "assistant" = msg.role === "assistant" ? "assistant" : "user";

    if (role === "assistant") {
      const assistantText = msg.structured
        ? JSON.stringify({
            reply: msg.content,
            intent: msg.structured.intent,
            proposed_record: msg.structured.proposed_record,
            before_record: msg.structured.before_record,
          })
        : msg.content;

      const prev = formatted[formatted.length - 1];
      if (prev && prev.role === "assistant" && typeof prev.content === "string") {
        prev.content = `${prev.content}\n${assistantText}`;
      } else {
        formatted.push({ role: "assistant", content: assistantText });
      }
      continue;
    }

    const attachmentText = buildAttachmentText(msg.attachments);
    const combinedText = [msg.content, attachmentText].filter(Boolean).join("\n\n");
    const imageAttachments = (msg.attachments ?? [])
      .filter((a) => a.kind === "image" && Boolean(a.imageDataUrl))
      .slice(0, 3);

    if (imageAttachments.length > 0) {
      const parts: OpenAIContentPart[] = [
        {
          type: "text",
          text:
            combinedText ||
            "Please examine this uploaded image and extract any irrigation log details.",
        },
        ...imageAttachments.map((img) => ({
          type: "image_url" as const,
          image_url: { url: img.imageDataUrl! },
        })),
      ];
      formatted.push({ role: "user", content: parts });
    } else {
      const prev = formatted[formatted.length - 1];
      if (prev && prev.role === "user" && typeof prev.content === "string") {
        prev.content = `${prev.content}\n${combinedText}`;
      } else {
        formatted.push({ role: "user", content: combinedText });
      }
    }
  }

  return formatted;
}

async function callDeepSeekV41Flash(
  apiKey: string,
  baseUrl: string,
  model: string,
  messages: OpenAIMessage[]
): Promise<{ ok: boolean; rawText: string }> {
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;

  const attempt = async (selectedModel: string) =>
    fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: selectedModel,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages,
      }),
    });

  let response = await attempt(model);
  if (response.status === 402 && !model.endsWith(":free")) {
    response = await attempt(`${model}:free`);
  }

  if (!response.ok) {
    return { ok: false, rawText: "" };
  }

  const json = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string;
      };
    }>;
  };

  return {
    ok: true,
    rawText: json.choices?.[0]?.message?.content ?? "",
  };
}

async function callGeminiFallbackAssistant(
  apiKey: string,
  systemPrompt: string,
  rawMessages: ChatMessage[]
): Promise<{ ok: boolean; rawText: string }> {
  const firstUserIdx = rawMessages.findIndex((m) => m.role === "user");
  const relevantHistory = firstUserIdx >= 0 ? rawMessages.slice(firstUserIdx) : rawMessages;

  const contents: Array<{
    role: "user" | "model";
    parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>;
  }> = [];

  for (const msg of relevantHistory) {
    const role: "user" | "model" = msg.role === "assistant" ? "model" : "user";
    const attachmentText = buildAttachmentText(msg.attachments);
    const text =
      msg.role === "assistant" && msg.structured
        ? JSON.stringify({
            reply: msg.content,
            intent: msg.structured.intent,
            proposed_record: msg.structured.proposed_record,
            before_record: msg.structured.before_record,
          })
        : [msg.content, attachmentText].filter(Boolean).join("\n\n");

    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [
      { text },
    ];

    for (const att of msg.attachments ?? []) {
      if (att.kind === "image" && att.imageDataUrl) {
        const match = /^data:([^;]+);base64,(.+)$/.exec(att.imageDataUrl);
        if (match) {
          parts.push({
            inlineData: { mimeType: match[1], data: match[2] },
          });
        }
      }
    }

    contents.push({ role, parts });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents,
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    }),
  });

  if (!response.ok) {
    return { ok: false, rawText: "" };
  }

  const json = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };

  return {
    ok: true,
    rawText: json.candidates?.[0]?.content?.parts?.[0]?.text ?? "",
  };
}

export async function POST(request: Request) {
  const llmApiKey = (
    process.env.LLM_API_KEY ||
    process.env.DEEPSEEK_API_KEY ||
    ""
  ).trim();
  const geminiApiKey = (process.env.GEMINI_API_KEY || "").trim();

  const effectiveGatewayKey =
    llmApiKey && !llmApiKey.includes("your-llm-api-key")
      ? llmApiKey
      : geminiApiKey.startsWith("thk_live_")
      ? geminiApiKey
      : "";

  const effectiveGeminiKey =
    !effectiveGatewayKey &&
    geminiApiKey &&
    !geminiApiKey.includes("your-gemini-api-key") &&
    !geminiApiKey.startsWith("thk_live_")
      ? geminiApiKey
      : "";

  if (!effectiveGatewayKey && !effectiveGeminiKey) {
    return NextResponse.json(
      {
        error:
          "Smart Assistant is not configured yet. Please add your assistant connection key in the environment configuration.",
      },
      { status: 503 }
    );
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: CLOUD_NOT_CONFIGURED_MESSAGE }, { status: 503 });
  }

  try {
    const body = (await request.json()) as IncomingChatRequest;
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const activeOperator = String(body.activeOperator ?? "Field Operator").trim() || "Field Operator";
    const language = body.language === "hi-IN" ? "Hindi-Hinglish" : "English (India)";

    if (rawMessages.length === 0) {
      return NextResponse.json(
        { error: "Please enter a message, speak, or attach a file first." },
        { status: 400 }
      );
    }

    const { data: logsData, error: logsError } = await supabase
      .from("irrigation_logs")
      .select("*")
      .order("log_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50);

    if (logsError) {
      return NextResponse.json({ error: toFriendlyCloudError(logsError) }, { status: 500 });
    }

    const logs = (logsData ?? []) as IrrigationLog[];
    const todayDate = getTodayDateIST();
    const summary = buildLiveSummary(logs, todayDate);

    const systemPrompt = `You are the "Smart Assistant" inside Irrigation Ops Portal, helping field operators and farm supervisors log daily irrigation runs, edit existing log entries, extract data from uploaded field photos/spreadsheets, and answer questions from live records in Cloud Storage.

STRICT NON-DISCLOSURE & STYLE RULES:
1. NEVER mention "Supabase", "Vercel", "Gemini", "OpenAI", "Claude", "LLM", "API", "PostgreSQL", "SQL", "DeepSeek", "Token Harbor", or any technical/vendor/developer name. Refer to the storage layer strictly as "Cloud Storage".
2. NEVER use emojis anywhere in your response.
3. Speak in concise, warm, plain business English (even when the user speaks in Hindi or Hinglish, understand their Hindi/Hinglish numbers, sectors, valves, and units effortlessly, and reply clearly in plain English).
4. Active Operator currently signed in: "${activeOperator}"
5. Current browser speech language mode: "${language}"
6. Today's IST Date (YYYY-MM-DD): "${todayDate}"

LIVE CLOUD STORAGE SUMMARY (calculated accurately from the latest 50 records):
${JSON.stringify(summary)}

LATEST 50 IRRIGATION LOGS FROM CLOUD STORAGE (newest first):
${JSON.stringify(logs)}

REQUIRED STRICT JSON OUTPUT SCHEMA:
Return ONLY valid JSON matching this exact structure:
{
  "reply": "Friendly, concise plain-English response to the operator",
  "intent": "ASK_CLARIFICATION | CONFIRM_CREATE | CONFIRM_UPDATE | ANSWER_QUERY | ANOMALY_WARNING",
  "highlighted_log_ids": ["uuid"],
  "proposed_record": {
    "log_id": "optional-uuid-for-update-or-null",
    "log_date": "YYYY-MM-DD",
    "sector": "Sector A",
    "valve_id": "Valve 2",
    "duration_mins": 40,
    "pressure_bar": 2.4,
    "operator_name": "${activeOperator}",
    "notes": ""
  },
  "before_record": null
}

OPERATING RULES:
1. UPLOADED IMAGES & FILES:
   The operator may attach a photo (e.g., pressure gauge, valve timer, handwritten register, screenshot) or a spreadsheet/text file (.xlsx, .csv, .txt).
   - CRITICAL GROUNDING RULE FOR IMAGES: Report ONLY numbers, labels, or text that are literally and clearly legible inside the image pixels. NEVER guess, infer, or invent readings from the filename or from prompt instructions. If an image has no readable text, dial numbers, or irrigation data (or is blank/solid color/blurry), set "intent": "ASK_CLARIFICATION", state clearly that no readable values were visible in the uploaded image, and ask the operator to share a clearer photo or provide the sector, valve, duration, and pressure.
   - If a photo or single-row slip clearly shows sector, valve, duration, and pressure (and values are within normal bounds), prepare a "CONFIRM_CREATE" draft with those extracted values.
   - If only partial details are clearly visible in an image (e.g., only a numeric gauge dial without sector or valve), mention ONLY the exact visible reading and set "intent": "ASK_CLARIFICATION" asking ONLY for the missing fields.
   - If a spreadsheet or log document is uploaded for extraction, analysis, or comparison against Cloud Storage, parse accurately and return "CONFIRM_CREATE" (for a single new log entry) or "ANSWER_QUERY" (for multi-row summaries/comparisons, highlighting matching Cloud Storage rows if relevant).

2. MISSING INFORMATION RULE (for new entries):
   A new log requires all 4 core values: sector (normalized like "Sector A", "Sector B", "Sector C"), valve_id (normalized like "Valve 1", "Valve 2"), duration_mins (positive number), and pressure_bar (positive number).
   Combine information across earlier turns in the conversation if the user is replying to a previous follow-up question.
   If any of those 4 fields is missing, set "intent": "ASK_CLARIFICATION", "proposed_record": null, "before_record": null, "highlighted_log_ids": [], and ask ONLY for the missing detail(s).
   Default log_date to "${todayDate}" and operator_name to "${activeOperator}" unless the operator explicitly specifies another date or operator.

3. TYPO / ANOMALY GUARDRAIL:
   If pressure_bar > 6.0 OR duration_mins > 300 (unless the operator explicitly confirmed in the very latest message that the unusual reading is intentional after already seeing an anomaly warning), set "intent": "ANOMALY_WARNING", "proposed_record": null, and politely flag that the value looks unusually high (for example: "9.2 bar looks unusually high — did you mean 2.9 bar?").

4. MANDATORY PRE-SAVE CONFIRMATION:
   Whenever all fields for a new log are complete and valid, set "intent": "CONFIRM_CREATE".
   Whenever the operator wants to modify/edit an existing entry (e.g., "Change Sector B Valve 2 duration to 45 mins"), find the most recent matching row in the 50 live logs, set "intent": "CONFIRM_UPDATE", put that row's exact UUID in "proposed_record.log_id" and in "highlighted_log_ids", put the existing row object in "before_record", and put the updated fields in "proposed_record".
   If no matching entry exists to update, set "intent": "ASK_CLARIFICATION" and politely explain that no matching entry was found in Cloud Storage.
   For BOTH "CONFIRM_CREATE" and "CONFIRM_UPDATE", your "reply" MUST include the exact question:
   "${CONFIRMATION_QUESTION}"

5. TWO-WAY SHEET Q&A:
   For analytical or status questions (e.g., "How long did Sector B run today?", "How many valves ran in Sector A?", "Show Sector C pressure"), calculate exact sums/counts/averages strictly from the live records above, set "intent": "ANSWER_QUERY", "proposed_record": null, "before_record": null, and include the UUIDs of every matching row in "highlighted_log_ids".
   If a query asks about "today", match log_date === "${todayDate}". If today has 0 matching runs, clearly state 0 mins for today (and optionally mention the most recent matching historical run if one exists, highlighting any relevant rows only if directly referenced).`;

    const modelResult = effectiveGatewayKey
      ? await callDeepSeekV41Flash(
          effectiveGatewayKey,
          (process.env.LLM_BASE_URL || DEFAULT_GATEWAY_URL).trim(),
          (process.env.LLM_MODEL || DEFAULT_DEEPSEEK_MODEL).trim(),
          formatOpenAIMessages(rawMessages, systemPrompt)
        )
      : await callGeminiFallbackAssistant(effectiveGeminiKey, systemPrompt, rawMessages);

    if (!modelResult.ok) {
      return NextResponse.json(
        {
          error:
            "Smart Assistant is temporarily busy. Please try again in a moment or verify your connection key.",
        },
        { status: 502 }
      );
    }

    const parsed = extractJsonObject(modelResult.rawText);

    if (!parsed) {
      return NextResponse.json({
        payload: {
          reply:
            "I could not clearly read that request. Could you please repeat the sector, valve, duration, and pressure?",
          intent: "ASK_CLARIFICATION",
          highlighted_log_ids: [],
          proposed_record: null,
          before_record: null,
        } satisfies AssistantResponsePayload,
      });
    }

    const payload = normalizePayload(parsed, logs, todayDate, activeOperator, rawMessages);
    return NextResponse.json({ payload });
  } catch {
    return NextResponse.json(
      { error: "Smart Assistant could not process your request right now. Please try again." },
      { status: 500 }
    );
  }
}
