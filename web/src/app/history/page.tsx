"use client";

import React, { useEffect, useState } from "react";
import { useAuth, useLang } from "@/components/providers";
import { fetchScanHistory, type ScanHistoryItem } from "@/lib/api";
import { PageHeader, PhaseBanner, SeverityBadge } from "@/components/ui";

export default function HistoryPage() {
  const { lang } = useLang();
  const { user, getIdToken } = useAuth();
  const hi = lang === "hi";
  const [items, setItems] = useState<ScanHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setItems([]);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    void getIdToken()
      .then((tok) => (tok ? fetchScanHistory(tok) : []))
      .then((rows) => {
        if (active) setItems(rows);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load history.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, getIdToken]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow={hi ? "डेटा न्यूनतमकरण" : "Data Minimization"}
        title={hi ? "स्कैन इतिहास" : "Scan History"}
        subtitle={
          hi
            ? "केवल मास्क किए गए सारांश और निर्णय यहाँ दिखेंगे — पूरा ईमेल या सेव कॉन्टैक्ट SMS कभी संग्रहित नहीं होता।"
            : "Only masked summaries, scores, and reasons are stored — never full email bodies or saved-contact SMS."
        }
      />

      {!user ? (
        <PhaseBanner
          phase={hi ? "साइन इन आवश्यक" : "Sign-in required"}
          title={hi ? "अपना स्कैन इतिहास देखने के लिए साइन इन करें" : "Sign in to view your saved scan history"}
          description={
            hi
              ? "गोपनीयता के लिए बिना साइन इन किए गए स्कैन किसी खाते में सहेजे नहीं जाते। Firebase कॉन्फ़िगर होते ही आपका इतिहास यहाँ दिखेगा।"
              : "Anonymous preview scans are never persisted. Once Firebase Auth is configured and you sign in, your masked scan history and auto-deletion expiry dates appear here."
          }
        />
      ) : loading ? (
        <p className="text-sm text-fg-muted">{hi ? "लोड हो रहा है…" : "Loading history…"}</p>
      ) : error ? (
        <p className="text-sm text-red-400">{error}</p>
      ) : items.length === 0 ? (
        <p className="fl-card p-6 text-sm text-fg-muted">
          {hi ? "अभी कोई सहेजा गया स्कैन नहीं है।" : "No saved scans yet. Run a check on the Scan page."}
        </p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <article key={item.id} className="fl-card space-y-2 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SeverityBadge level={item.level} />
                  <span className="text-xs font-semibold text-fg">
                    {item.total_score}/100 · {item.scam_type.replaceAll("_", " ")}
                  </span>
                </div>
                <span className="text-xs text-fg-muted">
                  {new Date(item.created_at).toLocaleString()}
                </span>
              </div>
              <p className="font-mono text-xs text-fg-muted">{item.masked_content}</p>
              <p className="text-[11px] text-fg-muted">
                {item.source} · {item.ai_used ? "Rules + AI" : "Rules-only"}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
