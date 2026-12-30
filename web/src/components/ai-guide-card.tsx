"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Sparkles, Square, Volume2 } from "lucide-react";
import { useLang } from "@/components/providers";

const GUIDE_SCRIPT = {
  en: {
    heading: "Meet your FraudLens guide",
    subtitle: "Hear a short walkthrough of what FraudLens checks and how it protects you.",
    playBtn: "Listen in English",
    stopBtn: "Stop",
    speaking: "Speaking…",
    spokenText:
      "Welcome to FraudLens. Paste any suspicious SMS, link, or email and I will flag warning signs before money leaves your account. Before you send a payment, open Payment Guard: I will announce the payee name aloud and pause with yes or no safety questions if the risk crosses 70 percent. You can also check unfamiliar callers in Caller ID, alert your Fraud Protect Buddy, explore official cyber-safety videos in Resources, or download a clean evidence PDF for cybercrime dot gov dot in. If money is already lost, hold SOS or dial 1930 right away. I never ask for your OTP, PIN, or passwords.",
    highlights: [
      { label: "Message & link scan", href: "/scan" },
      { label: "Payment Guard (70% check)", href: "/payment-guard" },
      { label: "Protection Suite", href: "/protection" },
      { label: "Caller ID & Dialer", href: "/call-flags" },
    ],
  },
  hi: {
    heading: "अपने FraudLens गाइड से मिलें",
    subtitle: "सुनें कि FraudLens क्या जाँचता है और धोखाधड़ी से आपकी सुरक्षा कैसे करता है।",
    playBtn: "हिन्दी में सुनें",
    stopBtn: "रोकें",
    speaking: "बोल रहे हैं…",
    spokenText:
      "FraudLens में आपका स्वागत है। कोई भी संदिग्ध SMS, लिंक या ईमेल पेस्ट करें, और पैसा जाने से पहले ही हम खतरे के संकेत बताएँगे। भुगतान से पहले पेमेंट गार्ड खोलें — यह प्राप्तकर्ता का नाम बोलकर सुनाता है और अगर जोखिम 70 प्रतिशत से अधिक हो तो आपसे हाँ या नहीं के सुरक्षा सवाल पूछता है। अनजान नंबर की पहचान कॉलर आईडी में जाँचें, विश्वसनीय लोगों को फ्रॉड प्रोटेक्ट बडी से जोड़ें, और रिपोर्ट पेज से सबूत PDF डाउनलोड करें। अगर पैसे कट गए हों तो तुरंत SOS दबाएँ या 1930 पर कॉल करें। हम कभी आपका OTP, PIN या पासवर्ड नहीं माँगते।",
    highlights: [
      { label: "संदेश व लिंक जाँच", href: "/scan" },
      { label: "पेमेंट गार्ड (70% जाँच)", href: "/payment-guard" },
      { label: "सुरक्षा सूट", href: "/protection" },
      { label: "कॉलर आईडी व डायलर", href: "/call-flags" },
    ],
  },
};

export function AiGuideCard() {
  const { lang } = useLang();
  const [guideLang, setGuideLang] = useState<"en" | "hi">(lang);
  const [speaking, setSpeaking] = useState(false);
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    setGuideLang(lang);
  }, [lang]);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const play = useCallback(
    (targetLang: "en" | "hi") => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setSupported(false);
        return;
      }
      setGuideLang(targetLang);
      window.speechSynthesis.cancel();
      const locale = targetLang === "hi" ? "hi-IN" : "en-IN";
      const utter = new SpeechSynthesisUtterance(GUIDE_SCRIPT[targetLang].spokenText);
      utter.lang = locale;
      utter.rate = 0.98;
      const voices = window.speechSynthesis.getVoices();
      const match =
        voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(targetLang === "hi" ? "hi" : "en-in")) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(targetLang === "hi" ? "hi" : "en"));
      if (match) utter.voice = match;
      utter.onstart = () => setSpeaking(true);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    },
    []
  );

  const copy = GUIDE_SCRIPT[guideLang];

  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-12 lg:px-8">
      <div className="fl-card relative overflow-hidden p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{speaking ? copy.speaking : guideLang === "hi" ? "वॉइस गाइड" : "Voice Guide"}</span>
            </div>
            <h2 className="font-heading text-2xl font-bold tracking-tight text-fg sm:text-3xl">
              {copy.heading}
            </h2>
            <p className="text-sm text-fg-muted">{copy.subtitle}</p>
            <p className="rounded-xl border border-border bg-bg p-4 text-sm leading-relaxed text-fg-muted">
              {copy.spokenText}
            </p>
          </div>

          <div className="flex w-full flex-col gap-3 lg:w-64 lg:shrink-0">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => (speaking && guideLang === "en" ? stop() : play("en"))}
                className={`fl-focus-ring inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-xs font-semibold transition-colors ${
                  speaking && guideLang === "en"
                    ? "bg-red-700 text-white hover:bg-red-600"
                    : "bg-primary text-primary-fg hover:bg-primary-hover"
                }`}
              >
                {speaking && guideLang === "en" ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>{GUIDE_SCRIPT.en.stopBtn}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-4 w-4" />
                    <span>English</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => (speaking && guideLang === "hi" ? stop() : play("hi"))}
                className={`fl-focus-ring inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full border text-xs font-semibold transition-colors ${
                  speaking && guideLang === "hi"
                    ? "border-red-500 bg-red-700 text-white"
                    : "border-border-strong bg-bg text-fg hover:bg-surface-elevated"
                }`}
              >
                {speaking && guideLang === "hi" ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>{GUIDE_SCRIPT.hi.stopBtn}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-4 w-4 text-primary" />
                    <span>हिन्दी</span>
                  </>
                )}
              </button>
            </div>

            {!supported ? (
              <p className="text-[11px] text-amber-400">
                {lang === "hi"
                  ? "इस ब्राउज़र में वॉइस प्लेबैक उपलब्ध नहीं है।"
                  : "Voice playback isn't supported in this browser; read the guide here."}
              </p>
            ) : null}

            <div className="space-y-1.5 pt-1">
              {copy.highlights.map((h) => (
                <Link
                  key={h.href}
                  href={h.href}
                  className="fl-focus-ring flex h-10 items-center justify-between rounded-lg border border-border bg-bg px-3.5 text-xs font-medium text-fg hover:border-border-strong"
                >
                  <span>{h.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
