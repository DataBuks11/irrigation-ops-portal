"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquare, Table2 } from "lucide-react";
import type {
  AssistantLanguage,
  AssistantResponsePayload,
  AuditTrailEntry,
  ChatAttachment,
  ChatMessage,
  CloudStatus,
  IrrigationLog,
  PortalView,
  ProposedRecord,
  TaskReminder,
  TeamMember,
} from "@/types/irrigation";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { exportIrrigationWorkbook } from "@/lib/excelExport";
import { formatTimeOnly, sanitizeAssistantText } from "@/lib/formatters";
import { PortalHeader } from "@/components/PortalHeader";
import { BotanicalBanner } from "@/components/BotanicalBanner";
import { SmartAssistantPanel } from "@/components/SmartAssistantPanel";
import { LiveLogbookPanel } from "@/components/LiveLogbookPanel";
import { AdminControlPanel } from "@/components/AdminControlPanel";

const INITIAL_ASSISTANT_MESSAGE: ChatMessage = {
  id: "welcome-msg",
  role: "assistant",
  content:
    "Ready to log field runs, adjust existing entries, or check today's irrigation totals. Tap the microphone to speak, select a quick prompt below, or type your update.",
  timestamp: "Ready",
  structured: null,
};

function isAffirmativeConfirmation(text: string): boolean {
  const normalized = text
    .trim()
    .toLowerCase()
    .replace(/[.!,?]+$/g, "");
  return /^(yes|yep|yeah|ok|okay|sure|confirm|save|save it|yes save it|yes, save it|confirm & save|confirm and save|looks good|sounds good|go ahead|haan|kar do|save karo|theek hai)$/.test(
    normalized
  );
}

export function IrrigationPortalApp() {
  const [activeView, setActiveView] = useState<PortalView>("operator");
  const [mobileOperatorTab, setMobileOperatorTab] = useState<"assistant" | "logbook">(
    "assistant"
  );

  // Live cloud data states
  const [logs, setLogs] = useState<IrrigationLog[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditTrailEntry[]>([]);
  const [reminders, setReminders] = useState<TaskReminder[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [cloudStatus, setCloudStatus] = useState<CloudStatus>({
    connected: false,
    configured: false,
    statusLabel: "Checking Cloud Storage...",
    totalRecords: 0,
    checkedAt: "",
  });

  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  // Assistant state
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_ASSISTANT_MESSAGE]);
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [activeOperator, setActiveOperator] = useState("Field Operator");
  const [language, setLanguage] = useState<AssistantLanguage>("en-IN");

  // 4-second row highlight flash state
  const [highlightedIds, setHighlightedIds] = useState<string[]>([]);
  const [highlightVariant, setHighlightVariant] = useState<"olive" | "terracotta">("olive");
  const [highlightNonce, setHighlightNonce] = useState(0);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerRowFlash = useCallback(
    (ids: string[], variant: "olive" | "terracotta" = "olive") => {
      if (ids.length === 0) return;
      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current);
      }
      setHighlightedIds(ids);
      setHighlightVariant(variant);
      setHighlightNonce((n) => n + 1);

      flashTimerRef.current = setTimeout(() => {
        setHighlightedIds([]);
      }, 4000);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  const fetchAllCloudData = useCallback(async (silent = false) => {
    if (!silent) setIsSyncing(true);
    try {
      const [statusRes, logsRes, auditRes, remindersRes, teamRes] = await Promise.all([
        fetch("/api/status", { cache: "no-store" }),
        fetch("/api/logs", { cache: "no-store" }),
        fetch("/api/audit", { cache: "no-store" }),
        fetch("/api/reminders", { cache: "no-store" }),
        fetch("/api/team", { cache: "no-store" }),
      ]);

      const statusData = (await statusRes.json()) as CloudStatus;
      const logsData = (await logsRes.json()) as {
        logs?: IrrigationLog[];
        error?: string;
      };
      const auditData = (await auditRes.json()) as {
        entries?: AuditTrailEntry[];
        error?: string;
      };
      const remindersData = (await remindersRes.json()) as {
        reminders?: TaskReminder[];
        error?: string;
      };
      const teamData = (await teamRes.json()) as {
        members?: TeamMember[];
        error?: string;
      };

      setCloudStatus(statusData);
      setLogs(logsData.logs ?? []);
      setAuditEntries(auditData.entries ?? []);
      setReminders(remindersData.reminders ?? []);

      const members = teamData.members ?? [];
      setTeamMembers(members);

      setActiveOperator((current) => {
        const activeList = members.filter((m) => m.is_active);
        if (
          current &&
          current !== "Field Operator" &&
          activeList.some((m) => m.name === current)
        ) {
          return current;
        }
        return activeList[0]?.name || members[0]?.name || "Field Operator";
      });

      const firstError = logsData.error || auditData.error || null;
      setCloudError(firstError);
      setLastSyncedAt(new Date().toISOString());
    } catch {
      setCloudError("Unable to sync with Cloud Storage right now.");
      setCloudStatus((prev) => ({
        ...prev,
        connected: false,
        statusLabel: "Cloud Storage Reconnecting",
      }));
    } finally {
      setIsLoadingData(false);
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      if (active) {
        await fetchAllCloudData(true);
      }
    };
    void loadInitial();
    return () => {
      active = false;
    };
  }, [fetchAllCloudData]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const refreshInterval = setInterval(() => {
      void fetchAllCloudData(true);
    }, 10000);

    if (!supabase) {
      return () => clearInterval(refreshInterval);
    }

    const channel = supabase
      .channel("irrigation-ops-live-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "irrigation_logs" },
        () => void fetchAllCloudData(true)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "audit_trail" },
        () => void fetchAllCloudData(true)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "team_members" },
        () => void fetchAllCloudData(true)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "task_reminders" },
        () => void fetchAllCloudData(true)
      )
      .subscribe();

    return () => {
      clearInterval(refreshInterval);
      void supabase.removeChannel(channel);
    };
  }, [fetchAllCloudData]);

  const handleConfirmSave = useCallback(
    async (messageId: string, record: ProposedRecord, isUpdate: boolean) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, isSaving: true } : m))
      );

      try {
        const response = await fetch("/api/logs", {
          method: isUpdate ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: record.log_id ?? undefined,
            log_id: record.log_id ?? undefined,
            log_date: record.log_date,
            sector: record.sector,
            valve_id: record.valve_id,
            duration_mins: record.duration_mins,
            pressure_bar: record.pressure_bar,
            operator_name: record.operator_name || activeOperator,
            actor_name: activeOperator,
            notes: record.notes,
          }),
        });

        const result = (await response.json()) as {
          log?: IrrigationLog;
          error?: string;
        };

        if (!response.ok || !result.log) {
          throw new Error(result.error || "Unable to save record to Cloud Storage.");
        }

        const savedLog = result.log;
        await fetchAllCloudData(true);
        triggerRowFlash([savedLog.id], isUpdate ? "terracotta" : "olive");

        const followUpMsg: ChatMessage = {
          id: `saved-${Date.now()}`,
          role: "assistant",
          content: isUpdate
            ? `Updated ${savedLog.sector}, ${savedLog.valve_id} (v${savedLog.revision}) in Cloud Storage and recorded the change in History. Is there anything else you would like to log or check?`
            : `Saved ${savedLog.sector}, ${savedLog.valve_id} (${savedLog.duration_mins} mins at ${savedLog.pressure_bar} bar) to Cloud Storage. Is there anything else you would like to log?`,
          timestamp: formatTimeOnly(new Date().toISOString()),
          structured: null,
        };

        setMessages((prev) => [
          ...prev.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  isSaving: false,
                  isSaved: true,
                  savedStatusText: isUpdate
                    ? `Updated to v${savedLog.revision} in Cloud Storage`
                    : "Saved to Cloud Storage",
                }
              : m
          ),
          followUpMsg,
        ]);
      } catch (err) {
        const message =
          err instanceof Error
            ? sanitizeAssistantText(err.message)
            : "Could not save this entry to Cloud Storage. Please try again.";

        setMessages((prev) => [
          ...prev.map((m) => (m.id === messageId ? { ...m, isSaving: false } : m)),
          {
            id: `save-err-${Date.now()}`,
            role: "assistant",
            content: message,
            timestamp: formatTimeOnly(new Date().toISOString()),
            structured: null,
          },
        ]);
      }
    },
    [activeOperator, fetchAllCloudData, triggerRowFlash]
  );

  const handleRequestEdit = useCallback((messageId: string) => {
    setMessages((prev) => [
      ...prev.map((m) => (m.id === messageId ? { ...m, isDismissed: true } : m)),
      {
        id: `edit-prompt-${Date.now()}`,
        role: "assistant",
        content:
          "Sure — tell me which field you would like to change or add (for example, duration, pressure, sector, valve, or notes).",
        timestamp: formatTimeOnly(new Date().toISOString()),
        structured: null,
      },
    ]);
  }, []);

  const handleSendMessage = useCallback(
    async (text: string, attachments: ChatAttachment[] = []) => {
      const trimmed = text.trim();
      if ((!trimmed && attachments.length === 0) || isSendingChat) return;

      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: trimmed,
        timestamp: formatTimeOnly(new Date().toISOString()),
        attachments: attachments.length > 0 ? attachments : undefined,
      };

      const pendingConfirmation = [...messages]
        .reverse()
        .find(
          (m) =>
            m.role === "assistant" &&
            !m.isSaved &&
            !m.isSaving &&
            !m.isDismissed &&
            (m.structured?.intent === "CONFIRM_CREATE" ||
              m.structured?.intent === "CONFIRM_UPDATE") &&
            m.structured.proposed_record
        );

      if (
        pendingConfirmation &&
        attachments.length === 0 &&
        isAffirmativeConfirmation(trimmed)
      ) {
        setMessages((prev) => [...prev, userMessage]);
        await handleConfirmSave(
          pendingConfirmation.id,
          pendingConfirmation.structured!.proposed_record!,
          pendingConfirmation.structured!.intent === "CONFIRM_UPDATE"
        );
        return;
      }

      const nextHistory = [...messages, userMessage];
      setMessages(nextHistory);
      setIsSendingChat(true);

      // Keep heavy image payloads only on the latest turn to stay fast & compact
      const payloadMessages = nextHistory.slice(-14).map((msg, idx, arr) => {
        if (idx === arr.length - 1 || !msg.attachments?.length) return msg;
        return {
          ...msg,
          attachments: msg.attachments.map((att) => ({
            ...att,
            previewUrl: undefined,
            imageDataUrl: undefined,
          })),
        };
      });

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: payloadMessages,
            activeOperator,
            language,
          }),
        });

        const data = (await response.json()) as {
          payload?: AssistantResponsePayload;
          error?: string;
        };

        if (!response.ok || !data.payload) {
          const errText = sanitizeAssistantText(
            data.error || "Smart Assistant could not complete that request right now."
          );
          setMessages((prev) => [
            ...prev,
            {
              id: `assistant-err-${Date.now()}`,
              role: "assistant",
              content: errText,
              timestamp: formatTimeOnly(new Date().toISOString()),
              structured: null,
            },
          ]);
          return;
        }

        const payload = data.payload;
        const assistantMessage: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: payload.reply,
          timestamp: formatTimeOnly(new Date().toISOString()),
          structured: payload,
        };

        setMessages((prev) => [...prev, assistantMessage]);

        if (payload.highlighted_log_ids.length > 0) {
          triggerRowFlash(
            payload.highlighted_log_ids,
            payload.intent === "CONFIRM_UPDATE" ? "terracotta" : "olive"
          );
        }
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-net-err-${Date.now()}`,
            role: "assistant",
            content:
              "Unable to reach Smart Assistant right now. Please check your connection and try again.",
            timestamp: formatTimeOnly(new Date().toISOString()),
            structured: null,
          },
        ]);
      } finally {
        setIsSendingChat(false);
      }
    },
    [
      activeOperator,
      handleConfirmSave,
      isSendingChat,
      language,
      messages,
      triggerRowFlash,
    ]
  );

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const [logsRes, auditRes] = await Promise.all([
        fetch("/api/logs", { cache: "no-store" }),
        fetch("/api/audit", { cache: "no-store" }),
      ]);
      const logsJson = (await logsRes.json()) as { logs?: IrrigationLog[] };
      const auditJson = (await auditRes.json()) as { entries?: AuditTrailEntry[] };

      const liveLogs = logsJson.logs ?? logs;
      const liveAudit = auditJson.entries ?? auditEntries;
      exportIrrigationWorkbook(liveLogs, liveAudit);
    } catch {
      exportIrrigationWorkbook(logs, auditEntries);
    } finally {
      setIsExporting(false);
    }
  };

  // Admin handlers
  const handleToggleReminderWhatsapp = async (
    id: string,
    nextValue: boolean
  ): Promise<string | null> => {
    const res = await fetch("/api/reminders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, whatsapp_enabled: nextValue }),
    });
    const data = (await res.json()) as { reminder?: TaskReminder; error?: string };
    if (res.ok && data.reminder) {
      setReminders((prev) =>
        prev.map((r) => (r.id === id ? data.reminder! : r))
      );
      return null;
    }
    await fetchAllCloudData(true);
    return sanitizeAssistantText(
      data.error || "Unable to update reminder preference in Cloud Storage."
    );
  };

  const handleAddReminder = async (payload: {
    title: string;
    sector: string;
    scheduled_time: string;
    assigned_to: string;
    phone: string;
  }): Promise<string | null> => {
    const res = await fetch("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { reminder?: TaskReminder; error?: string };
    if (!res.ok || !data.reminder) {
      return sanitizeAssistantText(
        data.error || "Unable to save reminder to Cloud Storage."
      );
    }
    setReminders((prev) => [data.reminder!, ...prev]);
    return null;
  };

  const handleToggleMemberActive = async (
    id: string,
    nextValue: boolean
  ): Promise<string | null> => {
    const res = await fetch("/api/team", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, is_active: nextValue }),
    });
    const data = (await res.json()) as { member?: TeamMember; error?: string };
    if (res.ok && data.member) {
      setTeamMembers((prev) =>
        prev.map((m) => (m.id === id ? data.member! : m))
      );
      return null;
    }
    await fetchAllCloudData(true);
    return sanitizeAssistantText(
      data.error || "Unable to update team access in Cloud Storage."
    );
  };

  const handleUpdateMemberRole = async (
    id: string,
    role: "Admin" | "Operator"
  ): Promise<string | null> => {
    const res = await fetch("/api/team", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, role }),
    });
    const data = (await res.json()) as { member?: TeamMember; error?: string };
    if (res.ok && data.member) {
      setTeamMembers((prev) =>
        prev.map((m) => (m.id === id ? data.member! : m))
      );
      return null;
    }
    await fetchAllCloudData(true);
    return sanitizeAssistantText(
      data.error || "Unable to update member role in Cloud Storage."
    );
  };

  const handleAddTeamMember = async (payload: {
    name: string;
    phone: string;
    role: "Admin" | "Operator";
  }): Promise<string | null> => {
    const res = await fetch("/api/team", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { member?: TeamMember; error?: string };
    if (!res.ok || !data.member) {
      return sanitizeAssistantText(
        data.error || "Unable to add team member to Cloud Storage."
      );
    }
    setTeamMembers((prev) => [...prev, data.member!]);
    return null;
  };

  return (
    <div id="top" className="intro-stage flex min-h-screen flex-col bg-white">
      <PortalHeader
        activeView={activeView}
        onViewChange={setActiveView}
        cloudStatus={cloudStatus}
        onExportExcel={() => void handleExportExcel()}
        isExporting={isExporting}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 py-4 sm:px-6 sm:py-5">
        <BotanicalBanner activeView={activeView} />

        {activeView === "operator" ? (
          <>
            {/* Mobile Sub-View Switcher (Operator Workspace) */}
            <div className="mb-3 grid grid-cols-2 gap-1 rounded-full border border-hairline bg-paper p-1 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileOperatorTab("assistant")}
                className={`inline-flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition-colors ${
                  mobileOperatorTab === "assistant"
                    ? "bg-pill text-[#2c3a10] shadow-xs"
                    : "text-slate-muted hover:text-ink"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Smart Assistant</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileOperatorTab("logbook")}
                className={`inline-flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition-colors ${
                  mobileOperatorTab === "logbook"
                    ? "bg-pill text-[#2c3a10] shadow-xs"
                    : "text-slate-muted hover:text-ink"
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                <span>Live Logbook</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                    highlightedIds.length > 0
                      ? "bg-terracotta text-white"
                      : mobileOperatorTab === "logbook"
                      ? "bg-lime/75 text-[#151a08]"
                      : "bg-surface text-slate-muted"
                  }`}
                >
                  {logs.length}
                </span>
              </button>
            </div>

            {/* Split Screen Desktop / Tabbed Mobile */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div
                className={`lg:col-span-5 ${
                  mobileOperatorTab === "assistant" ? "block" : "hidden lg:block"
                }`}
              >
                <SmartAssistantPanel
                  messages={messages}
                  isSending={isSendingChat}
                  activeOperator={activeOperator}
                  onActiveOperatorChange={setActiveOperator}
                  teamMembers={teamMembers}
                  language={language}
                  onLanguageChange={setLanguage}
                  onSendMessage={handleSendMessage}
                  onConfirmSave={handleConfirmSave}
                  onRequestEdit={handleRequestEdit}
                  onJumpToLogbook={() => setMobileOperatorTab("logbook")}
                />
              </div>

              <div
                className={`lg:col-span-7 ${
                  mobileOperatorTab === "logbook" ? "block" : "hidden lg:block"
                }`}
              >
                <LiveLogbookPanel
                  logs={logs}
                  auditEntries={auditEntries}
                  isLoading={isLoadingData}
                  cloudError={cloudError}
                  highlightedIds={highlightedIds}
                  highlightVariant={highlightVariant}
                  highlightNonce={highlightNonce}
                />
              </div>
            </div>
          </>
        ) : (
          <AdminControlPanel
            reminders={reminders}
            teamMembers={teamMembers}
            totalLogRecords={logs.length}
            totalAuditRecords={auditEntries.length}
            lastSyncedAt={lastSyncedAt}
            cloudConnected={cloudStatus.connected}
            isSyncing={isSyncing}
            onSyncNow={() => fetchAllCloudData(false)}
            onExportExcel={() => void handleExportExcel()}
            isExporting={isExporting}
            onToggleReminderWhatsapp={handleToggleReminderWhatsapp}
            onAddReminder={handleAddReminder}
            onToggleMemberActive={handleToggleMemberActive}
            onUpdateMemberRole={handleUpdateMemberRole}
            onAddTeamMember={handleAddTeamMember}
          />
        )}
      </main>

      {/* Signature Lime Footer */}
      <footer className="mt-8 bg-lime px-[4vw] pb-6 pt-8 text-[#1d240c]">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-center justify-items-center gap-5 md:grid-cols-[1fr_auto_1fr] md:justify-items-stretch">
          <div className="flex items-center gap-3 md:justify-self-start">
            <svg viewBox="0 0 80 80" className="h-12 w-12" aria-label="Irrigation Ops Portal">
              <circle
                cx="40"
                cy="40"
                r="37"
                fill="none"
                stroke="#111"
                strokeWidth="2.4"
              />
              <circle cx="27" cy="50" r="5" fill="#111" />
              <path
                d="M33 53 43 31 56 53"
                fill="none"
                stroke="#111"
                strokeWidth="9.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div>
              <p className="text-sm font-semibold tracking-[-0.02em] text-[#151a08]">
                Irrigation Ops Portal
              </p>
              <p className="text-xs text-[#2a330f]">Voice &amp; Cloud Logbook</p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center justify-center gap-5 text-[13px] font-medium text-[#1d240c]">
            <button
              type="button"
              onClick={() => {
                setActiveView("operator");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="hover:underline"
            >
              Operator Workspace
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView("admin");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="hover:underline"
            >
              Admin Control
            </button>
            <button
              type="button"
              onClick={() => void handleExportExcel()}
              className="hover:underline"
            >
              Export Excel (.xlsx)
            </button>
          </nav>

          <p className="text-[11px] font-medium text-[#2a330f] md:justify-self-end">
            © 2026 Irrigation Ops Portal. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
