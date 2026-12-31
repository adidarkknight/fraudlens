"use client";

import React, { useState } from "react";
import { ChevronDown, ExternalLink, FileText, Play, PlaySquare } from "lucide-react";
import { useLang } from "@/components/providers";
import { PageHeader } from "@/components/ui";

interface GovVideo {
  id?: string;
  titleEn: string;
  titleHi: string;
  source: string;
  tagEn: string;
  tagHi: string;
  url: string;
}

const GOV_VIDEOS: GovVideo[] = [
  {
    id: "sg0kQYvTlnc",
    titleEn: "How to Avoid Phishing! (We Can Secure Our World)",
    titleHi: "फ़िशिंग से कैसे बचें! (CISA जागरूकता वीडियो)",
    source: "CISA",
    tagEn: "Phishing",
    tagHi: "फ़िशिंग",
    url: "https://youtu.be/sg0kQYvTlnc",
  },
  {
    id: "JlQovysQBn0",
    titleEn: "Recognize and Report Phishing",
    titleHi: "फ़िशिंग को पहचानें और रिपोर्ट करें",
    source: "CISA",
    tagEn: "Phishing",
    tagHi: "फ़िशिंग",
    url: "https://youtu.be/JlQovysQBn0",
  },
  {
    id: "QXAumtyIhTI",
    titleEn: "How To Spot a Phishing Website",
    titleHi: "नकली फ़िशिंग वेबसाइट को कैसे पहचानें",
    source: "Keeper Security",
    tagEn: "Phishing",
    tagHi: "फ़िशिंग",
    url: "https://youtu.be/QXAumtyIhTI",
  },
  {
    id: "XozFbjJD-Z8",
    titleEn: "Stop Think Take Action | Amitabh Bachchan | Hindi",
    titleHi: "रुकें, सोचें, कदम उठाएँ | अमिताभ बच्चन (CyberDost)",
    source: "CyberDost — I4C (Ministry of Home Affairs)",
    tagEn: "Awareness",
    tagHi: "जागरूकता",
    url: "https://youtu.be/XozFbjJD-Z8",
  },
  {
    id: "9aR9RrGCFHA",
    titleEn: "70 Lakh Ka Fraud! 1930 Helpline for Financial Fraud & Cybercrime",
    titleHi: "70 लाख का फ्रॉड! वित्तीय साइबर अपराध के लिए 1930 हेल्पलाइन",
    source: "CyberDost — I4C (Ministry of Home Affairs)",
    tagEn: "1930 Helpline",
    tagHi: "1930 हेल्पलाइन",
    url: "https://youtu.be/9aR9RrGCFHA",
  },
  {
    id: "ObFS01lYbo4",
    titleEn: "QUISHING: Don't Scan That QR Code! (Real Examples)",
    titleHi: "क्विशिंग: हर QR कोड स्कैन न करें! (असली उदाहरण)",
    source: "NZCS",
    tagEn: "QR Scam",
    tagHi: "QR स्कैम",
    url: "https://youtu.be/ObFS01lYbo4",
  },
  {
    id: "UqUXCQRnemk",
    titleEn: "The QR Code Scam: Quishing Explained",
    titleHi: "QR कोड स्कैम (Quishing) की पूरी जानकारी",
    source: "Bitdefender",
    tagEn: "QR Scam",
    tagHi: "QR स्कैम",
    url: "https://youtu.be/UqUXCQRnemk",
  },
  {
    id: "Imlwu-gDQfU",
    titleEn: "Digital Arrest Scam: How Fake Police, CBI & Customs Calls Trap You",
    titleHi: "डिजिटल अरेस्ट स्कैम: नकली पुलिस, CBI और कस्टम कॉल से कैसे बचें",
    source: "CyberDost — I4C (Ministry of Home Affairs)",
    tagEn: "Digital Arrest",
    tagHi: "डिजिटल अरेस्ट",
    url: "https://www.youtube.com/watch?v=Imlwu-gDQfU",
  },
  {
    id: "lZQY2aAM_Yo",
    titleEn: "Cyber Fraud Call Aaye To Kya Karein? (IFSO, Delhi Police)",
    titleHi: "साइबर फ़्रॉड कॉल आए तो क्या करें? (IFSO, दिल्ली पुलिस)",
    source: "CyberDost — I4C (Ministry of Home Affairs)",
    tagEn: "Scam Calls",
    tagHi: "फ़्रॉड कॉल",
    url: "https://www.youtube.com/watch?v=lZQY2aAM_Yo",
  },
  {
    id: "J1rpDlt67aw",
    titleEn: "Beware of Fake Payment Claims! Verify Before You Act",
    titleHi: "नकली भुगतान के दावों से सावधान! कार्रवाई से पहले जांचें",
    source: "UPI Chalega — NPCI",
    tagEn: "UPI Ad",
    tagHi: "UPI विज्ञापन",
    url: "https://www.youtube.com/watch?v=J1rpDlt67aw",
  },
  {
    id: "9skXsFwcXSk",
    titleEn: "Always Report Digital Arrest Scam — UPI Safety Tips",
    titleHi: "डिजिटल अरेस्ट स्कैम की तुरंत रिपोर्ट करें — UPI सुरक्षा",
    source: "UPI Chalega — NPCI",
    tagEn: "UPI Ad",
    tagHi: "UPI विज्ञापन",
    url: "https://www.youtube.com/watch?v=9skXsFwcXSk",
  },
  {
    id: "bme9xN5oMhY",
    titleEn: "Beware of Fake Stock Tips and Investment Scams",
    titleHi: "नकली स्टॉक टिप्स और निवेश स्कैम से सावधान",
    source: "UPI Chalega — NPCI",
    tagEn: "Investment Scam",
    tagHi: "निवेश स्कैम",
    url: "https://www.youtube.com/watch?v=bme9xN5oMhY",
  },
  {
    id: "Qqoh8klt_wI",
    titleEn: "Cyber Fraud Happens. What You Do Next Matters!",
    titleHi: "साइबर धोखाधड़ी हो जाए तो आगे क्या करें?",
    source: "CyberDost — I4C (Ministry of Home Affairs)",
    tagEn: "Response Guide",
    tagHi: "तुरंत कार्रवाई",
    url: "https://www.youtube.com/watch?v=Qqoh8klt_wI",
  },
  {
    id: "iJdRwOAq41Q",
    titleEn: "Crypto Scam or Real Investment? Spot the Red Flags",
    titleHi: "क्रिप्टो स्कैम या असली निवेश? खतरे के संकेत पहचानें",
    source: "CyberDost — I4C Forensic Team",
    tagEn: "Investment Scam",
    tagHi: "निवेश स्कैम",
    url: "https://www.youtube.com/watch?v=iJdRwOAq41Q",
  },
  {
    id: "VnuZHttcTvE",
    titleEn: "Digital Arrest and Online Harms — Government of India",
    titleHi: "डिजिटल अरेस्ट और ऑनलाइन खतरों पर भारत सरकार का संदेश",
    source: "PIB India (Government of India)",
    tagEn: "Govt Briefing",
    tagHi: "सरकारी सूचना",
    url: "https://www.youtube.com/watch?v=VnuZHttcTvE",
  },
  {
    id: "oGaAWVeuXkk",
    titleEn: "Stay Alert, Stay Safe with UPI!",
    titleHi: "सतर्क रहें, UPI के साथ सुरक्षित रहें!",
    source: "UPI Chalega — NPCI",
    tagEn: "UPI Ad",
    tagHi: "UPI विज्ञापन",
    url: "https://www.youtube.com/watch?v=oGaAWVeuXkk",
  },
];

const OFFICIAL_PORTALS = [
  {
    titleEn: "National Cybercrime Reporting Portal",
    titleHi: "राष्ट्रीय साइबर अपराध रिपोर्टिंग पोर्टल",
    descEn: "Official Government of India portal to file online financial fraud complaints.",
    descHi: "ऑनलाइन साइबर धोखाधड़ी शिकायत दर्ज करने का आधिकारिक पोर्टल।",
    url: "https://cybercrime.gov.in",
  },
  {
    titleEn: "Sanchar Saathi — Chakshu (DoT)",
    titleHi: "संचार साथी — चक्षु (दूरसंचार विभाग)",
    descEn: "Report suspected fraud calls/SMS and inspect SIMs issued in your name.",
    descHi: "संदिग्ध फ़्रॉड कॉल/SMS रिपोर्ट करें और अपने नाम पर जारी SIM जांचें।",
    url: "https://sancharsaathi.gov.in/",
  },
  {
    titleEn: "RBI Kehta Hai",
    titleHi: "RBI कहता है",
    descEn: "Reserve Bank of India public awareness hub on OTP, KYC, and UPI safety.",
    descHi: "OTP, KYC और UPI सुरक्षा पर भारतीय रिज़र्व बैंक की आधिकारिक गाइड।",
    url: "https://www.rbi.org.in/commonman/English/Scripts/RBIKehtaHai.aspx",
  },
  {
    titleEn: "RBI Digital Payment Safety Videos",
    titleHi: "RBI डिजिटल भुगतान सुरक्षा वीडियो",
    descEn: "Official RBI consumer-education video gallery on safe digital banking.",
    descHi: "सुरक्षित डिजिटल बैंकिंग पर RBI की आधिकारिक वीडियो गैलरी।",
    url: "https://www.rbi.org.in/commonman/english/scripts/Content.aspx?id=3830",
  },
  {
    titleEn: "CERT-In Advisories",
    titleHi: "CERT-In सुरक्षा सलाह",
    descEn: "Official alerts on phishing campaigns, malicious APKs, and cyber threats.",
    descHi: "फ़िशिंग, खतरनाक APK और साइबर खतरों पर आधिकारिक अलर्ट।",
    url: "https://www.cert-in.org.in/",
  },
  {
    titleEn: "CyberDost (I4C) YouTube Channel",
    titleHi: "साइबर दोस्त (I4C) YouTube चैनल",
    descEn: "Browse all MHA awareness campaigns, reels, and Cyber Safe Live episodes.",
    descHi: "गृह मंत्रालय के सभी जागरूकता वीडियो और लाइव सत्र देखें।",
    url: "https://www.youtube.com/@cyberdosti4c",
  },
];

const FAQS = [
  {
    qEn: "Can FraudLens guarantee a message or payment is safe?",
    qHi: "क्या FraudLens किसी संदेश या भुगतान के सुरक्षित होने की पूरी गारंटी देता है?",
    aEn: "No automated check can guarantee safety. FraudLens flags warning signs so you can pause and verify before paying.",
    aHi: "कोई भी स्वचालित जाँच सुरक्षा की पूरी गारंटी नहीं दे सकती। FraudLens खतरे के संकेत दिखाता है ताकि आप रुककर जाँच कर सकें।",
  },
  {
    qEn: "What should I do in the first hour after losing money?",
    qHi: "पैसे कटने के पहले घंटे में क्या करना चाहिए?",
    aEn: "Call your bank to block the card/UPI, call 1930, file a complaint at cybercrime.gov.in, and keep SMS/UTR screenshots.",
    aHi: "तुरंत बैंक को कॉल कर कार्ड/UPI ब्लॉक करें, 1930 पर कॉल करें, cybercrime.gov.in पर शिकायत करें और स्क्रीनशॉट संभालकर रखें।",
  },
  {
    qEn: "Does FraudLens ever ask for my Gmail password, OTP, or UPI PIN?",
    qHi: "क्या FraudLens कभी Gmail पासवर्ड, OTP या UPI PIN माँगता है?",
    aEn: "Never. Sign-in uses official Google OAuth or phone OTP, and Ask FraudLens never asks for secrets.",
    aHi: "कभी नहीं। साइन इन आधिकारिक Google या फ़ोन OTP से होता है।",
  },
];

export default function ResourcesPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={lang === "mr" ? "साधन केंद्र" : hi ? "संसाधन केंद्र" : "Resources"}
        title={lang === "mr" ? "सरकारी जागरूकता व्हिडिओ व पोर्टल" : hi ? "सरकारी जागरूकता वीडियो, विज्ञापन और पोर्टल" : "Official Govt Videos, Ads & Portals"}
        subtitle={
          hi
            ? "CyberDost (गृह मंत्रालय), NPCI UPI Chalega, RBI और PIB इंडिया के असली सत्यापित वीडियो लिंक।"
            : "Verified public-awareness videos and ads from CyberDost (MHA / I4C), NPCI UPI Chalega, RBI, and PIB India."
        }
      />

      {/* Verified Government Videos & Awareness Ads */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 font-heading text-xl font-bold text-fg">
          <PlaySquare className="h-5 w-5 text-primary" aria-hidden="true" />
          <span>{hi ? "जागरूकता वीडियो और विज्ञापन" : "Awareness Videos & Ads"}</span>
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GOV_VIDEOS.map((v) => (
            <a
              key={v.url}
              href={v.url}
              target="_blank"
              rel="noopener noreferrer"
              className="fl-card fl-focus-ring group flex flex-col overflow-hidden transition-colors hover:border-border-strong"
            >
              {v.id ? (
                <div className="relative aspect-video w-full overflow-hidden bg-black">
                  <img
                    src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`}
                    alt={hi ? v.titleHi : v.titleEn}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-fg shadow-lg">
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    </span>
                  </span>
                </div>
              ) : null}

              <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-primary">
                      {hi ? v.tagHi : v.tagEn}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-fg-muted group-hover:text-primary" aria-hidden="true" />
                  </div>
                  <h3 className="font-heading text-sm font-semibold leading-snug text-fg">
                    {hi ? v.titleHi : v.titleEn}
                  </h3>
                </div>
                <p className="text-[11px] text-fg-muted">{v.source}</p>
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* Official Portals */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 font-heading text-xl font-bold text-fg">
          <FileText className="h-5 w-5 text-primary" aria-hidden="true" />
          <span>{hi ? "आधिकारिक सरकारी पोर्टल" : "Official Portals"}</span>
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {OFFICIAL_PORTALS.map((g) => (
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
                <span>{hi ? "आधिकारिक लिंक खोलें" : "Visit official site"}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </span>
            </a>
          ))}
        </div>
      </section>

      {/* FAQ Accordion */}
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
