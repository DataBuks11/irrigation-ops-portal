"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  Paperclip,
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
  ChatAttachment,
  ChatMessage,
  ProposedRecord,
  TeamMember,
} from "@/types/irrigation";
import { formatFileSize, parseUploadedFile } from "@/lib/attachmentParser";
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
  onSendMessage: (text: string, attachments?: ChatAttachment[]) => Promise<void>;
  onConfirmSave: (messageId: string, record: ProposedRecord, isUpdate: boolean) => Promise<void>;
  onRequestEdit: (messageId: string) => void;
  onJumpToLogbook?: () => void;
}

const emptySubscribe = () => () => {};
function getVoiceSupportSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  const hasMediaRecorder =
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined";
  const hasBrowserSpeech = Boolean(
    window.SpeechRecognition || window.webkitSpeechRecognition
  );
  return hasMediaRecorder || hasBrowserSpeech;
}
function getVoiceSupportServerSnapshot(): boolean {
  return true;
}

function getPreferredAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
}

function formatRecordingSeconds(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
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
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [isParsingUpload, setIsParsingUpload] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [speechBlockedFallback, setSpeechBlockedFallback] = useState(false);

  const browserHasVoice = useSyncExternalStore(
    emptySubscribe,
    getVoiceSupportSnapshot,
    getVoiceSupportServerSnapshot
  );
  const voiceSupported = browserHasVoice && !speechBlockedFallback;

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finalTranscriptRef = useRef("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const onSendRef = useRef(onSendMessage);
  const languageRef = useRef(language);

  useEffect(() => {
    onSendRef.current = onSendMessage;
  }, [onSendMessage]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending, isTranscribing, interimTranscript, pendingAttachments.length]);

  const cleanupMediaRecorder = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (autoStopTimerRef.current) {
      clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cleanupMediaRecorder();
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
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupMediaRecorder();
      }
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
    }
    setIsListening(false);
  };

  const startBrowserSpeechFallback = () => {
    const RecognitionCtor =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : undefined;

    if (!RecognitionCtor) {
      setSpeechBlockedFallback(true);
      setVoiceNotice(
        "Voice input is not supported in this browser. Please type or upload your irrigation update below."
      );
      inputRef.current?.focus();
      return;
    }

    try {
      const recognition = new RecognitionCtor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = languageRef.current;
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

  const handleMicToggle = async () => {
    setVoiceNotice(null);

    if (isListening) {
      stopListening();
      return;
    }

    if (isTranscribing || isSending) return;

    const canRecord =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined";

    if (!canRecord) {
      startBrowserSpeechFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = getPreferredAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        cleanupMediaRecorder();
        setIsListening(false);
        setRecordingSeconds(0);
        setVoiceNotice("Voice recording encountered a microphone issue. Please try again or type below.");
      };

      recorder.onstop = async () => {
        const chunks = audioChunksRef.current;
        const activeMime = recorder.mimeType || mimeType || "audio/webm";
        cleanupMediaRecorder();
        setIsListening(false);
        setRecordingSeconds(0);

        if (chunks.length === 0) {
          setVoiceNotice("No audio captured. Tap the mic and speak clearly.");
          return;
        }

        const audioBlob = new Blob(chunks, { type: activeMime });
        if (audioBlob.size < 250) {
          setVoiceNotice("Recording was too short. Please hold or speak a bit longer.");
          return;
        }

        setIsTranscribing(true);
        try {
          const formData = new FormData();
          const ext = activeMime.includes("mp4")
            ? "m4a"
            : activeMime.includes("ogg")
            ? "ogg"
            : "webm";
          formData.append("audio", audioBlob, `voice-note.${ext}`);
          formData.append("language", languageRef.current);

          const res = await fetch("/api/transcribe", {
            method: "POST",
            body: formData,
          });
          const data = (await res.json()) as {
            transcript?: string;
            notice?: string;
            error?: string;
          };

          if (res.status === 503) {
            startBrowserSpeechFallback();
            return;
          }

          if (!res.ok) {
            setVoiceNotice(
              data.error || "Could not transcribe voice note. Please try again or type below."
            );
            return;
          }

          const transcript = (data.transcript || "").trim();
          if (!transcript) {
            setVoiceNotice(
              data.notice || "No clear speech detected. Tap the mic to try again or type below."
            );
            return;
          }

          setInputValue("");
          await onSendRef.current(transcript);
        } catch {
          setVoiceNotice("Unable to process voice note right now. Please try again or type below.");
        } finally {
          setIsTranscribing(false);
        }
      };

      setRecordingSeconds(0);
      setInterimTranscript("");
      setIsListening(true);
      recorder.start(250);

      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);

      autoStopTimerRef.current = setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
          stopListening();
        }
      }, 30000);
    } catch (err) {
      cleanupMediaRecorder();
      setIsListening(false);
      const errName = err instanceof Error ? err.name : "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        setVoiceNotice(
          "Microphone permission was declined. Please allow microphone access in browser settings or type below."
        );
      } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        setVoiceNotice(
          "No microphone was detected on this device. Please type or upload your log below."
        );
      } else {
        startBrowserSpeechFallback();
      }
    }
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    const fileArray = Array.from(files).slice(0, 3);
    if (fileArray.length === 0) return;

    setVoiceNotice(null);
    setIsParsingUpload(true);
    try {
      const parsed: ChatAttachment[] = [];
      for (const file of fileArray) {
        const attachment = await parseUploadedFile(file);
        parsed.push(attachment);
      }
      setPendingAttachments((prev) => [...prev, ...parsed].slice(0, 3));
      inputRef.current?.focus();
    } catch (err) {
      setVoiceNotice(
        err instanceof Error
          ? err.message
          : "Could not read the selected file. Please try another image or sheet."
      );
    } finally {
      setIsParsingUpload(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.kind === "file") {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      void handleFilesSelected(files);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFilesSelected(e.dataTransfer.files);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (
      (!trimmed && pendingAttachments.length === 0) ||
      isSending ||
      isTranscribing ||
      isParsingUpload
    ) {
      return;
    }

    const outgoingText =
      trimmed ||
      "Please read the attached file and extract or summarize the irrigation log details.";
    const outgoingAttachments = pendingAttachments;

    setInputValue("");
    setPendingAttachments([]);
    await onSendMessage(outgoingText, outgoingAttachments);
  };

  const handleChipClick = async (chipText: string) => {
    if (isSending || isTranscribing) return;
    setVoiceNotice(null);
    await onSendMessage(chipText);
  };

  const activeMembers = teamMembers.filter((m) => m.is_active);
  const operatorOptions =
    activeMembers.length > 0
      ? activeMembers.map((m) => m.name)
      : [activeOperator || "Field Operator"];

  return (
    <section
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
      className={`relative flex h-[calc(100dvh-14.5rem)] min-h-[540px] flex-col overflow-hidden rounded-[22px] border bg-surface shadow-[0_8px_30px_rgba(18,20,16,0.04)] transition-colors lg:h-[680px] ${
        isDraggingFile ? "border-olive ring-2 ring-lime/60" : "border-hairline"
      }`}
    >
      {/* Drag-and-Drop Overlay */}
      {isDraggingFile && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-pill/85 backdrop-blur-xs">
          <div className="rounded-[22px] border border-olive/30 bg-surface px-6 py-4 text-center shadow-lg">
            <Paperclip className="mx-auto mb-1.5 h-6 w-6 text-olive" />
            <p className="text-sm font-semibold text-ink">
              Drop gauge photo or log spreadsheet here
            </p>
            <p className="text-xs text-slate-muted">
              Supports JPG, PNG, WEBP, Excel (.xlsx), CSV, or TXT
            </p>
          </div>
        </div>
      )}

      {/* Assistant Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-hairline bg-paper/80 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-pill text-olive">
            <MessageSquare className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-[-0.02em] text-ink">
              Smart <em className="font-medium italic text-olive">Assistant</em>
            </h2>
            <p className="text-[11px] text-slate-muted">
              Voice, text, gauge photos &amp; sheet uploads
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Active Operator Selector */}
          <label className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-3 py-1 text-[11px] font-medium text-ink">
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
            className="inline-flex items-center rounded-full border border-hairline bg-surface p-0.5 text-[11px]"
            role="group"
            aria-label="Speech recognition language"
          >
            <Languages className="ml-2 mr-1 h-3.5 w-3.5 text-slate-muted" />
            <button
              type="button"
              onClick={() => onLanguageChange("en-IN")}
              className={`rounded-full px-2.5 py-1 font-semibold transition-colors ${
                language === "en-IN"
                  ? "bg-pill text-[#2c3a10]"
                  : "text-slate-muted hover:text-ink"
              }`}
            >
              English (India)
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange("hi-IN")}
              className={`rounded-full px-2.5 py-1 font-semibold transition-colors ${
                language === "hi-IN"
                  ? "bg-pill text-[#2c3a10]"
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
        className="editorial-scroll flex-1 space-y-3.5 overflow-y-auto bg-paper/45 p-4"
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
                className={`max-w-[92%] rounded-[20px] px-4 py-3 text-sm leading-relaxed sm:max-w-[88%] ${
                  isUser
                    ? "rounded-br-sm bg-olive text-[#f3f8e4] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_2px_8px_rgba(77,106,16,0.22)]"
                    : isAnomaly
                    ? "rounded-bl-sm border border-terracotta/35 bg-surface text-ink shadow-xs"
                    : "rounded-bl-sm border border-hairline bg-surface text-ink shadow-xs"
                }`}
              >
                {isAnomaly && (
                  <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-terracotta/12 px-2.5 py-0.5 text-[11px] font-semibold text-terracotta">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>Reading Anomaly Check</span>
                  </div>
                )}

                {/* User Message Attachments Preview */}
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-2">
                    {msg.attachments.map((att) =>
                      att.kind === "image" && att.previewUrl ? (
                        <div
                          key={att.id}
                          className="overflow-hidden rounded-xl border border-white/25 bg-black/10"
                        >
                          <Image
                            src={att.previewUrl}
                            alt={att.name}
                            width={180}
                            height={120}
                            className="max-h-32 w-auto object-cover"
                          />
                          <div className="px-2 py-1 text-[10px] font-medium opacity-90">
                            {att.name}
                          </div>
                        </div>
                      ) : (
                        <div
                          key={att.id}
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                            isUser
                              ? "bg-white/15 text-[#f3f8e4]"
                              : "bg-pill text-[#2c3a10]"
                          }`}
                        >
                          {att.kind === "spreadsheet" ? (
                            <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span className="max-w-[160px] truncate">{att.name}</span>
                        </div>
                      )
                    )}
                  </div>
                )}

                <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">
                  {msg.content}
                </p>

                {isQueryMatch && (
                  <button
                    type="button"
                    onClick={() => onJumpToLogbook?.()}
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-pill px-3 py-1 text-[11px] font-semibold text-[#2c3a10] transition-colors hover:bg-lime/55"
                  >
                    <Table2 className="h-3.5 w-3.5" />
                    <span>
                      Highlighted {payload.highlighted_log_ids.length} matching{" "}
                      {payload.highlighted_log_ids.length === 1 ? "entry" : "entries"} in Live
                      Logbook
                    </span>
                  </button>
                )}

                {/* Confirmation Card */}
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

              <span className="mt-1 px-1.5 font-mono text-[10px] text-slate-muted">
                {isUser ? activeOperator : "Smart Assistant"} · {msg.timestamp}
              </span>
            </div>
          );
        })}

        {(isTranscribing || isSending) && (
          <div className="flex items-start">
            <div className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface px-4 py-2 text-xs font-medium text-slate-muted shadow-xs">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-olive" />
              <span>
                {isTranscribing
                  ? "Transcribing voice note..."
                  : "Analyzing request with Live Cloud Logbook..."}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Interactive Dock */}
      <div className="border-t border-hairline bg-surface p-3.5">
        {/* Listening Status Indicator */}
        {isListening && (
          <div className="mb-2.5 flex items-center justify-between gap-2 rounded-[16px] bg-pill/85 px-3.5 py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-terracotta opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-terracotta" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#2c3a10]">
                  Listening ({language === "hi-IN" ? "Hindi-Hinglish" : "English (India)"}) ·{" "}
                  <span className="font-mono">
                    {formatRecordingSeconds(recordingSeconds)}
                  </span>
                </p>
                <p className="truncate text-[11px] text-slate-muted">
                  {interimTranscript || "Speak clearly, then tap Stop & Send..."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={stopListening}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-terracotta px-3 py-1 text-[11px] font-semibold text-white shadow-2xs hover:opacity-95"
            >
              <Volume2 className="h-3.5 w-3.5 animate-pulse" />
              <span>Stop &amp; Send</span>
            </button>
          </div>
        )}

        {/* Polite Voice / Upload Notice */}
        {voiceNotice && (
          <div className="mb-2.5 flex items-start justify-between gap-2 rounded-[16px] border border-terracotta/30 bg-terracotta/8 px-3.5 py-2 text-xs text-terracotta">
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

        {/* Queued Attachment Preview Strip */}
        {(pendingAttachments.length > 0 || isParsingUpload) && (
          <div className="mb-2.5 flex flex-wrap items-center gap-2 rounded-[16px] border border-hairline bg-paper/80 p-2">
            {isParsingUpload && (
              <span className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-olive">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Reading file...</span>
              </span>
            )}
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 rounded-xl border border-hairline bg-surface px-2.5 py-1.5 text-xs shadow-2xs"
              >
                {att.kind === "image" && att.previewUrl ? (
                  <Image
                    src={att.previewUrl}
                    alt={att.name}
                    width={32}
                    height={32}
                    className="h-8 w-8 rounded-lg object-cover"
                  />
                ) : att.kind === "spreadsheet" ? (
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-olive" />
                ) : (
                  <FileText className="h-4 w-4 shrink-0 text-olive" />
                )}
                <div className="min-w-0">
                  <p className="max-w-[140px] truncate font-semibold text-ink">
                    {att.name}
                  </p>
                  <p className="font-mono text-[10px] text-slate-muted">
                    {formatFileSize(att.sizeBytes)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveAttachment(att.id)}
                  aria-label={`Remove ${att.name}`}
                  className="rounded-full p-1 text-slate-muted hover:bg-paper hover:text-terracotta"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* 4 One-Click Quick Demo Chips */}
        <div className="editorial-scroll mb-2.5 flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {QUICK_DEMO_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={isSending || isTranscribing}
              onClick={() => void handleChipClick(chip)}
              className="shrink-0 rounded-full border border-hairline bg-paper px-3 py-1.5 text-[11px] font-medium text-[#2c3a10] transition-colors hover:border-lime hover:bg-pill disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Hidden File Input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.xlsx,.xls,.csv,.tsv,.txt,.json,.md"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              void handleFilesSelected(e.target.files);
            }
          }}
        />

        {/* Voice Mic + Upload + Text Input + Send */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleMicToggle()}
            disabled={isSending || isTranscribing}
            aria-label={isListening ? "Stop voice input" : "Start voice input"}
            title={
              !voiceSupported
                ? "Voice input unavailable in this browser"
                : isListening
                ? "Tap to stop and transcribe"
                : "Tap to speak update"
            }
            className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-all sm:h-12 sm:w-12 ${
              isListening
                ? "bg-terracotta text-white shadow-sm"
                : voiceSupported
                ? "bg-olive text-[#f3f8e4] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_6px_rgba(60,80,10,0.25)] hover:bg-olive-dark"
                : "border border-hairline bg-paper text-slate-muted"
            } disabled:opacity-60`}
          >
            {isListening && (
              <span className="absolute -inset-1 animate-ping rounded-full border border-terracotta/50" />
            )}
            {isTranscribing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isListening ? (
              <Square className="h-4 w-4 fill-current" />
            ) : (
              <Mic className="h-5 w-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isSending || isTranscribing || isParsingUpload}
            aria-label="Upload photo or file"
            title="Upload gauge photo, log sheet (.xlsx/.csv), or text note"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-hairline bg-paper text-olive transition-colors hover:border-lime hover:bg-pill disabled:opacity-50 sm:h-12 sm:w-12"
          >
            {isParsingUpload ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Paperclip className="h-4 w-4" />
            )}
          </button>

          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onPaste={handlePaste}
            placeholder="Speak, upload photo/sheet, or type..."
            disabled={isSending || isTranscribing}
            className="h-11 min-w-0 flex-1 rounded-full border border-hairline bg-paper px-4 text-sm text-ink placeholder:text-slate-muted/75 focus:border-olive focus:bg-surface focus:outline-none disabled:opacity-60 sm:h-12"
          />

          <button
            type="submit"
            disabled={
              isSending ||
              isTranscribing ||
              isParsingUpload ||
              (!inputValue.trim() && pendingAttachments.length === 0)
            }
            aria-label="Send message"
            className="botanical-btn h-11! px-4! text-xs! sm:h-12! sm:px-5! sm:text-sm!"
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
      const bStr =
        beforeVal !== null && beforeVal !== undefined && String(beforeVal) !== ""
          ? `${beforeVal}${unit}`
          : "-";
      const aStr =
        afterVal !== null && afterVal !== undefined && String(afterVal) !== ""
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
    <div className="mt-3 rounded-[18px] border border-hairline bg-paper p-3.5 text-xs text-ink">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
            isUpdate
              ? "bg-terracotta/12 text-terracotta"
              : "bg-pill text-[#2c3a10]"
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
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-hairline bg-surface px-3 py-2 text-[11px]">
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
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-surface px-3 py-2"
                >
                  <span className="text-[11px] font-medium text-slate-muted">
                    {diff.label}
                  </span>
                  <div className="flex items-center gap-1.5 font-mono text-[11px]">
                    <span className="rounded-full bg-terracotta/10 px-2 py-0.5 text-terracotta line-through">
                      {diff.before}
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-muted" />
                    <span className="rounded-full bg-pill px-2 py-0.5 font-semibold text-[#2c3a10]">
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
        <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-hairline bg-surface p-3">
          <div>
            <span className="block text-[10px] font-medium uppercase tracking-wide text-slate-muted">
              Sector
            </span>
            <span className="font-semibold text-ink">{proposed.sector ?? "-"}</span>
          </div>
          <div>
            <span className="block text-[10px] font-medium uppercase tracking-wide text-slate-muted">
              Valve
            </span>
            <span className="font-mono font-semibold text-olive">
              {proposed.valve_id ?? "-"}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-medium uppercase tracking-wide text-slate-muted">
              Duration
            </span>
            <span className="font-mono font-semibold text-ink">
              {proposed.duration_mins ?? "-"} mins
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-medium uppercase tracking-wide text-slate-muted">
              Pressure
            </span>
            <span className="font-mono font-semibold text-ink">
              {proposed.pressure_bar ?? "-"} bar
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-medium uppercase tracking-wide text-slate-muted">
              Operator
            </span>
            <span className="font-medium text-ink">
              {proposed.operator_name ?? "Field Operator"}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-medium uppercase tracking-wide text-slate-muted">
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
        <div className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-lime/45 px-3 py-2 text-xs font-semibold text-[#151a08]">
          <CheckCircle2 className="h-4 w-4 text-olive" />
          <span>{savedStatusText || "Saved to Cloud Storage"}</span>
        </div>
      ) : isDismissed ? (
        <div className="mt-3 rounded-full border border-hairline bg-surface px-3 py-1.5 text-center text-[11px] font-medium text-slate-muted">
          Draft paused for adjustments
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={onConfirm}
            className="botanical-btn flex-1 text-xs!"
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
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-hairline bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-terracotta/40 hover:text-terracotta disabled:opacity-60"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Make a Change</span>
          </button>
        </div>
      )}
    </div>
  );
}
