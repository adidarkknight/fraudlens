"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { API_BASE_URL, type RiskLevel } from "@/lib/api";
import { PageHeader, SeverityBadge } from "@/components/ui";

interface AdminNumber {
  id: string;
  number_e164: string;
  risk_level: RiskLevel;
  region_reported: string | null;
  report_count: number;
  tags: string[];
  is_demo: boolean;
}

export default function AdminPage() {
  const { lang } = useLang();
  const { user, isAdmin, loading: authLoading, getIdToken } = useAuth();
  const hi = lang === "hi";
  const [numbers, setNumbers] = useState<AdminNumber[]>([]);
  const [newNumber, setNewNumber] = useState("");
  const [newRegion, setNewRegion] = useState("");
  const [newLevel, setNewLevel] = useState<RiskLevel>("high");
  const [adminMsg, setAdminMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadNumbers = useCallback(async () => {
    if (!user || !isAdmin) {
      setNumbers([]);
      return;
    }
    const token = await getIdToken();
    if (!token) return;
    try {
      const nRes = await fetch(`${API_BASE_URL}/admin/numbers`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (nRes.ok) setNumbers((await nRes.json()) as AdminNumber[]);
    } catch {
      // handled silently
    }
  }, [user, isAdmin, getIdToken]);

  useEffect(() => {
    void loadNumbers();
  }, [loadNumbers]);

  const handleAddNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNumber.trim()) return;
    setBusy(true);
    setAdminMsg(null);
    try {
      const token = await getIdToken();
      const res = await fetch(`${API_BASE_URL}/admin/numbers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          number: newNumber.trim(),
          risk_level: newLevel,
          region_reported: newRegion.trim() || null,
          tags: ["admin_flagged"],
        }),
      });
      if (!res.ok) throw new Error("Failed");
      setNewNumber("");
      setNewRegion("");
      setAdminMsg(hi ? "नंबर सहेज लिया गया।" : "Flagged number saved.");
      await loadNumbers();
    } catch {
      setAdminMsg(hi ? "नंबर सहेजा नहीं जा सका।" : "Could not save number.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteNumber = async (id: string) => {
    const token = await getIdToken();
    if (!token) return;
    const res = await fetch(`${API_BASE_URL}/admin/numbers/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setNumbers((prev) => prev.filter((n) => n.id !== id));
      setAdminMsg(hi ? "नंबर हटा दिया गया।" : "Number removed.");
    }
  };

  const handleRefreshNews = async () => {
    setBusy(true);
    setAdminMsg(null);
    try {
      const token = await getIdToken();
      const res = await fetch(`${API_BASE_URL}/admin/news/refresh`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed");
      const d = (await res.json()) as { added: number };
      setAdminMsg(
        hi
          ? `समाचार फ़ीड अपडेट हो गया (+${d.added} नई खबरें)।`
          : `News feed refreshed (+${d.added} new reports).`
      );
    } catch {
      setAdminMsg(hi ? "समाचार रीफ़्रेश नहीं हो सका।" : "Could not refresh news feed.");
    } finally {
      setBusy(false);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-12 text-sm text-fg-muted">
        {hi ? "लोड हो रहा है…" : "Loading…"}
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-6 py-12 lg:px-8">
        <PageHeader
          eyebrow={hi ? "प्रतिबंधित" : "Restricted"}
          title={hi ? "एडमिन पैनल" : "Admin Console"}
          subtitle={
            hi
              ? "यह पृष्ठ केवल एडमिन खातों के लिए उपलब्ध है।"
              : "This page is restricted to administrator accounts."
          }
        />
        <div className="fl-card flex flex-col items-start gap-4 p-6">
          <p className="text-sm text-fg-muted">
            {user
              ? hi
                ? "आपके खाते के पास एडमिन अनुमतियाँ नहीं हैं।"
                : "Your account does not have administrator access."
              : hi
              ? "आगे बढ़ने के लिए एडमिन खाते से साइन इन करें।"
              : "Sign in with an administrator account to continue."}
          </p>
          <Link
            href={user ? "/" : "/signin"}
            className="fl-focus-ring inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
          >
            {user ? (hi ? "होम पर जाएँ" : "Go home") : hi ? "साइन इन" : "Sign in"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-12 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          eyebrow={hi ? "प्रबंधन" : "Management"}
          title={hi ? "एडमिन पैनल" : "Admin Console"}
          subtitle={
            hi
              ? "फ़्लैग किए गए नंबर प्रबंधित करें और समाचार फ़ीड रीफ़्रेश करें।"
              : "Manage flagged scam numbers and refresh Indian financial fraud news."
          }
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleRefreshNews()}
          className="fl-focus-ring inline-flex h-10 items-center gap-2 rounded-full border border-border-strong bg-surface-tint px-4 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-fg disabled:opacity-50"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{hi ? "समाचार रीफ़्रेश करें" : "Refresh news"}</span>
        </button>
      </div>

      {adminMsg ? (
        <p role="status" className="fl-card border-border-strong px-4 py-3 text-xs font-medium text-primary">
          {adminMsg}
        </p>
      ) : null}

      <section className="fl-card space-y-4 p-6">
        <h2 className="font-heading text-base font-semibold text-fg">
          {hi ? "फ़्लैग किए गए नंबर" : "Flagged scam numbers"}
        </h2>
        <form onSubmit={handleAddNumber} className="grid gap-3 sm:grid-cols-4">
          <input
            type="tel"
            value={newNumber}
            onChange={(e) => setNewNumber(e.target.value)}
            placeholder="+91..."
            required
            className="fl-focus-ring h-11 rounded-lg border border-border bg-bg px-3 text-sm text-fg"
          />
          <select
            value={newLevel}
            onChange={(e) => setNewLevel(e.target.value as RiskLevel)}
            className="fl-focus-ring h-11 rounded-lg border border-border bg-bg px-3 text-sm text-fg"
          >
            <option value="high">{hi ? "उच्च जोखिम" : "High Risk"}</option>
            <option value="medium">{hi ? "मध्यम जोखिम" : "Medium Risk"}</option>
            <option value="low">{hi ? "कम जोखिम" : "Low Risk"}</option>
          </select>
          <input
            type="text"
            value={newRegion}
            onChange={(e) => setNewRegion(e.target.value)}
            placeholder={hi ? "रिपोर्ट क्षेत्र (वैकल्पिक)" : "Reported region (optional)"}
            className="fl-focus-ring h-11 rounded-lg border border-border bg-bg px-3 text-sm text-fg"
          />
          <button
            type="submit"
            disabled={busy}
            className="fl-focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{hi ? "जोड़ें" : "Add / Update"}</span>
          </button>
        </form>

        <div className="divide-y divide-border">
          {numbers.map((n) => (
            <div key={n.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-medium text-fg">{n.number_e164}</span>
                <SeverityBadge level={n.risk_level} />
                {n.is_demo ? (
                  <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                    DEMO
                  </span>
                ) : null}
                <span className="text-fg-muted">{n.region_reported ?? "—"}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleDeleteNumber(n.id)}
                aria-label={`Delete ${n.number_e164}`}
                className="fl-focus-ring inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-red-400 hover:bg-red-500/10"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
