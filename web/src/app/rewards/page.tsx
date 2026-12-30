"use client";

import React, { useEffect, useState } from "react";
import { Award } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { fetchCreditSummary, type CreditSummaryOut } from "@/lib/api";
import { PageHeader, PhaseBanner } from "@/components/ui";

export default function RewardsPage() {
  const { lang } = useLang();
  const { user, getIdToken } = useAuth();
  const hi = lang === "hi";
  const [summary, setSummary] = useState<CreditSummaryOut | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setSummary(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    void getIdToken()
      .then((tok) => (tok ? fetchCreditSummary(tok) : null))
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load credits.");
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
        eyebrow={hi ? "जागरूकता क्रेडिट (कोई नकद मूल्य नहीं)" : "Awareness Credits (No Cash Value)"}
        title={hi ? "रिवॉर्ड्स और पॉइंट्स इतिहास" : "Rewards & Points History"}
        subtitle={
          hi
            ? "प्रत्येक अद्वितीय लिंक के लिए 3 त्वरित सुरक्षा प्रश्नों का उत्तर देने पर दैनिक सीमा के साथ क्रेडिट पॉइंट मिलते हैं। इनका कोई नकद मूल्य नहीं है।"
            : "Earn non-cash credit points once per unique link for answering the 3 safety questions (whatever your answer), capped at 50 points/day."
        }
      />

      {!user ? (
        <PhaseBanner
          phase={hi ? "साइन इन आवश्यक" : "Sign-in required"}
          title={hi ? "पॉइंट्स सहेजने के लिए साइन इन करें" : "Sign in to track awareness points"}
          description={
            hi
              ? "क्रेडिट लेज़र API (/api/v1/credits/summary) लाइव है। पॉइंट्स का कोई नकद मूल्य नहीं है।"
              : "The credit ledger API (/api/v1/credits/summary) is live with unique-link deduplication and a daily limit of 50 pts/day. Points carry zero monetary value."
          }
        />
      ) : loading ? (
        <p className="text-sm text-fg-muted">{hi ? "लोड हो रहा है…" : "Loading points…"}</p>
      ) : error ? (
        <p className="text-sm text-red-400">{error}</p>
      ) : summary ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="fl-card space-y-2 p-6">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
                <Award className="h-4 w-4" aria-hidden="true" />
                <span>{hi ? "कुल पॉइंट्स" : "Total Points"}</span>
              </div>
              <p className="text-4xl font-bold text-fg">{summary.total_points}</p>
              <p className="text-xs text-fg-muted">{summary.no_cash_value_notice}</p>
            </div>

            <div className="fl-card space-y-2 p-6">
              <p className="text-xs font-semibold uppercase tracking-widest text-fg-muted">
                {hi ? "आज अर्जित / दैनिक सीमा" : "Earned Today / Daily Limit"}
              </p>
              <p className="text-4xl font-bold text-fg">
                {summary.earned_today} / {summary.daily_limit}
              </p>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-bg">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{
                    width: `${Math.min(100, Math.round((summary.earned_today / summary.daily_limit) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </div>

          <section className="fl-card overflow-hidden">
            <div className="border-b border-border px-6 py-4">
              <h2 className="text-base font-semibold text-fg">
                {hi ? "पॉइंट्स इतिहास" : "Points Ledger History"}
              </h2>
            </div>
            {summary.history.length === 0 ? (
              <p className="p-6 text-sm text-fg-muted">
                {hi
                  ? "अभी कोई पॉइंट दर्ज नहीं है। स्कैन पेज पर 3 प्रश्नों का उत्तर दें।"
                  : "No credit entries yet. Complete the 3 quick questions after checking a link."}
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {summary.history.map((e) => (
                  <li key={e.id} className="flex items-center justify-between px-6 py-3 text-sm">
                    <div>
                      <p className="font-medium text-fg">{e.reason}</p>
                      <p className="text-xs text-fg-muted">
                        Link hash: {e.unique_link_hash} · {new Date(e.created_at).toLocaleString()}
                      </p>
                    </div>
                    <span className="font-bold text-primary">+{e.points}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
