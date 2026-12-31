"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Link2, MessageSquareText, SearchCheck } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { tr } from "@/lib/i18n";
import { scanLink, scanMessage, type ScanResultOut } from "@/lib/api";
import { PageHeader } from "@/components/ui";
import { ScanResultPanel } from "@/components/scan-result-panel";

function ScanWorkspace() {
  const { lang } = useLang();
  const { getIdToken } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const hi = lang === "hi";

  const [mode, setMode] = useState<"message" | "link">("message");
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
      const gmailState = searchParams.get("gmail");
      router.replace(gmailState ? `/gmail-alerts?gmail=${encodeURIComponent(gmailState)}` : "/gmail-alerts");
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
    void runScan(text, mode);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-12 lg:px-8">
      <PageHeader
        eyebrow={tr(lang, "Scan Center", "स्कैन केंद्र", "स्कॅन केंद्र")}
        title={tr(lang, "Check a message or link", "संदेश या लिंक की जाँच करें", "मेसेज किंवा लिंक तपासा")}
      />

      {/* Mode Switch */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "message" as const, label: tr(lang, "Message / SMS", "संदेश / SMS", "मेसेज / SMS"), icon: MessageSquareText },
          { id: "link" as const, label: tr(lang, "Link only", "लिंक जाँच", "फक्त लिंक"), icon: Link2 },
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

      <form onSubmit={handleSubmit} className="fl-card space-y-4 p-6">
        <div>
          <label htmlFor="scan-textarea" className="mb-2 block text-sm font-medium text-fg">
            {mode === "link"
              ? tr(lang, "Paste the suspicious link", "संदिग्ध लिंक पेस्ट करें", "संशयित लिंक पेस्ट करा")
              : tr(lang, "Paste the suspicious message", "संदिग्ध संदेश पेस्ट करें", "संशयित मेसेज पेस्ट करा")}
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
              placeholder={tr(
                lang,
                "Paste an SMS, WhatsApp message, or email excerpt here…",
                "यहाँ संदिग्ध SMS, WhatsApp संदेश या ईमेल अंश पेस्ट करें…",
                "येथे संशयित SMS, WhatsApp मेसेज किंवा ईमेल मजकूर पेस्ट करा…"
              )}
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
              {busy
                ? tr(lang, "Checking…", "जाँच जारी…", "तपासणी सुरू…")
                : tr(lang, "Check now", "अभी जाँचें", "आता तपासा")}
            </span>
          </button>
        </div>
      </form>

      {error ? (
        <div role="alert" className="fl-card border-red-500/40 p-4 text-sm text-red-400">
          {error}
        </div>
      ) : null}

      {result ? <ScanResultPanel result={result} /> : null}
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
