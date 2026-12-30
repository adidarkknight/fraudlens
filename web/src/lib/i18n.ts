export type Lang = "en" | "hi";

export interface Dictionary {
  brand: string;
  tagline: string;
  nav: {
    home: string;
    scan: string;
    history: string;
    callFlags: string;
    report: string;
    rewards: string;
    settings: string;
    privacy: string;
    analyst: string;
    admin: string;
    more: string;
    signIn: string;
    signOut: string;
  };
  theme: {
    label: string;
    light: string;
    dark: string;
    system: string;
  };
  severity: {
    high: string;
    medium: string;
    low: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    subtitle: string;
    placeholder: string;
    checkBtn: string;
    secondaryCta: string;
    helperNote: string;
    phase2Notice: string;
  };
  features: {
    heading: string;
    subheading: string;
    items: {
      title: string;
      desc: string;
      phase: string;
    }[];
  };
  howItWorks: {
    heading: string;
    subheading: string;
    steps: {
      step: string;
      title: string;
      desc: string;
    }[];
  };
  reportSos: {
    heading: string;
    subheading: string;
    sosBtnLabel: string;
    checklistTitle: string;
    checklist: string[];
    reportBuilderCta: string;
    portalLinkLabel: string;
    disclaimer: string;
  };
  news: {
    heading: string;
    subheading: string;
    emptyTitle: string;
    emptyDesc: string;
    neverInventNote: string;
  };
  sos: {
    fabLabel: string;
    holdHint: string;
    modalTitle: string;
    modalBody: string;
    dial1930: string;
    openPortal: string;
    close: string;
    noAutoCallNote: string;
  };
  footer: {
    description: string;
    emergency: string;
    linksTitle: string;
    legalTitle: string;
    copyright: string;
    honestyNote: string;
  };
  status: {
    backendConnected: string;
    backendOffline: string;
    checking: string;
    phaseLabel: string;
    demoBadge: string;
    setupNeeded: string;
  };
}

export const dictionaries: Record<Lang, Dictionary> = {
  en: {
    brand: "FraudLens",
    tagline: "Think before you pay",
    nav: {
      home: "Home",
      scan: "Scan",
      history: "History",
      callFlags: "Call Flags",
      report: "Report",
      rewards: "Rewards",
      settings: "Settings",
      privacy: "Privacy",
      analyst: "Analyst",
      admin: "Admin",
      more: "More",
      signIn: "Sign in",
      signOut: "Sign out",
    },
    theme: {
      label: "Theme",
      light: "Light",
      dark: "Dark",
      system: "System",
    },
    severity: {
      high: "High Risk",
      medium: "Medium Risk",
      low: "Low Risk",
    },
    hero: {
      eyebrow: "Scam Detection & Fraud Response · India",
      title: "Check a suspicious message or link before money leaves your account.",
      subtitle:
        "Consent-first scam warnings for SMS, email, links, and unknown calls — with clear reasons in English and Hindi.",
      placeholder: "Paste a suspicious SMS, email excerpt, UPI message, or link…",
      checkBtn: "Check now",
      secondaryCta: "Lost money? Call 1930",
      helperNote: "We never open suspicious links on your device.",
      phase2Notice:
        "Paste checker UI is ready in Phase 1. The live risk scoring engine, link reputation, and Gemini AI analysis connect in Phase 2.",
    },
    features: {
      heading: "Built to catch fraud early — without invading privacy",
      subheading: "Every capability requires clear consent and keeps sensitive numbers masked.",
      items: [
        {
          title: "Message & Link Inspection",
          desc: "Extracts links, phone numbers, UPI IDs, amounts, and urgency cues. Checks domain age, lookalikes, shorteners, and Web Risk.",
          phase: "Phase 2",
        },
        {
          title: "Consent-First Android SMS",
          desc: "Saved contacts are never uploaded. Unknown numbers prompt you first: Check once, Always check unknown, or No.",
          phase: "Phase 3",
        },
        {
          title: "Offline Call Screening",
          desc: "Uses Android CallScreeningService under 5 seconds with an offline cache of reported scam numbers and prefixes. No audio recording.",
          phase: "Phase 3",
        },
        {
          title: "Read-Only Gmail Checks",
          desc: "Uses gmail.readonly only. Verifies sender vs reply-to, SPF/DKIM/DMARC, links, and attachment names without storing full emails.",
          phase: "Phase 4",
        },
        {
          title: "Payment Intent Questions",
          desc: "Asks 2–3 quick yes/no questions before you act, shows a tailored caution prompt, and awards non-cash credit points once per link.",
          phase: "Phase 2",
        },
        {
          title: "Live Bank Analyst Console",
          desc: "Streams masked, consented High / Medium / Low alerts over WebSocket with filters, status workflow, and full audit logging.",
          phase: "Phase 5",
        },
      ],
    },
    howItWorks: {
      heading: "How FraudLens works",
      subheading: "A calm, explainable four-step check designed for urgent moments.",
      steps: [
        {
          step: "01",
          title: "Ask consent first",
          desc: "Plain-language permission explanations appear before any system prompt. Revoke permissions or erase your data anytime.",
        },
        {
          step: "02",
          title: "Mask sensitive data",
          desc: "OTPs, card numbers, account numbers, Aadhaar, and PAN are masked before any AI call or analyst view.",
        },
        {
          step: "03",
          title: "Score with rules + AI",
          desc: "Combines deterministic rules, link reputation, community reports, and schema-validated Gemini analysis (0–100). Falls back cleanly if AI fails.",
        },
        {
          step: "04",
          title: "Warn & respond fast",
          desc: "Clear Low / Medium / High guidance in English or Hindi, plus quick SOS access to 1930 and an evidence PDF builder.",
        },
      ],
    },
    reportSos: {
      heading: "Lost money or received a scam attempt?",
      subheading: "Act quickly. Reporting within the golden hour improves recovery chances.",
      sosBtnLabel: "Open 1930 SOS",
      checklistTitle: "Immediate “I lost money” checklist",
      checklist: [
        "Call your bank or UPI app immediately to freeze your card, account, or UPI handle.",
        "Call the National Cybercrime Helpline at 1930.",
        "File a formal complaint on the official portal: cybercrime.gov.in.",
        "Save SMS screenshots, call logs, URLs, UTR / transaction IDs, and bank statements.",
      ],
      reportBuilderCta: "Open Report Builder",
      portalLinkLabel: "Visit cybercrime.gov.in",
      disclaimer:
        "FraudLens prepares a downloadable evidence PDF only — it does NOT submit reports directly to the government.",
    },
    news: {
      heading: "Cyber Fraud News Portal",
      subheading: "Verified advisories and cyber-fraud updates from official RSS feeds and licensed news sources.",
      emptyTitle: "Live news feed connects in Phase 5",
      emptyDesc:
        "Once Phase 5 activates the scheduled backend RSS fetcher (CERT-In, PIB, and reputable Indian security feeds), real headlines, source links, and own-words summaries will appear here.",
      neverInventNote: "FraudLens never invents or hardcodes fake news articles.",
    },
    sos: {
      fabLabel: "Hold SOS",
      holdHint: "Press and hold 1.2s for 1930",
      modalTitle: "Emergency Fraud Help (1930)",
      modalBody:
        "Opening the dialer pre-fills India’s National Cybercrime Helpline (1930). It will NOT place the call automatically.",
      dial1930: "Open dialer with 1930",
      openPortal: "Open cybercrime.gov.in",
      close: "Close",
      noAutoCallNote: "Trusted-contact SMS/location alert connects in Phase 5 with explicit consent.",
    },
    footer: {
      description:
        "Consent-first scam detection and fraud response platform built for India.",
      emergency: "National Cybercrime Helpline: 1930",
      linksTitle: "Platform",
      legalTitle: "Privacy & Trust",
      copyright: "FraudLens · Never claims a message or link is “100% safe”.",
      honestyNote: "DPDP Act 2023 aligned design · EN / हिन्दी",
    },
    status: {
      backendConnected: "Backend connected",
      backendOffline: "Backend unreachable",
      checking: "Checking API…",
      phaseLabel: "Build phase",
      demoBadge: "DEMO",
      setupNeeded: "Config required",
    },
  },
  hi: {
    brand: "FraudLens",
    tagline: "भुगतान से पहले सोचें",
    nav: {
      home: "होम",
      scan: "स्कैन",
      history: "इतिहास",
      callFlags: "कॉल फ़्लैग",
      report: "रिपोर्ट",
      rewards: "रिवॉर्ड्स",
      settings: "सेटिंग्स",
      privacy: "गोपनीयता",
      analyst: "एनालिस्ट",
      admin: "एडमिन",
      more: "अन्य",
      signIn: "साइन इन",
      signOut: "साइन आउट",
    },
    theme: {
      label: "थीम",
      light: "लाइट",
      dark: "डार्क",
      system: "सिस्टम",
    },
    severity: {
      high: "उच्च जोखिम",
      medium: "मध्यम जोखिम",
      low: "कम जोखिम",
    },
    hero: {
      eyebrow: "स्कैम पहचान और धोखाधड़ी सहायता · भारत",
      title: "खाते से पैसा जाने से पहले किसी भी संदिग्ध संदेश या लिंक की जाँच करें।",
      subtitle:
        "SMS, ईमेल, लिंक और अनजान कॉल के लिए सहमति-आधारित चेतावनी — अंग्रेज़ी और हिंदी में स्पष्ट कारणों के साथ।",
      placeholder: "कोई संदिग्ध SMS, ईमेल अंश, UPI संदेश या लिंक यहाँ पेस्ट करें…",
      checkBtn: "अभी जाँचें",
      secondaryCta: "पैसे कट गए? 1930 पर कॉल करें",
      helperNote: "हम संदिग्ध लिंक को कभी भी आपके डिवाइस पर नहीं खोलते।",
      phase2Notice:
        "पेस्ट चेकर UI फ़ेज़ 1 में तैयार है। लाइव रिस्क स्कोरिंग इंजन, लिंक रेप्यूटेशन और Gemini AI विश्लेषण फ़ेज़ 2 में जुड़ेंगे।",
    },
    features: {
      heading: "गोपनीयता सुरक्षित रखते हुए धोखाधड़ी को जल्दी पहचानें",
      subheading: "हर सुविधा के लिए स्पष्ट सहमति ली जाती है और संवेदनशील नंबर मास्क किए जाते हैं।",
      items: [
        {
          title: "संदेश और लिंक जाँच",
          desc: "लिंक, फोन नंबर, UPI ID, राशि और जल्दबाज़ी वाले शब्दों को निकालता है। डोमेन की उम्र, मिलते-जुलते डोमेन, शॉर्टनर और Web Risk जाँचता है।",
          phase: "फ़ेज़ 2",
        },
        {
          title: "सहमति-आधारित Android SMS",
          desc: "सेव किए गए कॉन्टैक्ट कभी अपलोड नहीं होते। अनजान नंबर पर पहले आपसे पूछा जाता है: एक बार जाँचें, हमेशा जाँचें, या नहीं।",
          phase: "फ़ेज़ 3",
        },
        {
          title: "ऑफ़लाइन कॉल स्क्रीनिंग",
          desc: "Android CallScreeningService 5 सेकंड से कम समय में ऑफ़लाइन कैश से जाँचता है। कोई कॉल ऑडियो रिकॉर्डिंग नहीं।",
          phase: "फ़ेज़ 3",
        },
        {
          title: "रीड-ओनली Gmail जाँच",
          desc: "केवल gmail.readonly स्कोप। पूरा ईमेल स्टोर किए बिना प्रेषक, SPF/DKIM/DMARC, लिंक और अटैचमेंट नाम जाँचता है।",
          phase: "फ़ेज़ 4",
        },
        {
          title: "भुगतान इरादा प्रश्न",
          desc: "2–3 त्वरित हाँ/नहीं प्रश्न पूछता है, सावधानी विंडो दिखाता है, और प्रत्येक अद्वितीय लिंक पर गैर-नकद क्रेडिट पॉइंट देता है।",
          phase: "फ़ेज़ 2",
        },
        {
          title: "लाइव बैंक एनालिस्ट डैशबोर्ड",
          desc: "WebSocket के माध्यम से मास्क किए गए सहमति-आधारित अलर्ट, फ़िल्टर, स्थिति अपडेट और ऑडिट लॉग।",
          phase: "फ़ेज़ 5",
        },
      ],
    },
    howItWorks: {
      heading: "FraudLens कैसे काम करता है",
      subheading: "तनावपूर्ण पलों के लिए शांत और स्पष्ट चार-चरणीय जाँच।",
      steps: [
        {
          step: "01",
          title: "पहले सहमति लें",
          desc: "सिस्टम प्रॉम्प्ट से पहले सरल भाषा में अनुमति की व्याख्या। कभी भी अनुमति वापस लें या डेटा हटाएँ।",
        },
        {
          step: "02",
          title: "संवेदनशील डेटा मास्क करें",
          desc: "AI या एनालिस्ट को भेजने से पहले OTP, कार्ड, खाता, आधार और PAN नंबर मास्क किए जाते हैं।",
        },
        {
          step: "03",
          title: "नियम + AI से स्कोर",
          desc: "नियम, लिंक प्रतिष्ठा, सामुदायिक रिपोर्ट और सत्यापित Gemini विश्लेषण (0–100) का संयोजन।",
        },
        {
          step: "04",
          title: "तेज़ चेतावनी और सहायता",
          desc: "हिंदी या अंग्रेज़ी में स्पष्ट सलाह, 1930 SOS एक्सेस और सबूत PDF बिल्डर।",
        },
      ],
    },
    reportSos: {
      heading: "पैसे कट गए या स्कैम की कोशिश हुई?",
      subheading: "तुरंत कार्रवाई करें। पहले घंटे में शिकायत करने से रिकवरी की संभावना बढ़ती है।",
      sosBtnLabel: "1930 SOS खोलें",
      checklistTitle: "तुरंत “मेरे पैसे चले गए” चेकलिस्ट",
      checklist: [
        "अपना कार्ड, बैंक खाता या UPI हैंडल ब्लॉक करने के लिए तुरंत बैंक या ऐप से संपर्क करें।",
        "राष्ट्रीय साइबर अपराध हेल्पलाइन 1930 पर कॉल करें।",
        "आधिकारिक पोर्टल cybercrime.gov.in पर शिकायत दर्ज करें।",
        "SMS स्क्रीनशॉट, कॉल लॉग, लिंक, UTR / ट्रांज़ैक्शन ID और स्टेटमेंट सुरक्षित रखें।",
      ],
      reportBuilderCta: "रिपोर्ट बिल्डर खोलें",
      portalLinkLabel: "cybercrime.gov.in खोलें",
      disclaimer:
        "FraudLens केवल डाउनलोड करने योग्य सबूत PDF तैयार करता है — यह सरकार को सीधे शिकायत सबमिट नहीं करता।",
    },
    news: {
      heading: "साइबर धोखाधड़ी समाचार पोर्टल",
      subheading: "आधिकारिक RSS फ़ीड और लाइसेंस प्राप्त समाचार स्रोतों से सत्यापित अपडेट।",
      emptyTitle: "लाइव समाचार फ़ीड फ़ेज़ 5 में जुड़ेगा",
      emptyDesc:
        "फ़ेज़ 5 में शेड्यूल किया गया बैकएंड RSS फ़ेचर सक्रिय होने पर वास्तविक हेडलाइन, स्रोत लिंक और सरल सारांश यहाँ दिखेंगे।",
      neverInventNote: "FraudLens कभी भी नकली समाचार तैयार या हार्डकोड नहीं करता।",
    },
    sos: {
      fabLabel: "SOS दबाए रखें",
      holdHint: "1930 के लिए 1.2 सेकंड दबाए रखें",
      modalTitle: "आपातकालीन धोखाधड़ी सहायता (1930)",
      modalBody:
        "डायलर खोलने पर राष्ट्रीय साइबर अपराध हेल्पलाइन (1930) पहले से भरी होगी। कॉल अपने-आप नहीं लगेगी।",
      dial1930: "1930 के साथ डायलर खोलें",
      openPortal: "cybercrime.gov.in खोलें",
      close: "बंद करें",
      noAutoCallNote: "विश्वसनीय कॉन्टैक्ट अलर्ट फ़ेज़ 5 में स्पष्ट सहमति के साथ जुड़ेंगे।",
    },
    footer: {
      description: "भारत के लिए सहमति-आधारित स्कैम पहचान और धोखाधड़ी सहायता प्लेटफ़ॉर्म।",
      emergency: "राष्ट्रीय साइबर अपराध हेल्पलाइन: 1930",
      linksTitle: "प्लेटफ़ॉर्म",
      legalTitle: "गोपनीयता और विश्वास",
      copyright: "FraudLens · कभी भी किसी संदेश या लिंक को “100% सुरक्षित” नहीं कहता।",
      honestyNote: "DPDP अधिनियम 2023 के अनुरूप डिज़ाइन · EN / हिन्दी",
    },
    status: {
      backendConnected: "बैकएंड जुड़ा है",
      backendOffline: "बैकएंड उपलब्ध नहीं",
      checking: "API जाँच जारी…",
      phaseLabel: "निर्माण फ़ेज़",
      demoBadge: "DEMO",
      setupNeeded: "कॉन्फ़िगरेशन आवश्यक",
    },
  },
};
