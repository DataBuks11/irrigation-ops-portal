"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarCheck2,
  Clock,
  Filter,
  Gauge,
  History,
  Layers,
  Search,
  Table2,
} from "lucide-react";
import type {
  AuditTrailEntry,
  IrrigationLog,
  LogbookSubTab,
} from "@/types/irrigation";
import {
  formatDisplayDate,
  formatTimestamp,
  getTodayDateIST,
} from "@/lib/formatters";

interface LiveLogbookPanelProps {
  logs: IrrigationLog[];
  auditEntries: AuditTrailEntry[];
  isLoading: boolean;
  cloudError: string | null;
  highlightedIds: string[];
  highlightVariant: "olive" | "terracotta";
  highlightNonce: number;
}

export function LiveLogbookPanel({
  logs,
  auditEntries,
  isLoading,
  cloudError,
  highlightedIds,
  highlightVariant,
  highlightNonce,
}: LiveLogbookPanelProps) {
  const [subTab, setSubTab] = useState<LogbookSubTab>("daily");
  const [searchQuery, setSearchQuery] = useState("");
  const [sectorFilter, setSectorFilter] = useState("All Sectors");

  const todayDate = getTodayDateIST();

  const kpis = useMemo(() => {
    const todayLogs = logs.filter((r) => r.log_date === todayDate);
    const entriesToday = todayLogs.length;
    const totalRuntimeMins = logs.reduce(
      (sum, r) => sum + (Number(r.duration_mins) || 0),
      0
    );
    const todayRuntimeMins = todayLogs.reduce(
      (sum, r) => sum + (Number(r.duration_mins) || 0),
      0
    );
    const avgPressure =
      logs.length > 0
        ? (
            logs.reduce((sum, r) => sum + (Number(r.pressure_bar) || 0), 0) /
            logs.length
          ).toFixed(2)
        : "0.00";

    return {
      entriesToday,
      totalRuntimeMins,
      todayRuntimeMins,
      avgPressure,
      totalRecords: logs.length,
    };
  }, [logs, todayDate]);

  const sectorOptions = useMemo(() => {
    const base = new Set(["Sector A", "Sector B", "Sector C"]);
    for (const row of logs) {
      if (row.sector) base.add(row.sector);
    }
    return ["All Sectors", ...Array.from(base).sort()];
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return logs.filter((row) => {
      if (sectorFilter !== "All Sectors" && row.sector !== sectorFilter) {
        return false;
      }
      if (!query) return true;
      const haystack = [
        row.log_date,
        row.sector,
        row.valve_id,
        String(row.duration_mins),
        String(row.pressure_bar),
        row.operator_name,
        row.notes ?? "",
        row.status,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [logs, searchQuery, sectorFilter]);

  const highlightSet = useMemo(() => new Set(highlightedIds), [highlightedIds]);

  return (
    <section className="flex flex-col gap-3.5">
      {/* Top 4 Compact KPI Cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        <KpiCard
          label="Entries Today"
          value={String(kpis.entriesToday)}
          subtext={formatDisplayDate(todayDate)}
          icon={<CalendarCheck2 className="h-4 w-4 text-olive" />}
        />
        <KpiCard
          label="Total Runtime (mins)"
          value={String(kpis.totalRuntimeMins)}
          subtext={`Today: ${kpis.todayRuntimeMins} mins`}
          icon={<Clock className="h-4 w-4 text-olive" />}
          mono
        />
        <KpiCard
          label="Avg Pressure (bar)"
          value={kpis.avgPressure}
          subtext="Operating mean"
          icon={<Gauge className="h-4 w-4 text-terracotta" />}
          mono
        />
        <KpiCard
          label="Total Cloud Records"
          value={String(kpis.totalRecords)}
          subtext="Live synced rows"
          icon={<Layers className="h-4 w-4 text-olive" />}
          mono
        />
      </div>

      {/* Main Sheet Card */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-hairline bg-surface shadow-xs lg:h-[calc(100vh-14.75rem)]">
        {/* Sub-Tabs & Filters Bar */}
        <div className="flex flex-col gap-3 border-b border-hairline bg-paper/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl border border-hairline bg-surface p-1">
            <button
              type="button"
              onClick={() => setSubTab("daily")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === "daily"
                  ? "bg-olive text-white"
                  : "text-slate-muted hover:text-ink"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>Daily Irrigation Log</span>
              <span
                className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                  subTab === "daily"
                    ? "bg-white/20 text-white"
                    : "bg-paper text-slate-muted"
                }`}
              >
                {logs.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab("history")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === "history"
                  ? "bg-olive text-white"
                  : "text-slate-muted hover:text-ink"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Change History</span>
              <span
                className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                  subTab === "history"
                    ? "bg-white/20 text-white"
                    : "bg-paper text-slate-muted"
                }`}
              >
                {auditEntries.length}
              </span>
            </button>
          </div>

          {subTab === "daily" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-1 sm:w-48 sm:flex-initial">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-muted" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search valve, operator..."
                  className="h-9 w-full rounded-lg border border-hairline bg-surface pl-8 pr-3 text-xs text-ink placeholder:text-slate-muted/75 focus:border-olive focus:outline-none"
                />
              </div>

              <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-hairline bg-surface px-2.5 text-xs text-ink">
                <Filter className="h-3.5 w-3.5 text-slate-muted" />
                <span className="sr-only">Filter by sector</span>
                <select
                  value={sectorFilter}
                  onChange={(e) => setSectorFilter(e.target.value)}
                  className="bg-transparent text-xs font-medium text-ink focus:outline-none"
                >
                  {sectorOptions.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>

        {/* Cloud Error Banner */}
        {cloudError && (
          <div className="flex items-center gap-2 border-b border-terracotta/25 bg-terracotta/8 px-4 py-2.5 text-xs font-medium text-terracotta">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{cloudError}</span>
          </div>
        )}

        {/* Content Viewport */}
        <div className="editorial-scroll flex-1 overflow-auto">
          {isLoading ? (
            <div className="flex h-56 items-center justify-center text-xs font-medium text-slate-muted">
              Syncing live records from Cloud Storage...
            </div>
          ) : subTab === "daily" ? (
            filteredLogs.length === 0 ? (
              <div className="flex h-56 flex-col items-center justify-center gap-1.5 px-4 text-center">
                <Table2 className="h-6 w-6 text-slate-muted/60" />
                <p className="text-sm font-semibold text-ink">No matching irrigation logs</p>
                <p className="text-xs text-slate-muted">
                  Use the Smart Assistant on the left to record a new valve run or clear your
                  filters.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop / Tablet Editorial Table */}
                <div className="hidden md:block">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 border-b border-hairline bg-paper text-[11px] font-semibold uppercase tracking-wide text-slate-muted">
                      <tr>
                        <th className="whitespace-nowrap px-3.5 py-2.5">Date</th>
                        <th className="whitespace-nowrap px-3.5 py-2.5">Sector</th>
                        <th className="whitespace-nowrap px-3.5 py-2.5">Valve</th>
                        <th className="whitespace-nowrap px-3.5 py-2.5 text-right">
                          Duration
                        </th>
                        <th className="whitespace-nowrap px-3.5 py-2.5 text-right">
                          Pressure
                        </th>
                        <th className="whitespace-nowrap px-3.5 py-2.5">Operator</th>
                        <th className="px-3.5 py-2.5">Notes</th>
                        <th className="whitespace-nowrap px-3.5 py-2.5 text-center">
                          Rev
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline/80">
                      {filteredLogs.map((row) => {
                        const isHighlighted = highlightSet.has(row.id);
                        const flashClass = isHighlighted
                          ? highlightVariant === "terracotta"
                            ? "row-flash-terracotta ring-1 ring-inset ring-terracotta/30"
                            : "row-flash-olive ring-1 ring-inset ring-olive/30"
                          : "";
                        const rowKey = isHighlighted
                          ? `${row.id}-${highlightNonce}`
                          : row.id;
                        const highPressure = Number(row.pressure_bar) > 6.0;

                        return (
                          <tr
                            key={rowKey}
                            className={`transition-colors hover:bg-paper/60 ${flashClass}`}
                          >
                            <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-[11px] text-slate-muted">
                              {row.log_date}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 font-semibold text-ink">
                              {row.sector}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 font-mono font-medium text-olive">
                              {row.valve_id}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-medium text-ink">
                              {row.duration_mins} mins
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-medium">
                              <span
                                className={
                                  highPressure
                                    ? "font-semibold text-terracotta"
                                    : "text-ink"
                                }
                              >
                                {Number(row.pressure_bar).toFixed(1)} bar
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-ink">
                              {row.operator_name}
                            </td>
                            <td className="max-w-[200px] truncate px-3.5 py-2.5 text-slate-muted">
                              {row.notes || "-"}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-center">
                              <span
                                className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[10.5px] font-semibold ${
                                  (row.revision ?? 1) > 1
                                    ? "bg-terracotta/12 text-terracotta"
                                    : "bg-paper text-slate-muted border border-hairline"
                                }`}
                              >
                                v{row.revision ?? 1}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Native-App Cards */}
                <div className="divide-y divide-hairline md:hidden">
                  {filteredLogs.map((row) => {
                    const isHighlighted = highlightSet.has(row.id);
                    const flashClass = isHighlighted
                      ? highlightVariant === "terracotta"
                        ? "row-flash-terracotta"
                        : "row-flash-olive"
                      : "";
                    const rowKey = isHighlighted
                      ? `${row.id}-${highlightNonce}`
                      : row.id;

                    return (
                      <div key={rowKey} className={`p-3.5 ${flashClass}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-ink">
                                {row.sector}
                              </span>
                              <span className="font-mono text-xs font-semibold text-olive">
                                {row.valve_id}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-muted">
                              <span className="font-mono">{row.log_date}</span> ·{" "}
                              {row.operator_name}
                            </p>
                          </div>

                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-[10.5px] font-semibold ${
                              (row.revision ?? 1) > 1
                                ? "bg-terracotta/12 text-terracotta"
                                : "border border-hairline bg-paper text-slate-muted"
                            }`}
                          >
                            v{row.revision ?? 1}
                          </span>
                        </div>

                        <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl border border-hairline bg-paper/70 px-3 py-2">
                          <div>
                            <span className="block text-[10px] uppercase tracking-wide text-slate-muted">
                              Duration
                            </span>
                            <span className="font-mono text-xs font-semibold text-ink">
                              {row.duration_mins} mins
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase tracking-wide text-slate-muted">
                              Pressure
                            </span>
                            <span
                              className={`font-mono text-xs font-semibold ${
                                Number(row.pressure_bar) > 6.0
                                  ? "text-terracotta"
                                  : "text-ink"
                              }`}
                            >
                              {Number(row.pressure_bar).toFixed(1)} bar
                            </span>
                          </div>
                        </div>

                        {row.notes && (
                          <p className="mt-2 text-xs text-slate-muted">
                            Note: {row.notes}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )
          ) : auditEntries.length === 0 ? (
            <div className="flex h-56 flex-col items-center justify-center gap-1.5 px-4 text-center">
              <History className="h-6 w-6 text-slate-muted/60" />
              <p className="text-sm font-semibold text-ink">No change history recorded yet</p>
              <p className="text-xs text-slate-muted">
                Every saved or edited irrigation log creates an immutable audit record here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-hairline">
              {auditEntries.map((entry) => {
                const isUpdate = entry.action_type.toUpperCase() === "UPDATED";
                return (
                  <div
                    key={entry.id}
                    className="flex flex-col gap-1.5 px-4 py-3 hover:bg-paper/45"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide ${
                            isUpdate
                              ? "bg-terracotta/12 text-terracotta"
                              : "bg-olive/10 text-olive"
                          }`}
                        >
                          {entry.action_type}
                        </span>
                        <span className="text-xs font-semibold text-ink">
                          {entry.actor_name}
                        </span>
                      </div>

                      <span className="font-mono text-[11px] text-slate-muted">
                        {formatTimestamp(entry.created_at)}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-ink">{entry.summary}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

interface KpiCardProps {
  label: string;
  value: string;
  subtext: string;
  icon: React.ReactNode;
  mono?: boolean;
}

function KpiCard({ label, value, subtext, icon, mono }: KpiCardProps) {
  return (
    <div className="rounded-xl border border-hairline bg-surface p-3 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-slate-muted">{label}</span>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-paper">
          {icon}
        </span>
      </div>
      <div
        className={`mt-1.5 text-xl font-bold tracking-tight text-ink sm:text-2xl ${
          mono ? "font-mono" : ""
        }`}
      >
        {value}
      </div>
      <p className="mt-0.5 truncate font-mono text-[10.5px] text-slate-muted">
        {subtext}
      </p>
    </div>
  );
}
