"use client";

import React, { useEffect, useState } from "react";
import { Mail, Paperclip, ShieldAlert, ShieldCheck, Unlink } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { API_BASE_URL, type RiskLevel } from "@/lib/api";
import { PhaseBanner, SeverityBadge } from "@/components/ui";

interface GmailStatusOut {
  oauth_configured: boolean;
  connection_status: "disconnected" | "connected" | "reconnect_required";
  email_masked: string | null;
  scan_mode: "selected" | "periodic";
  scope: string;
  testing_mode_note: string;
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
  ai_fallback_reason: string | null;
}

export function GmailPanel() {
  const { lang } = useLang();
  const { user, getIdToken } = useAuth();
  const hi = lang === "hi";

  const [status, setStatus] = useState<GmailStatusOut | null>(null);
  const [fromHeader, setFromHeader] = useState("SBI Alert <alerts@gmail.com>");
  const [replyTo, setReplyTo] = useState("support@sbi-kyc-update.xyz");
  const [authResults, setAuthResults] = useState("spf=fail; dkim=fail; dmarc=fail");
  const [subject, setSubject] = useState("URGENT: Account KYC suspended within 24 hours");
  const [bodyText, setBodyText] = useState(
    "Dear customer, your KYC has expired. Please share OTP 123456 or open kyc_form.apk immediately."
  );
  const [attachments, setAttachments] = useState("kyc_form.apk, statement.pdf.exe");
  const [verdict, setVerdict] = useState<EmailVerdictOut | null>(null);
  const [inbox, setInbox] = useState<{ id: string; from_header: string; subject: string; date: string; snippet: string }[]>([]);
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

  const handleConnect = async () => {
    setActionMsg(null);
    const token = await getIdToken();
    if (!token) {
      setActionMsg(hi ? "पहले साइन इन करें।" : "Sign in first to connect Gmail.");
      return;
    }
    const res = await fetch(`${API_BASE_URL}/gmail/connect/start`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const msg = await res.text();
      setActionMsg(msg || "Gmail OAuth is not configured yet.");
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
      const res = await fetch(`${API_BASE_URL}/gmail/messages?limit=10`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 409) {
        setStatus((s) => (s ? { ...s, connection_status: "reconnect_required" } : s));
        setActionMsg("Gmail session expired. Please click Reconnect Gmail.");
        return;
      }
      if (!res.ok) throw new Error(`API ${res.status}`);
      setInbox((await res.json()) as { id: string; from_header: string; subject: string; date: string; snippet: string }[]);
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Could not load Gmail inbox.");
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
      if (!res.ok) throw new Error(`API ${res.status}`);
      setScanResults((await res.json()) as EmailVerdictOut[]);
      setActionMsg("Selected email(s) scanned. Only verdicts & reasons were stored — never full emails.");
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Gmail scan failed.");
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
      setActionMsg(hi ? "Gmail डिस्कनेक्ट और डेटा हटाया गया।" : "Gmail disconnected, token revoked, and stored Gmail verdicts deleted.");
      setStatus((s) => (s ? { ...s, connection_status: "disconnected", email_masked: null } : s));
    }
  };

  const handlePreviewInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setVerdict(null);
    try {
      const res = await fetch(`${API_BASE_URL}/gmail/inspect-preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from_header: fromHeader,
          reply_to_header: replyTo || null,
          auth_results_header: authResults || null,
          subject,
          body_text: bodyText,
          attachment_names: attachments
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
          lang,
          allow_network_link_check: false,
        }),
      });
      if (!res.ok) throw new Error(`API ${res.status}`);
      setVerdict((await res.json()) as EmailVerdictOut);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Email analysis failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* OAuth Connect Card */}
      <section className="fl-card space-y-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-fg">
              <Mail className="h-5 w-5 text-primary" aria-hidden="true" />
              <span>{hi ? "Gmail कनेक्शन (केवल gmail.readonly)" : "Gmail Connection (gmail.readonly only)"}</span>
            </h2>
            <p className="text-xs leading-relaxed text-fg-muted">
              {status?.testing_mode_note ??
                "Runs in Google OAuth Testing mode. Stores verdict & reasons only — never full emails or attachments."}
            </p>
          </div>
          {status?.connection_status === "connected" ? (
            <button
              type="button"
              onClick={handleDisconnect}
              className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full border border-red-500/40 px-5 text-sm font-semibold text-red-400 hover:bg-red-500/10"
            >
              <Unlink className="h-4 w-4" aria-hidden="true" />
              <span>{hi ? "डिस्कनेक्ट करें" : "Disconnect"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConnect}
              className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              <span>
                {status?.connection_status === "reconnect_required"
                  ? hi
                    ? "Gmail फिर से कनेक्ट करें"
                    : "Reconnect Gmail"
                  : hi
                  ? "Gmail कनेक्ट करें"
                  : "Connect Gmail"}
              </span>
            </button>
          )}
        </div>

        {status?.connection_status === "reconnect_required" ? (
          <PhaseBanner
            phase="Token expired (7-day Testing mode)"
            title={hi ? "कृपया Gmail फिर से कनेक्ट करें" : "Reconnect Gmail required"}
            description={
              hi
                ? "Google Testing मोड में रिफ्रेश टोकन 7 दिनों में समाप्त होता है।"
                : "Your Google OAuth refresh token expired or was revoked. Click Reconnect Gmail to restore access."
            }
          />
        ) : null}

        {status && !status.oauth_configured ? (
          <PhaseBanner
            phase="OAuth credentials needed"
            title={hi ? "GOOGLE_OAUTH_CLIENT_ID / SECRET कॉन्फ़िगर नहीं है" : "Google Cloud OAuth Client ID & Secret not configured yet"}
            description={
              hi
                ? "बैकएंड .env में GOOGLE_OAUTH_CLIENT_ID और GOOGLE_OAUTH_CLIENT_SECRET जोड़ने पर लाइव इनबॉक्स स्कैन सक्रिय होगा। नीचे आप असली ईमेल हेडर और अटैचमेंट-नाम विश्लेषक तुरंत टेस्ट कर सकते हैं।"
                : "Add GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET to backend/.env (OAuth Testing mode with gmail.readonly scope) to enable live inbox scanning. Below, you can immediately test the real email phishing analyzer."
            }
          />
        ) : null}

        {actionMsg ? <p className="text-xs text-primary">{actionMsg}</p> : null}

        {status?.connection_status === "connected" ? (
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-fg">
                Connected: {status.email_masked ?? "Gmail account"} (read-only)
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={inboxBusy}
                  onClick={() => void handleLoadInbox()}
                  className="fl-focus-ring inline-flex h-9 items-center rounded-full border border-border-strong bg-surface-tint px-4 text-xs font-semibold text-primary disabled:opacity-50"
                >
                  {inboxBusy ? "Loading…" : "Load recent emails"}
                </button>
                {selectedIds.length > 0 ? (
                  <button
                    type="button"
                    disabled={inboxBusy}
                    onClick={() => void handleScanSelected()}
                    className="fl-focus-ring inline-flex h-9 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-fg disabled:opacity-50"
                  >
                    Scan selected ({selectedIds.length})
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
                        <p className="truncate font-semibold text-fg">{m.subject}</p>
                        <p className="truncate text-fg-muted">{m.from_header}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            ) : null}

            {scanResults.map((v) => (
              <div key={v.subject + v.total_score} className="space-y-2 rounded-xl border border-border-strong bg-bg p-4 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge level={v.level} />
                  <span className="font-bold text-fg">{v.total_score}/100</span>
                  <span className="truncate font-semibold text-fg">{v.subject}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full border border-border px-2 py-0.5">SPF: {v.spf}</span>
                  <span className="rounded-full border border-border px-2 py-0.5">DKIM: {v.dkim}</span>
                  <span className="rounded-full border border-border px-2 py-0.5">DMARC: {v.dmarc}</span>
                </div>
                <ul className="space-y-1 text-fg-muted">
                  {(hi ? v.reasons_hi : v.reasons_en).map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Real Email Header / Phishing Preview Tester */}
      <form onSubmit={handlePreviewInspect} className="fl-card space-y-4 p-6">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-fg">
            {hi
              ? "ईमेल फ़िशिंग विश्लेषक टेस्ट (पूरा ईमेल सहेजा नहीं जाता)"
              : "Email Phishing Analyzer Test (preview only — harmless test headers)"}
          </h3>
          <p className="text-xs text-fg-muted">
            {hi
              ? "From बनाम Reply-To, SPF/DKIM/DMARC, संदिग्ध लिंक और अटैचमेंट फ़ाइल नाम (बिना खोले) जाँचता है।"
              : "Checks From vs Reply-To mismatch, SPF/DKIM/DMARC headers, links, message wording, and risky attachment filenames (attachments are never opened)."}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={fromHeader}
            onChange={(e) => setFromHeader(e.target.value)}
            placeholder="From header"
            className="fl-focus-ring h-11 rounded-xl border border-border bg-bg px-3 text-xs text-fg"
          />
          <input
            type="text"
            value={replyTo}
            onChange={(e) => setReplyTo(e.target.value)}
            placeholder="Reply-To header"
            className="fl-focus-ring h-11 rounded-xl border border-border bg-bg px-3 text-xs text-fg"
          />
          <input
            type="text"
            value={authResults}
            onChange={(e) => setAuthResults(e.target.value)}
            placeholder="Authentication-Results (spf=fail; dkim=fail; dmarc=fail)"
            className="fl-focus-ring h-11 rounded-xl border border-border bg-bg px-3 text-xs text-fg"
          />
          <input
            type="text"
            value={attachments}
            onChange={(e) => setAttachments(e.target.value)}
            placeholder="Attachment names (comma-separated, never opened)"
            className="fl-focus-ring h-11 rounded-xl border border-border bg-bg px-3 text-xs text-fg"
          />
        </div>

        <input
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Subject"
          className="fl-focus-ring h-11 w-full rounded-xl border border-border bg-bg px-3 text-xs text-fg"
        />

        <textarea
          rows={3}
          value={bodyText}
          onChange={(e) => setBodyText(e.target.value)}
          placeholder="Email body excerpt"
          className="fl-focus-ring w-full rounded-xl border border-border bg-bg p-3 text-xs text-fg"
        />

        <button
          type="submit"
          disabled={busy}
          className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>{busy ? (hi ? "विश्लेषण जारी…" : "Analyzing…") : hi ? "ईमेल जाँचें" : "Analyze email headers & body"}</span>
        </button>

        {error ? <p className="text-xs text-red-400">{error}</p> : null}

        {verdict ? (
          <div className="space-y-3 rounded-xl border border-border-strong bg-bg p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SeverityBadge level={verdict.level} />
                <span className="text-sm font-bold text-fg">{verdict.total_score}/100</span>
              </div>
              <span className="text-xs text-fg-muted">
                {verdict.ai_used ? "Rules + Gemini AI" : `Rules-only (${verdict.ai_fallback_reason ?? "AI unavailable"})`}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full border border-border px-2.5 py-0.5">SPF: {verdict.spf}</span>
              <span className="rounded-full border border-border px-2.5 py-0.5">DKIM: {verdict.dkim}</span>
              <span className="rounded-full border border-border px-2.5 py-0.5">DMARC: {verdict.dmarc}</span>
              {verdict.reply_to_mismatch ? (
                <span className="rounded-full border border-red-500/40 px-2.5 py-0.5 text-red-400">
                  Reply-To mismatch
                </span>
              ) : null}
              {verdict.risky_attachments.length > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 px-2.5 py-0.5 text-red-400">
                  <Paperclip className="h-3 w-3" aria-hidden="true" />
                  {verdict.risky_attachments.length} risky filename(s) (NOT opened)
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
    </div>
  );
}
