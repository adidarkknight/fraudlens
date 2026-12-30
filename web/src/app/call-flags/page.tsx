"use client";

import React, { useEffect, useState } from "react";
import { PhoneCall, Search, ShieldAlert } from "lucide-react";
import { useLang } from "@/components/providers";
import { API_BASE_URL, type RiskLevel } from "@/lib/api";
import { PageHeader, PhaseBanner, SeverityBadge } from "@/components/ui";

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
  const [query, setQuery] = useState("+919999900001");
  const [lookup, setLookup] = useState<CallLookupOut | null>(null);
  const [cache, setCache] = useState<OfflineCacheOut | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch(`${API_BASE_URL}/calls/cache`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: OfflineCacheOut | null) => setCache(d))
      .catch(() => null);
  }, []);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/calls/lookup?number=${encodeURIComponent(query.trim())}`);
      if (!res.ok) throw new Error(`API ${res.status}`);
      setLookup((await res.json()) as CallLookupOut);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow="Android CallScreeningService · Live Lookup API"
        title={hi ? "स्कैम कॉल फ़्लैग" : "Scam Call Flags"}
        subtitle={
          hi
            ? "रिपोर्ट किए गए स्कैम नंबर और प्रीफ़िक्स की जाँच। हम केवल रिपोर्ट किए गए क्षेत्र दिखाते हैं — कभी भी कॉलर की लाइव लोकेशन नहीं।"
            : "Check reported scam numbers and spam prefixes. Reported regions only — never live caller location. Zero call audio recording."
        }
      />

      {/* Live Number Lookup */}
      <form onSubmit={handleLookup} className="fl-card space-y-4 p-6">
        <label htmlFor="call-lookup-input" className="text-sm font-semibold text-fg">
          {hi ? "फ़ोन नंबर जांचें (उदाहरण: DEMO नंबर +919999900001)" : "Look up a phone number (try DEMO number +919999900001)"}
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="call-lookup-input"
            type="tel"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="+91..."
            className="fl-focus-ring h-12 flex-1 rounded-full border border-border bg-bg px-4 text-sm text-fg"
          />
          <button
            type="submit"
            disabled={busy}
            className="fl-focus-ring inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>{busy ? (hi ? "जाँच जारी…" : "Checking…") : hi ? "नंबर जांचें" : "Check number"}</span>
          </button>
        </div>
        {error ? <p className="text-xs text-red-400">{error}</p> : null}

        {lookup ? (
          <div className="space-y-3 rounded-xl border border-border-strong bg-bg p-4">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge level={lookup.risk_level} />
              <span className="text-sm font-bold text-fg">{lookup.risk_score}/100</span>
              {lookup.is_demo ? (
                <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-500">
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
            <p className="text-[11px] text-fg-muted">{lookup.region_disclaimer}</p>
          </div>
        ) : null}
      </form>

      {/* Offline Cache Preview */}
      {cache ? (
        <section className="fl-card space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-fg">
              <PhoneCall className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{hi ? "Android ऑफ़लाइन कैश स्नैपशॉट" : "Android Offline Cache Snapshot"}</span>
            </h2>
            <span className="text-xs text-fg-muted">
              {hi ? "फ़्लैग प्रीफ़िक्स:" : "Flagged prefixes:"} {cache.flagged_prefixes.join(", ")}
            </span>
          </div>
          <div className="divide-y divide-border">
            {cache.numbers.map((n) => (
              <div key={n.number_e164} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-fg">{n.number_e164}</span>
                    {n.is_demo ? (
                      <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                        DEMO
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-fg-muted">{n.region_reported ?? "No region reported"}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-fg-muted">{n.report_count} reports</span>
                  <SeverityBadge level={n.risk_level} />
                </div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-fg-muted">{cache.demo_note}</p>
        </section>
      ) : null}

      <PhaseBanner
        phase="Phase 3 Android App"
        title={hi ? "लाइव कॉल स्क्रीनिंग के लिए Android साथी ऐप (d:\\fraudlens\\android)" : "Real call screening runs in the Android app (d:\\fraudlens\\android)"}
        description={
          hi
            ? "ब्राउज़र लाइव फ़ोन कॉल को स्क्रीन नहीं कर सकता। Android Studio से USB पर ऐप इंस्टॉल करें और कॉल टैब में ऑफ़लाइन कैश सिंक करें।"
            : "Web browsers cannot intercept live phone calls. Open d:\\fraudlens\\android in Android Studio, install over USB on an Android 10+ phone, and grant Call Screening + SMS consent."
        }
      />
    </div>
  );
}
