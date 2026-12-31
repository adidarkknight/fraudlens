"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight, Pause, Play, RotateCcw, X } from "lucide-react";
import { useLang, useUi } from "@/components/providers";

interface HelpStep {
  titleEn: string;
  titleHi: string;
  captionEn: string;
  captionHi: string;
  href: string;
  ctaEn: string;
  ctaHi: string;
}

const HELP_STEPS: HelpStep[] = [
  {
    titleEn: "Welcome to fraudlens",
    titleHi: "fraudlens में आपका स्वागत है",
    captionEn:
      "I am your fraudlens inspector. I help you pause, scan suspicious messages or links, verify UPI QR names, and act quickly before money leaves your account.",
    captionHi:
      "मैं आपका fraudlens इंस्पेक्टर हूँ। मैं संदिग्ध संदेशों या लिंक की जाँच, UPI QR नाम सत्यापन और धोखाधड़ी के समय तुरंत कदम उठाने में आपकी मदद करता हूँ।",
    href: "/",
    ctaEn: "Home",
    ctaHi: "होम",
  },
  {
    titleEn: "1. Scan SMS, links & Gmail",
    titleHi: "1. SMS, लिंक और Gmail जाँच",
    captionEn:
      "Open Scan from the sidebar. Paste any SMS, WhatsApp text, or link. Sensitive OTPs, card numbers, Aadhaar, and PAN are masked before AI analysis, and risky links are never opened on your device.",
    captionHi:
      "साइडबार से स्कैन खोलें और कोई भी SMS, संदेश या लिंक पेस्ट करें। OTP, कार्ड, आधार और PAN जाँच से पहले छिपाए जाते हैं और संदिग्ध लिंक कभी नहीं खोले जाते।",
    href: "/scan",
    ctaEn: "Go to Scan",
    ctaHi: "स्कैन खोलें",
  },
  {
    titleEn: "2. Payment Guard & QR Announcer",
    titleHi: "2. पेमेंट गार्ड और QR अनाउंसर",
    captionEn:
      "Scan or upload a UPI QR to see and hear the payee name, UPI ID, and amount. When payment risk hits 70 percent or higher, Payment Guard asks three yes or no safety questions and requests biometric verification. Remember: QR names are unverified.",
    captionHi:
      "UPI QR स्कैन या अपलोड करें और नाम, UPI ID व राशि सुनें। जोखिम 70 प्रतिशत या अधिक होने पर तीन हाँ/नहीं सवाल और बायोमेट्रिक पुष्टि माँगी जाती है। QR नाम असत्यापित होता है।",
    href: "/payment-guard",
    ctaEn: "Open Payment Guard",
    ctaHi: "पेमेंट गार्ड खोलें",
  },
  {
    titleEn: "3. Call Flags",
    titleHi: "3. कॉल फ़्लैग",
    captionEn:
      "Look up unfamiliar phone numbers against reported scam patterns and community reports before calling back. FraudLens never records call audio or claims live caller location.",
    captionHi:
      "वापस कॉल करने से पहले अनजान नंबर की रिपोर्ट और पैटर्न जाँचें। FraudLens कॉल ऑडियो रिकॉर्ड नहीं करता और न ही लाइव लोकेशन का दावा करता है।",
    href: "/call-flags",
    ctaEn: "Open Call Flags",
    ctaHi: "कॉल फ़्लैग खोलें",
  },
  {
    titleEn: "4. Learn & Risk Profile",
    titleHi: "4. सीखें और जोखिम प्रोफ़ाइल",
    captionEn:
      "Read short step-by-step scam stories for UPI, KYC, digital arrest, job, loan, and investment frauds, then check your own safety habits in Risk Profile.",
    captionHi:
      "UPI, KYC, डिजिटल अरेस्ट, जॉब, लोन और निवेश स्कैम की कहानियाँ पढ़ें, और जोखिम प्रोफ़ाइल में अपनी आदतों की जाँच करें।",
    href: "/learn",
    ctaEn: "Open Learn",
    ctaHi: "सीखें खोलें",
  },
  {
    titleEn: "5. Family Protect (consent only)",
    titleHi: "5. फ़ैमिली प्रोटेक्ट",
    captionEn:
      "Invite a family member using a private code. They must accept and enable consent. Only then do you receive masked in-app alerts when their scan is rated High Risk. Either side can unlink anytime.",
    captionHi:
      "किसी परिजन को कोड से आमंत्रित करें। उनके स्वीकार और सहमति देने के बाद ही उच्च जोखिम जाँच का मास्क अलर्ट दिखता है। कोई भी पक्ष कभी भी लिंक हटा सकता है।",
    href: "/family",
    ctaEn: "Open Family Protect",
    ctaHi: "फ़ैमिली प्रोटेक्ट खोलें",
  },
  {
    titleEn: "6. Ask FraudLens & Voice Messages",
    titleHi: "6. Ask FraudLens और वॉइस संदेश",
    captionEn:
      "Tap the robot icon at the bottom-left to chat, use live voice, or record and send encrypted voice messages. We transcribe on the server and reply in your language with text and audio. We never ask for OTP, PIN, or passwords.",
    captionHi:
      "नीचे बाएँ रोबोट आइकन पर क्लिक करें। आप चैट कर सकते हैं या वॉइस संदेश रिकॉर्ड कर भेज सकते हैं। सर्वर आपकी आवाज़ पढ़कर आपकी भाषा में टेक्स्ट व ऑडियो में जवाब देता है। हम कभी OTP, PIN या पासवर्ड नहीं माँगते।",
    href: "/",
    ctaEn: "Close guide",
    ctaHi: "गाइड बंद करें",
  },
  {
    titleEn: "7. Victim Help & 1930 SOS",
    titleHi: "7. शिकायत सहायता और 1930 SOS",
    captionEn:
      "If money is lost, act in the first hour: call your bank, press and hold SOS to open 1930, generate a formatted evidence PDF dossier, and track your complaint at cybercrime.gov.in.",
    captionHi:
      "पैसे कटने पर पहले घंटे में कार्रवाई करें: बैंक को कॉल करें, 1930 के लिए SOS दबाए रखें, सबूत PDF डाउनलोड करें और cybercrime.gov.in पर शिकायत ट्रैक करें।",
    href: "/report",
    ctaEn: "Open Victim Help",
    ctaHi: "शिकायत सहायता खोलें",
  },
];

export function HelpGuidePanel() {
  const { lang } = useLang();
  const { helpOpen, setHelpOpen } = useUi();
  const [guideLang, setGuideLang] = useState<"en" | "hi">(lang === "hi" ? "hi" : "en");
  const [voiceWarning, setVoiceWarning] = useState<string | null>(null);
  const hi = guideLang === "hi";

  const [stepIdx, setStepIdx] = useState(0);
  const [playState, setPlayState] = useState<"idle" | "playing" | "paused">("idle");

  useEffect(() => {
    setGuideLang(lang === "hi" ? "hi" : "en");
  }, [lang]);

  const step = HELP_STEPS[stepIdx];
  const caption = hi ? step.captionHi : step.captionEn;

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlayState("idle");
  }, []);

  useEffect(() => {
    if (!helpOpen) stopSpeech();
    return () => stopSpeech();
  }, [helpOpen, stopSpeech]);

  const speakCurrent = useCallback(
    (idx = stepIdx) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setVoiceWarning(
          hi
            ? "इस ब्राउज़र में वॉइस प्लेबैक उपलब्ध नहीं है — ऊपर हिंदी टेक्स्ट देखें।"
            : "Speech playback isn't supported in this browser — captions are shown above."
        );
        return;
      }
      setVoiceWarning(null);
      const target = HELP_STEPS[idx];
      const text = hi ? target.captionHi : target.captionEn;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = hi ? "hi-IN" : "en-IN";
      const voices = window.speechSynthesis.getVoices();
      const match =
        voices.find((v) => v.lang.toLowerCase() === (hi ? "hi-in" : "en-in")) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(hi ? "hi" : "en"));
      if (match) {
        utter.voice = match;
      } else if (hi && voices.length > 0) {
        setVoiceWarning("इस डिवाइस में हिन्दी वॉइस पैक नहीं मिला — ऊपर हिंदी टेक्स्ट देखें।");
      }
      utter.onstart = () => setPlayState("playing");
      utter.onend = () => setPlayState("idle");
      utter.onerror = () => setPlayState("idle");
      window.speechSynthesis.speak(utter);
    },
    [stepIdx, hi]
  );

  const switchGuideLang = (next: "en" | "hi") => {
    if (next === guideLang) return;
    stopSpeech();
    setVoiceWarning(null);
    setGuideLang(next);
  };

  const handlePlayPause = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (playState === "playing") {
      window.speechSynthesis.pause();
      setPlayState("paused");
    } else if (playState === "paused") {
      window.speechSynthesis.resume();
      setPlayState("playing");
    } else {
      speakCurrent(stepIdx);
    }
  };

  const handleReplay = () => {
    speakCurrent(stepIdx);
  };

  const handleNext = () => {
    const next = (stepIdx + 1) % HELP_STEPS.length;
    setStepIdx(next);
    if (playState === "playing") {
      speakCurrent(next);
    } else {
      stopSpeech();
    }
  };

  if (!helpOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-black/50">
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={hi ? "हेल्प गाइड" : "Help Guide"}
        className="flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
              {hi ? `चरण ${stepIdx + 1} / ${HELP_STEPS.length}` : `Step ${stepIdx + 1} of ${HELP_STEPS.length}`}
            </p>
            <h2 className="truncate font-heading text-lg font-bold text-fg">
              {hi ? "इंस्पेक्टर हेल्प गाइड" : "Inspector Help Guide"}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div
              className="inline-flex h-8 items-center rounded-full border border-border bg-bg p-0.5 text-[11px] font-semibold"
              role="group"
              aria-label="Guide language"
            >
              <button
                type="button"
                onClick={() => switchGuideLang("en")}
                aria-pressed={guideLang === "en"}
                className={`fl-focus-ring h-7 rounded-full px-2.5 transition-colors ${
                  guideLang === "en" ? "bg-primary text-primary-fg" : "text-fg-muted hover:text-fg"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => switchGuideLang("hi")}
                aria-pressed={guideLang === "hi"}
                className={`fl-focus-ring h-7 rounded-full px-2.5 transition-colors ${
                  guideLang === "hi" ? "bg-primary text-primary-fg" : "text-fg-muted hover:text-fg"
                }`}
              >
                हिन्दी
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                setHelpOpen(false);
              }}
              aria-label={hi ? "बंद करें" : "Close guide"}
              className="fl-focus-ring flex h-9 w-9 items-center justify-center rounded-lg border border-border text-fg-muted hover:text-fg"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Slim progress bar */}
        <div className="h-1 w-full bg-border">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${((stepIdx + 1) / HELP_STEPS.length) * 100}%` }}
          />
        </div>

        {/* Character + Conversational Speech Bubble */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div className="relative flex flex-col items-center justify-center rounded-2xl border border-border bg-bg/90 py-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute h-32 w-32 rounded-full bg-primary/15 blur-2xl"
            />
            <img
              src="/brand/inspector.svg"
              alt={hi ? "fraudlens इंस्पेक्टर" : "fraudlens Inspector"}
              width={140}
              height={155}
              className="relative z-10 h-36 w-auto"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-heading text-lg font-bold tracking-tight text-fg">
                {hi ? step.titleHi : step.titleEn}
              </h3>
            </div>

            {/* Speech-bubble caption card for crisp readability */}
            <div className="relative rounded-2xl border border-border-strong bg-bg/95 p-4 shadow-xs">
              <span
                aria-hidden="true"
                className="absolute -top-2 left-8 h-3.5 w-3.5 rotate-45 border-l border-t border-border-strong bg-bg"
              />
              <p
                aria-live="polite"
                className="text-[14.5px] leading-[1.68] text-fg"
              >
                {caption}
              </p>
            </div>
            {voiceWarning ? (
              <p className="text-xs text-amber-400">{voiceWarning}</p>
            ) : null}
          </div>

          {/* Step quick-jump pills */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {HELP_STEPS.map((s, idx) => (
                <button
                  key={s.titleEn}
                  type="button"
                  onClick={() => {
                    setStepIdx(idx);
                    stopSpeech();
                  }}
                  aria-label={hi ? `चरण ${idx + 1}` : `Step ${idx + 1}`}
                  className={`fl-focus-ring h-7 min-w-7 rounded-full border px-2 text-xs font-medium transition-colors ${
                    idx === stepIdx
                      ? "border-primary bg-primary text-primary-fg"
                      : "border-border bg-bg text-fg-muted hover:border-border-strong hover:text-fg"
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          </div>

          <Link
            href={step.href}
            onClick={() => {
              stopSpeech();
              setHelpOpen(false);
            }}
            className="fl-focus-ring inline-flex h-10 items-center gap-1.5 rounded-full bg-surface-tint px-4 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-fg"
          >
            <span>{hi ? step.ctaHi : step.ctaEn}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Playback Controls (no autoplay before tap) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-elevated px-5 py-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePlayPause}
              className="fl-focus-ring inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
            >
              {playState === "playing" ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{hi ? "रोकें" : "Pause"}</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>{playState === "paused" ? (hi ? "जारी रखें" : "Resume") : hi ? "सुनें" : "Play"}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleReplay}
              aria-label={hi ? "दोबारा सुनें" : "Replay"}
              title={hi ? "दोबारा सुनें" : "Replay"}
              className="fl-focus-ring inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-bg px-3.5 text-xs font-medium text-fg hover:border-border-strong"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{hi ? "दोबारा" : "Replay"}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="fl-focus-ring inline-flex h-10 items-center gap-1 rounded-full border border-border-strong px-4 text-xs font-semibold text-primary hover:bg-surface-tint"
          >
            <span>{hi ? "अगला" : "Next"}</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </aside>
    </div>
  );
}
