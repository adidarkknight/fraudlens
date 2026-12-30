"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Globe,
  Landmark,
  MonitorUp,
  PhoneCall,
  PhoneForwarded,
  ShieldAlert,
  ShieldCheck,
  Users,
  Volume2,
} from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { API_BASE_URL, fetchScanHistory, type ScanHistoryItem } from "@/lib/api";
import { PageHeader, SeverityBadge } from "@/components/ui";

interface IpCheckResult {
  masked_ip: string;
  ip_hash_short: string;
  is_private_or_local: boolean;
  flagged: boolean;
  report_count: number;
  risk_level: "low" | "medium" | "high";
  linked_numbers: string[];
  note: string;
}

const REMOTE_APPS = [
  "anydesk",
  "teamviewer",
  "quicksupport",
  "rustdesk",
  "ultraviewer",
  "airdroid",
  "ammyy",
  "screen share",
  "share screen",
  "screen mirror",
];

export default function ProtectionPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const { user, demoSession, isSignedIn, getIdToken } = useAuth();

  // Payee Name Announcer
  const [payeeName, setPayeeName] = useState("");
  const [payeeAmt, setPayeeAmt] = useState("");
  const [announced, setAnnounced] = useState<string | null>(null);

  // Screen Share Alert checker
  const [screenCheckText, setScreenCheckText] = useState("");
  const screenWarning = useMemo(() => {
    const q = screenCheckText.trim().toLowerCase();
    if (!q) return null;
    return REMOTE_APPS.find((k) => q.includes(k)) ?? null;
  }, [screenCheckText]);

  // IP Address Check
  const [ipInput, setIpInput] = useState("");
  const [ipResult, setIpResult] = useState<IpCheckResult | null>(null);
  const [ipLinkedNum, setIpLinkedNum] = useState("");
  const [ipBusy, setIpBusy] = useState(false);
  const [ipMsg, setIpMsg] = useState<string | null>(null);

  // Real Risk Profile computation
  const [scans, setScans] = useState<ScanHistoryItem[]>([]);
  useEffect(() => {
    if (!user) {
      setScans([]);
      return;
    }
    void getIdToken()
      .then((tok) => (tok ? fetchScanHistory(tok) : []))
      .then((rows) => setScans(rows))
      .catch(() => null);
  }, [user, getIdToken]);

  const highCount = scans.filter((s) => s.level === "high").length;
  const safetyScore = useMemo(() => {
    let score = 45;
    if (isSignedIn) score += 20;
    if (scans.length > 0) score += 15;
    if (highCount > 0) score -= Math.min(20, highCount * 5);
    return Math.max(10, Math.min(95, score));
  }, [isSignedIn, scans.length, highCount]);

  const handleAnnounce = (e: React.FormEvent) => {
    e.preventDefault();
    const p = payeeName.trim();
    if (!p) return;
    const amtText = payeeAmt.trim();
    const line = hi
      ? amtText
        ? `आप ${p} को ${amtText} रुपये भेज रहे हैं। भुगतान से पहले नाम और UPI ID दोबारा जांच लें।`
        : `आप ${p} को भुगतान कर रहे हैं। कृपया नाम दोबारा जांच लें।`
      : amtText
      ? `You are paying ${p}, rupees ${amtText}. Double check the name and UPI ID before confirming.`
      : `You are paying ${p}. Double check the payee name before confirming.`;

    setAnnounced(line);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(line);
      utter.lang = hi ? "hi-IN" : "en-IN";
      window.speechSynthesis.speak(utter);
    }
  };

  const handleCheckIp = async (targetIp?: string) => {
    setIpBusy(true);
    setIpMsg(null);
    try {
      const qs = targetIp && targetIp.trim() ? `?ip=${encodeURIComponent(targetIp.trim())}` : "";
      const res = await fetch(`${API_BASE_URL}/network/ip-check${qs}`);
      if (!res.ok) throw new Error("Invalid IP");
      setIpResult((await res.json()) as IpCheckResult);
    } catch {
      setIpMsg(hi ? "कृपया सही IPv4 या IPv6 पता दर्ज करें।" : "Please enter a valid IPv4 or IPv6 address.");
    } finally {
      setIpBusy(false);
    }
  };

  const handleReportIp = async () => {
    setIpBusy(true);
    setIpMsg(null);
    try {
      const token = await getIdToken();
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${API_BASE_URL}/network/report-ip`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          ip: ipInput.trim() || undefined,
          linked_number: ipLinkedNum.trim() || undefined,
          category: "suspicious_ip",
        }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as IpCheckResult;
      setIpResult(data);
      setIpMsg(
        hi
          ? "यह IP (मास्क व हैश रूप में) रिपोर्ट किया गया।"
          : "IP flagged (stored masked and hashed for repeat-pattern matching)."
      );
    } catch {
      setIpMsg(hi ? "IP रिपोर्ट नहीं हो सका।" : "Could not flag this IP right now.");
    } finally {
      setIpBusy(false);
    }
  };

  const suiteRows = [
    {
      name: hi ? "फ़्रॉड कॉल अलर्ट (स्पैम व स्कैम)" : "Fraud Call Alert (Spam & Scam)",
      desc: hi
        ? "अनजान नंबर और स्पैम प्रीफ़िक्स की लाइव पहचान व कॉल डायलर।"
        : "Flags reported scam numbers and spam prefixes with a caller lookup dialer.",
      web: true,
      android: true,
      href: "/call-flags",
      icon: PhoneCall,
    },
    {
      name: hi ? "कॉल फ़ॉरवर्डिंग अलर्ट" : "Call Forwarding Alert",
      desc: hi
        ? "अधिकृत USSD कोड (*#21#) से अपने फ़ोन में कॉल फ़ॉरवर्डिंग स्थिति जांचें।"
        : "Check if your calls are forwarded using your carrier's *#21# dialer code.",
      web: false,
      android: true,
      href: "tel:*%2321%23",
      external: true,
      icon: PhoneForwarded,
    },
    {
      name: hi ? "बैंकिंग फ़्रॉड अलर्ट" : "Banking Fraud Alert",
      desc: hi
        ? "नकली KYC, खाता ब्लॉक, OTP चोरी और UPI संदेशों की तुरंत जाँच।"
        : "Detects fake KYC alerts, blocked-account threats, and UPI phishing wording.",
      web: true,
      android: true,
      href: "/scan",
      icon: Landmark,
    },
    {
      name: hi ? "पेयी नाम अनाउंसर" : "Payee Name Announcer",
      desc: hi
        ? "भुगतान से पहले प्राप्तकर्ता का नाम और राशि बोलकर सुनाता है।"
        : "Speaks the payee name and amount aloud before you tap Pay.",
      web: true,
      android: true,
      href: "#payee-announcer",
      icon: Volume2,
    },
    {
      name: hi ? "स्क्रीन शेयर अलर्ट" : "Screen Share Alert",
      desc: hi
        ? "AnyDesk / TeamViewer / QuickSupport जैसे रिमोट ऐप का नाम आते ही चेतावनी।"
        : "Warns when messages mention remote-access apps like AnyDesk or QuickSupport.",
      web: true,
      android: true,
      href: "#screen-share",
      icon: MonitorUp,
    },
    {
      name: hi ? "सुरक्षित भुगतान (70%+ जाँच)" : "Secure Payments (70%+ Guard)",
      desc: hi
        ? "उच्च जोखिम भुगतान पर हाँ/नहीं प्रश्न और बायोमेट्रिक पुष्टि।"
        : "Pauses high-risk payments (>= 70%) with yes/no questions and biometric verification.",
      web: true,
      android: true,
      href: "/payment-guard",
      icon: ShieldCheck,
    },
    {
      name: hi ? "फ़्रॉड प्रोटेक्ट बडी" : "Fraud Protect Buddy",
      desc: hi
        ? "आपात स्थिति में अपने विश्वसनीय परिवार/मित्रों को तुरंत अलर्ट करें।"
        : "Keep up to 5 trusted family or friends ready for instant SOS alerts.",
      web: true,
      android: true,
      href: "/settings",
      icon: Users,
    },
    {
      name: hi ? "अनधिकृत एक्सेस व IP अलर्ट" : "Unauthorized Access & IP Alert",
      desc: hi
        ? "संदिग्ध IP पतों को मास्क कर ट्रैक करें और दोहराए जाने वाले पैटर्न पहचानें।"
        : "Tracks masked IP flags and checks repeated suspicious sources.",
      web: true,
      android: true,
      href: "#ip-tracker",
      icon: Globe,
    },
    {
      name: hi ? "जोखिम प्रोफ़ाइल" : "Risk Profile",
      desc: hi
        ? "आपकी हालिया जाँचों और खाता सुरक्षा के आधार पर पारदर्शी स्कोर।"
        : "Transparent summary derived from your real account status and recent checks.",
      web: true,
      android: true,
      href: "#risk-profile",
      icon: Activity,
    },
    {
      name: hi ? "धोखाधड़ी के शिकार?" : "Victim of a Fraud?",
      desc: hi
        ? "1930 हेल्पलाइन, आधिकारिक पोर्टल और तुरंत डाउनलोड होने वाला सबूत PDF।"
        : "Direct 1930 helpline, cybercrime.gov.in links, and downloadable evidence PDF.",
      web: true,
      android: true,
      href: "/report",
      icon: ShieldAlert,
    },
    {
      name: hi ? "सूचना केंद्र" : "Information Hub",
      desc: hi
        ? "आधिकारिक वीडियो, भारतीय समाचार, सुरक्षा गाइड और यूज़र मैनुअल।"
        : "Official safety videos, Indian scam news, guides, and the User Manual.",
      web: true,
      android: true,
      href: "/resources",
      icon: BookOpen,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={hi ? "संपूर्ण सुरक्षा" : "Protection Suite"}
        title={hi ? "सभी FraudLens सुरक्षा सुविधाएँ" : "Every FraudLens Protection Feature"}
        subtitle={
          hi
            ? "वेब पर उपलब्ध सभी इंटरैक्टिव सुरक्षा टूल और Android ऐप की क्षमताओं की स्पष्ट सूची।"
            : "Interactive safety tools running directly here, with honest labels showing what runs on Web vs Android."
        }
      />

      {/* Quick Heal-style Clean Feature Comparison Table */}
      <section className="fl-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-elevated text-xs uppercase tracking-wider text-fg-muted">
                <th className="px-5 py-3.5 font-semibold">{hi ? "सुविधा" : "Feature"}</th>
                <th className="px-4 py-3.5 text-center font-semibold">Web</th>
                <th className="px-4 py-3.5 text-center font-semibold">Android</th>
                <th className="px-5 py-3.5 text-right font-semibold">{hi ? "खोलें" : "Action"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {suiteRows.map((row) => {
                const Icon = row.icon;
                return (
                  <tr key={row.name} className="transition-colors hover:bg-surface-elevated/60">
                    <td className="px-5 py-4">
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-tint text-primary">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <p className="font-heading text-sm font-semibold text-fg">{row.name}</p>
                          <p className="mt-0.5 text-xs text-fg-muted">{row.desc}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-center">
                      {row.web ? (
                        <CheckCircle2 className="mx-auto h-5 w-5 text-primary" aria-label="Available on web" />
                      ) : (
                        <span className="text-[11px] text-fg-muted">{hi ? "डायलर" : "Dialer"}</span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-center">
                      <CheckCircle2 className="mx-auto h-5 w-5 text-primary" aria-label="Supported on Android" />
                    </td>
                    <td className="px-5 py-4 text-right">
                      {row.external ? (
                        <a
                          href={row.href}
                          className="fl-focus-ring inline-flex h-8 items-center gap-1 rounded-full border border-border-strong px-3 text-xs font-medium text-primary hover:bg-surface-tint"
                        >
                          <span>{hi ? "जांचें" : "Dial"}</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ) : (
                        <Link
                          href={row.href}
                          className="fl-focus-ring inline-flex h-8 items-center gap-1 rounded-full border border-border-strong px-3 text-xs font-medium text-primary hover:bg-surface-tint"
                        >
                          <span>{hi ? "खोलें" : "Open"}</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Interactive Tools Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Payee Name Announcer */}
        <section id="payee-announcer" className="fl-card space-y-4 p-6">
          <div className="flex items-center gap-2">
            <Volume2 className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="font-heading text-lg font-semibold text-fg">
              {hi ? "पेयी नाम अनाउंसर" : "Payee Name Announcer"}
            </h2>
          </div>
          <p className="text-xs text-fg-muted">
            {hi
              ? "UPI भुगतान से पहले नाम और राशि सुनकर पुष्टि करें।"
              : "Hear the payee name and amount spoken aloud before confirming a payment."}
          </p>
          <form onSubmit={handleAnnounce} className="space-y-3">
            <input
              type="text"
              value={payeeName}
              onChange={(e) => setPayeeName(e.target.value)}
              placeholder={hi ? "प्राप्तकर्ता का नाम या UPI ID" : "Payee name or UPI ID"}
              required
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
            />
            <input
              type="number"
              min="1"
              value={payeeAmt}
              onChange={(e) => setPayeeAmt(e.target.value)}
              placeholder={hi ? "राशि (₹, वैकल्पिक)" : "Amount in INR (optional)"}
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
            />
            <button
              type="submit"
              className="fl-focus-ring inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>{hi ? "बोलकर सुनाएँ" : "Announce aloud"}</span>
            </button>
          </form>
          {announced ? (
            <p className="rounded-lg border border-border bg-bg p-3 text-xs text-fg-muted">
              {announced}
            </p>
          ) : null}
        </section>

        {/* Screen Share Alert Checker */}
        <section id="screen-share" className="fl-card space-y-4 p-6">
          <div className="flex items-center gap-2">
            <MonitorUp className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="font-heading text-lg font-semibold text-fg">
              {hi ? "स्क्रीन शेयर अलर्ट" : "Screen Share Alert"}
            </h2>
          </div>
          <p className="text-xs text-fg-muted">
            {hi
              ? "अगर कोई अनजान व्यक्ति ऐप डाउनलोड या स्क्रीन शेयर करने को कहे, तो ऐप का नाम यहाँ जाँचें। (ब्राउज़र अपने-आप स्क्रीन शेयर रोक नहीं सकता।)"
              : "Check if a message asks you to install a remote-access app. Browsers cannot inspect other running apps; use Android for device-level alerts."}
          </p>
          <input
            type="text"
            value={screenCheckText}
            onChange={(e) => setScreenCheckText(e.target.value)}
            placeholder={hi ? "ऐप का नाम या संदेश पेस्ट करें…" : "Paste app name or message…"}
            className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
          />
          {screenWarning ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {hi
                  ? `चेतावनी: "${screenWarning}" रिमोट स्क्रीन-शेयर संकेत है। कॉल तुरंत काट दें और कोई OTP या PIN साझा न करें।`
                  : `Warning: "${screenWarning}" indicates remote screen sharing. Hang up immediately and never open banking apps while sharing your screen.`}
              </span>
            </div>
          ) : screenCheckText.trim() ? (
            <p className="text-xs text-fg-muted">
              {hi
                ? "कोई सामान्य रिमोट-एक्सेस ऐप नाम नहीं मिला, फिर भी अनजान कॉलर के कहने पर कुछ इंस्टॉल न करें।"
                : "No common remote-access keyword matched. Never install apps suggested by unknown callers."}
            </p>
          ) : null}
        </section>

        {/* IP Address Flagging & Lookup */}
        <section id="ip-tracker" className="fl-card space-y-4 p-6">
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="font-heading text-lg font-semibold text-fg">
              {hi ? "IP पता जांचें व फ़्लैग करें" : "IP Address Check & Flagging"}
            </h2>
          </div>
          <p className="text-xs text-fg-muted">
            {hi
              ? "संदिग्ध ईमेल हेडर या लिंक के IP पते की रिपोर्ट करें ताकि एक ही स्रोत बार-बार पहचान में आए।"
              : "Check or flag suspicious IP addresses (masked & hashed before storage) to spot repeat offenders."}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={ipInput}
              onChange={(e) => setIpInput(e.target.value)}
              placeholder={hi ? "IP दर्ज करें (खाली छोड़ने पर अपना IP)" : "IPv4/IPv6 (blank = your IP)"}
              className="fl-focus-ring h-10 flex-1 rounded-lg border border-border bg-bg px-3 text-sm text-fg"
            />
            <button
              type="button"
              disabled={ipBusy}
              onClick={() => void handleCheckIp(ipInput)}
              className="fl-focus-ring h-10 rounded-full bg-primary px-4 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
            >
              {hi ? "IP जांचें" : "Check IP"}
            </button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={ipLinkedNum}
              onChange={(e) => setIpLinkedNum(e.target.value)}
              placeholder={hi ? "जुड़ा हुआ नंबर (वैकल्पिक)" : "Linked phone number (optional)"}
              className="fl-focus-ring h-10 flex-1 rounded-lg border border-border bg-bg px-3 text-xs text-fg"
            />
            <button
              type="button"
              disabled={ipBusy}
              onClick={() => void handleReportIp()}
              className="fl-focus-ring h-10 rounded-full border border-red-500/40 px-4 text-xs font-semibold text-red-400 hover:bg-red-500/10 disabled:opacity-50"
            >
              {hi ? "संदिग्ध IP फ़्लैग करें" : "Flag IP"}
            </button>
          </div>
          {ipMsg ? <p className="text-xs text-primary">{ipMsg}</p> : null}
          {ipResult ? (
            <div className="space-y-2 rounded-lg border border-border-strong bg-bg p-3.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge level={ipResult.risk_level} />
                <span className="font-mono font-semibold text-fg">{ipResult.masked_ip}</span>
                <span className="text-fg-muted">
                  ({ipResult.report_count} {hi ? "रिपोर्ट" : "report(s)"})
                </span>
              </div>
              {ipResult.linked_numbers.length > 0 ? (
                <p className="text-fg-muted">
                  {hi ? "जुड़े नंबर:" : "Linked numbers:"} {ipResult.linked_numbers.join(", ")}
                </p>
              ) : null}
              <p className="text-[11px] text-fg-muted">{ipResult.note}</p>
            </div>
          ) : null}
        </section>

        {/* Honest Risk Profile */}
        <section id="risk-profile" className="fl-card space-y-4 p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="font-heading text-lg font-semibold text-fg">
                {hi ? "आपकी जोखिम प्रोफ़ाइल" : "Your Risk Profile"}
              </h2>
            </div>
            <span className="font-heading text-2xl font-bold text-primary">{safetyScore}/100</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-bg">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${safetyScore}%` }}
            />
          </div>
          <ul className="space-y-2 text-xs text-fg-muted">
            <li>
              • {hi ? "खाता स्थिति:" : "Account status:"}{" "}
              <strong className="text-fg">
                {user
                  ? hi
                    ? "साइन इन"
                    : "Signed in"
                  : demoSession
                  ? hi
                    ? "डेमो प्रीव्यू"
                    : "Demo preview"
                  : hi
                  ? "साइन इन नहीं"
                  : "Not signed in"}
              </strong>
            </li>
            <li>
              • {hi ? "सहेजी गई जाँचें:" : "Saved scans:"}{" "}
              <strong className="text-fg">{scans.length}</strong>{" "}
              ({highCount} {hi ? "उच्च जोखिम" : "high risk"})
            </li>
            <li>
              •{" "}
              <Link href="/settings" className="text-primary hover:underline">
                {hi
                  ? "फ़्रॉड प्रोटेक्ट बडी जोड़ें या अनुमतियाँ अपडेट करें →"
                  : "Add a Fraud Protect Buddy or review permissions →"}
              </Link>
            </li>
          </ul>
          <p className="text-[11px] text-fg-muted">
            {hi
              ? "यह स्कोर केवल आपकी वर्तमान सेटिंग्स पर आधारित है — पूर्ण सुरक्षा की गारंटी नहीं देता।"
              : "Computed strictly from your current account state and checks. No score guarantees complete safety."}
          </p>
        </section>
      </div>
    </div>
  );
}
