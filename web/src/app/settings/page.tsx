"use client";

import React, { useCallback, useEffect, useState } from "react";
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
    titleEn: "Unknown SMS Screening (Android)",
    titleHi: "अनजान SMS जाँच (Android)",
    descEn: "Checks only messages from numbers NOT saved in your contacts. Saved contacts are never uploaded.",
    descHi: "केवल उन नंबरों के SMS की जाँच करता है जो कॉन्टैक्ट्स में सेव नहीं हैं।",
    options: ["ask", "always", "denied", "revoked"] as const,
  },
  {
    scope: "call_screening",
    titleEn: "Unknown Call Screening (Android)",
    titleHi: "अनजान कॉल स्क्रीनिंग (Android)",
    descEn: "Flags known scam numbers and prefixes offline (<5s). Never records call audio or live location.",
    descHi: "ऑफ़लाइन कैश से 5 सेकंड के अंदर ज्ञात स्कैम नंबर चिह्नित करता है। कोई ऑडियो रिकॉर्डिंग नहीं।",
    options: ["always", "denied", "revoked"] as const,
  },
  {
    scope: "gmail_scan",
    titleEn: "Read-Only Gmail Checks (gmail.readonly)",
    titleHi: "रीड-ओनली Gmail जाँच (gmail.readonly)",
    descEn: "Reads selected or new emails for phishing indicators only. Stores verdict and reasons, never full emails.",
    descHi: "फ़िशिंग संकेतों के लिए केवल चयनित या नए ईमेल पढ़ता है। पूरा ईमेल स्टोर नहीं होता।",
    options: ["always", "denied", "revoked"] as const,
  },
  {
    scope: "sos_location",
    titleEn: "Optional Location for SOS Alert",
    titleHi: "SOS अलर्ट के लिए वैकल्पिक लोकेशन",
    descEn: "Shared only when you press-and-hold SOS and choose to alert your trusted contacts.",
    descHi: "केवल तभी साझा किया जाता है जब आप SOS दबाए रखते हैं।",
    options: ["ask", "always", "denied", "revoked"] as const,
  },
  {
    scope: "analyst_share",
    titleEn: "Share Masked High-Risk Alerts with Analysts",
    titleHi: "मास्क किए गए उच्च-जोखिम अलर्ट एनालिस्ट से साझा करें",
    descEn: "Optional consent to share masked indicators (never OTP/card/Aadhaar/PAN) with bank analysts.",
    descHi: "केवल मास्क किए गए संकेत साझा करने की वैकल्पिक सहमति।",
    options: ["always", "denied", "revoked"] as const,
  },
];

export default function SettingsPage() {
  const { lang, setLang, t } = useLang();
  const { mode, setMode } = useTheme();
  const { user, configured, signInWithGoogle, signOut, getIdToken } = useAuth();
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
      if (!res.ok) throw new Error(`API ${res.status}`);
      setConsents((prev) => ({ ...prev, [scope]: state }));
      setNotice(`Updated ${scope} → ${state} in Supabase.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to update consent.");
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
      if (!res.ok) throw new Error(`API ${res.status}`);
      const added = (await res.json()) as TrustedContact;
      setContacts((prev) => [...prev, added]);
      setCName("");
      setCPhone("");
      setNotice("Trusted contact added (phone encrypted at rest).");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not add contact.");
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
      if (!res.ok) throw new Error(`API ${res.status}`);
      setConfirmErase(false);
      setConsents({});
      setContacts([]);
      setNotice("All personal data, consents, scans, contacts, and tokens have been erased from Supabase.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Erasure failed.");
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
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow={hi ? "नियंत्रण और सहमति" : "Controls & Consent"}
        title={hi ? "सेटिंग्स और अनुमतियाँ" : "Settings & Permissions"}
        subtitle={
          hi
            ? "थीम, भाषा, सहमति स्कोप, विश्वसनीय SOS कॉन्टैक्ट और अपना डेटा हटाने के विकल्प।"
            : "Manage theme, language, live consent toggles, trusted SOS contacts, and DPDP data erasure."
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
          <h2 className="text-base font-semibold text-fg">{t.theme.label}</h2>
          <div className="flex flex-wrap gap-2">
            {themes.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                aria-pressed={mode === opt.id}
                className={`fl-focus-ring h-11 rounded-full border px-4 text-sm font-medium ${
                  mode === opt.id
                    ? "border-border-strong bg-primary text-primary-fg"
                    : "border-border bg-bg text-fg hover:border-border-strong"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-base font-semibold text-fg">{hi ? "भाषा" : "Language"}</h2>
          <div className="flex flex-wrap gap-2">
            {(["en", "hi"] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                aria-pressed={lang === code}
                className={`fl-focus-ring h-11 rounded-full border px-4 text-sm font-medium ${
                  lang === code
                    ? "border-border-strong bg-primary text-primary-fg"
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
          <h2 className="text-base font-semibold text-fg">Firebase Auth</h2>
          <p className="text-sm text-fg-muted">
            {configured
              ? user
                ? `Signed in: ${user.email ?? user.phoneNumber ?? user.uid}`
                : "Sign in to sync consents, contacts, and data erasure."
              : "Awaiting Firebase keys in web/.env.local."}
          </p>
        </div>
        {user ? (
          <button
            type="button"
            onClick={signOut}
            className="fl-focus-ring h-11 rounded-full border border-border bg-bg px-5 text-sm font-semibold text-fg hover:border-border-strong"
          >
            {t.nav.signOut}
          </button>
        ) : (
          <button
            type="button"
            onClick={async () => {
              const err = await signInWithGoogle();
              if (err) setNotice(err);
            }}
            className="fl-focus-ring h-11 rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
          >
            {t.nav.signIn}
          </button>
        )}
      </section>

      {/* Live Consent Toggles */}
      <section className="fl-card space-y-4 p-6">
        <h2 className="text-base font-semibold text-fg">
          {hi ? "लाइव अनुमतियाँ और सहमति" : "Live Permissions & Consent Toggles"}
        </h2>
        <div className="divide-y divide-border">
          {PERMISSION_ITEMS.map((item) => {
            const current = consents[item.scope];
            return (
              <div key={item.scope} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-fg">{hi ? item.titleHi : item.titleEn}</p>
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
                        className={`fl-focus-ring h-9 rounded-full border px-3 text-xs font-semibold capitalize ${
                          current === opt
                            ? "border-border-strong bg-primary text-primary-fg"
                            : "border-border bg-bg text-fg-muted hover:border-border-strong"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="rounded-full border border-border bg-bg px-3 py-1 text-xs text-fg-muted">
                    Sign in to toggle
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
          <h2 className="flex items-center gap-2 text-base font-semibold text-fg">
            <UserCheck className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>{hi ? "विश्वसनीय SOS कॉन्टैक्ट (अधिकतम 5)" : "Trusted SOS Contacts (max 5)"}</span>
          </h2>
          <p className="text-xs text-fg-muted">
            {hi
              ? "फ़ोन नंबर Supabase में एन्क्रिप्टेड रूप से सहेजे जाते हैं। स्वचालित SMS के लिए बाहरी SMS गेटवे या Android ऐप आवश्यक है।"
              : "Phone numbers are encrypted at rest in Supabase via Fernet. Automated SMS dispatch requires an SMS gateway or Android native SMS."}
          </p>
        </div>

        {user ? (
          <>
            <form onSubmit={addTrustedContact} className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder={hi ? "नाम (जैसे माँ)" : "Name (e.g. Mom)"}
                required
                className="fl-focus-ring h-11 rounded-xl border border-border bg-bg px-3 text-xs text-fg"
              />
              <input
                type="tel"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="+919876543210"
                required
                className="fl-focus-ring h-11 rounded-xl border border-border bg-bg px-3 text-xs text-fg"
              />
              <button
                type="submit"
                disabled={busy}
                className="fl-focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{hi ? "कॉन्टैक्ट जोड़ें" : "Add Contact"}</span>
              </button>
            </form>

            {contacts.length > 0 ? (
              <ul className="divide-y divide-border">
                {contacts.map((c) => (
                  <li key={c.id} className="flex items-center justify-between py-2.5 text-sm">
                    <span>
                      <strong className="text-fg">{c.name}</strong>{" "}
                      <span className="font-mono text-xs text-fg-muted">{c.phone_masked}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void removeTrustedContact(c.id)}
                      aria-label={`Remove ${c.name}`}
                      className="fl-focus-ring flex h-9 w-9 items-center justify-center rounded-full border border-border text-red-400 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-fg-muted">No trusted contacts added yet.</p>
            )}
          </>
        ) : (
          <p className="text-xs text-fg-muted">Sign in to manage trusted SOS contacts.</p>
        )}
      </section>

      {/* DPDP Erasure */}
      <section className="fl-card space-y-3 border-red-500/40 p-6">
        <h2 className="text-base font-semibold text-fg">
          {hi ? "मेरा सारा डेटा हटाएँ (DPDP अधिनियम 2023)" : "Delete all my data (DPDP Act 2023)"}
        </h2>
        <p className="text-xs text-fg-muted">
          {hi
            ? "आपके सभी सहेजे गए स्कैन, सहमतियाँ, विश्वसनीय कॉन्टैक्ट, क्रेडिट और Gmail टोकन स्थायी रूप से हटा दिए जाएंगे।"
            : "Permanently deletes your stored scans, consents, trusted contacts, credit ledger, and Gmail connection tokens from Supabase."}
        </p>
        {user ? (
          confirmErase ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void eraseAllData()}
                className="fl-focus-ring h-11 rounded-full bg-red-700 px-5 text-xs font-semibold text-white hover:bg-red-600"
              >
                {hi ? "हाँ, सब स्थायी रूप से हटाएँ" : "Yes, permanently erase all data"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmErase(false)}
                className="fl-focus-ring h-11 rounded-full border border-border bg-bg px-5 text-xs font-semibold text-fg"
              >
                {hi ? "रद्द करें" : "Cancel"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmErase(true)}
              className="fl-focus-ring h-11 rounded-full border border-red-500/50 px-5 text-xs font-semibold text-red-400 hover:bg-red-500/10"
            >
              {hi ? "सारा व्यक्तिगत डेटा हटाएँ" : "Delete all my data"}
            </button>
          )
        ) : (
          <p className="text-xs text-fg-muted">Sign in first to erase account data.</p>
        )}
      </section>
    </div>
  );
}
