"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, MailCheck, ShieldCheck } from "lucide-react";
import { useLang } from "@/components/providers";
import { API_BASE_URL } from "@/lib/api";
import { PageHeader } from "@/components/ui";

interface BreachResult {
  email_masked: string;
  source: string;
  is_demo: boolean;
  breached: boolean;
  breach_count: number;
  breaches: {
    name: string;
    breach_date: string | null;
    data_classes: string[];
    description: string;
  }[];
  note: string;
}

export default function BreachCheckPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BreachResult | null>(null);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`${API_BASE_URL}/breach/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const detail =
          body && typeof body.detail === "string"
            ? body.detail
            : hi
            ? "डेटा ब्रीच जाँच अभी उपलब्ध नहीं है।"
            : "Live breach check is unavailable right now.";
        throw new Error(detail);
      }
      setResult((await res.json()) as BreachResult);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : hi
          ? "जाँच पूरी नहीं हो सकी।"
          : "Could not complete the breach check right now."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={hi ? "डेटा सुरक्षा" : "Data Breach Check"}
        title={hi ? "जांचें कि आपका ईमेल किसी डेटा लीक में था या नहीं" : "Check if your email appeared in a breach"}
        subtitle={
          hi
            ? "Have I Been Pwned API v3 से सुरक्षित सर्वर-साइड जाँच। हम कभी भी कार्ड नंबर या पासवर्ड नहीं माँगते और न ही ईमेल स्टोर करते हैं।"
            : "Server-side lookup via Have I Been Pwned API v3. We never store your email and never ask for passwords or card numbers."
        }
      />

      <form onSubmit={handleCheck} className="fl-card space-y-4 p-6">
        <label className="block space-y-1.5 text-xs font-medium text-fg">
          <span>{hi ? "ईमेल पता" : "Email address"}</span>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              className="fl-focus-ring h-11 flex-1 rounded-lg border border-border bg-bg px-4 text-sm text-fg"
            />
            <button
              type="submit"
              disabled={busy || !email.trim()}
              className="fl-focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
            >
              <MailCheck className="h-4 w-4" aria-hidden="true" />
              <span>{busy ? (hi ? "जाँच जारी…" : "Checking…") : hi ? "जांचें" : "Check email"}</span>
            </button>
          </div>
        </label>
        <p className="flex items-center gap-1.5 text-[11px] text-fg-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>
            {hi
              ? "कोई पासवर्ड या कार्ड नंबर कभी न डालें।"
              : "Only an email address is accepted — never enter passwords or card numbers."}
          </span>
        </p>
        {error ? (
          <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300">
            {error}
          </div>
        ) : null}
      </form>

      {result ? (
        <section className="fl-card space-y-4 p-6" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {result.breached ? (
                <AlertTriangle className="h-5 w-5 text-red-400" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              )}
              <h2 className="font-heading text-lg font-bold text-fg">
                {result.breached
                  ? hi
                    ? `${result.breach_count} संभावित डेटा लीक मिला`
                    : `${result.breach_count} breach record(s) found`
                  : hi
                  ? "कोई ज्ञात लीक नहीं मिला"
                  : "No breaches found"}
              </h2>
            </div>

            <span className="text-xs text-fg-muted">Have I Been Pwned</span>
          </div>

          <p className="text-xs text-fg-muted">{result.email_masked}</p>

          {result.breaches.length > 0 ? (
            <div className="space-y-3">
              {result.breaches.map((b) => (
                <div key={b.name} className="space-y-1.5 rounded-xl border border-border bg-bg p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-fg">{b.name}</p>
                    {b.breach_date ? <span className="text-fg-muted">{b.breach_date}</span> : null}
                  </div>
                  <p className="text-fg-muted">{b.description}</p>
                  <p className="text-[11px] text-primary">
                    {hi ? "प्रभावित डेटा:" : "Exposed:"} {b.data_classes.join(", ")}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          <p className="rounded-lg border border-border bg-bg p-3 text-xs text-fg-muted">
            {result.note}
          </p>
        </section>
      ) : null}
    </div>
  );
}
