"use client";

import React, { useEffect, useState } from "react";
import { Radio, Search } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { API_BASE_URL, type RiskLevel } from "@/lib/api";
import { PageHeader, PhaseBanner, SeverityBadge } from "@/components/ui";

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
  const { user, getIdToken } = useAuth();
  const hi = lang === "hi";

  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<{ id: string; actor_role: string; action: string; target_type: string; created_at: string }[]>([]);
  const [stats, setStats] = useState<AlertStats | null>(null);
  const [severityFilter, setSeverityFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [wsConnected, setWsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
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
          setError("Your account does not have the analyst or admin role.");
          return;
        }
        if (aRes.ok && active) setAlerts((await aRes.json()) as AlertItem[]);
        if (sRes.ok && active) setStats((await sRes.json()) as AlertStats);
        if (lRes.ok && active) setAuditLogs((await lRes.json()) as { id: string; actor_role: string; action: string; target_type: string; created_at: string }[]);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to fetch alerts.");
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
  }, [user, getIdToken, severityFilter, statusFilter, search]);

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

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          eyebrow={hi ? "केवल एनालिस्ट / एडमिन भूमिका" : "Analyst & Admin Role Required"}
          title={hi ? "बैंक एनालिस्ट डैशबोर्ड" : "Bank Analyst Dashboard"}
          subtitle={
            hi
              ? "WebSocket के माध्यम से लाइव उच्च / मध्यम / कम अलर्ट, फ़िल्टर, स्थिति वर्कफ़्लो और ऑडिट लॉग।"
              : "Live WebSocket feed of masked, consented High / Medium / Low alerts with filters, trends, status workflow, and audit logs."
          }
        />
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-fg-muted">
          <Radio className={`h-3.5 w-3.5 ${wsConnected ? "text-emerald-500" : "text-fg-muted"}`} aria-hidden="true" />
          <span>{wsConnected ? "WebSocket Live" : "WebSocket Offline"}</span>
        </span>
      </div>

      {!user ? (
        <PhaseBanner
          phase="RBAC Protected (/api/v1/alerts + /ws/alerts)"
          title={hi ? "एनालिस्ट डैशबोर्ड देखने के लिए साइन इन करें" : "Sign in with an Analyst or Admin account"}
          description={
            hi
              ? "लाइव WebSocket हब, फ़िल्टर, स्थिति अपडेट, ऑडिट लॉग और DEMO-चिह्नित अलर्ट बैकएंड पर तैयार और टेस्ट में सत्यापित हैं।"
              : "The live WebSocket hub, severity/status filters, trends API, assignment/workflow updates, and audit logs are live and verified by automated RBAC tests. No unauthenticated alert data is exposed."
          }
        />
      ) : error ? (
        <div role="alert" className="fl-card border-red-500/40 p-5 text-sm text-red-400">
          {error}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {(["high", "medium", "low"] as const).map((lvl) => (
              <div key={lvl} className="fl-card space-y-2 p-6">
                <SeverityBadge level={lvl} />
                <p className="text-3xl font-bold text-fg">{stats?.by_severity?.[lvl] ?? 0}</p>
              </div>
            ))}
          </div>

          <div className="fl-card flex flex-wrap items-center gap-3 p-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-3.5 h-4 w-4 text-fg-muted" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search masked summary or scam type…"
                className="fl-focus-ring h-11 w-full rounded-full border border-border bg-bg pl-9 pr-4 text-xs text-fg"
              />
            </div>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="fl-focus-ring h-11 rounded-full border border-border bg-bg px-4 text-xs text-fg"
            >
              <option value="">All severities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="fl-focus-ring h-11 rounded-full border border-border bg-bg px-4 text-xs text-fg"
            >
              <option value="">All statuses</option>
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
                    <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-fg-muted">
                      {a.scam_type}
                    </span>
                    {a.is_demo ? (
                      <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-500">
                        DEMO
                      </span>
                    ) : null}
                  </div>
                  <select
                    value={a.status}
                    onChange={(e) => void handleStatusChange(a.id, e.target.value as AlertItem["status"])}
                    className="fl-focus-ring h-9 rounded-full border border-border bg-bg px-3 text-xs text-fg"
                  >
                    <option value="new">New</option>
                    <option value="reviewing">Reviewing</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="false_positive">False positive</option>
                  </select>
                </div>
                <p className="font-mono text-xs text-fg-muted">{a.masked_summary}</p>
                <p className="text-[11px] text-fg-muted">{new Date(a.created_at).toLocaleString()}</p>
              </article>
            ))}
          </div>

          <section className="fl-card overflow-hidden">
            <div className="border-b border-border px-6 py-4">
              <h2 className="text-base font-semibold text-fg">
                {hi ? "ऑडिट लॉग (हालिया 15)" : "Audit Log (Recent 15)"}
              </h2>
            </div>
            <ul className="divide-y divide-border text-xs">
              {auditLogs.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                  <span>
                    <strong className="text-fg">{l.action}</strong>{" "}
                    <span className="text-fg-muted">({l.actor_role} · {l.target_type})</span>
                  </span>
                  <span className="text-fg-muted">{new Date(l.created_at).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
