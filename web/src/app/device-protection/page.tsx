"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CreditCard,
  MonitorUp,
  PhoneCall,
  PhoneForwarded,
  Play,
  ShieldAlert,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { API_BASE_URL } from "@/lib/api";
import { PageHeader } from "@/components/ui";

interface DemoCard {
  key: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  titleEn: string;
  titleHi: string;
  threatEn: string;
  threatHi: string;
  alertTitleEn: string;
  alertTitleHi: string;
  alertBodyEn: string;
  alertBodyHi: string;
  manualStepsEn?: string[];
  manualStepsHi?: string[];
}

const DEMO_CARDS: DemoCard[] = [
  {
    key: "fraud_app",
    icon: Smartphone,
    titleEn: "Fraud app detector",
    titleHi: "फ़र्ज़ी ऐप डिटेक्टर",
    threatEn: "Scammers send APK files disguised as bank KYC updates or loan apps outside the Play Store.",
    threatHi: "स्कैमर Play Store के बाहर KYC या लोन ऐप के नाम से खतरनाक APK फ़ाइल भेजते हैं।",
    alertTitleEn: "Simulated Alert: Suspicious sideloaded APK detected",
    alertTitleHi: "डेमो अलर्ट: संदिग्ध APK ऐप पाया गया",
    alertBodyEn: "An app named 'KYC_Update_2026.apk' requested SMS & Accessibility permissions. Uninstall it immediately and never approve unknown installs.",
    alertBodyHi: "'KYC_Update_2026.apk' ने SMS और एक्सेसिबिलिटी अनुमतियाँ माँगीं। इसे तुरंत हटाएँ।",
  },
  {
    key: "incoming_fraud_call",
    icon: PhoneCall,
    titleEn: "Incoming fraud call alert",
    titleHi: "आने वाली फ़्रॉड कॉल अलर्ट",
    threatEn: "Unknown callers impersonate couriers, telecom staff, or police to trigger panic.",
    threatHi: "अनजान कॉलर कूरियर, टेलिकॉम या पुलिस बनकर डराते हैं।",
    alertTitleEn: "Simulated Alert: High-risk unknown caller",
    alertTitleHi: "डेमो अलर्ट: उच्च जोखिम वाली अनजान कॉल",
    alertBodyEn: "Incoming number +91-99999-XXXXX matches simulated KYC impersonation reports. Do not share OTP or transfer funds.",
    alertBodyHi: "+91-99999-XXXXX संदिग्ध KYC रिपोर्ट से मेल खाता है। OTP या पैसे साझा न करें।",
  },
  {
    key: "banking_call",
    icon: ShieldAlert,
    titleEn: "Banking call alert",
    titleHi: "बैंकिंग कॉल अलर्ट",
    threatEn: "Callers pressure victims to open UPI/banking apps while keeping them on the phone.",
    threatHi: "कॉल पर रहते हुए बैंक या UPI ऐप खुलवाकर भुगतान करवाने की कोशिश।",
    alertTitleEn: "Simulated Alert: Active call during banking app use",
    alertTitleHi: "डेमो अलर्ट: बैंकिंग ऐप उपयोग के दौरान कॉल सक्रिय",
    alertBodyEn: "If an unknown caller is guiding you while you open a bank app, hang up immediately. Banks never ask for OTP or PIN over a call.",
    alertBodyHi: "यदि कोई अनजान कॉलर बैंक ऐप खुलवाकर निर्देश दे रहा है, तो तुरंत कॉल काट दें।",
  },
  {
    key: "screen_share",
    icon: MonitorUp,
    titleEn: "Screen share alert",
    titleHi: "स्क्रीन शेयर अलर्ट",
    threatEn: "Remote-access apps (like AnyDesk or TeamViewer) let attackers watch OTPs and UPI PINs.",
    threatHi: "रिमोट-एक्सेस ऐप के ज़रिए हमलावर आपकी स्क्रीन पर OTP व PIN देख सकते हैं।",
    alertTitleEn: "Simulated Alert: Screen sharing active",
    alertTitleHi: "डेमो अलर्ट: स्क्रीन शेयरिंग सक्रिय है",
    alertBodyEn: "Stop screen sharing before opening any banking or UPI app. Hang up if a stranger told you to install this app.",
    alertBodyHi: "किसी भी बैंकिंग ऐप को खोलने से पहले स्क्रीन शेयरिंग बंद करें।",
  },
  {
    key: "call_forwarding",
    icon: PhoneForwarded,
    titleEn: "Call forwarding check",
    titleHi: "कॉल फ़ॉरवर्डिंग जाँच",
    threatEn: "Attackers trick users into dialling forwarding codes so bank OTP calls divert to them.",
    threatHi: "स्कैमर फ़ॉरवर्डिंग कोड डायल करवाकर आपके बैंक OTP कॉल अपने नंबर पर भेज सकते हैं।",
    alertTitleEn: "Simulated Alert: Conditional forwarding detected",
    alertTitleHi: "डेमो अलर्ट: कॉल फ़ॉरवर्डिंग सक्रिय दिखी",
    alertBodyEn: "Review your phone's forwarding status manually using the steps below. Dial ##002# only if you want to cancel all forwarding.",
    alertBodyHi: "नीचे दिए गए तरीकों से अपने फ़ोन में कॉल फ़ॉरवर्डिंग स्थिति की जाँच करें।",
    manualStepsEn: [
      "Open your Phone app and dial *#21# to check unconditional call forwarding.",
      "Or go to Phone app → Settings → Calls → Call forwarding.",
      "To turn off forwarding you didn't set, contact your carrier or dial ##002#.",
    ],
    manualStepsHi: [
      "फ़ोन ऐप खोलकर *#21# डायल करें और कॉल फ़ॉरवर्डिंग स्थिति देखें।",
      "या फ़ोन ऐप → सेटिंग्स → कॉल्स → कॉल फ़ॉरवर्डिंग में जाएँ।",
      "अनचाही फ़ॉरवर्डिंग बंद करने के लिए ##002# डायल करें या ऑपरेटर से संपर्क करें।",
    ],
  },
  {
    key: "mic_camera",
    icon: Camera,
    titleEn: "Mic / camera access alert",
    titleHi: "माइक / कैमरा एक्सेस अलर्ट",
    threatEn: "Spyware or fake loan apps silently request microphone or camera access in the background.",
    threatHi: "नकली ऐप चुपचाप आपके माइक या कैमरे की अनुमति ले सकते हैं।",
    alertTitleEn: "Simulated Alert: Background mic access request",
    alertTitleHi: "डेमो अलर्ट: बैकग्राउंड माइक एक्सेस अनुरोध",
    alertBodyEn: "An unexpected app attempted to access the microphone. Review permissions manually in your phone settings.",
    alertBodyHi: "किसी अनजान ऐप ने माइक की अनुमति माँगी। फ़ोन सेटिंग्स में अनुमतियाँ जाँचें।",
    manualStepsEn: [
      "Android: Settings → Security & privacy → Privacy dashboard → Microphone / Camera.",
      "iPhone: Settings → Privacy & Security → Microphone / Camera.",
      "Revoke access for any app that does not genuinely need it.",
    ],
    manualStepsHi: [
      "Android: सेटिंग्स → सुरक्षा और गोपनीयता → गोपनीयता डैशबोर्ड → माइक / कैमरा।",
      "iPhone: सेटिंग्स → प्राइवेसी और सिक्योरिटी → माइक / कैमरा।",
      "जिन ऐप को ज़रूरत नहीं है उनकी अनुमति हटा दें।",
    ],
  },
  {
    key: "safe_payment",
    icon: CreditCard,
    titleEn: "Safe payment check",
    titleHi: "सुरक्षित भुगतान जाँच",
    threatEn: "Scammers rush UPI payments using fake urgency, refund lures, or edited QR codes.",
    threatHi: "स्कैमर जल्दबाज़ी, रिफंड या नकली QR से UPI भुगतान करवाते हैं।",
    alertTitleEn: "Simulated Alert: Pause before entering UPI PIN",
    alertTitleHi: "डेमो अलर्ट: UPI PIN डालने से पहले रुकें",
    alertBodyEn: "High-risk payment detected (simulated 84%). Match the recipient name inside your UPI app before confirming.",
    alertBodyHi: "उच्च जोखिम भुगतान संकेत (डेमो 84%)। पुष्टि से पहले UPI ऐप में असली नाम मिलाएँ।",
  },
];

interface SavedDemoAlert {
  id: string;
  feature_key: string;
  title: string;
  severity: string;
  is_demo: true;
  created_at: string;
}

export default function DeviceProtectionPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const { getIdToken } = useAuth();

  const [activeDemo, setActiveDemo] = useState<DemoCard | null>(null);
  const [demoLog, setDemoLog] = useState<SavedDemoAlert[]>([]);

  useEffect(() => {
    void fetch(`${API_BASE_URL}/demo-alerts`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: SavedDemoAlert[]) => setDemoLog(Array.isArray(rows) ? rows : []))
      .catch(() => null);
  }, []);

  const triggerDemo = async (card: DemoCard) => {
    setActiveDemo(card);
    try {
      const token = await getIdToken();
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${API_BASE_URL}/demo-alerts`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          feature_key: card.key,
          title: hi ? card.alertTitleHi : card.alertTitleEn,
          severity: "high",
        }),
      });
      if (res.ok) {
        const saved = (await res.json()) as SavedDemoAlert;
        setDemoLog((prev) => [saved, ...prev].slice(0, 15));
      }
    } catch {
      // keep simulation modal working even offline
    }
  };

  const clearLog = async () => {
    await fetch(`${API_BASE_URL}/demo-alerts`, { method: "DELETE" }).catch(() => null);
    setDemoLog([]);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={hi ? "डिवाइस सुरक्षा (सिमुलेशन)" : "Device Protection (Simulation)"}
        title={hi ? "फ़ोन सुरक्षा अलर्ट का डेमो देखें" : "Preview device-level scam alerts"}
        subtitle={
          hi
            ? "यह वेब ब्राउज़र आपके फ़ोन की निगरानी नहीं करता। ये इंटरैक्टिव कार्ड दिखाते हैं कि Android ऐप वास्तविक समय में कैसे चेतावनी देता है।"
            : "This website does not monitor your phone. Each card demonstrates what the companion Android app warns about, and every demo alert is stored separately from real analytics."
        }
      />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {DEMO_CARDS.map((card) => {
          const Icon = card.icon;
          const steps = hi ? card.manualStepsHi : card.manualStepsEn;
          return (
            <article key={card.key} className="fl-card flex flex-col justify-between gap-4 p-5">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-tint text-primary">
                    <Icon className="h-4 w-4" aria-hidden={true} />
                  </span>
                  <span className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                    DEMO
                  </span>
                </div>

                <div className="space-y-1">
                  <h2 className="font-heading text-base font-semibold text-fg">
                    {hi ? card.titleHi : card.titleEn}
                  </h2>
                  <p className="text-xs leading-relaxed text-fg-muted">
                    {hi ? card.threatHi : card.threatEn}
                  </p>
                </div>

                {steps ? (
                  <div className="rounded-lg border border-border bg-bg p-3 text-[11px] text-fg-muted">
                    <p className="mb-1.5 font-semibold text-fg">
                      {hi ? "मैनुअल जाँच के चरण:" : "Manual check steps:"}
                    </p>
                    <ol className="space-y-1">
                      {steps.map((s, i) => (
                        <li key={s}>
                          {i + 1}. {s}
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : null}
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => void triggerDemo(card)}
                  className="fl-focus-ring inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full border border-border-strong bg-surface-tint text-xs font-semibold text-primary hover:bg-primary hover:text-primary-fg"
                >
                  <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>{hi ? "डेमो देखें" : "Try demo"}</span>
                </button>
                <p className="text-center text-[10px] text-fg-muted">
                  {hi
                    ? "डेमो: लाइव सुरक्षा के लिए Android ऐप ज़रूरी है"
                    : "Demo: live protection needs the Android app"}
                </p>
              </div>
            </article>
          );
        })}
      </div>

      {/* Isolated Demo Alert Log */}
      <section className="fl-card space-y-3 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-base font-semibold text-fg">
              {hi ? "सिमुलेटेड डेमो अलर्ट लॉग (अलग संग्रहीत)" : "Simulated demo alert log (kept separate from real analytics)"}
            </h2>
            <p className="text-xs text-fg-muted">
              {hi
                ? "ये रिकॉर्ड केवल इस पेज पर दिखते हैं और वास्तविक एनालिस्ट आँकड़ों में नहीं जुड़ते।"
                : "Stored in a separate demo table so real detection counts stay accurate."}
            </p>
          </div>
          {demoLog.length > 0 ? (
            <button
              type="button"
              onClick={() => void clearLog()}
              className="fl-focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs text-fg-muted hover:text-fg"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{hi ? "साफ़ करें" : "Clear log"}</span>
            </button>
          ) : null}
        </div>
        {demoLog.length === 0 ? (
          <p className="text-xs text-fg-muted">
            {hi ? "ऊपर किसी भी 'डेमो देखें' बटन पर क्लिक करें।" : "Click any Try demo button above to preview an alert."}
          </p>
        ) : (
          <ul className="divide-y divide-border text-xs">
            {demoLog.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="flex items-center gap-2">
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-400">
                    DEMO
                  </span>
                  <span className="text-fg">{d.title}</span>
                </span>
                <span className="text-fg-muted">{new Date(d.created_at).toLocaleString("en-IN")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Simulation Alert Modal */}
      {activeDemo ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
        >
          <div className="fl-card w-full max-w-md space-y-4 border-red-500/50 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
                <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                  DEMO SIMULATION
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDemo(null)}
                aria-label="Close demo alert"
                className="fl-focus-ring flex h-8 w-8 items-center justify-center rounded-lg border border-border text-fg-muted hover:text-fg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <h3 className="font-heading text-lg font-bold text-fg">
              {hi ? activeDemo.alertTitleHi : activeDemo.alertTitleEn}
            </h3>
            <p className="text-sm leading-relaxed text-fg-muted">
              {hi ? activeDemo.alertBodyHi : activeDemo.alertBodyEn}
            </p>
            <p className="text-[11px] text-amber-300">
              {hi
                ? "डेमो: लाइव सुरक्षा के लिए Android ऐप ज़रूरी है।"
                : "Demo: live protection needs the Android app."}
            </p>
            <button
              type="button"
              onClick={() => setActiveDemo(null)}
              className="fl-focus-ring h-10 w-full rounded-full bg-primary text-xs font-semibold text-primary-fg hover:bg-primary-hover"
            >
              {hi ? "बंद करें" : "Got it"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
