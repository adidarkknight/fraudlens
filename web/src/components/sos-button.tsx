"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, PhoneCall, ShieldAlert, X } from "lucide-react";
import { useLang } from "@/components/providers";

const HOLD_MS = 1200;

/**
 * Global Press-and-Hold SOS button visible on every screen.
 * Prevents accidental activation. Opens dialer with `tel:1930` — never auto-calls.
 */
export function SosButton() {
  const { t } = useLang();
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const startRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopHold = useCallback(() => {
    setHolding(false);
    setProgress(0);
    startRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const tick = useCallback(() => {
    if (startRef.current === null) return;
    const elapsed = performance.now() - startRef.current;
    const ratio = Math.min(1, elapsed / HOLD_MS);
    setProgress(ratio);
    if (ratio >= 1) {
      stopHold();
      setModalOpen(true);
      return;
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [stopHold]);

  const startHold = useCallback(() => {
    if (holding) return;
    setHolding(true);
    startRef.current = performance.now();
    rafRef.current = requestAnimationFrame(tick);
  }, [holding, tick]);

  useEffect(() => () => stopHold(), [stopHold]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  return (
    <>
      <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-2">
        <span className="hidden rounded-full border border-border bg-surface/95 px-3 py-1 text-xs font-medium text-fg-muted shadow-sm backdrop-blur sm:inline-block">
          {t.sos.holdHint}
        </span>
        <button
          type="button"
          onPointerDown={startHold}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onKeyDown={(e) => {
            if ((e.key === " " || e.key === "Enter") && !e.repeat) {
              e.preventDefault();
              startHold();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === " " || e.key === "Enter") stopHold();
          }}
          aria-label={`${t.sos.fabLabel} — ${t.sos.holdHint}`}
          className="fl-focus-ring relative flex h-14 min-w-[128px] select-none items-center justify-center gap-2 overflow-hidden rounded-full border border-red-400/60 bg-red-700 px-5 text-sm font-bold text-white shadow-lg transition-transform active:scale-95 hover:bg-red-600"
        >
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 bg-white/30"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
          <ShieldAlert className="relative h-5 w-5" aria-hidden="true" />
          <span className="relative">{t.sos.fabLabel}</span>
        </button>
      </div>

      {modalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sos-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="fl-card w-full max-w-md space-y-6 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-red-600/20 text-red-400">
                  <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 id="sos-modal-title" className="text-xl font-bold text-fg">
                  {t.sos.modalTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={t.sos.close}
                className="fl-focus-ring flex h-11 w-11 items-center justify-center rounded-full border border-border text-fg hover:border-border-strong"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-sm leading-relaxed text-fg-muted">{t.sos.modalBody}</p>

            <div className="space-y-3">
              <a
                href="tel:1930"
                className="fl-focus-ring flex h-12 w-full items-center justify-center gap-2 rounded-full bg-red-700 px-5 text-sm font-semibold text-white hover:bg-red-600"
              >
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                <span>{t.sos.dial1930}</span>
              </a>

              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="fl-focus-ring flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border bg-surface-elevated px-5 text-sm font-semibold text-fg hover:border-border-strong"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>{t.sos.openPortal}</span>
              </a>
            </div>

            <p className="text-xs text-fg-muted">{t.sos.noAutoCallNote}</p>
          </div>
        </div>
      ) : null}
    </>
  );
}
