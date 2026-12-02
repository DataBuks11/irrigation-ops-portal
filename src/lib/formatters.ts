import type { TaskReminder } from "@/types/irrigation";

export function getTodayDateIST(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function formatDisplayDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) return dateStr;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day));
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "-";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(parsed);
}

export function formatTimeOnly(iso: string | null | undefined): string {
  if (!iso) return "-";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(parsed);
}

export function sanitizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) {
    return `91${digits}`;
  }
  if (digits.startsWith("0") && digits.length === 11) {
    return `91${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppReminderMessage(reminder: TaskReminder): string {
  return [
    "IRRIGATION OPS PORTAL - TASK REMINDER",
    "-------------------------------------",
    `Task: ${reminder.title}`,
    `Sector: ${reminder.sector}`,
    `Scheduled Time: ${reminder.scheduled_time}`,
    `Assigned To: ${reminder.assigned_to}`,
    "",
    "Please confirm valve start and pressure reading in the Irrigation Ops Portal once completed.",
  ].join("\n");
}

const DISALLOWED_TERMS_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bsupabase\b/gi, "Cloud Storage"],
  [/\bpostgresql\b/gi, "Cloud Storage"],
  [/\bpostgres\b/gi, "Cloud Storage"],
  [/\bvercel\b/gi, "Cloud Hosting"],
  [/\bgemini\b/gi, "Smart Assistant"],
  [/\bopenai\b/gi, "Smart Assistant"],
  [/\bclaude\b/gi, "Smart Assistant"],
  [/\bdeepseek\b/gi, "Smart Assistant"],
  [/\btoken\s*harbor\b/gi, "Smart Assistant"],
  [/\bllms?\b/gi, "Smart Assistant"],
  [/\bapis?\b/gi, "service"],
];

export function sanitizeAssistantText(input: string): string {
  let clean = input;
  for (const [pattern, replacement] of DISALLOWED_TERMS_REPLACEMENTS) {
    clean = clean.replace(pattern, replacement);
  }
  // Strip emoji/pictographs so zero emojis render in UI
  clean = clean.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "").replace(/\s{2,}/g, " ").trim();
  return clean;
}
