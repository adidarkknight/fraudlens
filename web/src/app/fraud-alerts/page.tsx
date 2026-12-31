"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Mail,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
  Unlink,
  Users,
} from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { useGmailAlerts, type GmailAlertItem } from "@/components/gmail-alerts-provider";
import { API_BASE_URL } from "@/lib/api";
import { PageHeader, SeverityBadge } from "@/components/ui";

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

export default function FraudAlertsPage() {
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

  const [demoMode, setDemoMode] = useState(false);
  const [demoAlerts, setDemoAlerts] = useState<GmailAlertItem[]>([]);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [demoFeedback, setDemoFeedback] = useState<Record<string, "correct" | "false_alarm">>({});

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

  // Default to Demo mode automatically if the user is signed out so they can explore right away
  useEffect(() => {
    if (!user && !demoMode) {
      setDemoMode(true);
    }
  }, [user, demoMode]);

  // Clear unread badge once user opens their real Fraud alerts view
  useEffect(() => {
    if (user && !demoMode && unreadCount > 0) {
      void markAllRead();
    }
  }, [user, demoMode, unreadCount, markAllRead]);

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
        hi ? "डेमो ईमेल अभी लोड नहीं हो सके।" : "Could not load sample demo emails right now."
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

  const visibleList = demoMode ? demoAlerts : alerts;

  useEffect(() => {
    if (visibleList.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !visibleList.some((a) => a.id === selectedId)) {
      // Pick first High/Medium alert by default if available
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
      setActionMsg(
        hi ? "Gmail जोड़ने के लिए पहले साइन इन करें।" : "Sign in first to connect your Gmail account."
      );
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
            : "Gmail disconnected. Stored access and email alerts have been deleted."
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
      setActionMsg(hi ? "फ़ीडबैक सहेजा नहीं जा सका।" : "Could not save your feedback.");
    }
  };

  const activeFeedback = selected
    ? selected.is_demo
      ? demoFeedback[selected.id] ?? null
      : selected.user_feedback
    : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-10 sm:px-8">
      <PageHeader
        eyebrow={hi ? "Gmail सुरक्षा" : "Gmail Alerts"}
        title={hi ? "ईमेल ठगी अलर्ट" : "Fraud alerts"}
        subtitle={
          hi
            ? "नए इनबॉक्स ईमेल में फ़िशिंग लिंक और QR कोड की स्थानीय जाँच होती है। पूरा ईमेल कभी सहेजा नहीं जाता और लिंक कभी नहीं खोले जाते।"
            : "Checks new inbox emails locally for phishing links and QR codes. Full emails are never stored and suspicious links are never opened."
        }
      />

      {/* Top Controls Bar */}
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
              {hi ? "ऐप खुला रहने पर हर 1 मिनट में जाँच" : "Checks every minute while open"}
            </p>
          ) : (
            <p className="text-xs text-fg-muted">
              {demoMode
                ? hi
                  ? "ये सुरक्षित .example पते हैं — असली इनबॉक्स नहीं।"
                  : "Sample emails use reserved .example domains — not your real inbox."
                : hi
                ? "केवल पढ़ने की अनुमति (gmail.readonly) माँगी जाती है।"
                : "Requests read-only access (gmail.readonly) only."}
            </p>
          )}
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

      {/* Anonymous link count opt-in (real connected users only) */}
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

      {/* Status Notices */}
      {demoMode ? (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-fg">
          <strong className="font-semibold text-amber-400">DEMO</strong> ·{" "}
          {hi
            ? "इसमें एक सुरक्षित ईमेल, एक लिंक ठगी, एक असली QR कोड ठगी, और हिंदी व मराठी ठगी नमूने शामिल हैं।"
            : "Includes a safe email, a text-link scam, a real generated QR code scam decoded live, plus Hindi and Marathi scam samples."}
        </div>
      ) : null}

      {!demoMode && connectionStatus === "reconnect_required" ? (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
          {hi
            ? "Google Testing मोड में अनुमति 7 दिन में समाप्त हो जाती है। नए ईमेल जाँचने के लिए 'Gmail फिर से जोड़ें' दबाएँ।"
            : "Access expired (Google Testing mode expires tokens after 7 days). Click Reconnect Gmail to continue."}
        </div>
      ) : null}

      {!demoMode && !oauthConfigured && user ? (
        <p className="text-xs text-fg-muted">
          {hi
            ? "इस सर्वर पर Gmail OAuth अभी सेटअप नहीं है। डेमो मोड से सभी जाँच देख सकते हैं।"
            : "Gmail OAuth is not configured on this server yet. You can still test everything in Demo mode."}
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
            ? `${lastSyncSummary.scanned_count} नए ईमेल जाँचे गए (${lastSyncSummary.skipped_count} पहले से जाँचे हुए छोड़े गए) · ${lastSyncSummary.new_alerts_count} नए अलर्ट।`
            : `Checked ${lastSyncSummary.scanned_count} new email(s) (${lastSyncSummary.skipped_count} already checked, skipped) · ${lastSyncSummary.new_alerts_count} new alert(s).`}
        </p>
      ) : null}

      {/* Master-Detail Alerts Workspace */}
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
                ? "हाल के इनबॉक्स ईमेल में मध्यम या उच्च जोखिम का कोई संकेत नहीं मिला। कम जोखिम का मतलब पूर्ण सुरक्षा की गारंटी नहीं है।"
                : "Gmail जोड़ें या ऊपर 'डेमो देखें' चुनें।"
              : connectionStatus === "connected"
              ? "No Medium or High risk emails were found in your latest checked emails. Low risk does not mean guaranteed safe."
              : "Connect Gmail above or tap Try demo to see how alerts work."}
          </p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left list (newest first) */}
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

          {/* Right detail panel */}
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

              {/* Exact suspicious link or QR (STRICTLY non-clickable plain text!) */}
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
                      </div>
                    ))}
                  </div>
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
                          ? "यह डेमो ईमेल का नमूना QR है — इसे सर्वर ने बिना खोले डिकोड किया। अपने फ़ोन से स्कैन न करें।"
                          : "Sample QR image from the demo email, decoded on the server without visiting it. Do not scan it with your phone."}
                      </span>
                    </div>
                  ) : null}
                </section>
              ) : null}

              {/* Anonymous consented duplicate-link count */}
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

              {/* Reasons */}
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

              {/* What could happen */}
              <section className="space-y-1">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  {hi ? "क्या हो सकता है" : "What could happen"}
                </h3>
                <p className="text-sm leading-relaxed text-fg-muted">
                  {hi ? selected.what_could_happen_hi : selected.what_could_happen_en}
                </p>
              </section>

              {/* What to do */}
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

              {/* Unreadable parts (never marked Safe!) */}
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

              {/* Feedback buttons */}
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
                    ? "यह स्कोर एक अनुमान है, प्रमाण नहीं। कम जोखिम का मतलब पूर्ण सुरक्षा की गारंटी नहीं है।"
                    : "This score is an estimate, not proof. Low does not mean guaranteed safe."}
                </p>
              </div>
            </article>
          ) : null}
        </div>
      )}
    </div>
  );
}
