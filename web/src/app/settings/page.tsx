"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Trash2, UserCheck } from "lucide-react";
import { useAuth, useLang, useTheme, type ThemeMode } from "@/components/providers";
import { API_BASE_URL, type ConsentItem } from "@/lib/api";
import { PageHeader } from "@/components/ui";

interface TrustedContact {
  id: string;
  name: string;
  phone_masked: string;
  channel: string;
}

const PERMISSION_ITEMS = [
  {
    scope: "sms_unknown_check",
    titleEn: "Unknown SMS checks",
    titleHi: "अनजान SMS जाँच",
    descEn: "Checks only messages from numbers not saved in your contacts. Saved contacts are never uploaded.",
    descHi: "केवल उन नंबरों के SMS की जाँच करता है जो कॉन्टैक्ट्स में सेव नहीं हैं।",
    options: ["ask", "always", "denied", "revoked"] as const,
  },
  {
    scope: "call_screening",
    titleEn: "Unknown call screening",
    titleHi: "अनजान कॉल स्क्रीनिंग",
    descEn: "Flags reported scam numbers and prefixes without recording call audio.",
    descHi: "कॉल ऑडियो रिकॉर्ड किए बिना रिपोर्ट किए गए स्कैम नंबरों को चिह्नित करता है।",
    options: ["always", "denied", "revoked"] as const,
  },
  {
    scope: "gmail_scan",
    titleEn: "Read-only Gmail checks",
    titleHi: "रीड-ओनली Gmail जाँच",
    descEn: "Checks selected emails for warning signs. Full emails and attachments are never stored.",
    descHi: "चुने हुए ईमेल की जाँच करता है। पूरा ईमेल या अटैचमेंट कभी सहेजा नहीं जाता।",
    options: ["always", "denied", "revoked"] as const,
  },
  {
    scope: "sos_location",
    titleEn: "Optional SOS location",
    titleHi: "वैकल्पिक SOS लोकेशन",
    descEn: "Shared only when you press and hold SOS and choose to alert your trusted contacts.",
    descHi: "केवल तभी साझा होता है जब आप SOS दबाए रखते हैं।",
    options: ["ask", "always", "denied", "revoked"] as const,
  },
  {
    scope: "analyst_share",
    titleEn: "Share masked high-risk patterns",
    titleHi: "मास्क किए गए उच्च-जोखिम पैटर्न साझा करें",
    descEn: "Optional consent to share masked warning patterns (never OTP, card, Aadhaar, or PAN) to help stop repeat scams.",
    descHi: "दोहराए जाने वाले स्कैम रोकने हेतु मास्क किए गए संकेत साझा करने की वैकल्पिक सहमति।",
    options: ["always", "denied", "revoked"] as const,
  },
];

export default function SettingsPage() {
  const { lang, setLang, t } = useLang();
  const { mode, setMode } = useTheme();
  const { user, profile, signOut, getIdToken } = useAuth();
  const hi = lang === "hi";

  const [consents, setConsents] = useState<Record<string, ConsentItem["state"]>>({});
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [cName, setCName] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmErase, setConfirmErase] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadAccountSettings = useCallback(async () => {
    if (!user) {
      setConsents({});
      setContacts([]);
      return;
    }
    const token = await getIdToken();
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };
    try {
      const [cRes, tcRes] = await Promise.all([
        fetch(`${API_BASE_URL}/consents`, { headers }),
        fetch(`${API_BASE_URL}/trusted-contacts`, { headers }),
      ]);
      if (cRes.ok) {
        const list = (await cRes.json()) as ConsentItem[];
        const map: Record<string, ConsentItem["state"]> = {};
        for (const item of list) map[item.scope] = item.state;
        setConsents(map);
      }
      if (tcRes.ok) {
        setContacts((await tcRes.json()) as TrustedContact[]);
      }
    } catch {
      // ignore transient network failure
    }
  }, [user, getIdToken]);

  useEffect(() => {
    void loadAccountSettings();
  }, [loadAccountSettings]);

  const updateConsent = async (scope: string, state: ConsentItem["state"]) => {
    const token = await getIdToken();
    if (!token) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`${API_BASE_URL}/consents/${scope}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ state }),
      });
      if (!res.ok) throw new Error("Failed");
      setConsents((prev) => ({ ...prev, [scope]: state }));
      setNotice(hi ? "अनुमति सहेज ली गई।" : "Preference saved.");
    } catch {
      setNotice(hi ? "अपडेट नहीं हो सका।" : "Could not update preference.");
    } finally {
      setBusy(false);
    }
  };

  const addTrustedContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getIdToken();
    if (!token || !cName.trim() || !cPhone.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`${API_BASE_URL}/trusted-contacts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: cName.trim(), phone: cPhone.trim(), channel: "sms" }),
      });
      if (!res.ok) throw new Error("Failed");
      const added = (await res.json()) as TrustedContact;
      setContacts((prev) => [...prev, added]);
      setCName("");
      setCPhone("");
      setNotice(hi ? "विश्वसनीय कॉन्टैक्ट जोड़ा गया।" : "Trusted contact added.");
    } catch {
      setNotice(hi ? "कॉन्टैक्ट जोड़ा नहीं जा सका।" : "Could not add contact.");
    } finally {
      setBusy(false);
    }
  };

  const removeTrustedContact = async (id: string) => {
    const token = await getIdToken();
    if (!token) return;
    const res = await fetch(`${API_BASE_URL}/trusted-contacts/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) setContacts((prev) => prev.filter((c) => c.id !== id));
  };

  const eraseAllData = async () => {
    const token = await getIdToken();
    if (!token) return;
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE_URL}/me/data`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed");
      setConfirmErase(false);
      setConsents({});
      setContacts([]);
      setNotice(hi ? "आपका सभी सहेजा गया डेटा हटा दिया गया।" : "All stored personal data has been deleted.");
    } catch {
      setNotice(hi ? "डेटा हटाने में समस्या आई।" : "Could not delete data right now.");
    } finally {
      setBusy(false);
    }
  };

  const themes: { id: ThemeMode; label: string }[] = [
    { id: "light", label: t.theme.light },
    { id: "dark", label: t.theme.dark },
    { id: "system", label: t.theme.system },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-12 lg:px-8">
      <PageHeader
        eyebrow={hi ? "आपका नियंत्रण" : "Your Controls"}
        title={hi ? "सेटिंग्स और अनुमतियाँ" : "Settings"}
        subtitle={
          hi
            ? "थीम, भाषा, अनुमतियाँ, विश्वसनीय कॉन्टैक्ट और डेटा हटाने के विकल्प।"
            : "Manage appearance, language, permissions, trusted contacts, and stored data."
        }
      />

      {notice ? (
        <p role="status" className="fl-card border-border-strong px-4 py-3 text-xs font-medium text-primary">
          {notice}
        </p>
      ) : null}

      {/* Appearance & Language */}
      <section className="fl-card grid gap-6 p-6 sm:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-base font-semibold text-fg">{t.theme.label}</h2>
          <div className="flex flex-wrap gap-2">
            {themes.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                aria-pressed={mode === opt.id}
                className={`fl-focus-ring h-10 rounded-lg border px-4 text-sm font-medium ${
                  mode === opt.id
                    ? "border-primary bg-primary text-primary-fg"
                    : "border-border bg-bg text-fg hover:border-border-strong"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="font-heading text-base font-semibold text-fg">{hi ? "भाषा" : "Language"}</h2>
          <div className="flex flex-wrap gap-2">
            {(["en", "hi"] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                aria-pressed={lang === code}
                className={`fl-focus-ring h-10 rounded-lg border px-4 text-sm font-medium ${
                  lang === code
                    ? "border-primary bg-primary text-primary-fg"
                    : "border-border bg-bg text-fg hover:border-border-strong"
                }`}
              >
                {code === "en" ? "English" : "हिन्दी"}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Account */}
      <section className="fl-card flex flex-wrap items-center justify-between gap-3 p-6">
        <div>
          <h2 className="font-heading text-base font-semibold text-fg">
            {hi ? "खाता" : "Account"}
          </h2>
          <p className="text-sm text-fg-muted">
            {user
              ? profile?.display_name || user.displayName || profile?.email_masked || user.email || "Signed in"
              : hi
              ? "अपनी सेटिंग्स और इतिहास सहेजने के लिए साइन इन करें।"
              : "Sign in to sync permissions, trusted contacts, and history."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user ? (
            <>
              <Link
                href="/signin?edit=1"
                className="fl-focus-ring inline-flex h-10 items-center rounded-full border border-border bg-bg px-4 text-sm font-medium text-fg hover:border-border-strong"
              >
                {t.nav.profile}
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                className="fl-focus-ring h-10 rounded-full border border-border bg-bg px-4 text-sm font-medium text-fg hover:border-border-strong"
              >
                {t.nav.signOut}
              </button>
            </>
          ) : (
            <Link
              href="/signin"
              className="fl-focus-ring inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
            >
              {t.nav.signIn}
            </Link>
          )}
        </div>
      </section>

      {/* Permissions */}
      <section className="fl-card space-y-4 p-6">
        <h2 className="font-heading text-base font-semibold text-fg">
          {hi ? "अनुमतियाँ और सहमति" : "Permissions & Consent"}
        </h2>
        <div className="divide-y divide-border">
          {PERMISSION_ITEMS.map((item) => {
            const current = consents[item.scope];
            return (
              <div key={item.scope} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-fg">{hi ? item.titleHi : item.titleEn}</p>
                  <p className="max-w-xl text-xs leading-relaxed text-fg-muted">
                    {hi ? item.descHi : item.descEn}
                  </p>
                </div>
                {user ? (
                  <div className="flex flex-wrap gap-1.5">
                    {item.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        disabled={busy}
                        onClick={() => void updateConsent(item.scope, opt)}
                        className={`fl-focus-ring h-9 rounded-lg border px-3 text-xs font-medium capitalize ${
                          current === opt
                            ? "border-primary bg-primary text-primary-fg"
                            : "border-border bg-bg text-fg-muted hover:border-border-strong"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs text-fg-muted">
                    {hi ? "बदलने के लिए साइन इन करें" : "Sign in to manage"}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Trusted SOS Contacts */}
      <section className="fl-card space-y-4 p-6">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-fg">
            <UserCheck className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>{hi ? "विश्वसनीय SOS कॉन्टैक्ट (अधिकतम 5)" : "Trusted SOS contacts (max 5)"}</span>
          </h2>
          <p className="text-xs text-fg-muted">
            {hi
              ? "नंबर सुरक्षित रूप से सहेजे जाते हैं और केवल आपके SOS अलर्ट के लिए उपयोग होते हैं।"
              : "Phone numbers are stored encrypted and used only when you trigger an SOS alert."}
          </p>
        </div>

        {user ? (
          <>
            <form onSubmit={addTrustedContact} className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder={hi ? "नाम" : "Name"}
                required
                className="fl-focus-ring h-11 rounded-lg border border-border bg-bg px-3 text-sm text-fg"
              />
              <input
                type="tel"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="+91..."
                required
                className="fl-focus-ring h-11 rounded-lg border border-border bg-bg px-3 text-sm text-fg"
              />
              <button
                type="submit"
                disabled={busy}
                className="fl-focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{hi ? "जोड़ें" : "Add"}</span>
              </button>
            </form>

            {contacts.length > 0 ? (
              <ul className="divide-y divide-border">
                {contacts.map((c) => (
                  <li key={c.id} className="flex items-center justify-between py-2.5 text-sm">
                    <span>
                      <strong className="font-medium text-fg">{c.name}</strong>{" "}
                      <span className="font-mono text-xs text-fg-muted">{c.phone_masked}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void removeTrustedContact(c.id)}
                      aria-label={`Remove ${c.name}`}
                      className="fl-focus-ring flex h-9 w-9 items-center justify-center rounded-lg border border-border text-red-400 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-fg-muted">
                {hi ? "अभी कोई कॉन्टैक्ट नहीं जोड़ा गया है।" : "No trusted contacts added yet."}
              </p>
            )}
          </>
        ) : (
          <p className="text-xs text-fg-muted">
            {hi ? "कॉन्टैक्ट जोड़ने के लिए साइन इन करें।" : "Sign in to manage trusted contacts."}
          </p>
        )}
      </section>

      {/* Delete All Data */}
      <section className="fl-card space-y-3 border-red-500/30 p-6">
        <h2 className="font-heading text-base font-semibold text-fg">
          {hi ? "मेरा सारा डेटा हटाएँ" : "Delete all my data"}
        </h2>
        <p className="text-xs text-fg-muted">
          {hi
            ? "आपके सभी सहेजे गए स्कैन, सहमतियाँ, विश्वसनीय कॉन्टैक्ट और Gmail कनेक्शन स्थायी रूप से हटा दिए जाएँगे।"
            : "Permanently deletes your saved scans, consents, trusted contacts, and connected email tokens."}
        </p>
        {user ? (
          confirmErase ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void eraseAllData()}
                className="fl-focus-ring h-10 rounded-full bg-red-700 px-5 text-xs font-semibold text-white hover:bg-red-600"
              >
                {hi ? "हाँ, सब हटाएँ" : "Yes, delete everything"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmErase(false)}
                className="fl-focus-ring h-10 rounded-full border border-border bg-bg px-5 text-xs font-medium text-fg"
              >
                {hi ? "रद्द करें" : "Cancel"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmErase(true)}
              className="fl-focus-ring h-10 rounded-full border border-red-500/40 px-5 text-xs font-semibold text-red-400 hover:bg-red-500/10"
            >
              {hi ? "सारा डेटा हटाएँ" : "Delete all my data"}
            </button>
          )
        ) : (
          <p className="text-xs text-fg-muted">
            {hi ? "डेटा हटाने के लिए पहले साइन इन करें।" : "Sign in first to manage account data."}
          </p>
        )}
      </section>
    </div>
  );
}
