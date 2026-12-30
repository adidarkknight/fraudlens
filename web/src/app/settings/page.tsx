"use client";

import React, { useState } from "react";
import { useAuth, useLang, useTheme, type ThemeMode } from "@/components/providers";
import { PageHeader, PhaseBanner } from "@/components/ui";

const PERMISSION_ITEMS = [
  {
    scope: "sms_unknown_check",
    titleEn: "Unknown SMS Screening (Android)",
    titleHi: "अनजान SMS जाँच (Android)",
    descEn: "Checks only messages from numbers NOT saved in your contacts. Saved contacts are never uploaded. Asks Check once / Always / No.",
    descHi: "केवल उन नंबरों के SMS की जाँच करता है जो कॉन्टैक्ट्स में सेव नहीं हैं। सेव किए गए कॉन्टैक्ट कभी अपलोड नहीं होते।",
  },
  {
    scope: "call_screening",
    titleEn: "Unknown Call Screening (Android)",
    titleHi: "अनजान कॉल स्क्रीनिंग (Android)",
    descEn: "Flags known scam numbers and prefixes using an offline cache within 5 seconds. Never records call audio or live location.",
    descHi: "ऑफ़लाइन कैश से 5 सेकंड के अंदर ज्ञात स्कैम नंबरों को चिह्नित करता है। कोई कॉल ऑडियो रिकॉर्डिंग नहीं।",
  },
  {
    scope: "gmail_scan",
    titleEn: "Read-Only Gmail Checks (gmail.readonly)",
    titleHi: "रीड-ओनली Gmail जाँच (gmail.readonly)",
    descEn: "Reads selected or new emails for phishing indicators only. Stores verdict and reasons, never full email bodies.",
    descHi: "फ़िशिंग संकेतों के लिए केवल चयनित या नए ईमेल पढ़ता है। पूरा ईमेल स्टोर नहीं किया जाता।",
  },
  {
    scope: "sos_location",
    titleEn: "Optional Location for SOS Alert",
    titleHi: "SOS अलर्ट के लिए वैकल्पिक लोकेशन",
    descEn: "Shared only when you press-and-hold SOS and choose to notify your trusted contacts.",
    descHi: "केवल तभी साझा किया जाता है जब आप SOS दबाए रखते हैं और अपने विश्वसनीय कॉन्टैक्ट को सूचित करना चुनते हैं।",
  },
  {
    scope: "analyst_share",
    titleEn: "Share Masked High-Risk Alerts with Analysts",
    titleHi: "मास्क किए गए उच्च-जोखिम अलर्ट एनालिस्ट से साझा करें",
    descEn: "Optional consent to share masked indicators (never OTP/card/Aadhaar/PAN) with fraud analysts to improve alerts.",
    descHi: "अलर्ट सुधारने के लिए केवल मास्क किए गए संकेत साझा करने की वैकल्पिक सहमति।",
  },
];

export default function SettingsPage() {
  const { lang, setLang, t } = useLang();
  const { mode, setMode } = useTheme();
  const { user, configured, signInWithGoogle, signOut } = useAuth();
  const [notice, setNotice] = useState<string | null>(null);
  const hi = lang === "hi";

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
            ? "थीम, भाषा, सहमति स्कोप और अपना डेटा हटाने के विकल्प एक स्थान पर।"
            : "Manage theme, language, plain-language consent scopes, and data erasure controls."
        }
      />

      {/* Appearance & Language (Live in Phase 1) */}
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
                className={`fl-focus-ring h-11 rounded-full border px-4 text-sm font-medium transition-colors ${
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
            <button
              type="button"
              onClick={() => setLang("en")}
              aria-pressed={lang === "en"}
              className={`fl-focus-ring h-11 rounded-full border px-4 text-sm font-medium ${
                lang === "en"
                  ? "border-border-strong bg-primary text-primary-fg"
                  : "border-border bg-bg text-fg hover:border-border-strong"
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLang("hi")}
              aria-pressed={lang === "hi"}
              className={`fl-focus-ring h-11 rounded-full border px-4 text-sm font-medium ${
                lang === "hi"
                  ? "border-border-strong bg-primary text-primary-fg"
                  : "border-border bg-bg text-fg hover:border-border-strong"
              }`}
            >
              हिन्दी
            </button>
          </div>
        </div>
      </section>

      {/* Account / Auth status */}
      <section className="fl-card space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-fg">
              {hi ? "खाता और प्रमाणीकरण (Firebase Auth)" : "Account & Authentication (Firebase Auth)"}
            </h2>
            <p className="text-sm text-fg-muted">
              {configured
                ? user
                  ? `${hi ? "साइन इन:" : "Signed in:"} ${user.email ?? user.phoneNumber ?? user.uid}`
                  : hi
                  ? "Firebase कॉन्फ़िगर है। साइन इन करें ताकि आपकी सहमतियाँ सहेजी जा सकें।"
                  : "Firebase is configured. Sign in to sync consents and preferences with the backend."
                : hi
                ? "web/.env.local में NEXT_PUBLIC_FIREBASE_* कुंजियाँ जोड़ना बाकी है।"
                : "Awaiting NEXT_PUBLIC_FIREBASE_* keys in web/.env.local."}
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
                setNotice(err);
              }}
              className="fl-focus-ring h-11 rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
            >
              {t.nav.signIn}
            </button>
          )}
        </div>
        {notice ? <p className="text-xs text-amber-500">{notice}</p> : null}
      </section>

      {/* Permission Explainer List */}
      <section className="fl-card space-y-4 p-6">
        <h2 className="text-base font-semibold text-fg">
          {hi ? "सरल भाषा में अनुमतियों का विवरण" : "Plain-language permission overview"}
        </h2>
        <div className="divide-y divide-border">
          {PERMISSION_ITEMS.map((item) => (
            <div key={item.scope} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-fg">{hi ? item.titleHi : item.titleEn}</p>
                <p className="max-w-2xl text-xs leading-relaxed text-fg-muted">
                  {hi ? item.descHi : item.descEn}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center rounded-full border border-border bg-bg px-3 py-1 text-xs font-medium text-fg-muted">
                {user ? (hi ? "API से सिंक होगा" : "Synced via /api/v1/consents") : hi ? "साइन इन आवश्यक" : "Sign in to toggle"}
              </span>
            </div>
          ))}
        </div>
      </section>

      <PhaseBanner
        phase="DPDP Act 2023"
        title={hi ? "मेरा सारा डेटा हटाएँ (DELETE /api/v1/me/data)" : "Delete all my data (DELETE /api/v1/me/data)"}
        description={
          hi
            ? "बैकएंड इरेज़र एंडपॉइंट फ़ेज़ 1 में तैयार है और टेस्ट में सत्यापित है। Firebase साइन इन कनेक्ट होने के बाद यहाँ से एक-क्लिक रिमूवल सक्रिय हो जाएगा।"
            : "The backend erasure endpoint is live in Phase 1 and verified by automated tests. Once Firebase credentials are connected, one-click revocation and erasure activates here."
        }
      />
    </div>
  );
}
