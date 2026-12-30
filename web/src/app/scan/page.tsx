"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Link2, Mail, MessageSquareText, SearchCheck } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { scanLink, scanMessage, type ScanResultOut } from "@/lib/api";
import { PageHeader, SeverityBadge } from "@/components/ui";
import { ScanResultPanel } from "@/components/scan-result-panel";
import { GmailPanel } from "@/components/gmail-panel";

// Strictly harmless test examples (no live malicious domains)
const TEST_EXAMPLES = [
  {
    labelEn: "Harmless KYC phishing test",
    labelHi: "हानिरहित KYC फ़िशिंग उदाहरण",
    mode: "message" as const,
    value:
      "URGENT: Your SBI KYC has expired! Share OTP 482910 or visit https://example.com/sbi-kyc-update to avoid account block within 24 hours.",
  },
  {
    labelEn: "Harmless Hindi reward test",
    labelHi: "हानिरहित हिंदी इनाम उदाहरण",
    mode: "message" as const,
    value:
      "तुरंत! आपको ₹50,000 कैशबैक लॉटरी मिली है। क्लेम करने के लिए demo@okaxis पर अभी भुगतान करें या https://example.org/reward पर जाएं।",
  },
  {
    labelEn: "Harmless normal link",
    labelHi: "सामान्य हानिरहित लिंक",
    mode: "link" as const,
    value: "https://example.com",
  },
];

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
        setError(err instanceof Error ? err.message : "Scan failed. Ensure the backend is running.");
      } finally {
        setBusy(false);
      }
    },
    [getIdToken, lang]
  );

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "gmail") {
      setMode("gmail");
      return;
    }
    const q = searchParams.get("q");
    if (q) {
      setText(q);
      const looksLikeUrlOnly = /^https?:\/\/\S+$/i.test(q.trim());
      const inferredMode = looksLikeUrlOnly ? "link" : "message";
      setMode(inferredMode);
      void runScan(q, inferredMode);
    }
    // Run once on initial query arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "gmail") return;
    void runScan(text, mode);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow={hi ? "लाइव स्कैन केंद्र" : "Live Scan Center"}
        title={hi ? "संदेश या लिंक की जाँच करें" : "Check a Message or Link"}
        subtitle={
          hi
            ? "संवेदनशील मान (OTP, कार्ड, खाता, आधार, PAN) AI को भेजने से पहले मास्क किए जाते हैं। संदिग्ध लिंक कभी भी आपके डिवाइस पर नहीं खोले जाते।"
            : "OTPs, cards, accounts, Aadhaar, and PAN are masked before AI analysis. Suspicious links are never opened on your device."
        }
      />

      {/* Mode Switch */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setMode("message")}
          aria-pressed={mode === "message"}
          className={`fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${
            mode === "message"
              ? "border-border-strong bg-primary text-primary-fg"
              : "border-border bg-surface text-fg hover:border-border-strong"
          }`}
        >
          <MessageSquareText className="h-4 w-4" aria-hidden="true" />
          <span>{hi ? "संदेश / SMS" : "Message / SMS"}</span>
        </button>
        <button
          type="button"
          onClick={() => setMode("link")}
          aria-pressed={mode === "link"}
          className={`fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${
            mode === "link"
              ? "border-border-strong bg-primary text-primary-fg"
              : "border-border bg-surface text-fg hover:border-border-strong"
          }`}
        >
          <Link2 className="h-4 w-4" aria-hidden="true" />
          <span>{hi ? "केवल लिंक" : "Link Only"}</span>
        </button>
        <button
          type="button"
          onClick={() => setMode("gmail")}
          aria-pressed={mode === "gmail"}
          className={`fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${
            mode === "gmail"
              ? "border-border-strong bg-primary text-primary-fg"
              : "border-border bg-surface text-fg hover:border-border-strong"
          }`}
        >
          <Mail className="h-4 w-4" aria-hidden="true" />
          <span>{hi ? "Gmail जाँच" : "Gmail Check"}</span>
        </button>
      </div>

      {mode === "gmail" ? (
        <GmailPanel />
      ) : (
      <>
      <form onSubmit={handleSubmit} className="fl-card space-y-4 p-6">

        <div>
          <label htmlFor="scan-textarea" className="sr-only">
            {mode === "link"
              ? hi
                ? "लिंक पेस्ट करें"
                : "Paste a suspicious link"
              : hi
              ? "संदेश पेस्ट करें"
              : "Paste a suspicious message"}
          </label>
          {mode === "link" ? (
            <input
              id="scan-textarea"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="https://example.com/..."
              className="fl-focus-ring h-12 w-full rounded-xl border border-border bg-bg px-4 text-sm text-fg placeholder:text-fg-muted"
            />
          ) : (
            <textarea
              id="scan-textarea"
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                hi
                  ? "यहाँ संदिग्ध SMS, WhatsApp संदेश या ईमेल अंश पेस्ट करें…"
                  : "Paste a suspicious SMS, WhatsApp message, or email excerpt…"
              }
              className="fl-focus-ring w-full rounded-xl border border-border bg-bg p-4 text-sm text-fg placeholder:text-fg-muted"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            disabled={busy || !text.trim()}
            className="fl-focus-ring inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            <SearchCheck className="h-4 w-4" aria-hidden="true" />
            <span>{busy ? (hi ? "जाँच जारी…" : "Analyzing…") : hi ? "अभी जाँचें" : "Analyze now"}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <SeverityBadge level="low" />
            <SeverityBadge level="medium" />
            <SeverityBadge level="high" />
          </div>
        </div>

        {/* Harmless Test Examples */}
        <div className="border-t border-border pt-4">
          <p className="mb-2 text-xs font-medium text-fg-muted">
            {hi ? "हानिरहित परीक्षण उदाहरण:" : "Harmless test examples:"}
          </p>
          <div className="flex flex-wrap gap-2">
            {TEST_EXAMPLES.map((ex) => (
              <button
                key={ex.labelEn}
                type="button"
                onClick={() => {
                  setMode(ex.mode);
                  setText(ex.value);
                }}
                className="fl-focus-ring rounded-full border border-border bg-bg px-3 py-1.5 text-xs text-fg hover:border-border-strong"
              >
                {hi ? ex.labelHi : ex.labelEn}
              </button>
            ))}
          </div>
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
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-12 text-sm text-fg-muted">Loading scanner…</div>}>
      <ScanWorkspace />
    </Suspense>
  );
}
