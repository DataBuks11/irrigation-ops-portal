"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle, X } from "lucide-react";
import type { TaskReminder } from "@/types/irrigation";
import {
  buildWhatsAppReminderMessage,
  sanitizePhoneForWhatsApp,
} from "@/lib/formatters";

interface WhatsAppPreviewModalProps {
  reminder: TaskReminder | null;
  onClose: () => void;
}

export function WhatsAppPreviewModal({
  reminder,
  onClose,
}: WhatsAppPreviewModalProps) {
  const [copied, setCopied] = useState(false);

  if (!reminder) return null;

  const message = buildWhatsAppReminderMessage(reminder);
  const cleanPhone = sanitizePhoneForWhatsApp(reminder.phone);
  const waHref = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 p-4 backdrop-blur-[3px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsapp-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-[26px] border border-hairline bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-hairline bg-paper px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-olive text-[#f3f8e4]">
              <MessageCircle className="h-4 w-4" />
            </div>
            <div>
              <h3 id="whatsapp-modal-title" className="text-sm font-semibold text-ink">
                WhatsApp Alert Preview
              </h3>
              <p className="text-xs text-slate-muted">
                Ready to send to {reminder.assigned_to}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="rounded-full p-1.5 text-slate-muted transition-colors hover:bg-hairline/70 hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-full bg-pill/80 px-4 py-2 text-xs">
            <div>
              <span className="text-slate-muted">Recipient: </span>
              <span className="font-semibold text-[#2c3a10]">{reminder.assigned_to}</span>
            </div>
            <div className="font-mono font-medium text-[#2c3a10]">{reminder.phone}</div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-muted">
                Formatted Message
              </span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 rounded-full bg-pill px-2.5 py-1 text-[11px] font-semibold text-[#2c3a10] hover:bg-lime/55"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Text</span>
                  </>
                )}
              </button>
            </div>
            <pre className="whitespace-pre-wrap rounded-[18px] border border-hairline bg-paper p-4 font-mono text-xs leading-relaxed text-ink">
              {message}
            </pre>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center rounded-full border border-hairline bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:bg-paper"
            >
              Close
            </button>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="botanical-btn h-10! px-5! text-xs!"
            >
              <span>Open in WhatsApp</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
