"use client";

import Image from "next/image";
import { PORTAL_ASSETS } from "@/lib/themeAssets";
import type { PortalView } from "@/types/irrigation";

const HERO_GRID_SQUARES = [
  { left: "4%", top: "14%", delay: "0s" },
  { left: "11%", top: "24%", delay: "1.1s" },
  { left: "18%", top: "12%", delay: "2.3s" },
  { left: "78%", top: "16%", delay: "0.7s" },
  { left: "85%", top: "26%", delay: "1.9s" },
  { left: "92%", top: "14%", delay: "2.8s" },
];

const GLASS_ACCENTS = [
  { left: "3%", top: "58%", size: "w-11 h-11" },
  { left: "7.5%", top: "70%", size: "w-9 h-9" },
  { left: "88%", top: "56%", size: "w-11 h-11" },
  { left: "83%", top: "72%", size: "w-9 h-9" },
];

interface BotanicalBannerProps {
  activeView: PortalView;
}

export function BotanicalBanner({ activeView }: BotanicalBannerProps) {
  return (
    <section
      aria-label="Irrigation Operations Overview"
      className="relative mb-4 overflow-hidden rounded-[26px] border border-hairline bg-white px-4 py-6 shadow-[0_8px_30px_rgba(18,20,16,0.03)] sm:px-8 sm:py-8"
    >
      {/* Subtle Top Grid Squares */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[55%] overflow-hidden"
        style={{
          WebkitMaskImage: "linear-gradient(to bottom, #000, transparent)",
          maskImage: "linear-gradient(to bottom, #000, transparent)",
        }}
      >
        {HERO_GRID_SQUARES.map((sq, idx) => (
          <div
            key={idx}
            className="grid-sq absolute h-[46px] w-[46px]"
            style={{
              left: sq.left,
              top: sq.top,
              animation: `gridPulse 4s ease-in-out ${sq.delay} infinite`,
            }}
          />
        ))}
      </div>

      {/* Drifting Pastel Watercolor Clouds */}
      <Image
        src={PORTAL_ASSETS.CLOUD_A}
        alt=""
        width={640}
        height={320}
        aria-hidden="true"
        className="drift-a pointer-events-none absolute -left-[8%] -top-[18%] z-10 h-auto w-[44vw] max-w-[340px] opacity-85 sm:-left-[3%] sm:-top-[22%]"
      />
      <Image
        src={PORTAL_ASSETS.CLOUD_B}
        alt=""
        width={620}
        height={310}
        aria-hidden="true"
        className="drift-b pointer-events-none absolute -right-[8%] -top-[14%] z-10 h-auto w-[42vw] max-w-[330px] opacity-85 sm:-right-[3%] sm:-top-[18%]"
      />

      {/* Ambient Looping Watercolor River & Petals Video Layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[72%]"
        style={{
          WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.45) 42%, rgba(0,0,0,0.88) 100%)",
          maskImage: "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.45) 42%, rgba(0,0,0,0.88) 100%)",
        }}
      >
        <video
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          poster={PORTAL_ASSETS.HERO_POSTER}
          src={PORTAL_ASSETS.HERO_VIDEO}
          className="h-full w-full object-cover object-[center_72%] opacity-38"
        />
      </div>

      {/* Frosted Glass Squares */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 hidden sm:block"
      >
        {GLASS_ACCENTS.map((item, idx) => (
          <div
            key={idx}
            className={`glass-sq absolute ${item.size}`}
            style={{ left: item.left, top: item.top }}
          />
        ))}
      </div>

      {/* Centered Editorial Title */}
      <div className="relative z-20 mx-auto flex max-w-2xl flex-col items-center text-center">
        <span className="botanical-pill">
          {activeView === "operator" ? "Voice & Cloud Logbook" : "Operations Control"}
        </span>

        <h1 className="mt-2.5 text-[clamp(24px,3.2vw,42px)] font-normal leading-[1.08] tracking-[-0.04em] text-ink">
          {activeView === "operator" ? (
            <>
              Log every field run with{" "}
              <em className="font-medium italic text-olive">voice precision.</em>
            </>
          ) : (
            <>
              Reminders, team access &amp;{" "}
              <em className="font-medium italic text-olive">cloud records.</em>
            </>
          )}
        </h1>

        <p className="mt-2 max-w-xl rounded-full bg-white/75 px-3.5 py-1 text-xs font-medium text-slate-muted backdrop-blur-xs sm:text-[13px]">
          {activeView === "operator"
            ? "Speak in English or Hinglish, review structured entries before saving, and query live valve totals."
            : "Coordinate field operators via WhatsApp reminders, manage portal roles, and export audit-ready spreadsheets."}
        </p>
      </div>
    </section>
  );
}
