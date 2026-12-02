"use client";

import {
  Download,
  Droplets,
  LayoutDashboard,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import type { CloudStatus, PortalView } from "@/types/irrigation";

interface PortalHeaderProps {
  activeView: PortalView;
  onViewChange: (view: PortalView) => void;
  cloudStatus: CloudStatus;
  onExportExcel: () => void;
  isExporting: boolean;
}

export function PortalHeader({
  activeView,
  onViewChange,
  cloudStatus,
  onExportExcel,
  isExporting,
}: PortalHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-surface/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Brand Title + Mobile Status */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-olive text-white shadow-xs">
              <Droplets className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-ink sm:text-lg">
                Irrigation Ops Portal
              </h1>
              <p className="text-xs font-medium text-slate-muted">
                Voice &amp; Cloud Logbook
              </p>
            </div>
          </div>

          {/* Mobile compact status + export */}
          <div className="flex items-center gap-2 lg:hidden">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                cloudStatus.connected
                  ? "border-olive/20 bg-olive/5 text-olive"
                  : "border-terracotta/25 bg-terracotta/10 text-terracotta"
              }`}
              title={cloudStatus.statusLabel}
            >
              <span className="relative flex h-2 w-2">
                {cloudStatus.connected && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    cloudStatus.connected ? "bg-emerald-600" : "bg-terracotta"
                  }`}
                />
              </span>
              <span className="hidden sm:inline">{cloudStatus.statusLabel}</span>
              <span className="sm:hidden">
                {cloudStatus.connected ? "Connected" : "Offline"}
              </span>
            </span>

            <button
              type="button"
              onClick={onExportExcel}
              disabled={isExporting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-hairline bg-paper px-2.5 text-xs font-semibold text-ink transition-colors hover:border-olive/40 hover:bg-surface disabled:opacity-60"
              aria-label="Export Excel (.xlsx)"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-olive" />
              ) : (
                <Download className="h-3.5 w-3.5 text-olive" />
              )}
              <span className="hidden xs:inline sm:inline">Export .xlsx</span>
            </button>
          </div>
        </div>

        {/* Center View Switcher Tabs */}
        <nav
          aria-label="Portal views"
          className="grid grid-cols-2 rounded-xl border border-hairline bg-paper p-1 lg:flex lg:items-center lg:gap-1"
        >
          <button
            type="button"
            onClick={() => onViewChange("operator")}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
              activeView === "operator"
                ? "bg-surface text-olive shadow-xs ring-1 ring-hairline"
                : "text-slate-muted hover:text-ink"
            }`}
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            <span>Operator Workspace</span>
          </button>

          <button
            type="button"
            onClick={() => onViewChange("admin")}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
              activeView === "admin"
                ? "bg-surface text-olive shadow-xs ring-1 ring-hairline"
                : "text-slate-muted hover:text-ink"
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Admin Control Panel</span>
          </button>
        </nav>

        {/* Right Side Desktop Status Pill + Export */}
        <div className="hidden items-center gap-3 lg:flex">
          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
              cloudStatus.connected
                ? "border-olive/20 bg-olive/5 text-olive"
                : "border-terracotta/30 bg-terracotta/10 text-terracotta"
            }`}
          >
            <span className="relative flex h-2 w-2">
              {cloudStatus.connected && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  cloudStatus.connected ? "bg-emerald-600" : "bg-terracotta"
                }`}
              />
            </span>
            <span>{cloudStatus.statusLabel}</span>
          </div>

          <button
            type="button"
            onClick={onExportExcel}
            disabled={isExporting}
            className="inline-flex items-center gap-2 rounded-xl bg-olive px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-olive-dark disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Export Excel (.xlsx)</span>
          </button>
        </div>
      </div>
    </header>
  );
}
