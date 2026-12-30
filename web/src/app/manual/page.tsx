"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, PhoneCall, ShieldCheck } from "lucide-react";
import { useLang } from "@/components/providers";
import { PageHeader } from "@/components/ui";
import { AiGuideCard } from "@/components/ai-guide-card";

const SECTIONS = [
  {
    titleEn: "1. Getting started & signing in",
    titleHi: "1. शुरुआत और साइन इन",
    bodyEn:
      "Click Sign in at the top-right. Choose Mobile OTP, Gmail/Google sign-in, or Create Account. We never ask for your Gmail password. Set your name, preferred language, and city from your profile menu.",
    bodyHi:
      "ऊपर दाएँ ओर Sign in पर क्लिक करें। आप मोबाइल OTP, Gmail/Google साइन इन या नया खाता बना सकते हैं। हम कभी Gmail पासवर्ड नहीं माँगते। प्रोफ़ाइल मेनू से अपना नाम, भाषा और शहर सहेजें।",
    href: "/signin",
  },
  {
    titleEn: "2. Checking SMS, links, and emails",
    titleHi: "2. SMS, लिंक और ईमेल की जाँच",
    bodyEn:
      "Go to Scan and paste any suspicious text, link, or email. FraudLens hides sensitive values like OTP, card, account, Aadhaar, and PAN before analysis, and never opens suspicious links on your device.",
    bodyHi:
      "स्कैन पेज पर कोई भी संदिग्ध संदेश, लिंक या ईमेल पेस्ट करें। विश्लेषण से पहले OTP, कार्ड, खाता, आधार और PAN छिपा दिए जाते हैं। संदिग्ध लिंक कभी नहीं खोले जाते।",
    href: "/scan",
  },
  {
    titleEn: "3. Payment Guard (70%+ risk brake)",
    titleHi: "3. पेमेंट गार्ड (70%+ जोखिम जाँच)",
    bodyEn:
      "Before sending a UPI payment, open Payment Guard, enter the payee name and amount, and listen to the Payee Name Announcer. Above 70% risk, FraudLens pauses with 3 yes/no safety questions and requests Face/Fingerprint confirmation when supported.",
    bodyHi:
      "UPI भुगतान से पहले पेमेंट गार्ड खोलें, प्राप्तकर्ता का नाम और राशि भरें। 70% या अधिक जोखिम पर FraudLens 3 हाँ/नहीं प्रश्न पूछता है और बायोमेट्रिक पुष्टि माँगता है।",
    href: "/payment-guard",
  },
  {
    titleEn: "4. Caller ID, dialer & IP checks",
    titleHi: "4. कॉलर आईडी, डायलर और IP जाँच",
    bodyEn:
      "Check any unfamiliar number on Caller ID before calling back. Tap Call to open your device dialer. Inside Protection Suite, you can also check suspicious IP addresses, run *#21# call-forwarding checks, and flag remote-access apps like AnyDesk.",
    bodyHi:
      "वापस कॉल करने से पहले कॉलर आईडी पर अनजान नंबर जाँचें। कॉल बटन आपके फ़ोन डायलर को खोलता है। सुरक्षा सूट में संदिग्ध IP जाँच, *#21# कॉल फ़ॉरवर्डिंग जाँच और स्क्रीन शेयर अलर्ट उपलब्ध हैं।",
    href: "/call-flags",
  },
  {
    titleEn: "5. Ask FraudLens Voice Assistant",
    titleHi: "5. Ask FraudLens वॉइस सहायक",
    bodyEn:
      "Open Ask FraudLens from the sidebar or bottom-left button. Tap the mic to speak in English (en-IN) or Hindi (hi-IN), or type your question. Use Mute or Stop anytime. It never asks for OTP, PIN, or passwords.",
    bodyHi:
      "साइडबार या नीचे बाएँ बटन से Ask FraudLens खोलें। माइक दबाकर हिंदी या अंग्रेज़ी में बोलें, या टाइप करें। कभी भी Mute या Stop दबा सकते हैं। यह कभी OTP, PIN या पासवर्ड नहीं माँगता।",
    href: "/protection",
  },
  {
    titleEn: "6. Emergency SOS & Evidence Dossier",
    titleHi: "6. आपातकालीन SOS और सबूत PDF",
    bodyEn:
      "Press and hold the red SOS button on any screen to open the dialer with 1930. On Report & 1930, download a formatted evidence PDF dossier to attach when filing your official complaint at cybercrime.gov.in.",
    bodyHi:
      "किसी भी स्क्रीन पर लाल SOS बटन दबाए रखने से 1930 डायलर खुलता है। रिपोर्ट पेज से आप सबूत PDF डाउनलोड कर सकते हैं और उसे cybercrime.gov.in पर अपनी आधिकारिक शिकायत के साथ लगा सकते हैं।",
    href: "/report",
  },
];

export default function ManualPage() {
  const { lang } = useLang();
  const hi = lang === "hi";

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={hi ? "यूज़र मैनुअल" : "User Manual"}
        title={hi ? "FraudLens उपयोग गाइड" : "Interactive guide to FraudLens"}
        subtitle={
          hi
            ? "हमारे AI गाइड बॉट से पूछें या नीचे दिए गए कार्ड से किसी भी टूल को सीधे खोलें।"
            : "Ask our AI Inspector Bot how to use any feature, or jump straight to a section below."
        }
      />

      {/* Interactive AI Bot Inspector (no Print / Save PDF button) */}
      <AiGuideCard compact />

      <div className="grid gap-4 sm:grid-cols-2">
        {SECTIONS.map((s) => (
          <section key={s.titleEn} className="fl-card flex flex-col justify-between gap-3 p-6">
            <div className="space-y-2">
              <h2 className="font-heading text-base font-semibold text-fg">
                {hi ? s.titleHi : s.titleEn}
              </h2>
              <p className="text-sm leading-relaxed text-fg-muted">
                {hi ? s.bodyHi : s.bodyEn}
              </p>
            </div>
            <Link
              href={s.href}
              className="fl-focus-ring inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              <span>{hi ? "यहाँ जाएँ" : "Open feature"}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </section>
        ))}
      </div>

      <div className="fl-card flex flex-wrap items-center justify-between gap-4 border-border-strong bg-surface-tint/40 p-5">
        <div className="flex items-center gap-2.5 text-sm font-medium text-fg">
          <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
          <span>
            {hi
              ? "कोई भी जाँच पूरी सुरक्षा की गारंटी नहीं दे सकती। आपात स्थिति में 1930 पर कॉल करें।"
              : "No check can guarantee safety. In an emergency, call 1930."}
          </span>
        </div>
        <div className="flex gap-2">
          <a
            href="tel:1930"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-red-700 px-4 text-xs font-semibold text-white"
          >
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            <span>1930</span>
          </a>
          <Link
            href="/resources"
            className="inline-flex h-9 items-center rounded-full border border-border-strong bg-surface px-4 text-xs font-semibold text-fg"
          >
            {hi ? "संसाधन देखें" : "Open Resources"}
          </Link>
        </div>
      </div>
    </div>
  );
}
