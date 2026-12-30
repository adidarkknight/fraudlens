"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronDown, ExternalLink, FileText, PlaySquare, ShieldCheck } from "lucide-react";
import { useLang } from "@/components/providers";
import { PageHeader } from "@/components/ui";

const VIDEO_CHANNELS = [
  {
    titleEn: "RBI Kehta Hai — Digital Banking Safety",
    titleHi: "RBI कहता है — डिजिटल बैंकिंग सुरक्षा",
    source: "Reserve Bank of India",
    descEn: "Short awareness explainers on OTP theft, fake KYC links, UPI fraud, and safe banking habits.",
    descHi: "OTP चोरी, नकली KYC लिंक, UPI धोखाधड़ी और सुरक्षित बैंकिंग पर आधिकारिक जागरूकता वीडियो।",
    url: "https://www.youtube.com/@ReserveBankOfIndia/videos",
  },
  {
    titleEn: "Cyber Dost — MHA India Safety Alerts",
    titleHi: "साइबर दोस्त — गृह मंत्रालय अलर्ट",
    source: "Ministry of Home Affairs (I4C)",
    descEn: "Official advisories covering digital arrest scams, loan apps, job scams, and social-media impersonation.",
    descHi: "डिजिटल अरेस्ट, लोन ऐप, जॉब स्कैम और फ़र्ज़ी प्रोफ़ाइल से बचाव पर सरकारी वीडियो।",
    url: "https://www.youtube.com/results?search_query=Cyber+Dost+I4C+UPI+scam+awareness",
  },
  {
    titleEn: "NPCI — Safe UPI Payment Habits",
    titleHi: "NPCI — सुरक्षित UPI भुगतान नियम",
    source: "NPCI India",
    descEn: "Learn why entering a UPI PIN is only for sending money — never for receiving cashbacks or refunds.",
    descHi: "जानें कि UPI PIN केवल पैसा भेजने के लिए होता है, रिफंड या कैशबैक पाने के लिए कभी नहीं।",
    url: "https://www.npci.org.in/what-we-do/upi/safety-guidelines",
  },
  {
    titleEn: "CERT-In Security Advisories",
    titleHi: "CERT-In सुरक्षा सलाह",
    source: "Indian Computer Emergency Response Team",
    descEn: "Public cyber advisories on phishing campaigns, malicious Android APKs, and browser threats.",
    descHi: "फ़िशिंग, खतरनाक Android APK और ऑनलाइन खतरों पर आधिकारिक तकनीकी सलाह।",
    url: "https://www.cert-in.org.in/",
  },
];

const GUIDES = [
  {
    titleEn: "National Cybercrime Reporting Portal",
    titleHi: "राष्ट्रीय साइबर अपराध रिपोर्टिंग पोर्टल",
    descEn: "Official Government of India portal for filing cyber fraud complaints online.",
    descHi: "ऑनलाइन साइबर धोखाधड़ी शिकायत दर्ज करने का आधिकारिक भारत सरकार पोर्टल।",
    url: "https://cybercrime.gov.in",
  },
  {
    titleEn: "Sanchar Saathi — Check SIMs & Report Fraud Calls",
    titleHi: "संचार साथी — SIM और फ़र्ज़ी कॉल रिपोर्ट करें",
    descEn: "Department of Telecommunications portal (Chakshu) to report suspected fraud calls/SMS.",
    descHi: "संदिग्ध कॉल/SMS रिपोर्ट करने और अपने नाम पर जारी SIM जाँचने हेतु दूरसंचार पोर्टल।",
    url: "https://sancharsaathi.gov.in/",
  },
  {
    titleEn: "RBI Complaint Management System (CMS)",
    titleHi: "RBI शिकायत प्रबंधन प्रणाली (CMS)",
    descEn: "Escalate unresolved bank or digital payment fraud disputes with the RBI Ombudsman.",
    descHi: "बैंक या डिजिटल भुगतान विवाद का समाधान न होने पर RBI लोकपाल से शिकायत करें।",
    url: "https://cms.rbi.org.in/",
  },
];

const FAQS = [
  {
    qEn: "Can FraudLens guarantee a message or payment is safe?",
    qHi: "क्या FraudLens किसी संदेश या भुगतान के सुरक्षित होने की पूरी गारंटी देता है?",
    aEn: "No automated check can guarantee safety. FraudLens highlights common warning signs so you can pause and verify independently before paying.",
    aHi: "कोई भी स्वचालित जाँच सुरक्षा की पूरी गारंटी नहीं दे सकती। FraudLens खतरे के संकेत दिखाता है ताकि आप भुगतान से पहले रुककर जाँच कर सकें।",
  },
  {
    qEn: "What should I do in the first hour after losing money?",
    qHi: "पैसे कटने के पहले घंटे में क्या करना चाहिए?",
    aEn: "Call your bank immediately to block the card/UPI, call 1930 (National Cybercrime Helpline), file a complaint at cybercrime.gov.in, and keep SMS/UTR screenshots.",
    aHi: "तुरंत अपने बैंक को कॉल करके कार्ड/UPI ब्लॉक करें, 1930 पर कॉल करें, cybercrime.gov.in पर शिकायत दर्ज करें और SMS/UTR स्क्रीनशॉट संभालकर रखें।",
  },
  {
    qEn: "Why does Payment Guard ask yes/no questions and biometrics above 70%?",
    qHi: "पेमेंट गार्ड 70% से अधिक जोखिम पर हाँ/नहीं सवाल और बायोमेट्रिक क्यों माँगता है?",
    aEn: "Urgent scams push people to tap Pay without thinking. Pausing above 70% risk with plain questions and Face/Fingerprint confirmation creates a deliberate safety brake.",
    aHi: "स्कैमर जल्दबाज़ी में भुगतान करवाते हैं। 70% से ऊपर जोखिम पर प्रश्न और बायोमेट्रिक पुष्टि आपको सोचने का सुरक्षित समय देते हैं।",
  },
  {
    qEn: "Does FraudLens ever ask for my Gmail password, OTP, or UPI PIN?",
    qHi: "क्या FraudLens कभी Gmail पासवर्ड, OTP या UPI PIN माँगता है?",
    aEn: "Never. Sign in always uses official Google sign-in or phone OTP, and Ask FraudLens is strictly blocked from requesting secrets.",
    aHi: "कभी नहीं। साइन इन आधिकारिक Google या फ़ोन OTP से होता है, और हम कभी भी OTP, PIN या पासवर्ड नहीं माँगते।",
  },
];

export default function ResourcesPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={hi ? "संसाधन और सूचना केंद्र" : "Resources & Information Hub"}
        title={hi ? "वीडियो, गाइड और आधिकारिक लिंक" : "Videos, Guides & Official Help"}
        subtitle={
          hi
            ? "भारत सरकार, RBI, NPCI और CERT-In के आधिकारिक जागरूकता संसाधन — बिना किसी नकली या मनगढ़ंत जानकारी के।"
            : "Real Indian cyber-safety video channels, official portals, manuals, and frequently asked questions."
        }
      />

      {/* Informative Videos & Channels */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-heading text-xl font-bold text-fg">
            <PlaySquare className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>{hi ? "जागरूकता वीडियो और सलाह" : "Informative Videos & Advisories"}</span>
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {VIDEO_CHANNELS.map((v) => (
            <article key={v.url} className="fl-card flex flex-col justify-between gap-4 p-6">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-primary">{v.source}</p>
                <h3 className="font-heading text-base font-semibold text-fg">
                  {hi ? v.titleHi : v.titleEn}
                </h3>
                <p className="text-sm leading-relaxed text-fg-muted">
                  {hi ? v.descHi : v.descEn}
                </p>
              </div>
              <a
                href={v.url}
                target="_blank"
                rel="noopener noreferrer"
                className="fl-focus-ring inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
              >
                <span>{hi ? "आधिकारिक लिंक खोलें" : "Open official resource"}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </article>
          ))}
        </div>
      </section>

      {/* Official Portals & Manuals */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 font-heading text-xl font-bold text-fg">
          <FileText className="h-5 w-5 text-primary" aria-hidden="true" />
          <span>{hi ? "आधिकारिक पोर्टल और मैनुअल" : "Official Portals & Manuals"}</span>
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {GUIDES.map((g) => (
            <a
              key={g.url}
              href={g.url}
              target="_blank"
              rel="noopener noreferrer"
              className="fl-card fl-focus-ring flex flex-col justify-between gap-3 p-5 transition-colors hover:border-border-strong"
            >
              <div className="space-y-1.5">
                <h3 className="font-heading text-sm font-semibold text-fg">
                  {hi ? g.titleHi : g.titleEn}
                </h3>
                <p className="text-xs leading-relaxed text-fg-muted">
                  {hi ? g.descHi : g.descEn}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                <span>{hi ? "जाएँ" : "Visit"}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </span>
            </a>
          ))}

          <Link
            href="/manual"
            className="fl-card fl-focus-ring flex flex-col justify-between gap-3 border-border-strong bg-surface-tint/40 p-5"
          >
            <div className="space-y-1.5">
              <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" />
              <h3 className="font-heading text-sm font-semibold text-fg">
                {hi ? "FraudLens यूज़र मैनुअल" : "FraudLens User Manual"}
              </h3>
              <p className="text-xs leading-relaxed text-fg-muted">
                {hi
                  ? "ऐप के हर टूल और आपातकालीन कदमों की सरल गाइड।"
                  : "Step-by-step guide to every tool inside FraudLens."}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{hi ? "मैनुअल खोलें" : "Read manual"}</span>
            </span>
          </Link>
        </div>
      </section>

      {/* Clean FAQ Accordion (inspired by Quick Heal screenshot) */}
      <section className="space-y-4">
        <h2 className="font-heading text-xl font-bold text-fg">
          {hi ? "अक्सर पूछे जाने वाले प्रश्न" : "Frequently Asked Questions"}
        </h2>
        <div className="fl-card divide-y divide-border overflow-hidden">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.qEn}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="fl-focus-ring flex w-full items-center justify-between gap-4 px-6 py-4 text-left"
                >
                  <span className="text-sm font-medium text-fg">{hi ? item.qHi : item.qEn}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-primary transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen ? (
                  <p className="px-6 pb-5 text-sm leading-relaxed text-fg-muted">
                    {hi ? item.aHi : item.aEn}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
