"use client";

import {
  Download,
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
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-2.5 rounded-[26px] bg-white/90 px-3.5 py-2.5 shadow-[0_0_0_1px_rgba(0,0,0,0.05),0_6px_18px_rgba(0,0,0,0.06)] backdrop-blur-md lg:flex-row lg:items-center lg:justify-between lg:rounded-full lg:px-5 lg:py-2">
        {/* Brand Title + Mobile Status Row */}
        <div className="flex items-center justify-between gap-3">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              onViewChange("operator");
            }}
            aria-label="Irrigation Ops Portal home"
            className="flex items-center gap-2.5 text-ink"
          >
            <span className="flex h-8 w-9 shrink-0 items-center justify-center rounded-full bg-pill text-olive">
              <svg viewBox="0 0 30 22" className="h-4 w-5" aria-hidden="true">
                <circle cx="4" cy="17" r="3.6" fill="currentColor" />
                <path
                  d="M10.5 18.5 16.8 5.2 25.5 18.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="5.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <div className="flex flex-col leading-none">
              <span className="text-[17px] font-semibold tracking-[-0.04em] text-ink sm:text-[19px]">
                Irrigation Ops Portal
              </span>
              <span className="mt-0.5 text-[11px] font-medium text-slate-muted">
                Voice &amp; Cloud Logbook
              </span>
            </div>
          </a>

          {/* Mobile compact status + export */}
          <div className="flex items-center gap-2 lg:hidden">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                cloudStatus.connected
                  ? "bg-pill text-[#2c3a10]"
                  : "bg-terracotta/12 text-terracotta"
              }`}
              title={cloudStatus.statusLabel}
            >
              <span className="relative flex h-2 w-2">
                {cloudStatus.connected && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    cloudStatus.connected ? "bg-green" : "bg-terracotta"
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
              className="botanical-btn h-8! px-3! text-xs!"
              aria-label="Export Excel (.xlsx)"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>Export .xlsx</span>
            </button>
          </div>
        </div>

        {/* Center View Switcher Tabs */}
        <nav
          aria-label="Portal views"
          className="grid grid-cols-2 rounded-full border border-hairline bg-paper p-1 lg:flex lg:items-center lg:gap-1"
        >
          <button
            type="button"
            onClick={() => onViewChange("operator")}
            className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold tracking-[-0.01em] transition-all sm:text-[13px] ${
              activeView === "operator"
                ? "bg-pill text-[#2c3a10] shadow-xs"
                : "text-slate-muted hover:text-ink"
            }`}
          >
            <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
            <span>Operator Workspace</span>
          </button>

          <button
            type="button"
            onClick={() => onViewChange("admin")}
            className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold tracking-[-0.01em] transition-all sm:text-[13px] ${
              activeView === "admin"
                ? "bg-pill text-[#2c3a10] shadow-xs"
                : "text-slate-muted hover:text-ink"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>Admin Control Panel</span>
          </button>
        </nav>

        {/* Right Side Desktop Status Pill + Export */}
        <div className="hidden items-center gap-2.5 lg:flex">
          <div
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${
              cloudStatus.connected
                ? "bg-pill text-[#2c3a10]"
                : "bg-terracotta/12 text-terracotta"
            }`}
          >
            <span className="relative flex h-2 w-2">
              {cloudStatus.connected && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  cloudStatus.connected ? "bg-green" : "bg-terracotta"
                }`}
              />
            </span>
            <span>{cloudStatus.statusLabel}</span>
          </div>

          <button
            type="button"
            onClick={onExportExcel}
            disabled={isExporting}
            className="botanical-btn"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>Export Excel (.xlsx)</span>
          </button>
        </div>
      </div>
    </header>
  );
}
