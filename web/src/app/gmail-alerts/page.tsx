"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FlaskConical,
  Mail,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldOff,
  ThumbsDown,
  ThumbsUp,
  Unlink,
  Upload,
  Users,
} from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { tr } from "@/lib/i18n";
import { useGmailAlerts, type GmailAlertItem } from "@/components/gmail-alerts-provider";
import { GmailPanel } from "@/components/gmail-panel";
import { API_BASE_URL } from "@/lib/api";
import { SeverityBadge } from "@/components/ui";

interface SafePreviewResponse {
  available: boolean;
  simulated: boolean;
  label: string;
  status: "ok" | "unavailable";
  message: string;
  url: string;
  fixture_name?: string;
  screenshot_data_url?: string | null;
  findings?: {
    password_fields: string[];
    otp_fields: string[];
    card_fields: string[];
    form_actions: string[];
    brand_mismatches: string[];
  } | null;
  blocked_requests_count: number;
  external_requests_made?: number;
}

interface RecentEmailHeader {
  id: string;
  from_header: string;
  subject: string;
  date: string;
  snippet: string;
}

interface EmailVerdictResult {
  message_id?: string | null;
  subject: string;
  sender_domain: string;
  spf: string;
  dkim: string;
  dmarc: string;
  total_score: number;
  level: "low" | "medium" | "high";
  reasons_en: string[];
  reasons_hi: string[];
  action_en: string;
  action_hi: string;
  ai_used: boolean;
}

function formatTime(iso: string | null, hi: boolean): string {
  if (!iso) return hi ? "समय उपलब्ध नहीं" : "Time unavailable";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(hi ? "hi-IN" : "en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function GmailAlertsPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const { user, getIdToken } = useAuth();
  const {
    alerts,
    unreadCount,
    connectionStatus,
    oauthConfigured,
    emailMasked,
    shareLinkCountConsent,
    lastSyncAt,
    loading,
    syncing,
    error,
    lastSyncSummary,
    refresh,
    syncNow,
    markAllRead,
    submitFeedback,
    setLinkCountConsent,
    clearError,
  } = useGmailAlerts();

  const [tab, setTab] = useState<"alerts" | "manual">("alerts");
  const [demoMode, setDemoMode] = useState(false);
  const [demoAlerts, setDemoAlerts] = useState<GmailAlertItem[]>([]);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [demoFeedback, setDemoFeedback] = useState<Record<string, "correct" | "false_alarm">>({});

  // Merged Recent Gmail inbox + latest 2 offline-scored emails (so alerts view is never blank!)
  const [recentEmails, setRecentEmails] = useState<RecentEmailHeader[]>([]);
  const [latestChecked, setLatestChecked] = useState<GmailAlertItem[]>([]);
  const [recentLoading, setRecentLoading] = useState(false);
  const [recentError, setRecentError] = useState<string | null>(null);
  const [checkingMsgId, setCheckingMsgId] = useState<string | null>(null);
  const [recentVerdicts, setRecentVerdicts] = useState<Record<string, EmailVerdictResult>>({});

  // Safe Preview state keyed by URL
  const [previewBusyUrl, setPreviewBusyUrl] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, SafePreviewResponse>>({});
  const [previewError, setPreviewError] = useState<string | null>(null);

  // .eml upload state (works for ANY email provider without Google OAuth!)
  const [emlBusy, setEmlBusy] = useState(false);
  const [emlError, setEmlError] = useState<string | null>(null);
  const [emlResult, setEmlResult] = useState<(GmailAlertItem & { filename?: string }) | null>(null);

  const handleEmlFile = async (file: File | null | undefined) => {
    if (!file) return;
    setEmlBusy(true);
    setEmlError(null);
    setEmlResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`${API_BASE_URL}/gmail/alerts/inspect-eml`, {
        method: "POST",
        body: fd,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.detail || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as GmailAlertItem & { filename?: string };
      setEmlResult(data);
    } catch (err) {
      setEmlError(
        err instanceof Error
          ? err.message
          : tr(lang, "Could not analyze this .eml file.", "यह .eml फ़ाइल जाँची नहीं जा सकी।", "ही .eml फाइल तपासता आली नाही.")
      );
    } finally {
      setEmlBusy(false);
    }
  };

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

  // Read optional ?tab=manual or ?demo=1 query params cleanly
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "manual") setTab("manual");
    if (params.get("demo") === "1") setDemoMode(true);
  }, []);

  // Automatically load recent 20 inbox emails whenever Gmail is connected
  const loadRecentInbox = useCallback(async () => {
    if (!user || connectionStatus !== "connected") {
      setRecentEmails([]);
      return;
    }
    const token = await getIdToken();
    if (!token) return;
    setRecentLoading(true);
    setRecentError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/gmail/messages?limit=20`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        if (res.status !== 409) {
          setRecentError(hi ? "हालिया ईमेल लोड नहीं हो सके।" : "Could not load recent emails.");
        }
        return;
      }
      const rows = (await res.json()) as RecentEmailHeader[];
      setRecentEmails(Array.isArray(rows) ? rows : []);
    } catch {
      setRecentError(hi ? "हालिया ईमेल लोड नहीं हो सके।" : "Could not load recent emails.");
    } finally {
      setRecentLoading(false);
    }
  }, [user, connectionStatus, getIdToken, hi]);

  useEffect(() => {
    if (user && connectionStatus === "connected" && !demoMode) {
      void loadRecentInbox();
      if (alerts.length < 2) {
        void (async () => {
          const token = await getIdToken();
          if (!token) return;
          try {
            const res = await fetch(`${API_BASE_URL}/gmail/alerts/latest-preview`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (!res.ok) return;
            const data = await res.json();
            if (Array.isArray(data.items)) {
              setLatestChecked(data.items as GmailAlertItem[]);
            }
          } catch {
            // keep quiet
          }
        })();
      }
    }
  }, [user, connectionStatus, demoMode, alerts.length, getIdToken, loadRecentInbox]);

  const checkSingleEmail = async (msgId: string) => {
    const token = await getIdToken();
    if (!token) return;
    setCheckingMsgId(msgId);
    setRecentError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/gmail/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message_ids: [msgId], lang }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const list = (await res.json()) as EmailVerdictResult[];
      if (list[0]) {
        setRecentVerdicts((prev) => ({ ...prev, [msgId]: list[0] }));
      }
    } catch {
      setRecentError(hi ? "यह ईमेल अभी जाँचा नहीं जा सका।" : "Could not check this email right now.");
    } finally {
      setCheckingMsgId(null);
    }
  };

  const runSafePreview = async (url: string) => {
    setPreviewBusyUrl(url);
    setPreviewError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/gmail/alerts/safe-preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.detail || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as SafePreviewResponse;
      setPreviews((prev) => ({ ...prev, [url]: data }));
    } catch (err) {
      setPreviewError(
        err instanceof Error
          ? err.message
          : hi
          ? "सुरक्षित प्रीव्यू अभी उपलब्ध नहीं है।"
          : "Safe Preview could not run right now."
      );
    } finally {
      setPreviewBusyUrl(null);
    }
  };

  // Default to Demo mode when signed out so users can test immediately
  useEffect(() => {
    if (!user && tab === "alerts" && !demoMode) {
      setDemoMode(true);
    }
  }, [user, tab, demoMode]);

  // Clear unread badge once user views real alerts
  useEffect(() => {
    if (user && tab === "alerts" && !demoMode && unreadCount > 0) {
      void markAllRead();
    }
  }, [user, tab, demoMode, unreadCount, markAllRead]);

  const loadDemoAlerts = useCallback(async () => {
    setDemoLoading(true);
    setDemoError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/gmail/alerts/demo`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setDemoAlerts(Array.isArray(data.alerts) ? data.alerts : []);
    } catch {
      setDemoError(
        hi ? "डेमो ईमेल अभी लोड नहीं हो सके।" : "Could not load sample emails right now."
      );
    } finally {
      setDemoLoading(false);
    }
  }, [hi]);

  useEffect(() => {
    if (demoMode && demoAlerts.length === 0) {
      void loadDemoAlerts();
    }
  }, [demoMode, demoAlerts.length, loadDemoAlerts]);

  const mergedRealList =
    alerts.length >= 2
      ? alerts
      : [
          ...alerts,
          ...latestChecked.filter(
            (lc) => !alerts.some((a) => a.subject === lc.subject && a.sender_email === lc.sender_email)
          ),
        ].slice(0, Math.max(2, alerts.length));

  const visibleList = demoMode ? demoAlerts : mergedRealList;

  useEffect(() => {
    if (visibleList.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !visibleList.some((a) => a.id === selectedId)) {
      const firstFlagged = visibleList.find((a) => a.risk_level !== "low");
      setSelectedId((firstFlagged ?? visibleList[0]).id);
    }
  }, [visibleList, selectedId]);

  const selected = visibleList.find((a) => a.id === selectedId) ?? null;

  const handleConnectGmail = async () => {
    setActionMsg(null);
    clearError();
    const token = await getIdToken();
    if (!token) {
      setActionMsg(hi ? "Gmail जोड़ने के लिए पहले साइन इन करें।" : "Sign in first to connect Gmail.");
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/gmail/connect/start`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setActionMsg(
          body?.detail ||
            (hi ? "Gmail कनेक्शन अभी उपलब्ध नहीं है।" : "Gmail connection is not available right now.")
        );
        return;
      }
      const data = (await res.json()) as { auth_url: string };
      window.location.href = data.auth_url;
    } catch {
      setActionMsg(hi ? "Gmail शुरू नहीं हो सका।" : "Could not start Gmail sign-in.");
    }
  };

  const handleDisconnectGmail = async () => {
    const token = await getIdToken();
    if (!token) return;
    setDisconnecting(true);
    setActionMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/gmail/disconnect`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setSelectedId(null);
        await refresh();
        setActionMsg(
          hi
            ? "Gmail डिस्कनेक्ट हो गया और सभी सहेजे गए ईमेल अलर्ट हटा दिए गए।"
            : "Gmail disconnected. Stored access and email alerts deleted."
        );
      } else {
        setActionMsg(hi ? "डिस्कनेक्ट नहीं हो सका।" : "Could not disconnect Gmail right now.");
      }
    } finally {
      setDisconnecting(false);
    }
  };

  const handleFeedback = async (item: GmailAlertItem, fb: "correct" | "false_alarm") => {
    if (item.is_demo) {
      setDemoFeedback((prev) => ({ ...prev, [item.id]: fb }));
      return;
    }
    const ok = await submitFeedback(item.id, fb);
    if (!ok) {
      setActionMsg(hi ? "फ़ीडबैक सहेजा नहीं जा सका।" : "Could not save feedback.");
    }
  };

  const activeFeedback = selected
    ? selected.is_demo
      ? demoFeedback[selected.id] ?? null
      : selected.user_feedback
    : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-10 sm:px-8">
      {/* Clean Header — NO subheading */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-heading text-3xl font-bold tracking-tight text-fg">
          {tr(lang, "Gmail Alerts", "Gmail अलर्ट", "Gmail अलर्ट")}
        </h1>

        <div className="inline-flex flex-wrap rounded-full border border-border bg-surface p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab("alerts")}
            className={`fl-focus-ring rounded-full px-4 py-1.5 transition-colors ${
              tab === "alerts" ? "bg-primary text-primary-fg" : "text-fg-muted hover:text-fg"
            }`}
          >
            {lang === "mr" ? "फसवणूक अलर्ट" : hi ? "फ़्रॉड अलर्ट" : "Fraud alerts"}
          </button>
          <button
            type="button"
            onClick={() => setTab("manual")}
            className={`fl-focus-ring rounded-full px-4 py-1.5 transition-colors ${
              tab === "manual" ? "bg-primary text-primary-fg" : "text-fg-muted hover:text-fg"
            }`}
          >
            {lang === "mr" ? "मॅन्युअल तपासणी" : hi ? "मैनुअल जाँच" : "Check manually"}
          </button>
        </div>
      </div>

      {tab === "manual" ? (
        <div className="space-y-6">
          {/* Upload .eml file — works for ANY Gmail/Outlook/Yahoo user, zero OAuth needed */}
          <section className="fl-card space-y-4 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="flex items-center gap-2 font-heading text-lg font-semibold text-fg">
                  <Upload className="h-5 w-5 text-primary" aria-hidden="true" />
                  <span>
                    {tr(lang, "Upload .eml email file", ".eml ईमेल फ़ाइल अपलोड करें", ".eml ईमेल फाइल अपलोड करा")}
                  </span>
                </h2>
                <p className="text-xs text-fg-muted">
                  {tr(
                    lang,
                    "Works for any email account without Google sign-in. In Gmail: open email → ⋮ → Download message.",
                    "बिना Google साइन-इन के किसी भी ईमेल के लिए। Gmail में: ईमेल खोलें → ⋮ → Download message।",
                    "Google साइन-इनशिवाय कोणत्याही ईमेलसाठी। Gmail मध्ये: ईमेल उघडा → ⋮ → Download message।"
                  )}
                </p>
              </div>
              <label className="fl-focus-ring inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-fg hover:bg-primary-hover">
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>
                  {emlBusy
                    ? tr(lang, "Checking…", "जाँच जारी…", "तपासणी सुरू…")
                    : tr(lang, "Choose .eml file", ".eml फ़ाइल चुनें", ".eml फाइल निवडा")}
                </span>
                <input
                  type="file"
                  accept=".eml,message/rfc822"
                  disabled={emlBusy}
                  onChange={(e) => {
                    void handleEmlFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                  className="sr-only"
                />
              </label>
            </div>

            {emlError ? <p className="text-xs text-red-400">{emlError}</p> : null}

            {emlResult ? (
              <div className="space-y-4 rounded-xl border border-border-strong bg-bg p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge level={emlResult.risk_level} />
                    <span className="text-sm font-bold text-fg">{emlResult.risk_score}/100</span>
                    {emlResult.filename ? (
                      <span className="text-xs text-fg-muted">{emlResult.filename}</span>
                    ) : null}
                  </div>
                  <span className="text-[11px] text-fg-muted">
                    {tr(lang, "Offline scan · Nothing stored", "ऑफ़लाइन जाँच · कुछ भी सहेजा नहीं गया", "ऑफलाइन तपासणी · काहीही जतन केलेले नाही")}
                  </span>
                </div>

                <div className="space-y-1 text-xs text-fg-muted">
                  <p className="text-sm font-semibold text-fg">{emlResult.subject}</p>
                  <p>
                    <strong className="text-fg">{tr(lang, "From:", "प्रेषक:", "प्रेषक:")}</strong>{" "}
                    {emlResult.sender_display ? `${emlResult.sender_display} ` : ""}&lt;{emlResult.sender_email || "unknown"}&gt;
                  </p>
                  <p>
                    <strong className="text-fg">To:</strong>{" "}
                    {emlResult.to_recipients.length > 0 ? emlResult.to_recipients.join(", ") : "—"}
                    {emlResult.cc_recipients.length > 0 ? (
                      <>
                        {" "}· <strong className="text-fg">CC:</strong> {emlResult.cc_recipients.join(", ")}
                      </>
                    ) : null}
                  </p>
                </div>

                {emlResult.suspicious_items.length > 0 ? (
                  <div className="space-y-2">
                    {emlResult.suspicious_items.map((item, idx) => (
                      <div key={`${item.kind}-${idx}`} className="rounded-xl border border-red-500/25 bg-surface p-3 text-xs">
                        <p className="mb-1 font-semibold text-red-400">
                          {item.kind === "qr"
                            ? tr(lang, "Hidden inside QR code", "QR कोड के अंदर मिला पता", "QR कोडमध्ये लपलेला पत्ता")
                            : item.kind === "attachment"
                            ? tr(lang, "Risky attachment filename (not opened)", "संदिग्ध अटैचमेंट नाम (खोला नहीं गया)", "संशयित अटॅचमेंट नाव (उघडले नाही)")
                            : tr(lang, "Suspicious link", "संदिग्ध लिंक", "संशयित लिंक")}
                          {item.shown_text ? (
                            <span className="ml-1.5 font-normal text-fg-muted">
                              (shown as &ldquo;{item.shown_text}&rdquo;)
                            </span>
                          ) : null}
                        </p>
                        <code className="block break-all font-mono text-[12px] text-fg select-all">{item.value}</code>
                        {item.kind === "link" || item.kind === "qr" ? (
                          <div className="mt-2 space-y-2">
                            <button
                              type="button"
                              disabled={previewBusyUrl === item.value}
                              onClick={() => void runSafePreview(item.value)}
                              className="fl-focus-ring inline-flex h-8 items-center gap-1.5 rounded-full border border-border-strong bg-bg px-3 text-[11px] font-semibold text-primary hover:bg-surface-tint disabled:opacity-50"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{previewBusyUrl === item.value ? "Rendering…" : "Safe Preview"}</span>
                            </button>
                            {previews[item.value] ? (
                              previews[item.value].available ? (
                                <div className="space-y-2 rounded-lg border border-amber-500/35 bg-bg p-3">
                                  <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-400">
                                    Simulated preview
                                  </span>
                                  {previews[item.value].screenshot_data_url ? (
                                    <img src={previews[item.value].screenshot_data_url!} alt="Simulated preview" className="w-full rounded border border-border" />
                                  ) : null}
                                </div>
                              ) : (
                                <p className="text-xs text-fg-muted">{previews[item.value].message}</p>
                              )
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                <ul className="space-y-1 text-xs text-fg">
                  {(hi ? emlResult.reasons_hi : emlResult.reasons_en).map((r) => (
                    <li key={r} className="flex gap-2">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
                {emlResult.unreadable_parts.length > 0 ? (
                  <p className="text-xs text-amber-400">
                    Could not check: {emlResult.unreadable_parts.join(", ")}
                  </p>
                ) : null}
              </div>
            ) : null}
          </section>

          <GmailPanel panelMode="manual" />
        </div>
      ) : (
        <>
          {/* Connection & Sync Controls */}
          <section className="fl-card flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
                <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
                {demoMode ? (
                  <span>{hi ? "डेमो मोड (नमूना ईमेल)" : "Demo mode (sample emails)"}</span>
                ) : connectionStatus === "connected" ? (
                  <span>
                    {hi ? "जुड़ा हुआ:" : "Connected:"} {emailMasked ?? "Gmail"}
                  </span>
                ) : connectionStatus === "reconnect_required" ? (
                  <span className="text-amber-400">
                    {hi ? "Gmail अनुमति समाप्त हो गई" : "Gmail access expired"}
                  </span>
                ) : (
                  <span>{hi ? "Gmail जुड़ा नहीं है" : "Gmail not connected"}</span>
                )}
              </div>
              {!demoMode && lastSyncAt ? (
                <p className="text-xs text-fg-muted">
                  {hi ? "आख़िरी जाँच:" : "Last checked:"} {formatTime(lastSyncAt, hi)} ·{" "}
                  {hi ? "हर 1 मिनट में पिछले 20 ईमेल की जाँच" : "Checks latest 20 emails every minute"}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDemoMode((v) => !v)}
                aria-pressed={demoMode}
                className={`fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors ${
                  demoMode
                    ? "border-amber-500/50 bg-amber-500/15 text-amber-400"
                    : "border-border bg-bg text-fg-muted hover:border-border-strong hover:text-fg"
                }`}
              >
                <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{demoMode ? (hi ? "डेमो बंद करें" : "Exit demo") : hi ? "डेमो देखें" : "Try demo"}</span>
              </button>

              {!demoMode && user ? (
                connectionStatus === "connected" ? (
                  <>
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => void syncNow()}
                      className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} aria-hidden="true" />
                      <span>{syncing ? (hi ? "जाँच हो रही है…" : "Checking…") : hi ? "अभी जाँचें" : "Check now"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={disconnecting}
                      onClick={() => void handleDisconnectGmail()}
                      className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-red-500/40 px-4 text-xs font-medium text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                    >
                      <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{hi ? "Gmail हटाएँ" : "Disconnect Gmail"}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleConnectGmail()}
                    className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-5 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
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
                )
              ) : !demoMode && !user ? (
                <Link
                  href="/signin"
                  className="fl-focus-ring inline-flex h-9 items-center rounded-full bg-primary px-5 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
                >
                  {hi ? "साइन इन करें" : "Sign in"}
                </Link>
              ) : null}
            </div>
          </section>

          {!demoMode && user && connectionStatus === "connected" ? (
            <label className="fl-card flex cursor-pointer items-center justify-between gap-4 px-5 py-3.5 text-xs">
              <span className="flex items-center gap-2 text-fg-muted">
                <Users className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  {hi
                    ? "गुमनाम गिनती साझा करें: अगर किसी अन्य सहमति देने वाले यूज़र को वही संदिग्ध लिंक मिले, तो केवल संख्या दिखेगी (नाम या ईमेल कभी नहीं)।"
                    : "Allow anonymous duplicate-link count: if another consenting user gets the same suspicious link, only the count is shown (never names or emails)."}
                </span>
              </span>
              <input
                type="checkbox"
                checked={shareLinkCountConsent}
                onChange={(e) => void setLinkCountConsent(e.target.checked)}
                className="h-4 w-4 shrink-0 accent-[#b0259a]"
              />
            </label>
          ) : null}

          {demoMode ? (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-fg">
              <strong className="font-semibold text-amber-400">DEMO</strong> ·{" "}
              {hi
                ? "ये .example पतों वाले नमूना ईमेल हैं — सुरक्षित, लिंक ठगी, असली QR कोड ठगी, हिंदी व मराठी।"
                : "Sample .example emails — safe, text-link scam, real decoded QR scam, Hindi, and Marathi."}
            </div>
          ) : null}

          {!demoMode && connectionStatus === "reconnect_required" ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
              {hi
                ? "Google Testing मोड में अनुमति 7 दिन में समाप्त हो जाती है। 'Gmail फिर से जोड़ें' दबाएँ।"
                : "Access expired (Google Testing mode expires tokens after 7 days). Click Reconnect Gmail."}
            </div>
          ) : null}

          {!demoMode && !oauthConfigured && user ? (
            <p className="text-xs text-fg-muted">
              {hi
                ? "इस सर्वर पर Gmail OAuth अभी सेटअप नहीं है।"
                : "Gmail OAuth is not configured on this server yet."}
            </p>
          ) : null}

          {error ? (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-400">
              {error}
            </p>
          ) : null}
          {demoError ? (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-400">
              {demoError}
            </p>
          ) : null}
          {actionMsg ? <p className="text-xs text-primary">{actionMsg}</p> : null}

          {!demoMode && lastSyncSummary ? (
            <p className="text-xs text-fg-muted">
              {lastSyncSummary.empty_inbox
                ? hi
                  ? "आपका इनबॉक्स खाली है।"
                  : "Your inbox is empty."
                : hi
                ? `${lastSyncSummary.scanned_count} नए ईमेल जाँचे गए (${lastSyncSummary.skipped_count} छोड़े गए) · ${lastSyncSummary.new_alerts_count} नए अलर्ट।`
                : `Checked ${lastSyncSummary.scanned_count} new email(s) (${lastSyncSummary.skipped_count} already checked) · ${lastSyncSummary.new_alerts_count} new alert(s).`}
            </p>
          ) : null}

          {(demoMode ? demoLoading : loading) && visibleList.length === 0 ? (
            <div className="fl-card p-8 text-center text-sm text-fg-muted">
              {hi ? "लोड हो रहा है…" : "Loading alerts…"}
            </div>
          ) : visibleList.length === 0 ? (
            <div className="fl-card space-y-2 p-8 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" aria-hidden="true" />
              <p className="font-heading text-base font-semibold text-fg">
                {hi ? "अभी कोई ठगी अलर्ट नहीं है" : "No fraud alerts yet"}
              </p>
              <p className="text-xs text-fg-muted">
                {hi
                  ? connectionStatus === "connected"
                    ? "पिछले 20 ईमेल में मध्यम या उच्च जोखिम नहीं मिला। कम जोखिम का मतलब पूर्ण सुरक्षा नहीं है।"
                    : "Gmail जोड़ें या 'डेमो देखें' चुनें।"
                  : connectionStatus === "connected"
                  ? "No Medium or High risk emails in the latest 20 checked. Low does not mean guaranteed safe."
                  : "Connect Gmail or tap Try demo."}
              </p>
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="space-y-2 lg:col-span-5">
                {visibleList.map((item) => {
                  const active = item.id === selected?.id;
                  const hasQr = item.suspicious_items.some((s) => s.kind === "qr");
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`fl-card fl-focus-ring flex w-full flex-col gap-2 p-4 text-left transition-colors ${
                        active ? "border-border-strong bg-surface-elevated" : "hover:border-border-strong"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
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
                          ) : item.is_latest_email ? (
                            <span className="rounded border border-border-strong bg-surface px-1.5 py-0.5 text-[10px] font-medium text-fg-muted">
                              {tr(lang, "Latest", "नवीनतम", "नवीन")}
                            </span>
                          ) : null}
                        </div>
                        <time className="text-[11px] text-fg-muted">
                          {formatTime(item.received_at, hi)}
                        </time>
                      </div>
                      <p className="line-clamp-2 text-sm font-semibold leading-snug text-fg">
                        {item.subject}
                      </p>
                      <p className="truncate text-xs text-fg-muted">
                        {item.sender_display ? `${item.sender_display} · ` : ""}
                        {item.sender_email}
                      </p>
                    </button>
                  );
                })}
              </div>

              {selected ? (
                <article className="fl-card space-y-5 p-6 lg:col-span-7">
                  <div className="space-y-2 border-b border-border pb-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge level={selected.risk_level} />
                      <span className="text-sm font-bold text-fg">{selected.risk_score}/100</span>
                      {selected.is_demo && selected.demo_label ? (
                        <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400">
                          DEMO · {selected.demo_label}
                        </span>
                      ) : null}
                    </div>
                    <h2 className="font-heading text-xl font-bold leading-snug text-fg">
                      {selected.subject}
                    </h2>
                    <div className="space-y-1 text-xs text-fg-muted">
                      <p>
                        <strong className="text-fg">{hi ? "प्रेषक:" : "From:"}</strong>{" "}
                        {selected.sender_display ? `${selected.sender_display} ` : ""}
                        &lt;{selected.sender_email || "unknown"}&gt;
                      </p>
                      <p>
                        <strong className="text-fg">{hi ? "समय:" : "Received:"}</strong>{" "}
                        {formatTime(selected.received_at, hi)}
                      </p>
                      <p>
                        <strong className="text-fg">To:</strong>{" "}
                        {selected.to_recipients.length > 0 ? selected.to_recipients.join(", ") : "—"}
                        {selected.cc_recipients.length > 0 ? (
                          <>
                            {" "}
                            · <strong className="text-fg">CC:</strong> {selected.cc_recipients.join(", ")}
                          </>
                        ) : null}
                      </p>
                      <p className="text-[11px] opacity-80">
                        {hi
                          ? "BCC प्राप्तकर्ता और दूसरों के इनबॉक्स उपलब्ध नहीं होते।"
                          : "BCC recipients and other people's inboxes are not available."}
                      </p>
                    </div>
                  </div>

                  {selected.suspicious_items.length > 0 ? (
                    <section className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                        {hi ? "संदिग्ध लिंक या QR (क्लिक न करें)" : "Suspicious link or QR (non-clickable)"}
                      </h3>
                      <div className="space-y-2">
                        {selected.suspicious_items.map((item, idx) => (
                          <div
                            key={`${item.kind}-${idx}`}
                            className="rounded-xl border border-red-500/25 bg-bg p-3 text-xs"
                          >
                            <p className="mb-1 font-semibold text-red-400">
                              {item.kind === "qr"
                                ? hi
                                  ? "QR कोड के अंदर मिला पता"
                                  : "Hidden inside QR code"
                                : item.kind === "attachment"
                                ? hi
                                  ? "संदिग्ध अटैचमेंट नाम (खोला नहीं गया)"
                                  : "Risky attachment filename (not opened)"
                                : hi
                                ? "संदिग्ध लिंक"
                                : "Suspicious link"}
                              {item.shown_text ? (
                                <span className="ml-1.5 font-normal text-fg-muted">
                                  ({hi ? "दिख रहा टेक्स्ट:" : "shown as"} &ldquo;{item.shown_text}&rdquo;)
                                </span>
                              ) : null}
                            </p>
                            <code className="block break-all font-mono text-[12px] text-fg select-all">
                              {item.value}
                            </code>

                            {item.kind === "link" || item.kind === "qr" ? (
                              <div className="mt-2.5 space-y-2.5">
                                <button
                                  type="button"
                                  disabled={previewBusyUrl === item.value}
                                  onClick={() => void runSafePreview(item.value)}
                                  className="fl-focus-ring inline-flex h-8 items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3.5 text-[11px] font-semibold text-primary hover:bg-surface-tint disabled:opacity-50"
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>
                                    {previewBusyUrl === item.value
                                      ? lang === "mr"
                                        ? "प्रीव्ह्यू तयार होत आहे…"
                                        : hi
                                        ? "प्रीव्यू बन रहा है…"
                                        : "Rendering preview…"
                                      : lang === "mr"
                                      ? "Safe Preview पहा"
                                      : hi
                                      ? "Safe Preview देखें"
                                      : "Safe Preview"}
                                  </span>
                                </button>

                                {previews[item.value] ? (
                                  previews[item.value].available ? (
                                    <div className="space-y-3 rounded-xl border border-amber-500/35 bg-surface p-3.5">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-400">
                                          {lang === "mr"
                                            ? "सिम्युलेटेड प्रिव्ह्यू"
                                            : hi
                                            ? "सिम्युलेटेड प्रीव्यू"
                                            : "Simulated preview"}
                                        </span>
                                        <span className="text-[11px] text-fg-muted">
                                          JS off · 0 external requests
                                        </span>
                                      </div>

                                      {previews[item.value].screenshot_data_url ? (
                                        <img
                                          src={previews[item.value].screenshot_data_url!}
                                          alt="Simulated preview screenshot"
                                          className="w-full rounded-lg border border-border"
                                        />
                                      ) : null}

                                      {previews[item.value].findings ? (
                                        <div className="space-y-1.5 text-xs text-fg">
                                          <p>
                                            <strong>Password fields:</strong>{" "}
                                            {previews[item.value].findings!.password_fields.length > 0
                                              ? previews[item.value].findings!.password_fields.join(", ")
                                              : "None"}
                                          </p>
                                          <p>
                                            <strong>OTP fields:</strong>{" "}
                                            {previews[item.value].findings!.otp_fields.length > 0
                                              ? previews[item.value].findings!.otp_fields.join(", ")
                                              : "None"}
                                          </p>
                                          <p>
                                            <strong>Card fields:</strong>{" "}
                                            {previews[item.value].findings!.card_fields.length > 0
                                              ? previews[item.value].findings!.card_fields.join(", ")
                                              : "None"}
                                          </p>
                                          <p>
                                            <strong>Form sends data to:</strong>{" "}
                                            <code className="break-all font-mono text-[11px] text-red-400">
                                              {previews[item.value].findings!.form_actions.join(", ") || "None"}
                                            </code>
                                          </p>
                                          {previews[item.value].findings!.brand_mismatches.map((bm) => (
                                            <p key={bm} className="text-red-400">
                                              • {bm}
                                            </p>
                                          ))}
                                        </div>
                                      ) : null}
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-xs text-fg-muted">
                                      <ShieldOff className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                                      <span>{previews[item.value].message}</span>
                                    </div>
                                  )
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        ))}
                      </div>
                      {previewError ? <p className="text-xs text-red-400">{previewError}</p> : null}
                      {selected.qr_preview_data_url ? (
                        <div className="flex items-center gap-3 rounded-xl border border-border bg-bg p-3 text-xs text-fg-muted">
                          <img
                            src={selected.qr_preview_data_url}
                            alt={hi ? "नमूना QR छवि" : "Sample QR image"}
                            width={68}
                            height={68}
                            className="rounded border border-border bg-white p-1"
                          />
                          <span>
                            {hi
                              ? "डेमो ईमेल का नमूना QR — सर्वर ने इसे बिना खोले डिकोड किया। फ़ोन से स्कैन न करें।"
                              : "Sample QR from the demo email, decoded offline on the server. Do not scan it with your phone."}
                          </span>
                        </div>
                      ) : null}
                    </section>
                  ) : null}

                  {selected.other_consenting_users_count > 0 ? (
                    <div className="flex items-center gap-2 rounded-xl border border-border-strong bg-surface-tint/40 px-4 py-2.5 text-xs text-fg">
                      <Users className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span>
                        {hi
                          ? `${selected.other_consenting_users_count} अन्य सहमति देने वाले यूज़र को भी यही लिंक मिला (नाम साझा नहीं किए जाते)।`
                          : `${selected.other_consenting_users_count} other consenting user(s) received this same link (names are never shared).`}
                      </span>
                    </div>
                  ) : null}

                  <section className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                      {hi ? "यह क्यों फ़्लैग हुआ" : "Why it was flagged"}
                    </h3>
                    <ul className="space-y-1.5 text-sm leading-relaxed text-fg">
                      {(hi ? selected.reasons_hi : selected.reasons_en).map((r) => (
                        <li key={r} className="flex gap-2">
                          <ShieldAlert className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                          <span>{r}</span>
                        </li>
                      ))}
                    </ul>
                  </section>

                  <section className="space-y-1">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                      {hi ? "क्या हो सकता है" : "What could happen"}
                    </h3>
                    <p className="text-sm leading-relaxed text-fg-muted">
                      {hi ? selected.what_could_happen_hi : selected.what_could_happen_en}
                    </p>
                  </section>

                  <section className="space-y-2 rounded-xl border border-border bg-bg p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-fg">
                      {hi ? "अब क्या करें" : "What to do"}
                    </h3>
                    <ul className="space-y-1.5 text-sm text-fg-muted">
                      {(hi ? selected.recommended_actions_hi : selected.recommended_actions_en).map((act) => (
                        <li key={act}>• {act}</li>
                      ))}
                    </ul>
                  </section>

                  {selected.unreadable_parts.length > 0 ? (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-300">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        {hi ? "जाँच नहीं हो सकी" : "Could not check"}
                      </p>
                      <ul className="mt-1 space-y-0.5">
                        {selected.unreadable_parts.map((u) => (
                          <li key={u}>• {u}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleFeedback(selected, "correct")}
                        className={`fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors ${
                          activeFeedback === "correct"
                            ? "border-emerald-500 bg-emerald-500/20 text-emerald-400"
                            : "border-border bg-bg text-fg hover:border-border-strong"
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{hi ? "सही अलर्ट" : "Correct"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleFeedback(selected, "false_alarm")}
                        className={`fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors ${
                          activeFeedback === "false_alarm"
                            ? "border-amber-500 bg-amber-500/20 text-amber-400"
                            : "border-border bg-bg text-fg hover:border-border-strong"
                        }`}
                      >
                        <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{hi ? "गलत अलर्ट" : "False alarm"}</span>
                      </button>
                      {activeFeedback ? (
                        <span className="text-xs text-fg-muted">
                          {selected.is_demo
                            ? hi
                              ? "डेमो में सहेजा गया"
                              : "Saved for demo preview"
                            : hi
                            ? "फ़ीडबैक सहेजा गया"
                            : "Feedback saved"}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-fg-muted">
                      {hi
                        ? "यह स्कोर अनुमान है, प्रमाण नहीं। कम जोखिम का मतलब पूर्ण सुरक्षा नहीं है।"
                        : "Score is an estimate, not proof. Low does not mean guaranteed safe."}
                    </p>
                  </div>
                </article>
              ) : null}
            </div>
          )}

          {/* Merged Recent Gmail Inbox (auto-loads once Gmail is connected) */}
          {!demoMode && user && connectionStatus === "connected" ? (
            <section id="recent-emails" className="fl-card space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-lg font-bold text-fg">
                  {lang === "mr" ? "अलीकडील ईमेल" : hi ? "हालिया ईमेल" : "Recent Gmail"}
                </h2>
                <button
                  type="button"
                  disabled={recentLoading}
                  onClick={() => void loadRecentInbox()}
                  className="fl-focus-ring inline-flex h-8 items-center gap-1.5 rounded-full border border-border-strong bg-bg px-3.5 text-xs font-semibold text-fg hover:bg-surface-elevated disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${recentLoading ? "animate-spin" : ""}`} aria-hidden="true" />
                  <span>{recentLoading ? (hi ? "लोड हो रहा है…" : "Loading…") : hi ? "रिफ़्रेश करें" : "Refresh"}</span>
                </button>
              </div>

              {recentError ? <p className="text-xs text-red-400">{recentError}</p> : null}

              {recentLoading && recentEmails.length === 0 ? (
                <p className="text-xs text-fg-muted">{hi ? "हालिया ईमेल लोड हो रहे हैं…" : "Loading recent emails…"}</p>
              ) : recentEmails.length === 0 ? (
                <p className="text-xs text-fg-muted">{hi ? "कोई ईमेल नहीं मिला।" : "No recent inbox emails found."}</p>
              ) : (
                <div className="divide-y divide-border rounded-xl border border-border bg-bg/70">
                  {recentEmails.map((em) => {
                    const verdict = recentVerdicts[em.id];
                    return (
                      <div key={em.id} className="space-y-2.5 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="truncate text-sm font-medium text-fg">{em.subject}</p>
                            <p className="truncate text-xs text-fg-muted">
                              {em.from_header}
                              {em.date ? ` · ${em.date}` : ""}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={checkingMsgId === em.id}
                            onClick={() => void checkSingleEmail(em.id)}
                            className="fl-focus-ring inline-flex h-8 shrink-0 items-center rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
                          >
                            {checkingMsgId === em.id
                              ? hi
                                ? "जाँच जारी…"
                                : "Checking…"
                              : lang === "mr"
                              ? "तपासा"
                              : hi
                              ? "जाँचें"
                              : "Check"}
                          </button>
                        </div>

                        {verdict ? (
                          <div className="space-y-1.5 rounded-lg border border-border-strong bg-surface p-3 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <SeverityBadge level={verdict.level} />
                              <span className="font-bold text-fg">{verdict.total_score}%</span>
                              <span className="text-fg-muted">
                                SPF: {verdict.spf} · DKIM: {verdict.dkim} · DMARC: {verdict.dmarc}
                              </span>
                            </div>
                            <ul className="space-y-0.5 text-fg-muted">
                              {(hi ? verdict.reasons_hi : verdict.reasons_en).map((r) => (
                                <li key={r}>• {r}</li>
                              ))}
                            </ul>
                            <p className="font-medium text-fg">{hi ? verdict.action_hi : verdict.action_en}</p>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
