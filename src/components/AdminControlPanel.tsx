"use client";

import { useState } from "react";
import {
  BellRing,
  CheckCircle2,
  Cloud,
  Download,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Shield,
  Users,
} from "lucide-react";
import type { TaskReminder, TeamMember } from "@/types/irrigation";
import { formatTimeOnly } from "@/lib/formatters";
import { WhatsAppPreviewModal } from "@/components/WhatsAppPreviewModal";

interface AdminControlPanelProps {
  reminders: TaskReminder[];
  teamMembers: TeamMember[];
  totalLogRecords: number;
  totalAuditRecords: number;
  lastSyncedAt: string | null;
  cloudConnected: boolean;
  isSyncing: boolean;
  onSyncNow: () => Promise<void>;
  onExportExcel: () => void;
  isExporting: boolean;
  onToggleReminderWhatsapp: (id: string, nextValue: boolean) => Promise<string | null>;
  onAddReminder: (payload: {
    title: string;
    sector: string;
    scheduled_time: string;
    assigned_to: string;
    phone: string;
  }) => Promise<string | null>;
  onToggleMemberActive: (id: string, nextValue: boolean) => Promise<string | null>;
  onUpdateMemberRole: (id: string, role: "Admin" | "Operator") => Promise<string | null>;
  onAddTeamMember: (payload: {
    name: string;
    phone: string;
    role: "Admin" | "Operator";
  }) => Promise<string | null>;
}

export function AdminControlPanel({
  reminders,
  teamMembers,
  totalLogRecords,
  totalAuditRecords,
  lastSyncedAt,
  cloudConnected,
  isSyncing,
  onSyncNow,
  onExportExcel,
  isExporting,
  onToggleReminderWhatsapp,
  onAddReminder,
  onToggleMemberActive,
  onUpdateMemberRole,
  onAddTeamMember,
}: AdminControlPanelProps) {
  const [previewReminder, setPreviewReminder] = useState<TaskReminder | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);

  // Add Reminder form state
  const [remTitle, setRemTitle] = useState("");
  const [remSector, setRemSector] = useState("Sector A");
  const [remTime, setRemTime] = useState("06:30 AM");
  const [remAssigned, setRemAssigned] = useState("");
  const [remPhone, setRemPhone] = useState("");
  const [isAddingReminder, setIsAddingReminder] = useState(false);

  // Add Team Member form state
  const [memberName, setMemberName] = useState("");
  const [memberPhone, setMemberPhone] = useState("");
  const [memberRole, setMemberRole] = useState<"Admin" | "Operator">("Operator");
  const [isAddingMember, setIsAddingMember] = useState(false);

  // Pending row toggle trackers
  const [busyReminderId, setBusyReminderId] = useState<string | null>(null);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);

  const handleReminderOperatorChange = (value: string) => {
    setRemAssigned(value);
    const matched = teamMembers.find(
      (m) => m.name.toLowerCase() === value.trim().toLowerCase()
    );
    if (matched && !remPhone.trim()) {
      setRemPhone(matched.phone);
    }
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    if (
      !remTitle.trim() ||
      !remSector.trim() ||
      !remTime.trim() ||
      !remAssigned.trim() ||
      !remPhone.trim()
    ) {
      setAdminError("Please complete all reminder fields before saving.");
      return;
    }

    setIsAddingReminder(true);
    const err = await onAddReminder({
      title: remTitle.trim(),
      sector: remSector.trim(),
      scheduled_time: remTime.trim(),
      assigned_to: remAssigned.trim(),
      phone: remPhone.trim(),
    });
    setIsAddingReminder(false);

    if (!err) {
      setRemTitle("");
      setRemAssigned("");
      setRemPhone("");
    } else {
      setAdminError(err);
    }
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    if (!memberName.trim() || !memberPhone.trim()) {
      setAdminError("Please provide both name and phone number for the team member.");
      return;
    }

    setIsAddingMember(true);
    const err = await onAddTeamMember({
      name: memberName.trim(),
      phone: memberPhone.trim(),
      role: memberRole,
    });
    setIsAddingMember(false);

    if (!err) {
      setMemberName("");
      setMemberPhone("");
      setMemberRole("Operator");
    } else {
      setAdminError(err);
    }
  };

  return (
    <div className="space-y-6">
      {adminError && (
        <div className="rounded-xl border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-xs font-medium text-terracotta">
          {adminError}
        </div>
      )}

      {/* Section 3 Top Executive Overview: Cloud Storage & System Overview */}
      <section className="rounded-2xl border border-hairline bg-surface p-5 shadow-xs">
        <div className="flex flex-col gap-3 border-b border-hairline pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-olive/10 text-olive">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink">
                Cloud Storage &amp; System Overview
              </h2>
              <p className="text-xs text-slate-muted">
                Real-time multi-user operational storage with automatic revision tracking
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onSyncNow()}
              disabled={isSyncing}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-hairline bg-paper px-3 text-xs font-semibold text-ink transition-colors hover:border-olive/40 hover:bg-surface disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-olive ${isSyncing ? "animate-spin" : ""}`} />
              <span>{isSyncing ? "Syncing..." : "Sync Now"}</span>
            </button>

            <button
              type="button"
              onClick={onExportExcel}
              disabled={isExporting}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-olive px-3.5 text-xs font-semibold text-white transition-colors hover:bg-olive-dark disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Excel (.xlsx)</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-hairline bg-paper/75 p-4">
            <span className="text-[11px] font-medium text-slate-muted">
              Total Records in Cloud Storage
            </span>
            <p className="mt-1 font-mono text-2xl font-bold text-ink">
              {totalLogRecords}
            </p>
            <p className="mt-1 text-[11px] text-slate-muted">
              {totalAuditRecords} change history entries · {teamMembers.length} staff profiles
            </p>
          </div>

          <div className="rounded-xl border border-hairline bg-paper/75 p-4">
            <span className="text-[11px] font-medium text-slate-muted">
              Multi-User Concurrency
            </span>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span
                  className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    cloudConnected ? "animate-ping bg-emerald-500" : "bg-terracotta"
                  }`}
                />
                <span
                  className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                    cloudConnected ? "bg-emerald-600" : "bg-terracotta"
                  }`}
                />
              </span>
              <span className="text-sm font-bold text-olive">
                Active — No File Locking
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-muted">
              Field operators and supervisors can log and review simultaneously
            </p>
          </div>

          <div className="rounded-xl border border-hairline bg-paper/75 p-4">
            <span className="text-[11px] font-medium text-slate-muted">
              Last Cloud Sync
            </span>
            <p className="mt-1 font-mono text-xl font-bold text-ink">
              {lastSyncedAt ? formatTimeOnly(lastSyncedAt) : "Pending"}
            </p>
            <p className="mt-1 text-[11px] text-slate-muted">
              Automatic live updates enabled
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-olive/20 bg-olive/5 px-4 py-3 text-xs leading-relaxed text-ink">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-olive" />
          <p>
            All daily valve runs, pressure checks, and audit revisions are stored safely in
            Cloud Storage — avoiding shared spreadsheet size limits, accidental cell
            overwrites, or file corruption — with one-click Excel (.xlsx) export available
            anytime.
          </p>
        </div>
      </section>

      {/* Two-Column Executive Grid: WhatsApp Reminders + Team & Access Control */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Section 1: WhatsApp Task Reminders */}
        <section className="flex flex-col rounded-2xl border border-hairline bg-surface shadow-xs xl:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-hairline bg-paper/70 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive/10 text-olive">
                <BellRing className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-ink sm:text-base">
                  WhatsApp Task Reminders
                </h2>
                <p className="text-xs text-slate-muted">
                  Schedule operator reminders and preview live WhatsApp dispatch messages
                </p>
              </div>
            </div>
            <span className="rounded-full border border-hairline bg-surface px-2.5 py-1 font-mono text-[11px] font-semibold text-ink">
              {reminders.length} active
            </span>
          </div>

          {/* Reminder List */}
          <div className="divide-y divide-hairline">
            {reminders.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-muted">
                No reminders configured yet. Use the form below to schedule your first
                operator reminder.
              </div>
            ) : (
              reminders.map((rem) => (
                <div
                  key={rem.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-ink">{rem.title}</h3>
                      <span className="rounded-md border border-hairline bg-paper px-2 py-0.5 text-[11px] font-medium text-olive">
                        {rem.sector}
                      </span>
                      <span className="rounded-md bg-paper px-2 py-0.5 font-mono text-[11px] text-slate-muted">
                        {rem.scheduled_time}
                      </span>
                    </div>
                    <p className="text-xs text-slate-muted">
                      Assigned to <strong className="text-ink">{rem.assigned_to}</strong> ·{" "}
                      <span className="font-mono">{rem.phone}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    {/* WhatsApp Alert Switch */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={rem.whatsapp_enabled}
                      disabled={busyReminderId === rem.id}
                      onClick={async () => {
                        setAdminError(null);
                        setBusyReminderId(rem.id);
                        const err = await onToggleReminderWhatsapp(
                          rem.id,
                          !rem.whatsapp_enabled
                        );
                        if (err) setAdminError(err);
                        setBusyReminderId(null);
                      }}
                      className="inline-flex items-center gap-2 text-xs font-medium text-ink disabled:opacity-60"
                    >
                      <span
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                          rem.whatsapp_enabled ? "bg-olive" : "bg-hairline"
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ${
                            rem.whatsapp_enabled ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </span>
                      <span className="text-[11px] font-semibold text-slate-muted">
                        {rem.whatsapp_enabled ? "Alerts On" : "Paused"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPreviewReminder(rem)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-olive/30 bg-olive/5 px-3 text-xs font-semibold text-olive transition-colors hover:bg-olive hover:text-white"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Send Test WhatsApp</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Add Reminder Form */}
          <form
            onSubmit={(e) => void handleCreateReminder(e)}
            className="mt-auto border-t border-hairline bg-paper/60 p-5"
          >
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-muted">
              <Plus className="h-3.5 w-3.5 text-olive" />
              <span>Add Reminder</span>
            </h3>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              <input
                type="text"
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Reminder title (e.g., Open Main Valve)"
                className="h-10 rounded-xl border border-hairline bg-surface px-3 text-xs text-ink placeholder:text-slate-muted/75 focus:border-olive focus:outline-none sm:col-span-2 lg:col-span-1"
              />
              <select
                value={remSector}
                onChange={(e) => setRemSector(e.target.value)}
                className="h-10 rounded-xl border border-hairline bg-surface px-3 text-xs font-medium text-ink focus:border-olive focus:outline-none"
              >
                <option value="Sector A">Sector A</option>
                <option value="Sector B">Sector B</option>
                <option value="Sector C">Sector C</option>
              </select>
              <input
                type="text"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
                placeholder="Time (e.g., 06:30 AM)"
                className="h-10 rounded-xl border border-hairline bg-surface px-3 font-mono text-xs text-ink placeholder:text-slate-muted/75 focus:border-olive focus:outline-none"
              />
              <input
                type="text"
                list="operator-suggestions"
                value={remAssigned}
                onChange={(e) => handleReminderOperatorChange(e.target.value)}
                placeholder="Assigned Operator"
                className="h-10 rounded-xl border border-hairline bg-surface px-3 text-xs text-ink placeholder:text-slate-muted/75 focus:border-olive focus:outline-none"
              />
              <datalist id="operator-suggestions">
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.name} />
                ))}
              </datalist>
              <input
                type="tel"
                value={remPhone}
                onChange={(e) => setRemPhone(e.target.value)}
                placeholder="Phone (e.g., +91 9823011223)"
                className="h-10 rounded-xl border border-hairline bg-surface px-3 font-mono text-xs text-ink placeholder:text-slate-muted/75 focus:border-olive focus:outline-none"
              />
              <button
                type="submit"
                disabled={isAddingReminder}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-olive px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-olive-dark disabled:opacity-60"
              >
                {isAddingReminder ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>Save Reminder</span>
              </button>
            </div>
          </form>
        </section>

        {/* Section 2: Team & Access Control */}
        <section className="flex flex-col rounded-2xl border border-hairline bg-surface shadow-xs xl:col-span-5">
          <div className="flex items-center justify-between gap-3 border-b border-hairline bg-paper/70 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive/10 text-olive">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-ink sm:text-base">
                  Team &amp; Access Control
                </h2>
                <p className="text-xs text-slate-muted">
                  Manage operator permissions and active portal access
                </p>
              </div>
            </div>
            <span className="rounded-full border border-hairline bg-surface px-2.5 py-1 font-mono text-[11px] font-semibold text-ink">
              {teamMembers.filter((m) => m.is_active).length}/{teamMembers.length} active
            </span>
          </div>

          {/* Team Members List */}
          <div className="divide-y divide-hairline">
            {teamMembers.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-muted">
                No team members added yet. Add an operator or supervisor below.
              </div>
            ) : (
              teamMembers.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-ink">
                        {member.name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          member.is_active
                            ? "bg-olive/10 text-olive"
                            : "bg-terracotta/12 text-terracotta"
                        }`}
                      >
                        {member.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-slate-muted">
                      {member.phone}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <label className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-paper px-2 py-1 text-xs">
                      <Shield className="h-3 w-3 text-slate-muted" />
                      <span className="sr-only">Role for {member.name}</span>
                      <select
                        value={member.role === "Admin" ? "Admin" : "Operator"}
                        disabled={busyMemberId === member.id}
                        onChange={async (e) => {
                          setAdminError(null);
                          const nextRole =
                            e.target.value === "Admin" ? "Admin" : "Operator";
                          setBusyMemberId(member.id);
                          const err = await onUpdateMemberRole(member.id, nextRole);
                          if (err) setAdminError(err);
                          setBusyMemberId(null);
                        }}
                        className="bg-transparent text-xs font-semibold text-ink focus:outline-none"
                      >
                        <option value="Operator">Operator</option>
                        <option value="Admin">Admin</option>
                      </select>
                    </label>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={member.is_active}
                      aria-label={`Toggle access for ${member.name}`}
                      disabled={busyMemberId === member.id}
                      onClick={async () => {
                        setAdminError(null);
                        setBusyMemberId(member.id);
                        const err = await onToggleMemberActive(
                          member.id,
                          !member.is_active
                        );
                        if (err) setAdminError(err);
                        setBusyMemberId(null);
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-60 ${
                        member.is_active ? "bg-olive" : "bg-hairline"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ${
                          member.is_active ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Quick Add Team Member Form */}
          <form
            onSubmit={(e) => void handleCreateMember(e)}
            className="mt-auto border-t border-hairline bg-paper/60 p-5"
          >
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-muted">
              <Plus className="h-3.5 w-3.5 text-olive" />
              <span>Add Team Member</span>
            </h3>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Full name"
                className="h-10 rounded-xl border border-hairline bg-surface px-3 text-xs text-ink placeholder:text-slate-muted/75 focus:border-olive focus:outline-none"
              />
              <input
                type="tel"
                value={memberPhone}
                onChange={(e) => setMemberPhone(e.target.value)}
                placeholder="Phone number"
                className="h-10 rounded-xl border border-hairline bg-surface px-3 font-mono text-xs text-ink placeholder:text-slate-muted/75 focus:border-olive focus:outline-none"
              />
              <select
                value={memberRole}
                onChange={(e) =>
                  setMemberRole(e.target.value === "Admin" ? "Admin" : "Operator")
                }
                className="h-10 rounded-xl border border-hairline bg-surface px-3 text-xs font-semibold text-ink focus:border-olive focus:outline-none"
              >
                <option value="Operator">Operator</option>
                <option value="Admin">Admin</option>
              </select>
              <button
                type="submit"
                disabled={isAddingMember}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-olive px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-olive-dark disabled:opacity-60"
              >
                {isAddingMember ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>Add Member</span>
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* WhatsApp Preview Modal */}
      <WhatsAppPreviewModal
        reminder={previewReminder}
        onClose={() => setPreviewReminder(null)}
      />
    </div>
  );
}
