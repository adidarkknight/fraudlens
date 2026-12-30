"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { API_BASE_URL, fetchHealth, type HealthResponse, type RiskLevel } from "@/lib/api";
import { PageHeader, PhaseBanner, SeverityBadge } from "@/components/ui";

interface AdminNumber {
  id: string;
  number_e164: string;
  risk_level: RiskLevel;
  region_reported: string | null;
  report_count: number;
  tags: string[];
  is_demo: boolean;
}

interface MeProfile {
  role: string;
  email_masked: string | null;
}

export default function AdminPage() {
  const { lang } = useLang();
  const { user, getIdToken } = useAuth();
  const hi = lang === "hi";
  const [health, setHealth] = useState<HealthResponse | null | "loading">("loading");
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [numbers, setNumbers] = useState<AdminNumber[]>([]);
  const [newNumber, setNewNumber] = useState("");
  const [newRegion, setNewRegion] = useState("");
  const [newLevel, setNewLevel] = useState<RiskLevel>("high");
  const [adminMsg, setAdminMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAdminData = useCallback(async () => {
    if (!user) {
      setProfile(null);
      setNumbers([]);
      return;
    }
    const token = await getIdToken();
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };
    try {
      const meRes = await fetch(`${API_BASE_URL}/me`, { headers });
      if (meRes.ok) {
        const me = (await meRes.json()) as MeProfile;
        setProfile(me);
        if (me.role === "admin") {
          const nRes = await fetch(`${API_BASE_URL}/admin/numbers`, { headers });
          if (nRes.ok) setNumbers((await nRes.json()) as AdminNumber[]);
        }
      }
    } catch {
      // handled silently
    }
  }, [user, getIdToken]);

  useEffect(() => {
    let active = true;
    void fetchHealth().then((d) => {
      if (active) setHealth(d);
    });
    void loadAdminData();
    return () => {
      active = false;
    };
  }, [loadAdminData]);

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
      if (!res.ok) throw new Error(`API ${res.status}`);
      setNewNumber("");
      setNewRegion("");
      setAdminMsg("Flagged number saved to Supabase.");
      await loadAdminData();
    } catch (err) {
      setAdminMsg(err instanceof Error ? err.message : "Failed to save number.");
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
      setAdminMsg("Number removed.");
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
      if (!res.ok) throw new Error(`API ${res.status}`);
      const d = (await res.json()) as { added: number; sources_checked: string[] };
      setAdminMsg(`RSS refresh complete: +${d.added} new article(s) from ${d.sources_checked.join(", ")}.`);
    } catch (err) {
      setAdminMsg(err instanceof Error ? err.message : "RSS refresh failed.");
    } finally {
      setBusy(false);
    }
  };

  const rows =
    health && health !== "loading"
      ? [
          { name: "Database", value: health.integrations.database === "postgresql" ? "PostgreSQL (live)" : "SQLite dev fallback (set DATABASE_URL for Postgres)" },
          { name: "Firebase Auth (Admin SDK)", value: health.integrations.firebase_auth ? "Configured" : "Not configured" },
          { name: "Dev Auth Mode (local tests only)", value: health.integrations.dev_auth_mode ? "Enabled (non-prod only)" : "Disabled" },
          { name: "Gemini API", value: health.integrations.gemini_ai ? "Configured" : "Not configured" },
          { name: "Google Web Risk", value: health.integrations.web_risk ? "Configured" : "Not configured" },
          { name: "Google Safe Browsing (non-commercial)", value: health.integrations.safe_browsing ? "Configured" : "Not configured" },
          { name: "Gmail OAuth (gmail.readonly)", value: health.integrations.gmail_oauth ? "Configured" : "Not configured" },
          { name: "News Portal (RSS feeds)", value: "Live RSS (The Hacker News, BleepingComputer, Krebs)" },
        ]
      : [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          eyebrow={hi ? "केवल एडमिन भूमिका" : "Admin Role Required"}
          title={hi ? "एडमिन और एकीकरण स्थिति" : "Admin Console & Live Integration Status"}
          subtitle={
            hi
              ? "फ़्लैग किए गए नंबर, समाचार फ़ीड रीफ़्रेश और लाइव बैकएंड स्वास्थ्य एक स्थान पर।"
              : "Manage flagged scam numbers, refresh RSS advisories, and inspect live backend status."
          }
        />
        {profile ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-border-strong bg-surface-tint px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-primary">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Role: {profile.role}</span>
          </span>
        ) : null}
      </div>

      {/* Live Backend Status */}
      <section className="fl-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
          <h2 className="text-base font-semibold text-fg">
            {hi ? "लाइव बैकएंड कॉन्फ़िगरेशन जाँच" : "Live Backend Integration Check"}
          </h2>
          {profile?.role === "admin" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRefreshNews()}
              className="fl-focus-ring inline-flex h-10 items-center gap-2 rounded-full border border-border-strong bg-surface-tint px-4 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-fg disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{hi ? "RSS समाचार रीफ़्रेश करें" : "Refresh RSS News"}</span>
            </button>
          ) : null}
        </div>
        {health === "loading" ? (
          <p className="p-6 text-sm text-fg-muted">{hi ? "बैकएंड से जानकारी ली जा रही है…" : "Checking backend API…"}</p>
        ) : !health ? (
          <p className="p-6 text-sm text-red-400">
            {hi
              ? "http://localhost:8000/api/v1/health से संपर्क नहीं हो सका।"
              : "Could not reach http://localhost:8000/api/v1/health. Start the FastAPI server to inspect live status."}
          </p>
        ) : (
          <dl className="divide-y divide-border">
            {rows.map((r) => (
              <div key={r.name} className="flex flex-col gap-1 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-sm font-medium text-fg">{r.name}</dt>
                <dd className="text-sm text-fg-muted">{r.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {adminMsg ? (
        <p role="status" className="fl-card border-border-strong px-4 py-3 text-xs font-medium text-primary">
          {adminMsg}
        </p>
      ) : null}

      {/* Admin-only Flagged Numbers Manager */}
      {profile?.role === "admin" ? (
        <section className="fl-card space-y-4 p-6">
          <h2 className="text-base font-semibold text-fg">
            {hi ? "फ़्लैग किए गए स्कैम नंबर प्रबंधन" : "Manage Flagged Scam Numbers"}
          </h2>
          <form onSubmit={handleAddNumber} className="grid gap-3 sm:grid-cols-4">
            <input
              type="tel"
              value={newNumber}
              onChange={(e) => setNewNumber(e.target.value)}
              placeholder="+919876543210"
              required
              className="fl-focus-ring h-11 rounded-xl border border-border bg-bg px-3 text-xs text-fg"
            />
            <select
              value={newLevel}
              onChange={(e) => setNewLevel(e.target.value as RiskLevel)}
              className="fl-focus-ring h-11 rounded-xl border border-border bg-bg px-3 text-xs text-fg"
            >
              <option value="high">High Risk</option>
              <option value="medium">Medium Risk</option>
              <option value="low">Low Risk</option>
            </select>
            <input
              type="text"
              value={newRegion}
              onChange={(e) => setNewRegion(e.target.value)}
              placeholder="Reported region (optional)"
              className="fl-focus-ring h-11 rounded-xl border border-border bg-bg px-3 text-xs text-fg"
            />
            <button
              type="submit"
              disabled={busy}
              className="fl-focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{hi ? "नंबर जोड़ें" : "Add / Update"}</span>
            </button>
          </form>

          <div className="divide-y divide-border">
            {numbers.map((n) => (
              <div key={n.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-fg">{n.number_e164}</span>
                  <SeverityBadge level={n.risk_level} />
                  {n.is_demo ? (
                    <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                      DEMO
                    </span>
                  ) : null}
                  <span className="text-fg-muted">{n.region_reported ?? "—"}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteNumber(n.id)}
                  aria-label={`Delete ${n.number_e164}`}
                  className="fl-focus-ring inline-flex h-9 w-9 items-center justify-center rounded-full border border-border text-red-400 hover:bg-red-500/10"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <PhaseBanner
          phase="Admin RBAC Live"
          title={hi ? "प्रबंधन टूल देखने के लिए admin खाते से साइन इन करें" : "Sign in as an admin to manage flagged numbers & refresh RSS"}
          description={
            profile
              ? `Signed in with role: ${profile.role}. Ask an administrator to elevate your account.`
              : "Use the Sign in button in the top navigation bar."
          }
        />
      )}
    </div>
  );
}
