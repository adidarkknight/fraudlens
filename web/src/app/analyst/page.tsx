"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Radio, Search } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { API_BASE_URL, type RiskLevel } from "@/lib/api";
import { PageHeader, SeverityBadge } from "@/components/ui";

interface AlertItem {
  id: string;
  severity: RiskLevel;
  status: "new" | "reviewing" | "confirmed" | "false_positive";
  assigned_to: string | null;
  scam_type: string;
  masked_summary: string;
  is_demo: boolean;
  created_at: string;
}

interface AlertStats {
  total: number;
  by_severity: Record<string, number>;
  by_status: Record<string, number>;
  by_scam_type: Record<string, number>;
  demo_count: number;
}

const WS_BASE = process.env.NEXT_PUBLIC_WS_BASE_URL ?? "ws://localhost:8000/ws/alerts";

export default function AnalystPage() {
  const { lang } = useLang();
  const { user, isAdmin, loading: authLoading, getIdToken } = useAuth();
  const hi = lang === "hi";

  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<
    { id: string; actor_role: string; action: string; target_type: string; created_at: string }[]
  >([]);
  const [stats, setStats] = useState<AlertStats | null>(null);
  const [severityFilter, setSeverityFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [wsConnected, setWsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !isAdmin) return;
    let active = true;
    let ws: WebSocket | null = null;

    void (async () => {
      const token = await getIdToken();
      if (!token || !active) return;

      const params = new URLSearchParams();
      if (severityFilter) params.set("severity", severityFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (search.trim()) params.set("q", search.trim());

      try {
        const [aRes, sRes, lRes] = await Promise.all([
          fetch(`${API_BASE_URL}/alerts?${params.toString()}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_BASE_URL}/alerts/stats`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_BASE_URL}/audit-logs?limit=15`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        if (aRes.status === 403) {
          setError(hi ? "यह पृष्ठ केवल एडमिन खातों के लिए है।" : "Admin access required.");
          return;
        }
        if (aRes.ok && active) setAlerts((await aRes.json()) as AlertItem[]);
        if (sRes.ok && active) setStats((await sRes.json()) as AlertStats);
        if (lRes.ok && active)
          setAuditLogs(
            (await lRes.json()) as {
              id: string;
              actor_role: string;
              action: string;
              target_type: string;
              created_at: string;
            }[]
          );
      } catch {
        if (active) setError(hi ? "अलर्ट लोड नहीं हो सके।" : "Could not load alerts.");
      }

      ws = new WebSocket(`${WS_BASE}?token=${encodeURIComponent(token)}`);
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as { event: string; data: AlertItem };
          if (msg.event === "alert_created") {
            setAlerts((prev) => [msg.data, ...prev]);
          } else if (msg.event === "alert_updated") {
            setAlerts((prev) => prev.map((a) => (a.id === msg.data.id ? msg.data : a)));
          }
        } catch {
          // ignore malformed event
        }
      };
    })();

    return () => {
      active = false;
      ws?.close();
    };
  }, [user, isAdmin, getIdToken, severityFilter, statusFilter, search, hi]);

  const handleStatusChange = async (id: string, nextStatus: AlertItem["status"]) => {
    const token = await getIdToken();
    if (!token) return;
    await fetch(`${API_BASE_URL}/alerts/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: nextStatus }),
    });
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-12 text-sm text-fg-muted">
        {hi ? "लोड हो रहा है…" : "Loading…"}
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-6 py-12 lg:px-8">
        <PageHeader
          eyebrow={hi ? "प्रतिबंधित" : "Restricted"}
          title={hi ? "एनालिस्ट डैशबोर्ड" : "Analyst Dashboard"}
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
                ? "आपके खाते के पास इस डैशबोर्ड की अनुमति नहीं है।"
                : "Your account does not have permission to view live alerts."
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
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-12 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          eyebrow={hi ? "लाइव निगरानी" : "Live Monitoring"}
          title={hi ? "एनालिस्ट डैशबोर्ड" : "Analyst Dashboard"}
          subtitle={
            hi
              ? "मास्क किए गए अलर्ट, फ़िल्टर, स्थिति अपडेट और ऑडिट लॉग।"
              : "Live feed of masked alerts with filters, status workflow, and activity history."
          }
        />
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-fg-muted">
          <Radio
            className={`h-3.5 w-3.5 ${wsConnected ? "text-emerald-500" : "text-fg-muted"}`}
            aria-hidden="true"
          />
          <span>{wsConnected ? (hi ? "लाइव" : "Live") : hi ? "कनेक्ट नहीं" : "Offline"}</span>
        </span>
      </div>

      {error ? (
        <div role="alert" className="fl-card border-red-500/40 p-5 text-sm text-red-400">
          {error}
        </div>
      ) : (
        <>
          <Link
            href="/analyst/quishing"
            className="fl-card fl-focus-ring flex flex-wrap items-center justify-between gap-4 border-primary/50 bg-gradient-to-r from-surface-tint/60 via-surface to-bg p-6 transition-colors hover:border-primary"
          >
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Flagship · FZ-1 Quishing-to-Incident
              </p>
              <h2 className="font-heading text-lg font-bold text-fg">
                {hi
                  ? "QR फ़िशिंग (.eml), लॉग विसंगति और 3→1 घटना सहसंबंध"
                  : "Email .eml + Hidden QR Decode + Login Anomaly Correlation"}
              </h2>
              <p className="text-xs text-fg-muted">
                {hi
                  ? "लाइव लिंक खोले बिना QR डीकोड, स्टैटिक ML स्कोर, EN/HI/MR नमूने, सैंडबॉक्स प्रीव्यू और मूल्यांकन।"
                  : "Server-side QR decoding, static-feature ML scoring, synthetic login logs, EN/HI/MR fixtures, sandbox preview & live evaluation."}
              </p>
            </div>
            <span className="rounded-full bg-primary px-5 py-2.5 text-xs font-bold text-primary-fg shadow-md">
              {hi ? "खोलें" : "Launch FZ-1 Console"}
            </span>
          </Link>

          <div className="grid gap-4 sm:grid-cols-3">
            {(["high", "medium", "low"] as const).map((lvl) => (
              <div key={lvl} className="fl-card space-y-2 p-6">
                <SeverityBadge level={lvl} />
                <p className="font-heading text-3xl font-bold text-fg">
                  {stats?.by_severity?.[lvl] ?? 0}
                </p>
              </div>
            ))}
          </div>

          <div className="fl-card flex flex-wrap items-center gap-3 p-4">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-fg-muted" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={hi ? "अलर्ट खोजें…" : "Search alerts…"}
                className="fl-focus-ring h-10 w-full rounded-lg border border-border bg-bg pl-9 pr-4 text-xs text-fg"
              />
            </div>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="fl-focus-ring h-10 rounded-lg border border-border bg-bg px-3 text-xs text-fg"
            >
              <option value="">{hi ? "सभी जोखिम" : "All severities"}</option>
              <option value="high">{hi ? "उच्च" : "High"}</option>
              <option value="medium">{hi ? "मध्यम" : "Medium"}</option>
              <option value="low">{hi ? "कम" : "Low"}</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="fl-focus-ring h-10 rounded-lg border border-border bg-bg px-3 text-xs text-fg"
            >
              <option value="">{hi ? "सभी स्थितियाँ" : "All statuses"}</option>
              <option value="new">New</option>
              <option value="reviewing">Reviewing</option>
              <option value="confirmed">Confirmed</option>
              <option value="false_positive">False positive</option>
            </select>
          </div>

          <div className="space-y-3">
            {alerts.map((a) => (
              <article key={a.id} className="fl-card space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge level={a.severity} />
                    <span className="text-xs font-medium capitalize text-fg-muted">
                      {a.scam_type.replaceAll("_", " ")}
                    </span>
                    {a.is_demo ? (
                      <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                        DEMO
                      </span>
                    ) : null}
                  </div>
                  <select
                    value={a.status}
                    onChange={(e) => void handleStatusChange(a.id, e.target.value as AlertItem["status"])}
                    className="fl-focus-ring h-9 rounded-lg border border-border bg-bg px-3 text-xs text-fg"
                  >
                    <option value="new">New</option>
                    <option value="reviewing">Reviewing</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="false_positive">False positive</option>
                  </select>
                </div>
                <p className="font-mono text-xs text-fg-muted">{a.masked_summary}</p>
                <p className="text-[11px] text-fg-muted">
                  {new Date(a.created_at).toLocaleString("en-IN")}
                </p>
              </article>
            ))}
          </div>

          <section className="fl-card overflow-hidden">
            <div className="border-b border-border px-6 py-4">
              <h2 className="font-heading text-base font-semibold text-fg">
                {hi ? "हालिया गतिविधियाँ" : "Recent Activity"}
              </h2>
            </div>
            <ul className="divide-y divide-border text-xs">
              {auditLogs.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                  <span>
                    <strong className="font-medium text-fg">{l.action}</strong>{" "}
                    <span className="text-fg-muted">
                      ({l.actor_role} · {l.target_type})
                    </span>
                  </span>
                  <span className="text-fg-muted">{new Date(l.created_at).toLocaleString("en-IN")}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
