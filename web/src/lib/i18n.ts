export type Lang = "en" | "hi" | "mr";

export function tr<T>(lang: Lang, en: T, hi: T, mr: T): T {
  if (lang === "mr") return mr;
  if (lang === "hi") return hi;
  return en;
}

export interface Dictionary {
  brand: string;
  tagline: string;
  nav: {
    home: string;
    scan: string;
    news: string;
    chat: string;
    history: string;
    callFlags: string;
    report: string;
    profile: string;
    settings: string;
    privacy: string;
    analyst: string;
    admin: string;
    signIn: string;
    signOut: string;
    collapse: string;
    expand: string;
    openMenu: string;
    closeMenu: string;
  };
  theme: {
    label: string;
    light: string;
    dark: string;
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
    primaryCta: string;
    secondaryCta: string;
    helperNote: string;
    quickCards: {
      title: string;
      desc: string;
      href: string;
    }[];
  };
  features: {
    heading: string;
    subheading: string;
    items: {
      title: string;
      desc: string;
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
    viewAll: string;
    readSource: string;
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
      news: "News",
      chat: "Ask FraudLens",
      history: "History",
      callFlags: "Call Flags",
      report: "Report & 1930",
      profile: "Profile",
      settings: "Settings",
      privacy: "Privacy",
      analyst: "Analyst",
      admin: "Admin",
      signIn: "Sign in",
      signOut: "Sign out",
      collapse: "Collapse sidebar",
      expand: "Expand sidebar",
      openMenu: "Open navigation menu",
      closeMenu: "Close navigation menu",
    },
    theme: {
      label: "Theme",
      light: "Light",
      dark: "Dark",
    },
    severity: {
      high: "High Risk",
      medium: "Medium Risk",
      low: "Low Risk",
    },
    hero: {
      eyebrow: "",
      title: "Spot the scam before your money leaves",
      subtitle: "",
      placeholder: "Paste a suspicious message or link…",
      checkBtn: "Check",
      primaryCta: "Try FraudLens",
      secondaryCta: "1930",
      helperNote: "No check can guarantee safety. Links are never opened on your device.",
      quickCards: [
        {
          title: "SMS & link check",
          desc: "Flags suspicious messages",
          href: "/scan",
        },
        {
          title: "Payment intent check",
          desc: "Quick questions before you pay",
          href: "/scan?tab=link",
        },
        {
          title: "Explainable warnings",
          desc: "Shows why it was flagged",
          href: "/scan?tab=gmail",
        },
        {
          title: "SOS help",
          desc: "Quick route to 1930",
          href: "/report",
        },
      ],
    },
    features: {
      heading: "Clear protection against everyday scams",
      subheading: "Every check stays private, masks sensitive numbers, and explains why something looks risky.",
      items: [
        {
          title: "Message & link checks",
          desc: "Spots fake bank alerts, lookalike domains, shortened links, UPI payment traps, and urgency tactics.",
        },
        {
          title: "Email header checks",
          desc: "Checks sender mismatch, authentication results, suspicious links, and risky attachment names without storing full emails.",
        },
        {
          title: "Payment intent questions",
          desc: "Walks you through three quick yes/no questions before you send money or share a code.",
        },
        {
          title: "Call lookup & flags",
          desc: "Check unfamiliar phone numbers against reported scam patterns and community reports before calling back.",
        },
        {
          title: "Evidence PDF builder",
          desc: "Organize dates, amounts, UTR numbers, and suspect links into a downloadable PDF ready for your complaint.",
        },
        {
          title: "Voice & text guidance",
          desc: "Ask FraudLens in English or Hindi by typing or speaking. Never asks for OTPs, PINs, or passwords.",
        },
      ],
    },
    howItWorks: {
      heading: "How it works",
      subheading: "A calm, plain-language check built for urgent moments.",
      steps: [
        {
          step: "01",
          title: "Paste or ask",
          desc: "Paste a suspicious SMS, link, or email excerpt — or talk to Ask FraudLens in English or Hindi.",
        },
        {
          step: "02",
          title: "Hide sensitive details",
          desc: "OTPs, card numbers, account numbers, Aadhaar, and PAN are masked before analysis.",
        },
        {
          step: "03",
          title: "See clear reasons",
          desc: "Get a Low, Medium, or High risk summary with specific warning signs and simple next steps.",
        },
        {
          step: "04",
          title: "Act safely",
          desc: "Block the sender, alert trusted contacts, build an evidence PDF, or call 1930 if money was lost.",
        },
      ],
    },
    reportSos: {
      heading: "Lost money or suspect a scam?",
      subheading: "Quick action in the first hour helps banks freeze fraudulent transfers.",
      sosBtnLabel: "Open 1930 SOS",
      checklistTitle: "Immediate steps if money is gone",
      checklist: [
        "Call your bank or UPI app immediately to block your card, account, or UPI handle.",
        "Call the National Cybercrime Helpline at 1930.",
        "File a complaint on the official portal: cybercrime.gov.in.",
        "Keep SMS screenshots, call logs, URLs, UTR numbers, and bank statements.",
      ],
      reportBuilderCta: "Open Report Builder",
      portalLinkLabel: "Visit cybercrime.gov.in",
      disclaimer:
        "FraudLens prepares a downloadable PDF for your records. It does not file reports directly with the government.",
    },
    news: {
      heading: "Scam news",
      subheading: "",
      viewAll: "All news",
      readSource: "Read source",
      emptyTitle: "No headlines available right now",
      emptyDesc: "Fresh reports from Indian news feeds will appear here once loaded.",
      neverInventNote: "Headlines link directly to their original publishers.",
    },
    sos: {
      fabLabel: "Hold SOS",
      holdHint: "Hold 1.2s for 1930",
      modalTitle: "Emergency Fraud Help (1930)",
      modalBody:
        "Opening your dialer pre-fills India’s National Cybercrime Helpline (1930). It will not place a call automatically.",
      dial1930: "Open dialer with 1930",
      openPortal: "Open cybercrime.gov.in",
      close: "Close",
      noAutoCallNote: "You can also alert your trusted contacts from the Report & 1930 page.",
    },
    footer: {
      description: "Scam detection and fraud response built for everyday safety in India.",
      emergency: "National Cybercrime Helpline: 1930",
      linksTitle: "Explore",
      legalTitle: "Account & Trust",
      copyright: "FraudLens · No automated check can guarantee safety.",
      honestyNote: "English / हिन्दी",
    },
    status: {
      demoBadge: "DEMO",
      setupNeeded: "Not configured",
    },
  },
  hi: {
    brand: "FraudLens",
    tagline: "भुगतान से पहले सोचें",
    nav: {
      home: "होम",
      scan: "स्कैन",
      news: "समाचार",
      chat: "FraudLens से पूछें",
      history: "इतिहास",
      callFlags: "कॉल फ़्लैग",
      report: "रिपोर्ट व 1930",
      profile: "प्रोफ़ाइल",
      settings: "सेटिंग्स",
      privacy: "गोपनीयता",
      analyst: "एनालिस्ट",
      admin: "एडमिन",
      signIn: "साइन इन",
      signOut: "साइन आउट",
      collapse: "साइडबार छोटा करें",
      expand: "साइडबार खोलें",
      openMenu: "मेनू खोलें",
      closeMenu: "मेनू बंद करें",
    },
    theme: {
      label: "थीम",
      light: "लाइट",
      dark: "डार्क",
    },
    severity: {
      high: "उच्च जोखिम",
      medium: "मध्यम जोखिम",
      low: "कम जोखिम",
    },
    hero: {
      eyebrow: "",
      title: "पैसा जाने से पहले स्कैम को पहचानें",
      subtitle: "",
      placeholder: "संदिग्ध संदेश या लिंक पेस्ट करें…",
      checkBtn: "जाँचें",
      primaryCta: "FraudLens आज़माएँ",
      secondaryCta: "1930",
      helperNote: "कोई भी जाँच पूरी सुरक्षा की गारंटी नहीं देती। लिंक आपके डिवाइस पर नहीं खोले जाते।",
      quickCards: [
        {
          title: "SMS व लिंक जाँच",
          desc: "संदिग्ध संदेश पहचानें",
          href: "/scan",
        },
        {
          title: "भुगतान से पहले जाँच",
          desc: "तुरंत हाँ/नहीं सवाल",
          href: "/scan?tab=link",
        },
        {
          title: "स्पष्ट कारण",
          desc: "जोखिम क्यों लगा, देखें",
          href: "/scan?tab=gmail",
        },
        {
          title: "SOS मदद",
          desc: "1930 तक सीधा रास्ता",
          href: "/report",
        },
      ],
    },
    features: {
      heading: "रोज़मर्रा के स्कैम से स्पष्ट बचाव",
      subheading: "हर जाँच निजी रहती है, संवेदनशील नंबर छिपाती है और जोखिम का कारण सरल भाषा में बताती है।",
      items: [
        {
          title: "संदेश और लिंक जाँच",
          desc: "नकली बैंक अलर्ट, मिलते-जुलते डोमेन, छोटे लिंक, UPI जाल और जल्दबाज़ी वाले संदेश पहचानता है।",
        },
        {
          title: "ईमेल हेडर जाँच",
          desc: "पूरा ईमेल सहेजे बिना प्रेषक का मिलान, प्रमाणीकरण परिणाम, लिंक और संदिग्ध अटैचमेंट नाम जाँचता है।",
        },
        {
          title: "भुगतान से पहले के सवाल",
          desc: "पैसा भेजने या कोड बताने से पहले तीन आसान हाँ/नहीं सवाल पूछता है।",
        },
        {
          title: "कॉल जाँच और फ़्लैग",
          desc: "वापस कॉल करने से पहले अनजान नंबर की रिपोर्ट और पैटर्न देखें।",
        },
        {
          title: "सबूत PDF बिल्डर",
          desc: "तारीख, राशि, UTR नंबर और संदिग्ध लिंक को डाउनलोड करने योग्य PDF में सहेजें।",
        },
        {
          title: "वॉइस और टेक्स्ट सहायता",
          desc: "हिंदी या अंग्रेज़ी में बोलकर या लिखकर पूछें। कभी OTP, PIN या पासवर्ड नहीं माँगता।",
        },
      ],
    },
    howItWorks: {
      heading: "यह कैसे काम करता है",
      subheading: "जल्दबाज़ी के समय में शांत और सरल चार-चरणीय जाँच।",
      steps: [
        {
          step: "01",
          title: "पेस्ट करें या पूछें",
          desc: "संदिग्ध SMS, लिंक या ईमेल पेस्ट करें — या FraudLens से हिंदी या अंग्रेज़ी में बात करें।",
        },
        {
          step: "02",
          title: "निजी जानकारी छिपाएँ",
          desc: "विश्लेषण से पहले OTP, कार्ड, खाता, आधार और PAN नंबर छिपा दिए जाते हैं।",
        },
        {
          step: "03",
          title: "स्पष्ट कारण देखें",
          desc: "कम, मध्यम या उच्च जोखिम का परिणाम सरल कारणों और अगले कदमों के साथ पाएं।",
        },
        {
          step: "04",
          title: "सुरक्षित कार्रवाई करें",
          desc: "नंबर ब्लॉक करें, विश्वसनीय लोगों को सूचित करें, PDF बनाएं या पैसा जाने पर 1930 पर कॉल करें।",
        },
      ],
    },
    reportSos: {
      heading: "पैसे कट गए या स्कैम की कोशिश हुई?",
      subheading: "पहले घंटे में कार्रवाई करने से बैंक द्वारा भुगतान रोकने में मदद मिलती है।",
      sosBtnLabel: "1930 SOS खोलें",
      checklistTitle: "पैसे चले जाने पर तुरंत क्या करें",
      checklist: [
        "कार्ड, बैंक खाता या UPI हैंडल ब्लॉक करने के लिए तुरंत अपने बैंक या ऐप को कॉल करें।",
        "राष्ट्रीय साइबर अपराध हेल्पलाइन 1930 पर कॉल करें।",
        "आधिकारिक पोर्टल cybercrime.gov.in पर शिकायत दर्ज करें।",
        "SMS स्क्रीनशॉट, कॉल लॉग, लिंक, UTR नंबर और बैंक स्टेटमेंट सुरक्षित रखें।",
      ],
      reportBuilderCta: "रिपोर्ट बिल्डर खोलें",
      portalLinkLabel: "cybercrime.gov.in खोलें",
      disclaimer:
        "FraudLens केवल आपके रिकॉर्ड के लिए PDF बनाता है। यह सीधे सरकार को शिकायत सबमिट नहीं करता।",
    },
    news: {
      heading: "ठगी से जुड़ी खबरें",
      subheading: "",
      viewAll: "सभी खबरें",
      readSource: "मूल स्रोत",
      emptyTitle: "अभी कोई खबर उपलब्ध नहीं है",
      emptyDesc: "भारतीय समाचार स्रोतों से ताज़ा खबरें यहाँ दिखेंगी।",
      neverInventNote: "हर खबर सीधे उसके मूल प्रकाशक के लिंक पर जाती है।",
    },
    sos: {
      fabLabel: "SOS दबाए रखें",
      holdHint: "1930 के लिए 1.2 सेकंड दबाए रखें",
      modalTitle: "आपातकालीन धोखाधड़ी सहायता (1930)",
      modalBody:
        "डायलर खुलने पर राष्ट्रीय साइबर अपराध हेल्पलाइन (1930) पहले से भरी होगी। कॉल अपने-आप नहीं लगेगी।",
      dial1930: "1930 के साथ डायलर खोलें",
      openPortal: "cybercrime.gov.in खोलें",
      close: "बंद करें",
      noAutoCallNote: "आप रिपोर्ट व 1930 पेज से विश्वसनीय कॉन्टैक्ट्स को भी अलर्ट भेज सकते हैं।",
    },
    footer: {
      description: "भारत में सुरक्षित डिजिटल भुगतान के लिए स्कैम पहचान और सहायता प्लेटफ़ॉर्म।",
      emergency: "राष्ट्रीय साइबर अपराध हेल्पलाइन: 1930",
      linksTitle: "सेवाएँ",
      legalTitle: "खाता और विश्वास",
      copyright: "FraudLens · कोई भी स्वचालित जाँच सुरक्षा की पूरी गारंटी नहीं दे सकती।",
      honestyNote: "English / हिन्दी",
    },
    status: {
      demoBadge: "DEMO",
      setupNeeded: "कॉन्फ़िगर नहीं है",
    },
  },
  mr: {
    brand: "FraudLens",
    tagline: "पैसे पाठवण्यापूर्वी विचार करा",
    nav: {
      home: "होम",
      scan: "स्कॅन",
      news: "बातम्या",
      chat: "FraudLens ला विचारा",
      history: "इतिहास",
      callFlags: "कॉल फ्लॅग्स",
      report: "तक्रार व 1930",
      profile: "प्रोफाइल",
      settings: "सेटिंग्ज",
      privacy: "गोपनीयता",
      analyst: "विश्लेषक",
      admin: "ॲडमिन",
      signIn: "साइन इन",
      signOut: "साइन आउट",
      collapse: "साइडबार लहान करा",
      expand: "साइडबार मोठा करा",
      openMenu: "मेनू उघडा",
      closeMenu: "मेनू बंद करा",
    },
    theme: {
      label: "थीम",
      light: "लाइट",
      dark: "डार्क",
    },
    severity: {
      high: "उच्च धोका",
      medium: "मध्यम धोका",
      low: "कमी धोका",
    },
    hero: {
      eyebrow: "",
      title: "पैसे जाण्यापूर्वी फसवणूक ओळखा",
      subtitle: "",
      placeholder: "संशयित मेसेज किंवा लिंक पेस्ट करा…",
      checkBtn: "तपासा",
      primaryCta: "FraudLens वापरा",
      secondaryCta: "1930",
      helperNote: "कोणतीही तपासणी पूर्ण सुरक्षिततेची हमी देत नाही. संशयित लिंक तुमच्या डिव्हाइसवर उघडल्या जात नाहीत.",
      quickCards: [
        { title: "SMS व लिंक तपासणी", desc: "संशयित संदेश ओळखा", href: "/scan" },
        { title: "पेमेंटपूर्वी तपासणी", desc: "त्वरित होय/नाही प्रश्न", href: "/payment-guard" },
        { title: "स्पष्ट कारणे", desc: "धोका का वाटला ते पहा", href: "/gmail-alerts" },
        { title: "SOS मदत", desc: "1930 साठी थेट मार्ग", href: "/report" },
      ],
    },
    features: {
      heading: "दैनंदिन फसवणुकीपासून स्पष्ट संरक्षण",
      subheading: "प्रत्येक तपासणी खाजगी राहते, संवेदनशील क्रमांक लपवते आणि कारणे सोप्या भाषेत सांगते.",
      items: [
        { title: "मेसेज व लिंक तपासणी", desc: "बनावट बँक अलर्ट, सारखे डोमेन, छोटे लिंक, UPI सापळे आणि घाईचे संदेश ओळखते." },
        { title: "ईमेल हेडर तपासणी", desc: "संपूर्ण ईमेल जतन न करता प्रेषक, SPF/DKIM/DMARC आणि संशयित अटॅचमेंट नावे तपासते." },
        { title: "पेमेंटपूर्वीचे प्रश्न", desc: "पैसे पाठवण्यापूर्वी किंवा कोड देण्यापूर्वी तीन सोपे होय/नाही प्रश्न विचारते." },
        { title: "कॉल तपासणी व फ्लॅग्स", desc: "परत कॉल करण्यापूर्वी अनोळखी क्रमांकाच्या तक्रारी तपासा." },
        { title: "पुरावा PDF बिल्डर", desc: "तारीख, रक्कम, UTR क्रमांक आणि संशयित लिंक डाउनलोड करण्यायोग्य PDF मध्ये तयार करा." },
        { title: "व्हॉइस व मजकूर मदत", desc: "इंग्रजी किंवा हिंदीत बोलून किंवा लिहून विचारा. कधीही OTP, PIN किंवा पासवर्ड विचारत नाही." },
      ],
    },
    howItWorks: {
      heading: "हे कसे कार्य करते",
      subheading: "घाईच्या क्षणी शांत आणि सोपी तपासणी.",
      steps: [
        { step: "01", title: "पेस्ट करा किंवा विचारा", desc: "संशयित SMS, लिंक किंवा ईमेल पेस्ट करा." },
        { step: "02", title: "खाजगी माहिती लपवा", desc: "तपासणीपूर्वी OTP, कार्ड, खाते, आधार व PAN लपवले जातात." },
        { step: "03", title: "स्पष्ट कारणे पहा", desc: "कमी, मध्यम किंवा उच्च धोका सोप्या कारणांसह मिळवा." },
        { step: "04", title: "सुरक्षित पाऊल उचला", desc: "नंबर ब्लॉक करा, PDF तयार करा किंवा पैसे गेल्यास 1930 वर कॉल करा." },
      ],
    },
    reportSos: {
      heading: "पैसे गेले किंवा फसवणुकीचा संशय आहे?",
      subheading: "पहिल्या तासात त्वरित कारवाई केल्यास बँक व्यवहार थांबवण्यात मदत होते.",
      sosBtnLabel: "1930 SOS उघडा",
      checklistTitle: "पैसे गेल्यास तात्काळ करायच्या गोष्टी",
      checklist: [
        "कार्ड, बँक खाते किंवा UPI ब्लॉक करण्यासाठी तात्काळ बँकेला कॉल करा.",
        "राष्ट्रीय सायबर गुन्हे हेल्पलाइन 1930 वर कॉल करा.",
        "अधिकृत पोर्टल cybercrime.gov.in वर तक्रार नोंदवा.",
        "SMS स्क्रीनशॉट, कॉल लॉग, लिंक, UTR क्रमांक आणि बँक स्टेटमेंट जपून ठेवा.",
      ],
      reportBuilderCta: "तक्रार PDF तयार करा",
      portalLinkLabel: "cybercrime.gov.in उघडा",
      disclaimer: "FraudLens फक्त तुमच्या नोंदीसाठी PDF तयार करते; हे थेट सरकारकडे तक्रार दाखल करत नाही.",
    },
    news: {
      heading: "फसवणुकीच्या ताज्या बातम्या",
      subheading: "",
      viewAll: "सर्व बातम्या",
      readSource: "मूळ स्रोत",
      emptyTitle: "सध्या कोणतीही बातमी उपलब्ध नाही",
      emptyDesc: "भारतीय बातम्या स्रोतांमधून ताज्या बातम्या लोड झाल्यावर येथे दिसतील.",
      neverInventNote: "प्रत्येक बातमी थेट मूळ प्रकाशकाकडे जाते.",
    },
    sos: {
      fabLabel: "SOS दाबून ठेवा",
      holdHint: "1930 साठी 1.2 सेकंद दाबून ठेवा",
      modalTitle: "आणीबाणी फसवणूक मदत (1930)",
      modalBody: "डायलरमध्ये राष्ट्रीय सायबर हेल्पलाइन (1930) भरली जाईल. कॉल आपोआप लागणार नाही.",
      dial1930: "1930 डायलर उघडा",
      openPortal: "cybercrime.gov.in उघडा",
      close: "बंद करा",
      noAutoCallNote: "तुम्ही तक्रार व 1930 पेजवरून विश्वासू संपर्कांनाही कळवू शकता.",
    },
    footer: {
      description: "भारतातील सुरक्षित डिजिटल व्यवहारांसाठी फसवणूक ओळख व मदत प्लॅटफॉर्म.",
      emergency: "राष्ट्रीय सायबर गुन्हे हेल्पलाइन: 1930",
      linksTitle: "सेवा",
      legalTitle: "खाते आणि गोपनीयता",
      copyright: "FraudLens · कोणतीही स्वयंचलित तपासणी पूर्ण सुरक्षिततेची हमी देत नाही.",
      honestyNote: "English / हिन्दी / मराठी",
    },
    status: {
      demoBadge: "DEMO",
      setupNeeded: "सेटअप नाही",
    },
  },
};
