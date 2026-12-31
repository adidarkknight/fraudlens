"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, ChevronDown, ChevronUp, Mail, Paperclip, ShieldAlert, ShieldCheck, Unlink } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { API_BASE_URL, type RiskLevel } from "@/lib/api";
import { SeverityBadge } from "@/components/ui";

interface GmailStatusOut {
  oauth_configured: boolean;
  connection_status: "disconnected" | "connected" | "reconnect_required";
  email_masked: string | null;
  scan_mode: "selected" | "periodic";
}

interface EmailVerdictOut {
  subject: string;
  sender_domain: string;
  reply_to_domain: string | null;
  reply_to_mismatch: boolean;
  spf: string;
  dkim: string;
  dmarc: string;
  attachment_names: string[];
  risky_attachments: string[];
  total_score: number;
  level: RiskLevel;
  scam_type: string;
  reasons_en: string[];
  reasons_hi: string[];
  action_en: string;
  action_hi: string;
  ai_used: boolean;
}

export function GmailPanel({
  manualOnly = false,
  panelMode,
}: {
  manualOnly?: boolean;
  panelMode?: "all" | "select" | "manual";
} = {}) {
  const mode = panelMode ?? (manualOnly ? "manual" : "all");
  const showConnectCard = mode !== "manual";
  const showManualSection = mode !== "select";

  const { lang } = useLang();
  const { user, getIdToken } = useAuth();
  const hi = lang === "hi";

  const [status, setStatus] = useState<GmailStatusOut | null>(null);
  const [showManual, setShowManual] = useState(mode === "manual");
  const [fromHeader, setFromHeader] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [authResults, setAuthResults] = useState("");
  const [subject, setSubject] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [attachments, setAttachments] = useState("");
  const [verdict, setVerdict] = useState<EmailVerdictOut | null>(null);
  const [inbox, setInbox] = useState<
    { id: string; from_header: string; subject: string; date: string; snippet: string }[]
  >([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [scanResults, setScanResults] = useState<EmailVerdictOut[]>([]);
  const [inboxBusy, setInboxBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const token = await getIdToken();
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
      try {
        const res = await fetch(`${API_BASE_URL}/gmail/status`, { headers });
        if (res.ok && active) setStatus((await res.json()) as GmailStatusOut);
      } catch {
        // handled silently
      }
    })();
    return () => {
      active = false;
    };
  }, [user, getIdToken]);

  // Auto-load recent 20 inbox emails when opening the "Recent emails" tab while connected
  useEffect(() => {
    if (mode === "select" && status?.connection_status === "connected" && inbox.length === 0 && !inboxBusy) {
      void handleLoadInbox();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, status?.connection_status]);

  const handleConnect = async () => {
    setActionMsg(null);
    const token = await getIdToken();
    if (!token) {
      setActionMsg(hi ? "Gmail जोड़ने के लिए पहले साइन इन करें।" : "Sign in first to connect Gmail.");
      return;
    }
    const res = await fetch(`${API_BASE_URL}/gmail/connect/start`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      setActionMsg(
        hi
          ? "Gmail कनेक्शन अभी उपलब्ध नहीं है। आप नीचे मैनुअल ईमेल जाँच का उपयोग कर सकते हैं।"
          : "Gmail connection is not available right now. You can use the manual email check below."
      );
      return;
    }
    const data = (await res.json()) as { auth_url: string };
    window.location.href = data.auth_url;
  };

  const handleLoadInbox = async () => {
    setInboxBusy(true);
    setActionMsg(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch(`${API_BASE_URL}/gmail/messages?limit=20`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 409) {
        setStatus((s) => (s ? { ...s, connection_status: "reconnect_required" } : s));
        setActionMsg(
          hi ? "सत्र समाप्त हो गया। कृपया Gmail फिर से जोड़ें।" : "Session expired. Please reconnect Gmail."
        );
        return;
      }
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      setInbox(
        (await res.json()) as { id: string; from_header: string; subject: string; date: string; snippet: string }[]
      );
    } catch {
      setActionMsg(hi ? "ईमेल सूची लोड नहीं हो सकी।" : "Could not load recent emails.");
    } finally {
      setInboxBusy(false);
    }
  };

  const handleScanSelected = async () => {
    if (selectedIds.length === 0) return;
    setInboxBusy(true);
    setActionMsg(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch(`${API_BASE_URL}/gmail/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message_ids: selectedIds, lang }),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      setScanResults((await res.json()) as EmailVerdictOut[]);
      setActionMsg(
        hi
          ? "चयनित ईमेल जाँचे गए। केवल परिणाम और कारण सहेजे गए हैं।"
          : "Selected emails checked. Only verdicts and reasons are saved."
      );
    } catch {
      setActionMsg(hi ? "ईमेल जाँच पूरी नहीं हो सकी।" : "Email check could not be completed.");
    } finally {
      setInboxBusy(false);
    }
  };

  const handleDisconnect = async () => {
    const token = await getIdToken();
    if (!token) return;
    const res = await fetch(`${API_BASE_URL}/gmail/disconnect`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setActionMsg(
        hi
          ? "Gmail डिस्कनेक्ट हो गया और सहेजे गए परिणाम हटा दिए गए।"
          : "Gmail disconnected and stored email verdicts deleted."
      );
      setInbox([]);
      setScanResults([]);
      setStatus((s) => (s ? { ...s, connection_status: "disconnected", email_masked: null } : s));
    }
  };

  const handleManualInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromHeader.trim() && !subject.trim() && !bodyText.trim()) return;
    setBusy(true);
    setError(null);
    setVerdict(null);
    try {
      const res = await fetch(`${API_BASE_URL}/gmail/inspect-preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from_header: fromHeader.trim() || "unknown@example.com",
          reply_to_header: replyTo.trim() || null,
          auth_results_header: authResults.trim() || null,
          subject: subject.trim() || "(no subject)",
          body_text: bodyText,
          attachment_names: attachments
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
          lang,
          allow_network_link_check: false,
        }),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      setVerdict((await res.json()) as EmailVerdictOut);
    } catch {
      setError(hi ? "ईमेल विश्लेषण पूरा नहीं हो सका।" : "Could not analyze this email.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Gmail Connection & Recent Email Selector Card */}
      {showConnectCard ? <section className="fl-card space-y-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 font-heading text-lg font-semibold text-fg">
              <Mail className="h-5 w-5 text-primary" aria-hidden="true" />
              <span>{hi ? "Gmail कनेक्शन (केवल पढ़ने की अनुमति)" : "Connect Gmail (read-only)"}</span>
            </h2>
            <p className="max-w-xl text-sm text-fg-muted">
              {hi
                ? "केवल आपके चुने गए ईमेल की जाँच होती है। हम पूरा ईमेल या अटैचमेंट सहेजते नहीं हैं।"
                : "Checks only the emails you select. We never store full emails or open attachments."}
            </p>
          </div>
          {status?.connection_status === "connected" ? (
            <button
              type="button"
              onClick={handleDisconnect}
              className="fl-focus-ring inline-flex h-10 items-center gap-2 rounded-full border border-red-500/40 px-4 text-sm font-medium text-red-400 hover:bg-red-500/10"
            >
              <Unlink className="h-4 w-4" aria-hidden="true" />
              <span>{hi ? "डिस्कनेक्ट" : "Disconnect"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConnect}
              className="fl-focus-ring inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              <span>
                {status?.connection_status === "reconnect_required"
                  ? hi
                    ? "Gmail फिर से जोड़ें"
                    : "Reconnect Gmail"
                  : hi
                  ? "Gmail जोड़ें"
                  : "Connect Gmail"}
              </span>
            </button>
          )}
        </div>

        {status?.connection_status === "reconnect_required" ? (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
            {hi
              ? "आपका Gmail सत्र समाप्त हो गया है। फिर से जाँचने के लिए Reconnect Gmail पर क्लिक करें।"
              : "Your Gmail session expired. Click Reconnect Gmail to continue."}
          </p>
        ) : null}

        {status && !status.oauth_configured ? (
          <p className="text-xs text-fg-muted">
            {hi
              ? "सीधा Gmail इनबॉक्स कनेक्शन अभी इस सर्वर पर चालू नहीं है। नीचे मैनुअल ईमेल जाँच का उपयोग करें।"
              : "Direct Gmail inbox access is not enabled on this server yet. You can still paste an email below to check it."}
          </p>
        ) : null}

        {actionMsg ? <p className="text-xs text-primary">{actionMsg}</p> : null}

        {mode === "all" ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-bg/70 px-4 py-3 text-xs">
            <span className="text-fg-muted">
              {hi
                ? "नए इनबॉक्स ईमेल में फ़िशिंग लिंक व QR कोड के ऑटोमैटिक अलर्ट देखें।"
                : "See automatic phishing link and QR alerts for your latest inbox emails."}
            </span>
            <Link
              href="/gmail-alerts"
              className="fl-focus-ring inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface-tint px-3.5 font-semibold text-primary hover:bg-primary hover:text-primary-fg"
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{hi ? "Gmail अलर्ट खोलें" : "Open Gmail Alerts"}</span>
            </Link>
          </div>
        ) : null}

        {status?.connection_status === "connected" ? (
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-fg">
                {hi ? "जुड़ा हुआ खाता:" : "Connected:"} {status.email_masked ?? "Gmail account"}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={inboxBusy}
                  onClick={() => void handleLoadInbox()}
                  className="fl-focus-ring inline-flex h-9 items-center rounded-lg border border-border-strong bg-surface-tint px-3.5 text-xs font-semibold text-primary disabled:opacity-50"
                >
                  {inboxBusy
                    ? hi
                      ? "लोड हो रहा है…"
                      : "Loading…"
                    : hi
                    ? "हालिया ईमेल देखें"
                    : "Load recent emails"}
                </button>
                {selectedIds.length > 0 ? (
                  <button
                    type="button"
                    disabled={inboxBusy}
                    onClick={() => void handleScanSelected()}
                    className="fl-focus-ring inline-flex h-9 items-center rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-fg disabled:opacity-50"
                  >
                    {hi ? `चुने गए जाँचें (${selectedIds.length})` : `Check selected (${selectedIds.length})`}
                  </button>
                ) : null}
              </div>
            </div>

            {inbox.length > 0 ? (
              <div className="divide-y divide-border rounded-xl border border-border bg-bg">
                {inbox.map((m) => {
                  const checked = selectedIds.includes(m.id);
                  return (
                    <label key={m.id} className="flex cursor-pointer items-start gap-3 p-3 text-xs hover:bg-surface">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            checked ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                          )
                        }
                        className="mt-1"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="truncate font-medium text-fg">{m.subject}</p>
                        <p className="truncate text-fg-muted">{m.from_header}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            ) : null}

            {scanResults.map((v) => (
              <div key={v.subject + v.total_score} className="space-y-2.5 rounded-xl border border-border-strong bg-bg p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge level={v.level} />
                    <span className="text-sm font-bold text-fg">{v.total_score}%</span>
                    <span className="truncate font-semibold text-fg">{v.subject}</span>
                  </div>
                  <span className="text-[11px] text-fg-muted">
                    {v.ai_used ? (hi ? "नियम + AI" : "Rules + AI") : hi ? "केवल नियम" : "Rules-only"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-3 text-fg-muted">
                  <span>SPF: {v.spf}</span>
                  <span>DKIM: {v.dkim}</span>
                  <span>DMARC: {v.dmarc}</span>
                </div>
                <ul className="space-y-1 text-fg-muted">
                  {(hi ? v.reasons_hi : v.reasons_en).map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>
                <p className="font-medium text-fg">{hi ? v.action_hi : v.action_en}</p>
              </div>
            ))}
          </div>
        ) : null}
      </section> : null}

      {/* Collapsible Manual Email Header Check */}
      {showManualSection ? <section className="fl-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowManual((v) => !v)}
          aria-expanded={showManual}
          className="fl-focus-ring flex w-full items-center justify-between px-6 py-4 text-left"
        >
          <div>
            <h3 className="font-heading text-base font-semibold text-fg">
              {hi ? "मैनुअल ईमेल और हेडर जाँच" : "Check an email manually"}
            </h3>
            <p className="text-xs text-fg-muted">
              {hi
                ? "प्रेषक, Reply-To, विषय, संदेश या अटैचमेंट नाम पेस्ट करें (कोई फ़ाइल नहीं खोली जाती)।"
                : "Paste sender details, subject, message text, or attachment names (files are never opened)."}
            </p>
          </div>
          {showManual ? (
            <ChevronUp className="h-4 w-4 text-fg-muted" />
          ) : (
            <ChevronDown className="h-4 w-4 text-fg-muted" />
          )}
        </button>

        {showManual ? (
          <form onSubmit={handleManualInspect} className="space-y-4 border-t border-border p-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={fromHeader}
                onChange={(e) => setFromHeader(e.target.value)}
                placeholder={hi ? "From (प्रेषक)" : "From header"}
                className="fl-focus-ring h-11 rounded-lg border border-border bg-bg px-3 text-sm text-fg placeholder:text-fg-muted"
              />
              <input
                type="text"
                value={replyTo}
                onChange={(e) => setReplyTo(e.target.value)}
                placeholder={hi ? "Reply-To (वैकल्पिक)" : "Reply-To header (optional)"}
                className="fl-focus-ring h-11 rounded-lg border border-border bg-bg px-3 text-sm text-fg placeholder:text-fg-muted"
              />
              <input
                type="text"
                value={authResults}
                onChange={(e) => setAuthResults(e.target.value)}
                placeholder={hi ? "Authentication-Results (वैकल्पिक)" : "Authentication-Results (optional)"}
                className="fl-focus-ring h-11 rounded-lg border border-border bg-bg px-3 text-sm text-fg placeholder:text-fg-muted"
              />
              <input
                type="text"
                value={attachments}
                onChange={(e) => setAttachments(e.target.value)}
                placeholder={hi ? "अटैचमेंट नाम (कॉमा से अलग)" : "Attachment filenames (comma-separated)"}
                className="fl-focus-ring h-11 rounded-lg border border-border bg-bg px-3 text-sm text-fg placeholder:text-fg-muted"
              />
            </div>

            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={hi ? "ईमेल विषय" : "Email subject"}
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg placeholder:text-fg-muted"
            />

            <textarea
              rows={4}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder={hi ? "ईमेल का मुख्य पाठ पेस्ट करें…" : "Paste the email body text…"}
              className="fl-focus-ring w-full rounded-lg border border-border bg-bg p-3 text-sm text-fg placeholder:text-fg-muted"
            />

            <button
              type="submit"
              disabled={busy || (!fromHeader.trim() && !subject.trim() && !bodyText.trim())}
              className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>{busy ? (hi ? "जाँच जारी…" : "Checking…") : hi ? "ईमेल जाँचें" : "Check email"}</span>
            </button>

            {error ? <p className="text-xs text-red-400">{error}</p> : null}

            {verdict ? (
              <div className="space-y-3 rounded-xl border border-border-strong bg-bg p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <SeverityBadge level={verdict.level} />
                    <span className="text-sm font-semibold text-fg">{verdict.total_score}/100</span>
                  </div>
                  <span className="text-xs text-fg-muted">
                    {verdict.ai_used ? (hi ? "नियम + AI" : "Rules + AI") : hi ? "केवल नियम" : "Rules-only"}
                  </span>
                </div>

                <div className="flex flex-wrap gap-3 text-xs text-fg-muted">
                  <span>SPF: {verdict.spf}</span>
                  <span>DKIM: {verdict.dkim}</span>
                  <span>DMARC: {verdict.dmarc}</span>
                  {verdict.reply_to_mismatch ? (
                    <span className="text-red-400">{hi ? "Reply-To असमान" : "Reply-To mismatch"}</span>
                  ) : null}
                  {verdict.risky_attachments.length > 0 ? (
                    <span className="inline-flex items-center gap-1 text-red-400">
                      <Paperclip className="h-3 w-3" aria-hidden="true" />
                      {verdict.risky_attachments.length}{" "}
                      {hi ? "संदिग्ध अटैचमेंट नाम" : "risky filename(s)"}
                    </span>
                  ) : null}
                </div>

                <ul className="space-y-1 text-xs text-fg-muted">
                  {(hi ? verdict.reasons_hi : verdict.reasons_en).map((r) => (
                    <li key={r} className="flex gap-2">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs font-medium text-fg">{hi ? verdict.action_hi : verdict.action_en}</p>
              </div>
            ) : null}
          </form>
        ) : null}
      </section> : null}
    </div>
  );
}
