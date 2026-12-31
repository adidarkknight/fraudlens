"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, Copy, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { API_BASE_URL } from "@/lib/api";
import { PageHeader } from "@/components/ui";

interface FamilyLinkItem {
  id: string;
  direction: "sent" | "received";
  other_party_label: string;
  invitee_email_masked: string;
  invite_code: string;
  status: "pending" | "accepted";
  consent_share_high_risk: boolean;
  created_at: string;
}

interface FamilyAlertItem {
  id: string;
  family_link_id: string;
  member_label: string;
  scam_type: string;
  risk_score: number;
  masked_summary: string;
  created_at: string;
}

export default function FamilyPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const { user, getIdToken } = useAuth();

  const [links, setLinks] = useState<FamilyLinkItem[]>([]);
  const [alerts, setAlerts] = useState<FamilyAlertItem[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [acceptCode, setAcceptCode] = useState("");
  const [acceptConsent, setAcceptConsent] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user) {
      setLinks([]);
      setAlerts([]);
      return;
    }
    const token = await getIdToken();
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };
    try {
      const [lRes, aRes] = await Promise.all([
        fetch(`${API_BASE_URL}/family/links`, { headers }),
        fetch(`${API_BASE_URL}/family/alerts`, { headers }),
      ]);
      if (lRes.ok) setLinks((await lRes.json()) as FamilyLinkItem[]);
      if (aRes.ok) setAlerts((await aRes.json()) as FamilyAlertItem[]);
    } catch {
      // handled silently
    }
  }, [user, getIdToken]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getIdToken();
    if (!token || !inviteEmail.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`${API_BASE_URL}/family/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ invitee_email: inviteEmail.trim() }),
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || "Invite failed");
      }
      const created = (await res.json()) as FamilyLinkItem;
      setInviteEmail("");
      setNotice(
        hi
          ? `निमंत्रण बनाया गया। कोड साझा करें: ${created.invite_code}`
          : `Invite created. Share code ${created.invite_code} so they can accept and choose consent.`
      );
      await loadAll();
    } catch {
      setNotice(hi ? "निमंत्रण नहीं बन सका।" : "Could not create invite. Check the email address.");
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getIdToken();
    if (!token || !acceptCode.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`${API_BASE_URL}/family/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          invite_code: acceptCode.trim(),
          consent_share_high_risk: acceptConsent,
        }),
      });
      if (!res.ok) throw new Error("Code not found");
      setAcceptCode("");
      setNotice(hi ? "परिवार लिंक स्वीकार किया गया।" : "Family Protect link accepted.");
      await loadAll();
    } catch {
      setNotice(hi ? "अमान्य या समाप्त निमंत्रण कोड।" : "Pending invite code not found.");
    } finally {
      setBusy(false);
    }
  };

  const toggleConsent = async (id: string, next: boolean) => {
    const token = await getIdToken();
    if (!token) return;
    const res = await fetch(`${API_BASE_URL}/family/links/${id}/consent`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ consent_share_high_risk: next }),
    });
    if (res.ok) {
      setLinks((prev) =>
        prev.map((l) => (l.id === id ? { ...l, consent_share_high_risk: next } : l))
      );
      setNotice(hi ? "सहमति अपडेट की गई।" : "Alert sharing consent updated.");
    }
  };

  const removeLink = async (id: string) => {
    const token = await getIdToken();
    if (!token) return;
    const res = await fetch(`${API_BASE_URL}/family/links/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setNotice(hi ? "लिंक हटा दिया गया।" : "Family link removed.");
      await loadAll();
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={hi ? "सहमति-आधारित सुरक्षा" : "Family Protect"}
        title={hi ? "परिवार को सुरक्षित रखें" : "Protect family members together"}
        subtitle={
          hi
            ? "किसी परिजन को आमंत्रित करें — उन्हें स्वीकार कर सहमति देनी होगी। जब उनकी कोई जाँच उच्च जोखिम निकलेगी, तो केवल मास्क किया गया अलर्ट यहाँ दिखेगा।"
            : "Invite a family member. They must accept and consent before any high-risk scan sends you a masked in-app alert. Either side can remove the link anytime."
        }
      />

      {!user ? (
        <div className="fl-card flex flex-col items-start gap-4 p-6">
          <p className="font-heading text-base font-semibold text-fg">
            {hi ? "फैमिली प्रोटेक्ट उपयोग करने के लिए साइन इन करें" : "Sign in to use Family Protect"}
          </p>
          <p className="max-w-lg text-sm text-fg-muted">
            {hi
              ? "निमंत्रण भेजने, स्वीकार करने और उच्च-जोखिम अलर्ट पाने के लिए Google खाते से साइन इन करें।"
              : "Invite codes and consent-based alerts require a signed-in account so both sides keep full control."}
          </p>
          <Link
            href="/signin"
            className="fl-focus-ring inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
          >
            {hi ? "साइन इन करें" : "Sign in"}
          </Link>
        </div>
      ) : (
        <>
          {notice ? (
            <p role="status" className="fl-card border-border-strong px-4 py-3 text-xs font-medium text-primary">
              {notice}
            </p>
          ) : null}

          <div className="grid gap-6 md:grid-cols-2">
            {/* Invite form */}
            <form onSubmit={handleInvite} className="fl-card space-y-4 p-6">
              <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-fg">
                <UserPlus className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>{hi ? "परिवार के सदस्य को आमंत्रित करें" : "Invite a family member"}</span>
              </h2>
              <p className="text-xs text-fg-muted">
                {hi
                  ? "उन्हें यह कोड दें — उनकी सहमति के बिना कोई अलर्ट साझा नहीं होता।"
                  : "We generate a private invite code. Nothing is shared until they accept and consent."}
              </p>
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="parent@gmail.com"
                required
                className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
              />
              <button
                type="submit"
                disabled={busy}
                className="fl-focus-ring inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
              >
                {hi ? "निमंत्रण कोड बनाएँ" : "Create invite"}
              </button>
            </form>

            {/* Accept Invite form */}
            <form onSubmit={handleAccept} className="fl-card space-y-4 p-6">
              <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-fg">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>{hi ? "निमंत्रण स्वीकार करें" : "Accept an invite"}</span>
              </h2>
              <input
                type="text"
                value={acceptCode}
                onChange={(e) => setAcceptCode(e.target.value.toUpperCase())}
                placeholder="FL-XXXXXX"
                required
                className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 font-mono text-sm uppercase text-fg"
              />
              <label className="flex items-start gap-2 text-xs text-fg-muted">
                <input
                  type="checkbox"
                  checked={acceptConsent}
                  onChange={(e) => setAcceptConsent(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  {hi
                    ? "मैं सहमत हूँ कि यदि मेरी कोई जाँच उच्च जोखिम (70+) हो, तो केवल मास्क किया गया सारांश अलर्ट भेजा जाए।"
                    : "I consent to send a masked in-app alert when one of my scans is rated High Risk (no OTPs, cards, or full messages)."}
                </span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="fl-focus-ring inline-flex h-10 items-center gap-2 rounded-full border border-border-strong bg-surface-tint px-5 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-fg disabled:opacity-50"
              >
                {hi ? "स्वीकार करें और जुड़ें" : "Accept & link"}
              </button>
            </form>
          </div>

          {/* Active & Pending Links */}
          <section className="fl-card space-y-4 p-6">
            <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-fg">
              <Users className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{hi ? "जुड़े हुए सदस्य और निमंत्रण" : "Family links & pending invites"}</span>
            </h2>
            {links.length === 0 ? (
              <p className="text-sm text-fg-muted">
                {hi ? "अभी कोई परिवार लिंक नहीं है।" : "No family links yet."}
              </p>
            ) : (
              <div className="divide-y divide-border">
                {links.map((lk) => (
                  <div
                    key={lk.id}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-fg">{lk.other_party_label}</p>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            lk.status === "accepted"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-amber-500/15 text-amber-400"
                          }`}
                        >
                          {lk.status === "accepted"
                            ? hi
                              ? "सक्रिय"
                              : "Connected"
                            : hi
                            ? "स्वीकृति बाकी"
                            : "Pending"}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                        <span className="font-mono">{lk.invite_code}</span>
                        <button
                          type="button"
                          onClick={() => void copyCode(lk.invite_code)}
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          {copiedCode === lk.invite_code ? (
                            <>
                              <Check className="h-3 w-3" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {lk.direction === "received" && lk.status === "accepted" ? (
                        <button
                          type="button"
                          onClick={() => void toggleConsent(lk.id, !lk.consent_share_high_risk)}
                          className="fl-focus-ring h-9 rounded-lg border border-border bg-bg px-3 text-xs font-medium text-fg hover:border-border-strong"
                        >
                          {lk.consent_share_high_risk
                            ? hi
                              ? "अलर्ट शेयरिंग: चालू"
                              : "Sharing alerts: ON"
                            : hi
                            ? "अलर्ट शेयरिंग: बंद"
                            : "Sharing alerts: OFF"}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void removeLink(lk.id)}
                        aria-label="Remove family link"
                        className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-500/40 px-3 text-xs font-medium text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{hi ? "हटाएँ" : "Remove"}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Consented High-Risk Alerts */}
          <section className="fl-card space-y-4 p-6">
            <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-fg">
              <AlertTriangle className="h-4 w-4 text-red-400" aria-hidden="true" />
              <span>{hi ? "परिवार से आए उच्च-जोखिम अलर्ट" : "High-risk family alerts"}</span>
            </h2>
            {alerts.length === 0 ? (
              <p className="text-sm text-fg-muted">
                {hi ? "अभी कोई उच्च-जोखिम अलर्ट नहीं है।" : "No high-risk alerts from linked members."}
              </p>
            ) : (
              <div className="space-y-3">
                {alerts.map((a) => (
                  <article key={a.id} className="space-y-1.5 rounded-xl border border-red-500/35 bg-red-500/5 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-red-400">
                        {a.member_label} · {a.risk_score}/100 ({a.scam_type.replaceAll("_", " ")})
                      </span>
                      <span className="text-fg-muted">{new Date(a.created_at).toLocaleString("en-IN")}</span>
                    </div>
                    <p className="font-mono text-fg-muted">{a.masked_summary}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
