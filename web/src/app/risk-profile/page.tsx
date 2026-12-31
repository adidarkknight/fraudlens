"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, RotateCcw, ShieldAlert, ShieldCheck } from "lucide-react";
import { useLang } from "@/components/providers";
import { PageHeader, SeverityBadge } from "@/components/ui";

interface Question {
  id: string;
  qEn: string;
  qHi: string;
  options: { labelEn: string; labelHi: string; risk: number }[];
  actionEn: string;
  actionHi: string;
  href: string;
}

const QUESTIONS: Question[] = [
  {
    id: "links",
    qEn: "When an SMS says your bank account or KYC will be blocked today, what do you usually do?",
    qHi: "जब SMS कहता है कि आज आपका बैंक खाता या KYC बंद हो जाएगा, तो आप क्या करते हैं?",
    options: [
      { labelEn: "Click the link to check quickly", labelHi: "तुरंत लिंक खोलकर देखता हूँ", risk: 25 },
      { labelEn: "Forward or check it in a scanner first", labelHi: "पहले स्कैनर या किसी विश्वसनीय से जाँचता हूँ", risk: 10 },
      { labelEn: "Ignore it and open the official bank app", labelHi: "सीधे आधिकारिक बैंक ऐप खोलता हूँ", risk: 0 },
    ],
    actionEn: "Always verify KYC messages inside your official bank app — never through SMS links.",
    actionHi: "KYC संदेशों की पुष्टि हमेशा आधिकारिक बैंक ऐप से ही करें।",
    href: "/scan",
  },
  {
    id: "pin",
    qEn: "Have you ever entered your UPI PIN while someone said it was to receive a refund?",
    qHi: "क्या आपने कभी रिफंड पाने के नाम पर UPI PIN डाला है?",
    options: [
      { labelEn: "Yes, once or more", labelHi: "हाँ", risk: 25 },
      { labelEn: "Not sure when PIN is required", labelHi: "पक्का नहीं पता", risk: 15 },
      { labelEn: "No — PIN is only for sending money", labelHi: "नहीं — PIN केवल पैसे भेजने के लिए होता है", risk: 0 },
    ],
    actionEn: "Use Payment Guard (QR scanner + announcer) and never enter your UPI PIN to receive funds.",
    actionHi: "Payment Guard से QR जाँचें और पैसे पाने के लिए कभी भी UPI PIN न डालें।",
    href: "/payment-guard",
  },
  {
    id: "passwords",
    qEn: "Do you reuse the same password for email and shopping/banking apps?",
    qHi: "क्या आप ईमेल और बैंकिंग/शॉपिंग ऐप के लिए एक ही पासवर्ड इस्तेमाल करते हैं?",
    options: [
      { labelEn: "Yes, mostly the same", labelHi: "हाँ, ज़्यादातर एक ही", risk: 20 },
      { labelEn: "On a few accounts", labelHi: "कुछ खातों पर", risk: 10 },
      { labelEn: "No — unique passwords + 2-step verification", labelHi: "नहीं — अलग पासवर्ड व 2-स्टेप सुरक्षा", risk: 0 },
    ],
    actionEn: "Use unique passwords and turn on 2-step verification for your email and banking accounts.",
    actionHi: "अलग पासवर्ड रखें और अपने ईमेल व बैंकिंग खातों पर 2-स्टेप वेरिफ़िकेशन चालू करें।",
    href: "/settings",
  },
  {
    id: "apps",
    qEn: "Do you install APK files sent over WhatsApp or SMS?",
    qHi: "क्या आप WhatsApp या SMS पर आई APK फ़ाइलें इंस्टॉल करते हैं?",
    options: [
      { labelEn: "Sometimes, if it looks official", labelHi: "कभी-कभी", risk: 20 },
      { labelEn: "Only when someone guides me on a call", labelHi: "जब कोई कॉल पर कहे", risk: 25 },
      { labelEn: "Never — only official app stores", labelHi: "कभी नहीं", risk: 0 },
    ],
    actionEn: "Never sideload APKs or remote-access apps requested by callers.",
    actionHi: "कॉलर के कहने पर कभी APK या स्क्रीन शेयर ऐप इंस्टॉल न करें।",
    href: "/learn",
  },
  {
    id: "family",
    qEn: "If an elderly parent or relative receives a suspicious scam call, do you have a backup plan?",
    qHi: "यदि परिवार के किसी सदस्य को संदिग्ध स्कैम कॉल आए, तो क्या आपने सुरक्षा योजना बनाई है?",
    options: [
      { labelEn: "No, we haven't discussed it", labelHi: "नहीं", risk: 10 },
      { labelEn: "We've talked casually", labelHi: "थोड़ी चर्चा की है", risk: 5 },
      { labelEn: "Yes — we linked Family Protect and know 1930", labelHi: "हाँ — फैमिली प्रोटेक्ट जुड़ा है व 1930 पता है", risk: 0 },
    ],
    actionEn: "Invite a family member on Family Protect so high-risk alerts can be shared with consent.",
    actionHi: "सहमति के साथ अलर्ट साझा करने हेतु Family Protect से जुड़ें।",
    href: "/family",
  },
];

export default function RiskProfilePage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const completed = Object.keys(answers).length === QUESTIONS.length;
  const score = useMemo(
    () => Math.min(100, Object.values(answers).reduce((a, b) => a + b, 0)),
    [answers]
  );
  const level: "low" | "medium" | "high" =
    score >= 55 ? "high" : score >= 25 ? "medium" : "low";

  const recommendations = useMemo(() => {
    return QUESTIONS.filter((q) => (answers[q.id] ?? 0) > 0);
  }, [answers]);

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={lang === "mr" ? "वैयक्तिक तपासणी" : hi ? "व्यक्तिगत जाँच" : "Risk Profile"}
        title={lang === "mr" ? "तुमच्या डिजिटल सुरक्षा सवयी तपासा" : hi ? "अपनी डिजिटल सुरक्षा आदतें जानें" : "Check your personal risk profile"}
        subtitle={
          hi
            ? "5 आसान सवालों के उत्तर दें और अपनी जोखिम श्रेणी (कम / मध्यम / उच्च) व व्यावहारिक सुझाव पाएँ।"
            : "Answer five short questions about your habits to get a Low, Medium, or High risk summary with concrete next steps."
        }
      />

      <div className="space-y-4">
        {QUESTIONS.map((q, idx) => (
          <section key={q.id} className="fl-card space-y-3 p-5">
            <p className="text-sm font-medium text-fg">
              <span className="mr-2 text-primary">{idx + 1}.</span>
              {hi ? q.qHi : q.qEn}
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {q.options.map((opt) => {
                const picked = answers[q.id] === opt.risk;
                return (
                  <button
                    key={opt.labelEn}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.risk }))}
                    aria-pressed={picked}
                    className={`fl-focus-ring rounded-lg border px-3.5 py-3 text-left text-xs font-medium transition-colors ${
                      picked
                        ? "border-primary bg-surface-tint text-primary"
                        : "border-border bg-bg text-fg-muted hover:border-border-strong hover:text-fg"
                    }`}
                  >
                    {hi ? opt.labelHi : opt.labelEn}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {completed ? (
        <section className="fl-card space-y-5 border-border-strong p-6" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <SeverityBadge level={level} />
              <h2 className="font-heading text-2xl font-bold text-fg">
                {hi ? "आपका जोखिम स्तर:" : "Habit risk score:"} {score} / 100
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setAnswers({})}
              className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-bg px-4 text-xs font-medium text-fg hover:border-border-strong"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{hi ? "फिर से करें" : "Retake"}</span>
            </button>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-fg-muted">
              {hi ? "सुझाए गए कदम" : "Recommended actions"}
            </p>
            {recommendations.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>
                  {hi
                    ? "बढ़िया आदतें! फिर भी याद रखें — कोई भी जाँच पूरी सुरक्षा की गारंटी नहीं दे सकती।"
                    : "Strong habits! Stay alert — even careful users can encounter convincing new scams."}
                </span>
              </div>
            ) : (
              recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-bg p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5 text-sm text-fg">
                    {level === "high" ? (
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                    ) : (
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    )}
                    <span>{hi ? rec.actionHi : rec.actionEn}</span>
                  </div>
                  <Link
                    href={rec.href}
                    className="fl-focus-ring inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-surface-tint px-3.5 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-fg"
                  >
                    <span>{hi ? "खोलें" : "Open"}</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              ))
            )}
          </div>
          <p className="text-[11px] text-fg-muted">
            {hi
              ? "यह मूल्यांकन आपके ब्राउज़र में निजी रूप से होता है और कोई भी जाँच सुरक्षा की पूरी गारंटी नहीं दे सकती।"
              : "Answers are scored locally in your browser. No assessment can guarantee complete safety."}
          </p>
        </section>
      ) : null}
    </div>
  );
}
