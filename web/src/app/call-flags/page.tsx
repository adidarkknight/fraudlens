"use client";

import React, { useEffect, useState } from "react";
import { PhoneCall, Search, ShieldAlert } from "lucide-react";
import { useLang } from "@/components/providers";
import { API_BASE_URL, type RiskLevel } from "@/lib/api";
import { PageHeader, SeverityBadge } from "@/components/ui";

interface CallLookupOut {
  number_e164: string;
  risk_level: RiskLevel;
  risk_score: number;
  matched_prefix: string | null;
  region_reported: string | null;
  region_disclaimer: string;
  report_count: number;
  tags: string[];
  reasons_en: string[];
  reasons_hi: string[];
  is_demo: boolean;
}

interface OfflineCacheOut {
  flagged_prefixes: string[];
  numbers: {
    number_e164: string;
    risk_level: RiskLevel;
    region_reported: string | null;
    report_count: number;
    tags: string[];
    is_demo: boolean;
  }[];
  demo_note: string;
}

export default function CallFlagsPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [query, setQuery] = useState("");
  const [lookup, setLookup] = useState<CallLookupOut | null>(null);
  const [cache, setCache] = useState<OfflineCacheOut | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runLookup = async (rawNumber: string) => {
    const num = rawNumber.trim();
    if (!num) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/calls/lookup?number=${encodeURIComponent(num)}`);
      if (!res.ok) throw new Error("Lookup failed");
      setLookup((await res.json()) as CallLookupOut);
    } catch {
      setError(hi ? "यह नंबर अभी जाँचा नहीं जा सका।" : "Could not check this number right now.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void fetch(`${API_BASE_URL}/calls/cache`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: OfflineCacheOut | null) => setCache(d))
      .catch(() => null);

    if (typeof window !== "undefined") {
      const num = new URLSearchParams(window.location.search).get("number")?.trim();
      if (num) {
        setQuery(num);
        void runLookup(num);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLookup(query);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={hi ? "नंबर सुरक्षा" : "Number Lookup"}
        title={hi ? "स्कैम कॉल फ़्लैग" : "Call Flags"}
        subtitle={
          hi
            ? "वापस कॉल करने से पहले अनजान नंबर की जाँच करें। केवल रिपोर्ट किए गए क्षेत्र दिखाए जाते हैं, लाइव लोकेशन नहीं।"
            : "Check unfamiliar phone numbers before calling back. Only reported regions are shown — never live caller location."
        }
      />

      <form onSubmit={handleLookup} className="fl-card space-y-4 p-6">
        <label htmlFor="call-lookup-input" className="text-sm font-medium text-fg">
          {hi ? "फ़ोन नंबर दर्ज करें" : "Enter a phone number"}
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="call-lookup-input"
            type="tel"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="+91 98XXXXXXXX"
            className="fl-focus-ring h-11 flex-1 rounded-lg border border-border bg-bg px-4 text-sm text-fg placeholder:text-fg-muted"
          />
          <button
            type="submit"
            disabled={busy || !query.trim()}
            className="fl-focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>{busy ? (hi ? "जाँच जारी…" : "Checking…") : hi ? "जाँचें" : "Check"}</span>
          </button>
        </div>
        {error ? <p className="text-xs text-red-400">{error}</p> : null}

        {lookup ? (
          <div className="space-y-3 rounded-xl border border-border-strong bg-bg p-4">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge level={lookup.risk_level} />
              <span className="text-sm font-semibold text-fg">{lookup.risk_score}/100</span>
              {lookup.is_demo ? (
                <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                  DEMO
                </span>
              ) : null}
            </div>
            <p className="font-mono text-sm font-semibold text-fg">{lookup.number_e164}</p>
            {lookup.region_reported ? (
              <p className="text-xs text-fg-muted">
                {hi ? "रिपोर्ट क्षेत्र:" : "Reported region:"} {lookup.region_reported}
              </p>
            ) : null}
            <ul className="space-y-1 text-xs text-fg-muted">
              {(hi ? lookup.reasons_hi : lookup.reasons_en).map((r) => (
                <li key={r} className="flex gap-2">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-fg-muted">
              {hi
                ? "कोई भी जाँच सुरक्षा की पूरी गारंटी नहीं दे सकती। हम कॉल ऑडियो रिकॉर्ड नहीं करते।"
                : "No check can guarantee safety. FraudLens never records call audio."}
            </p>
          </div>
        ) : null}
      </form>

      {cache ? (
        <section className="fl-card space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-fg">
              <PhoneCall className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{hi ? "रिपोर्ट किए गए नंबर" : "Reported Numbers"}</span>
            </h2>
            {cache.flagged_prefixes.length > 0 ? (
              <span className="text-xs text-fg-muted">
                {hi ? "जोखिम प्रीफ़िक्स:" : "Flagged prefixes:"} {cache.flagged_prefixes.join(", ")}
              </span>
            ) : null}
          </div>
          {cache.numbers.length === 0 ? (
            <p className="text-sm text-fg-muted">
              {hi ? "अभी कोई नंबर सूचीबद्ध नहीं है।" : "No flagged numbers listed yet."}
            </p>
          ) : (
            <div className="divide-y divide-border">
              {cache.numbers.map((n) => (
                <div key={n.number_e164} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-medium text-fg">{n.number_e164}</span>
                      {n.is_demo ? (
                        <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-500">
                          DEMO
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-fg-muted">
                      {n.region_reported ?? (hi ? "कोई क्षेत्र रिपोर्ट नहीं" : "No region reported")}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-fg-muted">
                      {n.report_count} {hi ? "रिपोर्ट" : "reports"}
                    </span>
                    <SeverityBadge level={n.risk_level} />
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="text-[11px] text-fg-muted">{cache.demo_note}</p>
        </section>
      ) : null}
    </div>
  );
}
