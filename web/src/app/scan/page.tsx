"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Link2, Mail, MessageSquareText, SearchCheck } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { scanLink, scanMessage, type ScanResultOut } from "@/lib/api";
import { PageHeader } from "@/components/ui";
import { ScanResultPanel } from "@/components/scan-result-panel";
import { GmailPanel } from "@/components/gmail-panel";

function ScanWorkspace() {
  const { lang } = useLang();
  const { getIdToken } = useAuth();
  const searchParams = useSearchParams();
  const hi = lang === "hi";

  const [mode, setMode] = useState<"message" | "link" | "gmail">("message");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResultOut | null>(null);

  const runScan = useCallback(
    async (value: string, scanMode: "message" | "link") => {
      const cleaned = value.trim();
      if (!cleaned) return;
      setBusy(true);
      setError(null);
      setResult(null);
      try {
        const token = await getIdToken();
        const out =
          scanMode === "link"
            ? await scanLink(cleaned, lang, token)
            : await scanMessage(cleaned, lang, token);
        setResult(out);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : hi
            ? "जाँच पूरी नहीं हो सकी। कृपया थोड़ी देर बाद फिर प्रयास करें।"
            : "Could not complete this check. Please try again shortly."
        );
      } finally {
        setBusy(false);
      }
    },
    [getIdToken, lang, hi]
  );

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "gmail") {
      setMode("gmail");
      return;
    }
    if (tabParam === "link") {
      setMode("link");
    }
    const q = searchParams.get("q");
    if (q) {
      setText(q);
      const looksLikeUrlOnly = /^https?:\/\/\S+$/i.test(q.trim());
      const inferredMode = looksLikeUrlOnly ? "link" : "message";
      setMode(inferredMode);
      void runScan(q, inferredMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "gmail") return;
    void runScan(text, mode);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-12 lg:px-8">
      <PageHeader
        eyebrow={hi ? "स्कैन केंद्र" : "Scan Center"}
        title={hi ? "संदेश, लिंक या ईमेल की जाँच करें" : "Check a message, link, or email"}
        subtitle={
          hi
            ? "OTP, कार्ड, खाता, आधार और PAN जैसे संवेदनशील नंबर जाँच से पहले छिपाए जाते हैं। कोई भी जाँच पूरी सुरक्षा की गारंटी नहीं दे सकती।"
            : "Sensitive values like OTPs, cards, accounts, Aadhaar, and PAN are masked before analysis. No check can guarantee safety."
        }
      />

      {/* Mode Switch */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "message" as const, label: hi ? "संदेश / SMS" : "Message / SMS", icon: MessageSquareText },
          { id: "link" as const, label: hi ? "लिंक जाँच" : "Link only", icon: Link2 },
          { id: "gmail" as const, label: hi ? "Gmail जाँच" : "Gmail check", icon: Mail },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              aria-pressed={active}
              className={`fl-focus-ring inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition-colors ${
                active
                  ? "border-primary bg-primary text-primary-fg"
                  : "border-border bg-surface text-fg-muted hover:border-border-strong hover:text-fg"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {mode === "gmail" ? (
        <GmailPanel />
      ) : (
        <>
          <form onSubmit={handleSubmit} className="fl-card space-y-4 p-6">
            <div>
              <label htmlFor="scan-textarea" className="mb-2 block text-sm font-medium text-fg">
                {mode === "link"
                  ? hi
                    ? "संदिग्ध लिंक पेस्ट करें"
                    : "Paste the suspicious link"
                  : hi
                  ? "संदिग्ध संदेश पेस्ट करें"
                  : "Paste the suspicious message"}
              </label>
              {mode === "link" ? (
                <input
                  id="scan-textarea"
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="https://"
                  className="fl-focus-ring h-12 w-full rounded-lg border border-border bg-bg px-4 text-sm text-fg placeholder:text-fg-muted"
                />
              ) : (
                <textarea
                  id="scan-textarea"
                  rows={5}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={
                    hi
                      ? "यहाँ संदिग्ध SMS, WhatsApp संदेश या ईमेल अंश पेस्ट करें…"
                      : "Paste an SMS, WhatsApp message, or email excerpt here…"
                  }
                  className="fl-focus-ring w-full rounded-lg border border-border bg-bg p-4 text-sm text-fg placeholder:text-fg-muted"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={busy || !text.trim()}
                className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
              >
                <SearchCheck className="h-4 w-4" aria-hidden="true" />
                <span>
                  {busy ? (hi ? "जाँच जारी…" : "Checking…") : hi ? "अभी जाँचें" : "Check now"}
                </span>
              </button>
              <p className="text-xs text-fg-muted">
                {hi ? "संदिग्ध लिंक आपके डिवाइस पर नहीं खोले जाते।" : "Suspicious links are never opened on your device."}
              </p>
            </div>
          </form>

          {error ? (
            <div role="alert" className="fl-card border-red-500/40 p-4 text-sm text-red-400">
              {error}
            </div>
          ) : null}

          {result ? <ScanResultPanel result={result} /> : null}
        </>
      )}
    </div>
  );
}

export default function ScanPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-6 py-12 text-sm text-fg-muted">
          Loading…
        </div>
      }
    >
      <ScanWorkspace />
    </Suspense>
  );
}
