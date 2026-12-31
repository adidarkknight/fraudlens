"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronRight, ShieldCheck } from "lucide-react";
import { useLang } from "@/components/providers";
import { PageHeader } from "@/components/ui";

interface Story {
  id: string;
  tag: string;
  titleEn: string;
  titleHi: string;
  stepsEn: string[];
  stepsHi: string[];
  signsEn: string[];
  signsHi: string[];
  quizQEn: string;
  quizQHi: string;
  optionsEn: string[];
  optionsHi: string[];
  correctIdx: number;
  tipEn: string;
  tipHi: string;
}

const STORIES: Story[] = [
  {
    id: "upi",
    tag: "UPI",
    titleEn: "UPI Collect & Refund Trap",
    titleHi: "UPI कलेक्ट और रिफंड जाल",
    stepsEn: [
      "A buyer or support agent calls saying they sent you extra money or a refund by mistake.",
      "They send a UPI collect request or QR code and ask you to scan and enter your UPI PIN to 'receive' the money.",
      "The moment you enter the PIN, money leaves your account instead of coming in.",
    ],
    stepsHi: [
      "कोई खरीदार या एजेंट कहता है कि उसने गलती से ज़्यादा पैसे या रिफंड भेज दिया है।",
      "वे UPI कलेक्ट अनुरोध या QR कोड भेजते हैं और पैसे 'पाने' के लिए PIN डालने को कहते हैं।",
      "PIN डालते ही पैसे आने के बजाय आपके खाते से कट जाते हैं।",
    ],
    signsEn: ["Asking for UPI PIN to receive money", "Urgent phone call guiding you step by step", "QR code sent on WhatsApp"],
    signsHi: ["पैसे पाने के लिए UPI PIN माँगना", "कॉल पर जल्दबाज़ी करना", "WhatsApp पर QR कोड भेजना"],
    quizQEn: "When do you need to enter your UPI PIN?",
    quizQHi: "UPI PIN कब डालना होता है?",
    optionsEn: ["To receive a refund", "Only to send money or approve a debit", "To verify KYC"],
    optionsHi: ["रिफंड पाने के लिए", "केवल पैसा भेजने के लिए", "KYC के लिए"],
    correctIdx: 1,
    tipEn: "Rule: Entering a UPI PIN is always for paying, never for receiving.",
    tipHi: "नियम: UPI PIN हमेशा पैसा भेजने के लिए होता है, पाने के लिए कभी नहीं।",
  },
  {
    id: "kyc",
    tag: "KYC",
    titleEn: "Fake Bank KYC Block SMS",
    titleHi: "नकली बैंक KYC ब्लॉक SMS",
    stepsEn: [
      "You get an SMS warning that your bank account or SIM will be blocked tonight unless KYC is updated.",
      "The message links to a lookalike website asking for netbanking password, card details, or OTP.",
      "Sometimes they ask you to install an APK file from outside the Play Store.",
    ],
    stepsHi: [
      "आपको SMS आता है कि KYC अपडेट न करने पर आज रात खाता या SIM बंद हो जाएगा।",
      "लिंक नकली वेबसाइट पर ले जाता है जहाँ पासवर्ड, कार्ड या OTP माँगा जाता है।",
      "कभी-कभी बाहर से APK ऐप डाउनलोड करने को कहा जाता है।",
    ],
    signsEn: ["Threat of immediate account block", "Shortened or lookalike URL", "Requests for OTP or APK install"],
    signsHi: ["तुरंत खाता बंद होने की धमकी", "छोटा या मिलता-जुलता लिंक", "OTP या APK इंस्टॉल की माँग"],
    quizQEn: "What is the safest way to check KYC status?",
    quizQHi: "KYC स्थिति जाँचने का सबसे सुरक्षित तरीका क्या है?",
    optionsEn: ["Click the SMS link fast", "Open your official bank app or visit the branch", "Share OTP on call"],
    optionsHi: ["SMS लिंक पर क्लिक करें", "आधिकारिक बैंक ऐप या शाखा जाएँ", "कॉल पर OTP बताएँ"],
    correctIdx: 1,
    tipEn: "Never click KYC links in SMS or WhatsApp — open your official bank app directly.",
    tipHi: "SMS के KYC लिंक कभी न खोलें — सीधे आधिकारिक बैंक ऐप खोलें।",
  },
  {
    id: "arrest",
    tag: "Digital Arrest",
    titleEn: "Fake Police / 'Digital Arrest' Video Call",
    titleHi: "नकली पुलिस / 'डिजिटल अरेस्ट' वीडियो कॉल",
    stepsEn: [
      "A caller claims a parcel in your name contains illegal items or your Aadhaar is linked to money laundering.",
      "They switch to a video call dressed in fake police uniforms and forbid you from hanging up or telling family.",
      "They demand a 'verification transfer' to a bank account to clear your name.",
    ],
    stepsHi: [
      "कॉलर कहता है कि आपके नाम के पार्सल में अवैध सामान है या आधार से मनी लॉन्ड्रिंग हुई है।",
      "नकली वर्दी में वीडियो कॉल करके परिवार को बताने या कॉल काटने से मना करते हैं।",
      "जाँच के नाम पर पैसे ट्रांसफ़र करने का दबाव डालते हैं।",
    ],
    signsEn: ["Telling you not to tell family", "Video call 'arrest' or interrogation", "Demanding money to prove innocence"],
    signsHi: ["परिवार को न बताने की धमकी", "वीडियो कॉल पर 'गिरफ्तारी'", "पैसे ट्रांसफ़र की माँग"],
    quizQEn: "Can Indian police place someone under 'digital arrest' on a video call?",
    quizQHi: "क्या पुलिस वीडियो कॉल पर 'डिजिटल अरेस्ट' करती है?",
    optionsEn: ["Yes, for parcel cases", "No — 'digital arrest' does not exist in law", "Only if ordered by bank"],
    optionsHi: ["हाँ, पार्सल केस में", "नहीं — ऐसा कोई कानूनी नियम नहीं है", "केवल बैंक के आदेश पर"],
    correctIdx: 1,
    tipEn: "Hang up immediately, talk to a trusted family member, and report on 1930.",
    tipHi: "तुरंत कॉल काटें, परिवार को बताएँ और 1930 पर रिपोर्ट करें।",
  },
  {
    id: "job",
    tag: "Job",
    titleEn: "Part-Time Task & Fake Job Scam",
    titleHi: "पार्ट-टाइम टास्क व नकली नौकरी स्कैम",
    stepsEn: [
      "A WhatsApp or Telegram message promises easy daily income for liking videos or rating hotels.",
      "They pay a small ₹150–₹500 reward first to gain your trust.",
      "Then they ask for larger 'prepaid task' deposits before blocking withdrawals.",
    ],
    stepsHi: [
      "WhatsApp/Telegram पर वीडियो लाइक या रिव्यू के बदले आसान कमाई का वादा किया जाता है।",
      "भरोसा जीतने के लिए पहले ₹150–₹500 भेजे जाते हैं।",
      "फिर बड़े 'प्रीपेड टास्क' पैसे जमा करवाकर निकासी रोक दी जाती है।",
    ],
    signsEn: ["High pay for simple tasks", "Moved to Telegram groups", "Requires deposits to withdraw earnings"],
    signsHi: ["आसान काम के लिए ज़्यादा पैसा", "Telegram ग्रुप में जोड़ना", "कमाई निकालने से पहले पैसे माँगना"],
    quizQEn: "If a job asks you to pay money first to earn commission, what is it?",
    quizQHi: "अगर कोई नौकरी कमीशन के लिए पहले पैसे माँगे, तो वह क्या है?",
    optionsEn: ["Normal onboarding fee", "A strong scam warning sign", "Guaranteed bonus"],
    optionsHi: ["सामान्य जॉइनिंग फ़ीस", "स्कैम का बड़ा संकेत", "पक्का बोनस"],
    correctIdx: 1,
    tipEn: "Legitimate employers never ask you to deposit money to unlock salary or tasks.",
    tipHi: "असली कंपनियाँ वेतन या टास्क के लिए कभी पैसे जमा नहीं करवातीं।",
  },
  {
    id: "loan",
    tag: "Loan",
    titleEn: "Instant Unregulated Loan App Trap",
    titleHi: "इंस्टेंट फ़र्ज़ी लोन ऐप जाल",
    stepsEn: [
      "An ad or SMS promises instant zero-document loans through an APK download.",
      "During setup, the app demands full access to your contacts and photo gallery.",
      "When repayment starts, scammers use inflated interest or morphed photos to threaten borrowers.",
    ],
    stepsHi: [
      "विज्ञापन या SMS बिना दस्तावेज़ तुरंत लोन का लालच देकर APK डाउनलोड करवाता है।",
      "ऐप आपके कॉन्टैक्ट्स और फ़ोटो गैलरी की अनुमति माँगता है।",
      "फिर भारी ब्याज और निजी फ़ोटो वायरल करने की धमकी से वसूली की जाती है।",
    ],
    signsEn: ["Loan offered via sideloaded APK", "Requests contacts & gallery access", "No RBI-registered NBFC details"],
    signsHi: ["APK लिंक से लोन ऐप", "कॉन्टैक्ट व गैलरी की अनुमति", "RBI पंजीकृत NBFC नाम नहीं"],
    quizQEn: "Why do fake loan apps ask for Contacts permission?",
    quizQHi: "नकली लोन ऐप कॉन्टैक्ट्स की अनुमति क्यों माँगते हैं?",
    optionsEn: ["To improve call quality", "To harass friends/family if you miss payment", "Required by UPI"],
    optionsHi: ["कॉल क्वालिटी के लिए", "दबाव व बदनामी की धमकी देने के लिए", "UPI नियम"],
    correctIdx: 1,
    tipEn: "Check lenders on RBI's official list and never grant gallery/contacts access to loan apps.",
    tipHi: "RBI की सूची से ही लोन लें और कॉन्टैक्ट/गैलरी अनुमति कभी न दें।",
  },
  {
    id: "investment",
    tag: "Investment",
    titleEn: "Guaranteed-Return Stock / Crypto Group",
    titleHi: "पक्का मुनाफ़ा स्टॉक/क्रिप्टो ग्रुप",
    stepsEn: [
      "You are added to a WhatsApp group showing fake daily profit screenshots.",
      "Admins push you to trade inside a fake app or transfer money to personal bank accounts.",
      "Your 'balance' grows on screen, but withdrawal requires endless 'tax' or 'fee' payments.",
    ],
    stepsHi: [
      "आपको WhatsApp ग्रुप में जोड़कर नकली मुनाफ़े के स्क्रीनशॉट दिखाए जाते हैं।",
      "नकली ऐप या निजी बैंक खाते में पैसे डालने के लिए कहा जाता है।",
      "स्क्रीन पर बैलेंस बढ़ता दिखता है पर पैसे निकालने पर 'टैक्स' माँगा जाता है।",
    ],
    signsEn: ["Guaranteed high returns", "Transfers to personal accounts instead of SEBI broker", "Pay tax to withdraw"],
    signsHi: ["पक्का बड़ा मुनाफ़ा", "SEBI ब्रोकर के बजाय निजी खाते में भुगतान", "निकासी के लिए टैक्स की माँग"],
    quizQEn: "Which red flag signals a fake trading app?",
    quizQHi: "नकली ट्रेडिंग ऐप का सबसे बड़ा संकेत क्या है?",
    optionsEn: ["SEBI registration number verified", "Transfers to unknown personal UPI/bank accounts", "Market risk disclaimer"],
    optionsHi: ["सत्यापित SEBI पंजीकरण", "अनजान निजी UPI/बैंक खाते में पैसे माँगना", "बाज़ार जोखिम सूचना"],
    correctIdx: 1,
    tipEn: "Verify brokers on SEBI's official site — no investment can guarantee risk-free returns.",
    tipHi: "SEBI वेबसाइट पर ब्रोकर जाँचें — कोई भी निवेश बिना जोखिम पक्का मुनाफ़ा नहीं देता।",
  },
];

export default function LearnPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [activeId, setActiveId] = useState(STORIES[0].id);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const story = STORIES.find((s) => s.id === activeId) ?? STORIES[0];
  const chosen = answers[story.id];
  const isCorrect = chosen === story.correctIdx;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={hi ? "सीखें और सतर्क रहें" : "Learn"}
        title={hi ? "धोखाधड़ी कैसे होती है — संक्षिप्त कहानियाँ" : "How fraud happens"}
        subtitle={
          hi
            ? "भारत के 6 सबसे आम स्कैम के चरण, खतरे के संकेत और एक त्वरित क्विज़।"
            : "Step-by-step stories for India's six most common scams, with warning signs and a quick check."
        }
      />

      {/* Story Picker */}
      <div className="flex flex-wrap gap-2">
        {STORIES.map((s) => {
          const active = s.id === story.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveId(s.id)}
              aria-pressed={active}
              className={`fl-focus-ring h-9 rounded-full border px-4 text-xs font-medium transition-colors ${
                active
                  ? "border-primary bg-primary text-primary-fg"
                  : "border-border bg-surface text-fg-muted hover:border-border-strong hover:text-fg"
              }`}
            >
              {s.tag}
            </button>
          );
        })}
      </div>

      {/* Story Card */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="fl-card space-y-6 p-6 lg:col-span-7">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-primary">{story.tag}</span>
            <h2 className="font-heading text-2xl font-bold text-fg">
              {hi ? story.titleHi : story.titleEn}
            </h2>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold text-fg-muted">
              {hi ? "यह स्कैम कैसे आगे बढ़ता है" : "Step by step"}
            </p>
            <ol className="space-y-3">
              {(hi ? story.stepsHi : story.stepsEn).map((step, i) => (
                <li key={step} className="flex gap-3 rounded-xl border border-border bg-bg p-4 text-sm text-fg">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-tint text-xs font-bold text-primary">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-500">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <span>{hi ? "खतरे के संकेत" : "Warning signs"}</span>
            </p>
            <ul className="space-y-1.5 text-sm text-fg-muted">
              {(hi ? story.signsHi : story.signsEn).map((sign) => (
                <li key={sign} className="flex items-center gap-2">
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>{sign}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Quick Quiz */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="fl-card space-y-4 p-6">
            <p className="text-xs font-semibold text-primary">
              {hi ? "त्वरित जाँच" : "Quick quiz"}
            </p>
            <h3 className="font-heading text-base font-semibold text-fg">
              {hi ? story.quizQHi : story.quizQEn}
            </h3>
            <div className="space-y-2">
              {(hi ? story.optionsHi : story.optionsEn).map((opt, idx) => {
                const picked = chosen === idx;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [story.id]: idx }))}
                    className={`fl-focus-ring flex w-full items-center justify-between gap-2 rounded-lg border px-4 py-3 text-left text-sm transition-colors ${
                      picked
                        ? idx === story.correctIdx
                          ? "border-emerald-500 bg-emerald-500/10 text-emerald-300"
                          : "border-red-500 bg-red-500/10 text-red-300"
                        : "border-border bg-bg text-fg hover:border-border-strong"
                    }`}
                  >
                    <span>{opt}</span>
                    {picked && idx === story.correctIdx ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {chosen !== undefined ? (
              <div
                className={`rounded-lg border p-3.5 text-xs leading-relaxed ${
                  isCorrect
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-200"
                }`}
              >
                <strong>{isCorrect ? (hi ? "सही उत्तर! " : "Correct! ") : hi ? "दोबारा देखें: " : "Good check: "}</strong>
                {hi ? story.tipHi : story.tipEn}
              </div>
            ) : null}
          </div>

          <div className="fl-card flex items-center justify-between gap-3 p-5">
            <div className="flex items-center gap-2.5 text-xs text-fg-muted">
              <ShieldCheck className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <span>{hi ? "संदिग्ध संदेश मिला है?" : "Got a suspicious message?"}</span>
            </div>
            <Link
              href="/scan"
              className="fl-focus-ring inline-flex h-9 shrink-0 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
            >
              {hi ? "स्कैन करें" : "Scan now"}
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
