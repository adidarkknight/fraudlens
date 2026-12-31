"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Mail,
  PenSquare,
  QrCode,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { useGmailAlerts, type GmailAlertItem } from "@/components/gmail-alerts-provider";
import { API_BASE_URL } from "@/lib/api";
import { SeverityBadge } from "@/components/ui";

export function HomeGmailDashboard() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const { user, getIdToken } = useAuth();
  const {
    alerts,
    unreadCount,
    connectionStatus,
    emailMasked,
    syncing,
    syncNow,
  } = useGmailAlerts();

  const [demoPreview, setDemoPreview] = useState<GmailAlertItem[]>([]);
  const [connectError, setConnectError] = useState<string | null>(null);

  const showingReal = Boolean(user && connectionStatus === "connected" && alerts.length > 0);

  useEffect(() => {
    if (showingReal) return;
    let active = true;
    void fetch(`${API_BASE_URL}/gmail/alerts/demo`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.alerts) return;
        const flagged = (data.alerts as GmailAlertItem[]).filter((a) => a.risk_level !== "low");
        setDemoPreview(flagged.slice(0, 3));
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [showingReal]);

  const previewItems = showingReal ? alerts.slice(0, 3) : demoPreview;

  const handleConnect = async () => {
    setConnectError(null);
    const token = await getIdToken();
    if (!token) {
      window.location.href = "/signin";
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/gmail/connect/start`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setConnectError(body?.detail || (hi ? "Gmail कनेक्शन उपलब्ध नहीं है।" : "Gmail connection unavailable."));
        return;
      }
      const data = (await res.json()) as { auth_url: string };
      window.location.href = data.auth_url;
    } catch {
      setConnectError(hi ? "Gmail शुरू नहीं हो सका।" : "Could not start Gmail sign-in.");
    }
  };

  return (
    <section id="gmail-dashboard" className="mx-auto w-full max-w-6xl px-5 pt-14 pb-2 sm:px-8">
      <div className="fl-card overflow-hidden">
        {/* Clean Header Row — NO subheading */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-tint text-primary">
              <Mail className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/gmail-alerts"
                className="font-heading text-2xl font-bold tracking-tight text-fg hover:text-primary"
              >
                {hi ? "Gmail अलर्ट" : "Gmail Alerts"}
              </Link>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              ) : null}
              <span className="rounded-full border border-border bg-bg px-2.5 py-0.5 text-xs font-medium text-fg-muted">
                {connectionStatus === "connected"
                  ? emailMasked ?? (hi ? "जुड़ा हुआ" : "Connected")
                  : connectionStatus === "reconnect_required"
                  ? hi
                    ? "पुनः जोड़ें"
                    : "Reconnect needed"
                  : hi
                  ? "डेमो प्रीव्यू"
                  : "DEMO preview"}
              </span>
            </div>
          </div>

          <Link
            href="/gmail-alerts"
            className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-border-strong bg-bg/80 px-4 text-xs font-semibold text-fg transition-colors hover:bg-surface-elevated"
          >
            <span>{hi ? "पूरा खोलें" : "Open Gmail Alerts"}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Broad 2-Column Body: Actions (left) + Latest Analysed Alerts (right) */}
        <div className="grid gap-6 p-6 lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-3 lg:col-span-4">
            <div className="space-y-2.5">
              {connectionStatus === "connected" ? (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void syncNow()}
                  className="fl-focus-ring flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} aria-hidden="true" />
                  <span>{syncing ? (hi ? "जाँच जारी…" : "Scanning…") : hi ? "पिछले 20 ईमेल जाँचें" : "Scan latest 20 emails"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleConnect()}
                  className="fl-focus-ring flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {connectionStatus === "reconnect_required"
                      ? hi
                        ? "Gmail फिर से जोड़ें"
                        : "Reconnect Gmail"
                      : hi
                      ? "Gmail जोड़ें"
                      : "Connect Gmail"}
                  </span>
                </button>
              )}

              <Link
                href="/gmail-alerts#recent-emails"
                className="fl-focus-ring flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border-strong bg-bg/80 px-4 text-sm font-medium text-fg hover:bg-surface-elevated"
              >
                <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>{lang === "mr" ? "अलीकडील ईमेल पहा" : hi ? "हालिया ईमेल देखें" : "Load recent emails"}</span>
              </Link>

              <Link
                href="/gmail-alerts?tab=manual"
                className="fl-focus-ring flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-bg/70 px-4 text-sm font-medium text-fg hover:border-border-strong hover:bg-surface-elevated"
              >
                <PenSquare className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>{hi ? "मैनुअल ईमेल जाँचें" : "Check email manually"}</span>
              </Link>

              <Link
                href="/gmail-alerts?demo=1"
                className="fl-focus-ring flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-bg/60 px-4 text-sm font-medium text-fg-muted hover:border-border-strong hover:text-fg"
              >
                <ShieldAlert className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>{hi ? "सभी अलर्ट देखें" : "View all alerts"}</span>
              </Link>
            </div>

            {connectError ? <p className="text-xs text-red-400">{connectError}</p> : null}
          </div>

          <div className="space-y-2.5 lg:col-span-8">
            {previewItems.length === 0 ? (
              <div className="flex h-full min-h-[140px] items-center justify-center rounded-xl border border-border bg-bg/60 p-5 text-sm text-fg-muted">
                {hi ? "कोई फ़्लैग किया गया अलर्ट नहीं मिला।" : "No flagged email alerts yet."}
              </div>
            ) : (
              previewItems.map((item) => {
                const topReason = (hi ? item.reasons_hi : item.reasons_en)[0] ?? "";
                const hasQr = item.suspicious_items.some((s) => s.kind === "qr");
                return (
                  <Link
                    key={item.id}
                    href={item.is_demo ? "/gmail-alerts?demo=1" : "/gmail-alerts"}
                    className="fl-focus-ring flex flex-col gap-1.5 rounded-xl border border-border bg-bg/75 p-4 transition-colors hover:border-border-strong hover:bg-surface-elevated"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <SeverityBadge level={item.risk_level} />
                        <span className="text-xs font-semibold text-fg">{item.risk_score}/100</span>
                        {hasQr ? (
                          <span className="inline-flex items-center gap-1 rounded bg-surface-tint px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                            <QrCode className="h-3 w-3" aria-hidden="true" />
                            QR
                          </span>
                        ) : null}
                        {item.is_demo ? (
                          <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-400">
                            DEMO
                          </span>
                        ) : null}
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
                    </div>
                    <p className="truncate text-sm font-semibold text-fg">{item.subject}</p>
                    {topReason ? (
                      <p className="truncate text-xs text-fg-muted">{topReason}</p>
                    ) : null}
                  </Link>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
