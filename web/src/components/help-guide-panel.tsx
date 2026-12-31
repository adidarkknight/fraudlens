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
    titleEn: "Welcome to FraudLens",
    titleHi: "FraudLens में आपका स्वागत है",
    captionEn:
      "Hey there, I'm your FraudLens guide. Think of me as a friend sitting next to you to help you pause and check things before you send any money.",
    captionHi:
      "नमस्ते, मैं आपका FraudLens गाइड हूँ। कोई भी पैसा भेजने से पहले रुककर जाँच करने में मैं आपके साथ हूँ।",
    href: "/",
    ctaEn: "Home",
    ctaHi: "होम",
  },
  {
    titleEn: "1. Scan and Gmail Alerts",
    titleHi: "1. स्कैन और Gmail अलर्ट",
    captionEn:
      "Let's start with messages and emails. To check a text message or link, open Scan from the left menu, paste it in, and tap Check now. We hide sensitive numbers like passcodes and Aadhaar before checking, and we never open risky links on your device. Now this part is really important. Open Gmail Alerts from the left menu and tap Connect Gmail. Google will ask for read only access, so we can only read emails to check them and can never send or delete anything. Once you're connected, we look through your latest twenty inbox emails, skipping any we've already checked, and inspect the sender, links, attachments, and even QR codes inside images. If something looks risky, we flag it as medium or high risk. High risk means we spotted strong warning signs like a fake lookalike sender or a dangerous link. You'll see all flagged emails right there in Gmail Alerts. Open any one of them, and I'll show you why it was flagged, the warning signs we found, what could happen, and what to do next. For example, imagine an email saying your bank account will be blocked tonight with a QR code to update your details. You'll see it flagged there with the hidden link shown safely so you can't tap it by mistake. Don't click the link, scan the QR code, or reply with your PIN or password. Instead, open your bank's official app yourself or delete the email.",
    captionHi:
      "आइए संदेश और ईमेल से शुरुआत करते हैं। किसी संदेश या लिंक की जाँच के लिए बाएँ मेन्यू से स्कैन खोलें, टेक्स्ट पेस्ट करें और अभी जाँचें दबाएँ। जाँच से पहले OTP और आधार जैसे नंबर छिपाए जाते हैं और संदिग्ध लिंक कभी नहीं खोले जाते। अब Gmail वाला हिस्सा बहुत ज़रूरी है। बाएँ मेन्यू से Gmail अलर्ट खोलें और Gmail जोड़ें दबाएँ। Google केवल पढ़ने की अनुमति माँगेगा, यानी हम कभी ईमेल भेज या हटा नहीं सकते। जुड़ने के बाद हम आपके इनबॉक्स के ताज़ा बीस ईमेल देखते हैं, प्रेषक, लिंक, अटैचमेंट और तस्वीरों के QR कोड भी जाँचते हैं। जोखिम मिलने पर ईमेल को मध्यम या उच्च जोखिम के रूप में फ़्लैग किया जाता है। उच्च जोखिम का मतलब है कि नकली प्रेषक या खतरनाक लिंक जैसे बड़े संकेत मिले हैं। ये सभी फ़्लैग किए गए ईमेल आपको Gmail अलर्ट में दिखेंगे। किसी भी ईमेल को खोलने पर दिखेगा कि वह क्यों फ़्लैग हुआ, क्या खतरे हैं और आगे क्या करना है। उदाहरण के लिए, अगर कोई ईमेल कहे कि आपका खाता आज रात बंद हो जाएगा और QR कोड दे, तो हम उसे वहीं फ़्लैग कर देंगे और छिपा हुआ लिंक बिना क्लिक होने लायक दिखाएँगे। ऐसे में लिंक न दबाएँ, QR स्कैन न करें और PIN या पासवर्ड न भेजें। खुद अपने बैंक का आधिकारिक ऐप खोलें या ईमेल हटा दें।",
    href: "/scan",
    ctaEn: "Go to Scan",
    ctaHi: "स्कैन खोलें",
  },
  {
    titleEn: "2. Payment Guard",
    titleHi: "2. पेमेंट गार्ड",
    captionEn:
      "Before you pay with a QR code, open Payment Guard. You can scan a QR code with your camera or upload a photo of it, and we'll show and read out the name, payment ID, and amount. A QR name isn't verified, so always match it inside your payment app. If our check scores seventy percent or higher, we'll pause and ask three quick yes or no questions and a lock screen check before you decide.",
    captionHi:
      "QR कोड से भुगतान करने से पहले पेमेंट गार्ड खोलें। आप कैमरे से स्कैन कर सकते हैं या फ़ोटो अपलोड कर सकते हैं, और हम नाम, UPI ID और राशि दिखाएँगे व बोलकर सुनाएँगे। QR का नाम सत्यापित नहीं होता, इसलिए अपने पेमेंट ऐप में नाम ज़रूर मिलाएँ। जोखिम सत्तर प्रतिशत या ज़्यादा होने पर हम तीन छोटे सवाल पूछते हैं और फ़ोन लॉक पुष्टि माँगते हैं।",
    href: "/payment-guard",
    ctaEn: "Open Payment Guard",
    ctaHi: "पेमेंट गार्ड खोलें",
  },
  {
    titleEn: "3. Call Flags",
    titleHi: "3. कॉल फ़्लैग",
    captionEn:
      "Got a missed call from an unfamiliar number? Open Call Flags and enter the number before you call back. We check it against reported scam patterns and community reports. We never record call audio, and we only show reported regions, never anyone's live location.",
    captionHi:
      "क्या किसी अनजान नंबर से मिस्ड कॉल आई है? वापस कॉल करने से पहले कॉल फ़्लैग खोलकर नंबर जाँचें। हम इसे रिपोर्ट किए गए स्कैम पैटर्न और लोगों की रिपोर्ट से मिलाते हैं। हम कभी कॉल ऑडियो रिकॉर्ड नहीं करते और न ही किसी की लाइव लोकेशन दिखाते हैं।",
    href: "/call-flags",
    ctaEn: "Open Call Flags",
    ctaHi: "कॉल फ़्लैग खोलें",
  },
  {
    titleEn: "4. Learn and Risk Profile",
    titleHi: "4. सीखें और जोखिम प्रोफ़ाइल",
    captionEn:
      "Want to see how common scams work? Head over to Learn for short stories on six everyday scams in India, complete with warning signs and a quick check. Then try Risk Profile to see how safe your daily habits are.",
    captionHi:
      "जानना चाहते हैं कि आम स्कैम कैसे होते हैं? सीखें में भारत के छह आम स्कैम की छोटी कहानियाँ पढ़ें, खतरे के संकेत देखें और एक छोटा क्विज़ हल करें। फिर जोखिम प्रोफ़ाइल में अपनी आदतों की जाँच करें।",
    href: "/learn",
    ctaEn: "Open Learn",
    ctaHi: "सीखें खोलें",
  },
  {
    titleEn: "5. Family Protect",
    titleHi: "5. फ़ैमिली प्रोटेक्ट",
    captionEn:
      "You can also look out for your family together. Open Family Protect, create an invite code, and share it with someone you trust. They have to accept and turn on sharing first. After that, if one of their scans is high risk, you'll get a short alert here without seeing their full message. Either of you can remove the link anytime.",
    captionHi:
      "आप अपने परिवार के साथ मिलकर भी सुरक्षित रह सकते हैं। फ़ैमिली प्रोटेक्ट खोलें, एक निमंत्रण कोड बनाएँ और भरोसेमंद परिजन को भेजें। पहले उन्हें स्वीकार करके शेयरिंग चालू करनी होगी। उसके बाद अगर उनकी कोई जाँच उच्च जोखिम निकलती है, तो आपको यहाँ छोटा अलर्ट मिलेगा। कोई भी कभी भी लिंक हटा सकता है।",
    href: "/family",
    ctaEn: "Open Family Protect",
    ctaHi: "फ़ैमिली प्रोटेक्ट खोलें",
  },
  {
    titleEn: "6. Ask FraudLens",
    titleHi: "6. Ask FraudLens",
    captionEn:
      "See the little robot button at the bottom left? Tap it whenever you have a question. You can type, talk live, or send a voice message, and we'll reply in your language with text and audio. We'll never ask for your PIN, password, or passcodes.",
    captionHi:
      "नीचे बाएँ छोटा रोबोट बटन दिख रहा है? कोई भी सवाल होने पर उसे दबाएँ। आप टाइप कर सकते हैं, लाइव बात कर सकते हैं या वॉइस संदेश भेज सकते हैं। हम आपकी भाषा में टेक्स्ट और ऑडियो में जवाब देंगे, और कभी PIN, पासवर्ड या OTP नहीं माँगेंगे।",
    href: "/",
    ctaEn: "Close guide",
    ctaHi: "गाइड बंद करें",
  },
  {
    titleEn: "7. Victim Help and 1930",
    titleHi: "7. शिकायत सहायता और 1930",
    captionEn:
      "If money has already been taken, every minute matters. Press and hold the red SOS button at the bottom right to open your dialer with nineteen thirty ready to call. You can also open Victim Help for a first hour checklist, download a clean PDF of your evidence, and track your complaint on the official cybercrime portal.",
    captionHi:
      "अगर पैसे कट चुके हैं, तो हर मिनट कीमती है। नीचे दाएँ लाल SOS बटन को दबाए रखें ताकि डायलर में उन्नीस सौ तीस भरकर खुल जाए। शिकायत सहायता खोलकर पहले घंटे की चेकलिस्ट देखें, सबूत की PDF डाउनलोड करें और आधिकारिक साइबर पोर्टल पर अपनी शिकायत ट्रैक करें।",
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
