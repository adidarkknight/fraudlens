"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Mic,
  MicOff,
  Send,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useLang } from "@/components/providers";
import { askAssistant } from "@/lib/api";

interface GuideTopic {
  id: string;
  labelEn: string;
  labelHi: string;
  answerEn: string;
  answerHi: string;
  stepsEn: string[];
  stepsHi: string[];
  ctaLabelEn: string;
  ctaLabelHi: string;
  href: string;
}

const TOPICS: GuideTopic[] = [
  {
    id: "scan",
    labelEn: "Check an SMS, link, or email",
    labelHi: "SMS, लिंक या ईमेल जाँचें",
    answerEn:
      "Open Scan to paste any suspicious SMS, link, or email. FraudLens hides sensitive numbers (OTP, card, Aadhaar, PAN) before checking and never opens risky links on your device.",
    answerHi:
      "स्कैन खोलें और कोई भी संदिग्ध SMS, लिंक या ईमेल पेस्ट करें। जाँच से पहले OTP, कार्ड, आधार और PAN छिपा दिए जाते हैं और संदिग्ध लिंक कभी नहीं खोले जाते।",
    stepsEn: [
      "Click Scan in the left sidebar.",
      "Pick Message / SMS, Link only, or Gmail check.",
      "Paste the text and read the Low / Medium / High reasons.",
    ],
    stepsHi: [
      "बाईं साइडबार में स्कैन खोलें।",
      "संदेश / SMS, लिंक जाँच या Gmail चुनें।",
      "टेक्स्ट पेस्ट करें और जोखिम का कारण पढ़ें।",
    ],
    ctaLabelEn: "Take me to Scan",
    ctaLabelHi: "स्कैन खोलें",
    href: "/scan",
  },
  {
    id: "payment",
    labelEn: "Send a payment safely (70% guard)",
    labelHi: "सुरक्षित भुगतान (70% जाँच)",
    answerEn:
      "Use Payment Guard before sending money in any UPI app. It reads the payee name aloud and pauses automatically if risk hits 70% or higher.",
    answerHi:
      "UPI भुगतान से पहले पेमेंट गार्ड का उपयोग करें। यह प्राप्तकर्ता का नाम बोलकर सुनाता है और 70% या अधिक जोखिम पर तुरंत चेतावनी देता है।",
    stepsEn: [
      "Open Payment Guard and enter payee / UPI ID and amount.",
      "Tap Announce payee to hear the name aloud.",
      "Above 70% risk, answer the 3 yes/no questions and confirm with Face/Fingerprint.",
    ],
    stepsHi: [
      "पेमेंट गार्ड खोलें और नाम/UPI ID व राशि डालें।",
      "नाम सुनने के लिए 'नाम बोलकर सुनें' दबाएँ।",
      "70% से ऊपर जोखिम पर 3 हाँ/नहीं सवालों के उत्तर दें व बायोमेट्रिक पुष्टि करें।",
    ],
    ctaLabelEn: "Open Payment Guard",
    ctaLabelHi: "पेमेंट गार्ड खोलें",
    href: "/payment-guard",
  },
  {
    id: "calls",
    labelEn: "Check a caller & dial safely",
    labelHi: "कॉलर आईडी जाँचें व कॉल करें",
    answerEn:
      "Before calling back an unknown number, inspect it in Caller ID & Call. You will see spam/scam reports, reported region, and a direct Call button to dial.",
    answerHi:
      "अनजान नंबर पर वापस कॉल करने से पहले कॉलर आईडी में जाँचें। रिपोर्ट और क्षेत्र देखकर सीधे कॉल बटन से डायलर खोलें।",
    stepsEn: [
      "Open Caller ID & Call in the sidebar.",
      "Enter the phone number and tap Check identity.",
      "Review the risk badge and reported region before tapping Call.",
    ],
    stepsHi: [
      "साइडबार में कॉलर आईडी खोलें।",
      "फ़ोन नंबर दर्ज करें और 'पहचान जांचें' दबाएँ।",
      "जोखिम देखकर सुरक्षित होने पर कॉल करें।",
    ],
    ctaLabelEn: "Open Caller ID",
    ctaLabelHi: "कॉलर आईडी खोलें",
    href: "/call-flags",
  },
  {
    id: "protection",
    labelEn: "Screen share, forwarding & IP check",
    labelHi: "स्क्रीन शेयर, फ़ॉरवर्डिंग व IP जाँच",
    answerEn:
      "Protection Suite gathers every extra guard in one table: *#21# call forwarding dial check, AnyDesk/TeamViewer screen-share detector, masked IP flagging, and your live Risk Profile.",
    answerHi:
      "सुरक्षा सूट में सभी टूल एक साथ मिलते हैं: *#21# कॉल फ़ॉरवर्डिंग जाँच, AnyDesk/TeamViewer स्क्रीन शेयर अलर्ट, IP फ़्लैगिंग और आपकी जोखिम प्रोफ़ाइल।",
    stepsEn: [
      "Open Protection Suite from the sidebar.",
      "Check remote-access app names under Screen Share Alert.",
      "Run Check IP to verify or flag suspicious IP addresses.",
    ],
    stepsHi: [
      "साइडबार से सुरक्षा सूट खोलें।",
      "स्क्रीन शेयर अलर्ट में संदिग्ध ऐप का नाम जाँचें।",
      "IP जाँचें से संदिग्ध स्रोत की रिपोर्ट करें।",
    ],
    ctaLabelEn: "Open Protection Suite",
    ctaLabelHi: "सुरक्षा सूट खोलें",
    href: "/protection",
  },
  {
    id: "report",
    labelEn: "Lost money? Build report & call 1930",
    labelHi: "पैसे कट गए? रिपोर्ट बनाएँ व 1930",
    answerEn:
      "Act fast in the first hour. Block your bank/UPI, press and hold SOS (or dial 1930), and prepare your formatted Evidence Dossier PDF for cybercrime.gov.in.",
    answerHi:
      "पहले घंटे में तुरंत कार्रवाई करें। बैंक/UPI ब्लॉक कराएँ, 1930 पर कॉल करें और cybercrime.gov.in के लिए सबूत PDF तैयार करें।",
    stepsEn: [
      "Open Report & 1930 from the sidebar.",
      "Fill in date, amount, UTR ID, and suspect numbers/links.",
      "Download the formatted PDF dossier and attach it at cybercrime.gov.in.",
    ],
    stepsHi: [
      "साइडबार में रिपोर्ट व 1930 खोलें।",
      "तारीख, राशि, UTR और संदिग्ध नंबर/लिंक भरें।",
      "PDF डाउनलोड करें और cybercrime.gov.in पर शिकायत के साथ लगाएँ।",
    ],
    ctaLabelEn: "Open Report & 1930",
    ctaLabelHi: "रिपोर्ट पेज खोलें",
    href: "/report",
  },
  {
    id: "buddy",
    labelEn: "Add a Fraud Protect Buddy & sign in",
    labelHi: "फ़्रॉड प्रोटेक्ट बडी और साइन इन",
    answerEn:
      "Sign in from the top-right button using Mobile OTP, Gmail/Google, or Create Account. Then add up to 5 trusted family members in Settings for SOS alerts.",
    answerHi:
      "ऊपर दाएँ साइन इन बटन से मोबाइल OTP या Gmail से जुड़ें। फिर सेटिंग्स में 5 विश्वसनीय परिवार/मित्रों को SOS अलर्ट के लिए जोड़ें।",
    stepsEn: [
      "Click Sign in at the top-right corner.",
      "Choose Mobile OTP, Gmail/Google, or Create Account.",
      "Go to Settings → Trusted SOS contacts to add a Buddy.",
    ],
    stepsHi: [
      "ऊपर दाएँ 'साइन इन' पर क्लिक करें।",
      "मोबाइल OTP, Gmail/Google या नया खाता चुनें।",
      "सेटिंग्स में जाकर विश्वसनीय कॉन्टैक्ट जोड़ें।",
    ],
    ctaLabelEn: "Open Settings",
    ctaLabelHi: "सेटिंग्स खोलें",
    href: "/settings",
  },
];

interface BotMessage {
  role: "bot" | "user";
  text: string;
  steps?: string[];
  cta?: { label: string; href: string };
}

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechCtor(): (new () => SpeechRecLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecLike;
    webkitSpeechRecognition?: new () => SpeechRecLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function inferBestTopic(q: string): GuideTopic | null {
  const s = q.toLowerCase();
  if (/(pay|upi|70|biometric|face|finger|merchant|refund|qr|पेमेंट|भुगतान)/.test(s)) return TOPICS[1];
  if (/(call|dial|caller|truecaller|number|spam|phone|कॉल|नंबर)/.test(s)) return TOPICS[2];
  if (/(screen|anydesk|teamviewer|forward|ip|risk profile|स्क्रीन|फ़ॉरवर्ड)/.test(s)) return TOPICS[3];
  if (/(report|1930|lost|pdf|cybercrime|utr|victim|रिपोर्ट|पैसे)/.test(s)) return TOPICS[4];
  if (/(buddy|sign|login|gmail|otp|contact|settings|साइन|लॉगिन|बडी)/.test(s)) return TOPICS[5];
  if (/(scan|sms|link|email|check|phish|स्कैन|लिंक|ईमेल)/.test(s)) return TOPICS[0];
  return null;
}

export function AiGuideCard({ compact = false }: { compact?: boolean }) {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [messages, setMessages] = useState<BotMessage[]>([
    {
      role: "bot",
      text: hi
        ? "नमस्ते! मैं FraudLens गाइड बॉट हूँ। किसी भी सुविधा पर क्लिक करें या पूछें कि इस ऐप का उपयोग कैसे करें।"
        : "Hi! I’m the FraudLens Inspector Bot. Pick a quick task below or ask me how to use any feature in the app.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecLike | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].role === "bot"
        ? [
            {
              role: "bot",
              text: hi
                ? "नमस्ते! मैं FraudLens गाइड बॉट हूँ। किसी भी सुविधा पर क्लिक करें या पूछें कि इस ऐप का उपयोग कैसे करें।"
                : "Hi! I’m the FraudLens Inspector Bot. Pick a quick task below or ask me how to use any feature in the app.",
            },
          ]
        : prev
    );
  }, [hi]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages]);

  const stopVoice = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore
      }
      recRef.current = null;
    }
    setSpeaking(false);
    setListening(false);
  }, []);

  useEffect(() => () => stopVoice(), [stopVoice]);

  const speak = useCallback(
    (text: string) => {
      if (muted || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = hi ? "hi-IN" : "en-IN";
      const voices = window.speechSynthesis.getVoices();
      const match =
        voices.find((v) => v.lang.toLowerCase() === (hi ? "hi-in" : "en-in")) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(hi ? "hi" : "en"));
      if (match) utter.voice = match;
      utter.onstart = () => setSpeaking(true);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    },
    [muted, hi]
  );

  const handleTopic = (topic: GuideTopic) => {
    const answer = hi ? topic.answerHi : topic.answerEn;
    const steps = hi ? topic.stepsHi : topic.stepsEn;
    setMessages((prev) => [
      ...prev,
      { role: "user", text: hi ? topic.labelHi : topic.labelEn },
      {
        role: "bot",
        text: answer,
        steps,
        cta: { label: hi ? topic.ctaLabelHi : topic.ctaLabelEn, href: topic.href },
      },
    ]);
    speak(`${answer} ${steps.join(" ")}`);
  };

  const askBot = useCallback(
    async (raw: string) => {
      const q = raw.trim();
      if (!q || busy) return;
      setInput("");
      setMessages((prev) => [...prev, { role: "user", text: q }]);

      const matched = inferBestTopic(q);
      setBusy(true);
      try {
        const resp = await askAssistant(
          q,
          lang,
          "You are the FraudLens App Inspector Guide. Explain concisely how to use FraudLens pages: Scan (/scan), Payment Guard 70% biometric check (/payment-guard), Protection Suite (/protection), Caller ID & dialer (/call-flags), Resources (/resources), News (/news), Report & 1930 PDF dossier (/report), Settings & Fraud Protect Buddy (/settings), and Sign in (/signin). Never ask for OTP, PIN, or passwords."
        );
        const botMsg: BotMessage = {
          role: "bot",
          text: resp.reply,
          steps: matched ? (hi ? matched.stepsHi : matched.stepsEn) : undefined,
          cta: matched
            ? { label: hi ? matched.ctaLabelHi : matched.ctaLabelEn, href: matched.href }
            : undefined,
        };
        setMessages((prev) => [...prev, botMsg]);
        speak(resp.reply);
      } catch {
        const fallback = matched
          ? hi
            ? matched.answerHi
            : matched.answerEn
          : hi
          ? "ऊपर दिए गए किसी भी बटन को चुनें — मैं आपको हर सुविधा का उपयोग चरण-दर-चरण दिखाऊँगा।"
          : "Try one of the quick topic buttons above — I’ll walk you through that feature step by step.";
        setMessages((prev) => [
          ...prev,
          {
            role: "bot",
            text: fallback,
            steps: matched ? (hi ? matched.stepsHi : matched.stepsEn) : undefined,
            cta: matched
              ? { label: hi ? matched.ctaLabelHi : matched.ctaLabelEn, href: matched.href }
              : undefined,
          },
        ]);
        speak(fallback);
      } finally {
        setBusy(false);
      }
    },
    [busy, lang, hi, speak]
  );

  const handleMic = () => {
    if (listening) {
      stopVoice();
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) return;
    stopVoice();
    try {
      const rec = new Ctor();
      rec.lang = hi ? "hi-IN" : "en-IN";
      rec.interimResults = false;
      let spoken = "";
      rec.onresult = (ev) => {
        const last = ev.results[ev.results.length - 1];
        spoken = last?.[0]?.transcript?.trim() ?? "";
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => {
        recRef.current = null;
        setListening(false);
        if (spoken) void askBot(spoken);
      };
      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <section className={compact ? "w-full" : "mx-auto w-full max-w-6xl px-6 py-12 lg:px-8"}>
      <div className="fl-card overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-elevated px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-tint text-primary">
              <Bot className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-heading text-lg font-bold text-fg">
                {hi ? "FraudLens AI गाइड बॉट" : "FraudLens AI Inspector Bot"}
              </h2>
              <p className="text-xs text-fg-muted">
                {hi
                  ? "पूछें या बटन चुनें — मैं आपको हर सुविधा का उपयोग सिखाऊँगा।"
                  : "Interactive guide that walks you through every tool and takes you straight there."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                if (next && speaking && typeof window !== "undefined" && "speechSynthesis" in window) {
                  window.speechSynthesis.cancel();
                  setSpeaking(false);
                }
              }}
              aria-label={muted ? "Unmute guide voice" : "Mute guide voice"}
              title={muted ? (hi ? "आवाज़ चालू करें" : "Unmute") : hi ? "म्यूट करें" : "Mute"}
              className="fl-focus-ring flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-bg text-fg-muted hover:text-fg"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            {speaking || listening ? (
              <button
                type="button"
                onClick={stopVoice}
                aria-label="Stop voice"
                className="fl-focus-ring flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/40 text-red-400 hover:bg-red-500/10"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Guided Topic Pills */}
        <div className="flex flex-wrap gap-2 border-b border-border bg-bg/40 px-6 py-3.5">
          {TOPICS.map((topic) => (
            <button
              key={topic.id}
              type="button"
              onClick={() => handleTopic(topic)}
              className="fl-focus-ring rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-fg transition-colors hover:border-border-strong hover:text-primary"
            >
              {hi ? topic.labelHi : topic.labelEn}
            </button>
          ))}
        </div>

        {/* Interactive Conversation */}
        <div className="max-h-[300px] space-y-3 overflow-y-auto px-6 py-4">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed ${
                m.role === "user"
                  ? "ml-auto bg-primary text-primary-fg"
                  : "border border-border bg-bg text-fg"
              }`}
            >
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.steps ? (
                <ol className="mt-2.5 space-y-1 text-xs text-fg-muted">
                  {m.steps.map((step, idx) => (
                    <li key={step}>
                      <strong className="text-primary">{idx + 1}.</strong> {step}
                    </li>
                  ))}
                </ol>
              ) : null}
              {m.cta ? (
                <Link
                  href={m.cta.href}
                  className="fl-focus-ring mt-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-surface-tint px-3.5 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-fg"
                >
                  <span>{m.cta.label}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : null}
            </div>
          ))}
          {busy ? (
            <p className="text-xs text-fg-muted">{hi ? "मार्गदर्शन तैयार हो रहा है…" : "Thinking…"}</p>
          ) : null}
          <div ref={endRef} />
        </div>

        {/* Ask by Typing or Voice */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void askBot(input);
          }}
          className="flex items-center gap-2 border-t border-border bg-surface-elevated px-4 py-3 sm:px-6"
        >
          <button
            type="button"
            onClick={handleMic}
            aria-label={listening ? "Stop listening" : "Ask by voice"}
            title={hi ? "बोलकर पूछें" : "Ask by voice (en-IN / hi-IN)"}
            className={`fl-focus-ring flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
              listening
                ? "border-red-500 bg-red-600 text-white"
                : "border-border bg-bg text-fg hover:border-border-strong"
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <label htmlFor={compact ? "manual-bot-input" : "home-bot-input"} className="sr-only">
            {hi ? "कोई सवाल पूछें" : "Ask how to use FraudLens"}
          </label>
          <input
            id={compact ? "manual-bot-input" : "home-bot-input"}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              listening
                ? hi
                  ? "सुन रहे हैं…"
                  : "Listening…"
                : hi
                ? "पूछें: जैसे “70% पेमेंट गार्ड कैसे काम करता है?”"
                : "Ask: “How do I check a suspicious call?”"
            }
            className="fl-focus-ring h-10 flex-1 rounded-full border border-border bg-bg px-4 text-xs text-fg placeholder:text-fg-muted sm:text-sm"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label={hi ? "भेजें" : "Send"}
            className="fl-focus-ring flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </section>
  );
}
