"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  Pencil,
  Send,
  Square,
  Table2,
  UserCheck,
  Volume2,
  X,
} from "lucide-react";
import type {
  AssistantLanguage,
  ChatMessage,
  ProposedRecord,
  TeamMember,
} from "@/types/irrigation";
import { formatDisplayDate } from "@/lib/formatters";

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionResultList {
  length: number;
  [index: number]: BrowserSpeechRecognitionResult;
}

interface BrowserSpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: BrowserSpeechRecognitionResultList;
}

interface BrowserSpeechRecognitionErrorEvent extends Event {
  error: string;
}

interface BrowserSpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: ((this: BrowserSpeechRecognition, ev: Event) => void) | null;
  onresult:
    | ((this: BrowserSpeechRecognition, ev: BrowserSpeechRecognitionEvent) => void)
    | null;
  onerror:
    | ((this: BrowserSpeechRecognition, ev: BrowserSpeechRecognitionErrorEvent) => void)
    | null;
  onend: ((this: BrowserSpeechRecognition, ev: Event) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

declare global {
  interface Window {
    SpeechRecognition?: BrowserSpeechRecognitionConstructor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
  }
}

const QUICK_DEMO_CHIPS = [
  "Sector A Valve 2 ran for 40 mins at 2.4 bar",
  "Log Sector C Valve 1 for 30 mins",
  "Change Sector B Valve 2 duration to 45 mins",
  "How long did Sector B run today?",
];

interface SmartAssistantPanelProps {
  messages: ChatMessage[];
  isSending: boolean;
  activeOperator: string;
  onActiveOperatorChange: (name: string) => void;
  teamMembers: TeamMember[];
  language: AssistantLanguage;
  onLanguageChange: (lang: AssistantLanguage) => void;
  onSendMessage: (text: string) => Promise<void>;
  onConfirmSave: (messageId: string, record: ProposedRecord, isUpdate: boolean) => Promise<void>;
  onRequestEdit: (messageId: string) => void;
  onJumpToLogbook?: () => void;
}

const emptySubscribe = () => () => {};
function getSpeechSupportSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}
function getSpeechSupportServerSnapshot(): boolean {
  return true;
}

export function SmartAssistantPanel({
  messages,
  isSending,
  activeOperator,
  onActiveOperatorChange,
  teamMembers,
  language,
  onLanguageChange,
  onSendMessage,
  onConfirmSave,
  onRequestEdit,
  onJumpToLogbook,
}: SmartAssistantPanelProps) {
  const [inputValue, setInputValue] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [speechBlockedFallback, setSpeechBlockedFallback] = useState(false);

  const browserHasSpeech = useSyncExternalStore(
    emptySubscribe,
    getSpeechSupportSnapshot,
    getSpeechSupportServerSnapshot
  );
  const speechSupported = browserHasSpeech && !speechBlockedFallback;

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const finalTranscriptRef = useRef("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const onSendRef = useRef(onSendMessage);

  useEffect(() => {
    onSendRef.current = onSendMessage;
  }, [onSendMessage]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending, interimTranscript]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore cleanup abort errors
        }
      }
    };
  }, []);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
    }
    setIsListening(false);
  };

  const handleMicToggle = () => {
    setVoiceNotice(null);

    if (isListening) {
      stopListening();
      return;
    }

    const RecognitionCtor =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : undefined;

    if (!RecognitionCtor) {
      setSpeechBlockedFallback(true);
      setVoiceNotice(
        "Voice input is not supported in this browser. Please type your irrigation update below."
      );
      inputRef.current?.focus();
      return;
    }

    try {
      const recognition = new RecognitionCtor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = language;
      finalTranscriptRef.current = "";

      recognition.onstart = () => {
        setIsListening(true);
        setInterimTranscript("");
      };

      recognition.onresult = (event) => {
        let interim = "";
        let finalText = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? "";
          if (result.isFinal) {
            finalText += text;
          } else {
            interim += text;
          }
        }
        if (finalText) {
          finalTranscriptRef.current = `${finalTranscriptRef.current} ${finalText}`.trim();
        }
        setInterimTranscript(interim.trim() || finalTranscriptRef.current);
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        setInterimTranscript("");
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setVoiceNotice(
            "Microphone permission was declined. You can enable microphone access in browser settings or type below."
          );
        } else if (event.error === "no-speech") {
          setVoiceNotice("No speech was detected. Tap the mic to try again or type below.");
        } else if (event.error !== "aborted") {
          setVoiceNotice("Voice recognition stopped unexpectedly. Please type or try again.");
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        const spoken = finalTranscriptRef.current.trim();
        setInterimTranscript("");
        finalTranscriptRef.current = "";
        if (spoken) {
          setInputValue("");
          void onSendRef.current(spoken);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceNotice(
        "Unable to start microphone right now. Please type your irrigation update below."
      );
      inputRef.current?.focus();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed || isSending) return;
    setInputValue("");
    await onSendMessage(trimmed);
  };

  const handleChipClick = async (chipText: string) => {
    if (isSending) return;
    setVoiceNotice(null);
    await onSendMessage(chipText);
  };

  const activeMembers = teamMembers.filter((m) => m.is_active);
  const operatorOptions =
    activeMembers.length > 0
      ? activeMembers.map((m) => m.name)
      : [activeOperator || "Field Operator"];

  return (
    <section className="flex h-[calc(100dvh-13.5rem)] min-h-[520px] flex-col overflow-hidden rounded-2xl border border-hairline bg-surface shadow-xs lg:h-[calc(100vh-8.25rem)]">
      {/* Assistant Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-hairline bg-paper/70 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-olive/10 text-olive">
            <MessageSquare className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-ink">Smart Assistant</h2>
            <p className="text-[11px] text-slate-muted">
              Speak or type updates and sheet questions
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Active Operator Selector */}
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface px-2.5 py-1 text-[11px] font-medium text-ink">
            <UserCheck className="h-3.5 w-3.5 text-olive" />
            <span className="sr-only">Active Operator</span>
            <select
              value={activeOperator}
              onChange={(e) => onActiveOperatorChange(e.target.value)}
              className="max-w-[125px] bg-transparent text-[11px] font-semibold text-ink focus:outline-none"
            >
              {operatorOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
              {!operatorOptions.includes(activeOperator) && activeOperator && (
                <option value={activeOperator}>{activeOperator}</option>
              )}
            </select>
          </label>

          {/* Language Toggle */}
          <div
            className="inline-flex items-center rounded-lg border border-hairline bg-surface p-0.5 text-[11px]"
            role="group"
            aria-label="Speech recognition language"
          >
            <Languages className="ml-1.5 mr-1 h-3.5 w-3.5 text-slate-muted" />
            <button
              type="button"
              onClick={() => onLanguageChange("en-IN")}
              className={`rounded-md px-2 py-1 font-semibold transition-colors ${
                language === "en-IN"
                  ? "bg-olive text-white"
                  : "text-slate-muted hover:text-ink"
              }`}
            >
              English (India)
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange("hi-IN")}
              className={`rounded-md px-2 py-1 font-semibold transition-colors ${
                language === "hi-IN"
                  ? "bg-olive text-white"
                  : "text-slate-muted hover:text-ink"
              }`}
            >
              Hindi-Hinglish
            </button>
          </div>
        </div>
      </div>

      {/* Conversation Stream */}
      <div
        ref={scrollRef}
        className="editorial-scroll flex-1 space-y-3.5 overflow-y-auto bg-paper/35 p-4"
      >
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const payload = msg.structured;
          const isConfirmCard =
            payload &&
            (payload.intent === "CONFIRM_CREATE" || payload.intent === "CONFIRM_UPDATE") &&
            payload.proposed_record;
          const isUpdateCard = payload?.intent === "CONFIRM_UPDATE";
          const isAnomaly = payload?.intent === "ANOMALY_WARNING";
          const isQueryMatch =
            payload?.intent === "ANSWER_QUERY" && payload.highlighted_log_ids.length > 0;

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[88%] ${
                  isUser
                    ? "rounded-br-sm bg-olive text-white shadow-xs"
                    : isAnomaly
                    ? "rounded-bl-sm border border-terracotta/35 bg-surface text-ink shadow-xs"
                    : "rounded-bl-sm border border-hairline bg-surface text-ink shadow-xs"
                }`}
              >
                {isAnomaly && (
                  <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full bg-terracotta/10 px-2.5 py-0.5 text-[11px] font-semibold text-terracotta">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>Reading Anomaly Check</span>
                  </div>
                )}

                <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">
                  {msg.content}
                </p>

                {isQueryMatch && (
                  <button
                    type="button"
                    onClick={() => onJumpToLogbook?.()}
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-olive/20 bg-olive/5 px-2.5 py-1 text-[11px] font-semibold text-olive transition-colors hover:bg-olive/10"
                  >
                    <Table2 className="h-3.5 w-3.5" />
                    <span>
                      Highlighted {payload.highlighted_log_ids.length} matching{" "}
                      {payload.highlighted_log_ids.length === 1 ? "entry" : "entries"} in Live
                      Logbook
                    </span>
                  </button>
                )}

                {/* Confirmation Card (Create or Before -> After Update) */}
                {isConfirmCard && payload.proposed_record && (
                  <ConfirmationCard
                    proposed={payload.proposed_record}
                    beforeRecord={payload.before_record}
                    isUpdate={Boolean(isUpdateCard)}
                    isSaved={Boolean(msg.isSaved)}
                    isSaving={Boolean(msg.isSaving)}
                    isDismissed={Boolean(msg.isDismissed)}
                    savedStatusText={msg.savedStatusText}
                    onConfirm={() =>
                      void onConfirmSave(
                        msg.id,
                        payload.proposed_record!,
                        Boolean(isUpdateCard)
                      )
                    }
                    onMakeChange={() => {
                      onRequestEdit(msg.id);
                      inputRef.current?.focus();
                    }}
                  />
                )}
              </div>

              <span className="mt-1 px-1 font-mono text-[10px] text-slate-muted">
                {isUser ? activeOperator : "Smart Assistant"} · {msg.timestamp}
              </span>
            </div>
          );
        })}

        {isSending && (
          <div className="flex items-start">
            <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-hairline bg-surface px-3.5 py-2.5 text-xs font-medium text-slate-muted shadow-xs">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-olive" />
              <span>Checking Live Cloud Logbook...</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Interactive Dock */}
      <div className="border-t border-hairline bg-surface p-3 sm:p-3.5">
        {/* Listening Status Indicator */}
        {isListening && (
          <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-olive/30 bg-olive/5 px-3 py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-terracotta opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-terracotta" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-olive">
                  Listening ({language === "hi-IN" ? "Hindi-Hinglish" : "English (India)"})
                </p>
                <p className="truncate text-[11px] text-slate-muted">
                  {interimTranscript || "Speak clearly into your microphone..."}
                </p>
              </div>
            </div>
            <Volume2 className="h-4 w-4 shrink-0 animate-pulse text-olive" />
          </div>
        )}

        {/* Polite Voice Fallback Notice */}
        {voiceNotice && (
          <div className="mb-2.5 flex items-start justify-between gap-2 rounded-xl border border-terracotta/30 bg-terracotta/5 px-3 py-2 text-xs text-terracotta">
            <span>{voiceNotice}</span>
            <button
              type="button"
              onClick={() => setVoiceNotice(null)}
              aria-label="Dismiss notice"
              className="shrink-0 rounded p-0.5 hover:bg-terracotta/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* 4 One-Click Quick Demo Chips */}
        <div className="editorial-scroll mb-2.5 flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {QUICK_DEMO_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={isSending}
              onClick={() => void handleChipClick(chip)}
              className="shrink-0 rounded-full border border-hairline bg-paper px-3 py-1.5 text-[11px] font-medium text-ink transition-colors hover:border-olive/40 hover:bg-olive/5 hover:text-olive disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Voice Mic Button + Text Input + Send */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleMicToggle}
            disabled={isSending}
            aria-label={isListening ? "Stop voice input" : "Start voice input"}
            title={
              !speechSupported
                ? "Voice input unavailable in this browser"
                : isListening
                ? "Tap to stop listening"
                : "Tap to speak update"
            }
            className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border transition-all ${
              isListening
                ? "border-terracotta bg-terracotta text-white shadow-sm"
                : speechSupported
                ? "border-olive/25 bg-olive text-white shadow-xs hover:bg-olive-dark"
                : "border-hairline bg-paper text-slate-muted"
            } disabled:opacity-60`}
          >
            {isListening && (
              <span className="absolute -inset-1 animate-ping rounded-xl border border-terracotta/50" />
            )}
            {isListening ? (
              <Square className="h-4 w-4 fill-current" />
            ) : (
              <Mic className="h-5 w-5" />
            )}
          </button>

          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Type update or question..."
            disabled={isSending}
            className="h-12 min-w-0 flex-1 rounded-xl border border-hairline bg-paper px-3.5 text-sm text-ink placeholder:text-slate-muted/75 focus:border-olive focus:bg-surface focus:outline-none disabled:opacity-60"
          />

          <button
            type="submit"
            disabled={isSending || !inputValue.trim()}
            aria-label="Send message"
            className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-olive px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-olive-dark disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </section>
  );
}

interface ConfirmationCardProps {
  proposed: ProposedRecord;
  beforeRecord: Partial<Record<string, unknown>> | null;
  isUpdate: boolean;
  isSaved: boolean;
  isSaving: boolean;
  isDismissed: boolean;
  savedStatusText?: string;
  onConfirm: () => void;
  onMakeChange: () => void;
}

function ConfirmationCard({
  proposed,
  beforeRecord,
  isUpdate,
  isSaved,
  isSaving,
  isDismissed,
  savedStatusText,
  onConfirm,
  onMakeChange,
}: ConfirmationCardProps) {
  const diffRows: Array<{ label: string; before: string; after: string }> = [];

  if (isUpdate && beforeRecord) {
    const compareField = (
      label: string,
      beforeVal: unknown,
      afterVal: unknown,
      unit = ""
    ) => {
      const bStr = beforeVal !== null && beforeVal !== undefined && String(beforeVal) !== ""
        ? `${beforeVal}${unit}`
        : "-";
      const aStr = afterVal !== null && afterVal !== undefined && String(afterVal) !== ""
        ? `${afterVal}${unit}`
        : "-";
      if (String(beforeVal ?? "") !== String(afterVal ?? "")) {
        diffRows.push({ label, before: bStr, after: aStr });
      }
    };

    compareField("Date", beforeRecord.log_date, proposed.log_date);
    compareField("Sector", beforeRecord.sector, proposed.sector);
    compareField("Valve", beforeRecord.valve_id, proposed.valve_id);
    compareField("Duration", beforeRecord.duration_mins, proposed.duration_mins, " mins");
    compareField("Pressure", beforeRecord.pressure_bar, proposed.pressure_bar, " bar");
    compareField("Operator", beforeRecord.operator_name, proposed.operator_name);
    compareField("Notes", beforeRecord.notes ?? "", proposed.notes ?? "");
  }

  return (
    <div className="mt-3 rounded-xl border border-hairline bg-paper p-3 text-xs text-ink">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
            isUpdate
              ? "bg-terracotta/12 text-terracotta"
              : "bg-olive/10 text-olive"
          }`}
        >
          <ClipboardCheck className="h-3.5 w-3.5" />
          <span>{isUpdate ? "Proposed Record Update" : "New Entry Draft"}</span>
        </span>
        <span className="font-mono text-[11px] text-slate-muted">
          {formatDisplayDate(proposed.log_date)}
        </span>
      </div>

      {isUpdate && beforeRecord ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-hairline bg-surface px-2.5 py-1.5 text-[11px]">
            <span className="font-semibold text-ink">{proposed.sector}</span>
            <span className="text-slate-muted">·</span>
            <span className="font-mono font-semibold text-olive">{proposed.valve_id}</span>
            {beforeRecord.revision !== undefined && (
              <>
                <span className="text-slate-muted">·</span>
                <span className="font-mono text-slate-muted">
                  v{String(beforeRecord.revision)} {"->"} v{Number(beforeRecord.revision) + 1}
                </span>
              </>
            )}
          </div>

          {diffRows.length > 0 ? (
            <div className="space-y-1.5">
              {diffRows.map((diff) => (
                <div
                  key={diff.label}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline bg-surface px-2.5 py-1.5"
                >
                  <span className="text-[11px] font-medium text-slate-muted">
                    {diff.label}
                  </span>
                  <div className="flex items-center gap-1.5 font-mono text-[11px]">
                    <span className="rounded bg-terracotta/10 px-1.5 py-0.5 text-terracotta line-through">
                      {diff.before}
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-muted" />
                    <span className="rounded bg-olive/10 px-1.5 py-0.5 font-semibold text-olive">
                      {diff.after}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-slate-muted">
              No field differences detected yet.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 rounded-lg border border-hairline bg-surface p-2.5">
          <div>
            <span className="block text-[10px] uppercase tracking-wide text-slate-muted">
              Sector
            </span>
            <span className="font-semibold text-ink">{proposed.sector ?? "-"}</span>
          </div>
          <div>
            <span className="block text-[10px] uppercase tracking-wide text-slate-muted">
              Valve
            </span>
            <span className="font-mono font-semibold text-ink">
              {proposed.valve_id ?? "-"}
            </span>
          </div>
          <div>
            <span className="block text-[10px] uppercase tracking-wide text-slate-muted">
              Duration
            </span>
            <span className="font-mono font-semibold text-olive">
              {proposed.duration_mins ?? "-"} mins
            </span>
          </div>
          <div>
            <span className="block text-[10px] uppercase tracking-wide text-slate-muted">
              Pressure
            </span>
            <span className="font-mono font-semibold text-olive">
              {proposed.pressure_bar ?? "-"} bar
            </span>
          </div>
          <div>
            <span className="block text-[10px] uppercase tracking-wide text-slate-muted">
              Operator
            </span>
            <span className="font-medium text-ink">
              {proposed.operator_name ?? "Field Operator"}
            </span>
          </div>
          <div>
            <span className="block text-[10px] uppercase tracking-wide text-slate-muted">
              Notes
            </span>
            <span className="truncate font-medium text-ink">
              {proposed.notes || "None"}
            </span>
          </div>
        </div>
      )}

      {/* Action Footer */}
      {isSaved ? (
        <div className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-olive/25 bg-olive/10 px-3 py-2 text-xs font-semibold text-olive">
          <CheckCircle2 className="h-4 w-4" />
          <span>{savedStatusText || "Saved to Cloud Storage"}</span>
        </div>
      ) : isDismissed ? (
        <div className="mt-2.5 rounded-lg border border-hairline bg-surface px-3 py-1.5 text-center text-[11px] font-medium text-slate-muted">
          Draft paused for adjustments
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={onConfirm}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-olive px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-olive-dark disabled:opacity-60"
          >
            {isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            <span>{isSaving ? "Saving..." : "Confirm & Save"}</span>
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={onMakeChange}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 py-2 text-xs font-semibold text-ink transition-colors hover:border-terracotta/40 hover:text-terracotta disabled:opacity-60"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Make a Change</span>
          </button>
        </div>
      )}
    </div>
  );
}
