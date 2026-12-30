"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth, useLang } from "@/components/providers";
import { fetchScanHistory, type ScanHistoryItem } from "@/lib/api";
import { PageHeader, SeverityBadge } from "@/components/ui";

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
      .catch(() => {
        if (active) setError(hi ? "इतिहास लोड नहीं हो सका।" : "Could not load your history.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, getIdToken, hi]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-12 lg:px-8">
      <PageHeader
        eyebrow={hi ? "आपकी पिछली जाँचें" : "Your Past Checks"}
        title={hi ? "स्कैन इतिहास" : "History"}
        subtitle={
          hi
            ? "केवल मास्क किए गए सारांश और परिणाम यहाँ सहेजे जाते हैं — पूरा ईमेल या निजी नंबर कभी नहीं।"
            : "Only masked summaries, risk scores, and reasons are saved — never full emails or sensitive numbers."
        }
      />

      {!user ? (
        <div className="fl-card flex flex-col items-start gap-4 p-6">
          <p className="font-heading text-base font-semibold text-fg">
            {hi ? "अपना इतिहास देखने के लिए साइन इन करें" : "Sign in to see your saved checks"}
          </p>
          <p className="max-w-lg text-sm text-fg-muted">
            {hi
              ? "साइन इन किए बिना की गई जाँचें आपके खाते में सहेजी नहीं जातीं।"
              : "Checks run without signing in are never saved to an account."}
          </p>
          <Link
            href="/signin"
            className="fl-focus-ring inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
          >
            {hi ? "साइन इन करें" : "Sign in"}
          </Link>
        </div>
      ) : loading ? (
        <p className="text-sm text-fg-muted">{hi ? "लोड हो रहा है…" : "Loading history…"}</p>
      ) : error ? (
        <p className="text-sm text-red-400">{error}</p>
      ) : items.length === 0 ? (
        <div className="fl-card flex flex-col items-start gap-3 p-6">
          <p className="text-sm text-fg-muted">
            {hi ? "अभी कोई सहेजी गई जाँच नहीं है।" : "No saved checks yet."}
          </p>
          <Link
            href="/scan"
            className="fl-focus-ring inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
          >
            {hi ? "पहली जाँच करें" : "Check a message"}
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <article key={item.id} className="fl-card space-y-2 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SeverityBadge level={item.level} />
                  <span className="text-xs font-medium capitalize text-fg">
                    {item.total_score}/100 · {item.scam_type.replaceAll("_", " ")}
                  </span>
                </div>
                <span className="text-xs text-fg-muted">
                  {new Date(item.created_at).toLocaleString("en-IN")}
                </span>
              </div>
              <p className="font-mono text-xs text-fg-muted">{item.masked_content}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
