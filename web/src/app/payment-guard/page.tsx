"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Fingerprint,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  Wallet,
} from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { scanMessage, type ScanResultOut } from "@/lib/api";
import { PageHeader, SeverityBadge } from "@/components/ui";

export default function PaymentGuardPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const { getIdToken } = useAuth();

  const [payee, setPayee] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResultOut | null>(null);

  // High-risk (>= 70%) guard modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [qKnowPayee, setQKnowPayee] = useState<boolean | null>(null);
  const [qRefundTrap, setQRefundTrap] = useState<boolean | null>(null);
  const [qRushedCall, setQRushedCall] = useState<boolean | null>(null);
  const [bioState, setBioState] = useState<"idle" | "checking" | "verified" | "unsupported" | "failed">("idle");
  const [manualAck, setManualAck] = useState(false);
  const [decision, setDecision] = useState<"cancelled" | "proceed_warning" | null>(null);

  const speakPayee = () => {
    if (!payee.trim() || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const msg = hi
      ? `आप ${payee.trim()} को ${amount || ""} रुपये भेजने वाले हैं। नाम और UPI ID दोबारा जांच लें।`
      : `You are about to pay ${payee.trim()}${amount ? `, rupees ${amount}` : ""}. Confirm the payee name and UPI ID.`;
    const utter = new SpeechSynthesisUtterance(msg);
    utter.lang = hi ? "hi-IN" : "en-IN";
    window.speechSynthesis.speak(utter);
  };

  const handleCheckPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payee.trim()) return;
    setBusy(true);
    setError(null);
    setDecision(null);
    setBioState("idle");
    setManualAck(false);
    setQKnowPayee(null);
    setQRefundTrap(null);
    setQRushedCall(null);

    const combinedText = [
      `Payment check to payee: ${payee.trim()}`,
      amount ? `Amount: ₹${amount}` : "",
      note.trim() ? `Message/note: ${note.trim()}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      const token = await getIdToken();
      const out = await scanMessage(combinedText, lang, token);
      setResult(out);
      if (out.total_score >= 70) {
        setModalOpen(true);
      }
    } catch {
      setError(
        hi
          ? "भुगतान जाँच अभी पूरी नहीं हो सकी। कृपया पुनः प्रयास करें।"
          : "Could not evaluate this payment right now. Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleBiometricVerify = async () => {
    if (
      typeof window === "undefined" ||
      !window.PublicKeyCredential ||
      !navigator.credentials?.create
    ) {
      setBioState("unsupported");
      return;
    }

    setBioState("checking");
    try {
      const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (!available) {
        setBioState("unsupported");
        return;
      }
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const userId = new Uint8Array(16);
      crypto.getRandomValues(userId);

      await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: "FraudLens Payment Guard" },
          user: {
            id: userId,
            name: payee.trim() || "fraudlens-user",
            displayName: "FraudLens Confirmation",
          },
          pubKeyCredParams: [{ alg: -7, type: "public-key" }],
          authenticatorSelection: {
            authenticatorAttachment: "platform",
            userVerification: "required",
          },
          timeout: 30000,
        },
      });
      setBioState("verified");
    } catch {
      setBioState("failed");
    }
  };

  const allQuestionsAnswered = qKnowPayee !== null && qRefundTrap !== null && qRushedCall !== null;
  const canConfirmProceed =
    allQuestionsAnswered && (bioState === "verified" || ((bioState === "unsupported" || bioState === "failed") && manualAck));

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={hi ? "सुरक्षित भुगतान" : "Payment Guard"}
        title={hi ? "भुगतान से पहले 70%+ जोखिम जाँच" : "Check a payment before you send money"}
        subtitle={
          hi
            ? "यदि जोखिम स्कोर 70 या उससे अधिक है, तो FraudLens आपसे हाँ/नहीं प्रश्न पूछेगा और अतिरिक्त बायोमेट्रिक पुष्टि माँगेगा।"
            : "If risk crosses 70%, Payment Guard pauses with targeted yes/no questions and requests device biometric confirmation (Face/Fingerprint)."
        }
      />

      <form onSubmit={handleCheckPayment} className="fl-card space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs font-medium text-fg">
            <span>{hi ? "प्राप्तकर्ता का नाम या UPI ID" : "Payee name or UPI ID"}</span>
            <input
              type="text"
              value={payee}
              onChange={(e) => setPayee(e.target.value)}
              placeholder={hi ? "जैसे merchant@okaxis" : "e.g. merchant@okaxis"}
              required
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-fg">
            <span>{hi ? "राशि (₹ INR)" : "Amount (₹ INR)"}</span>
            <input
              type="number"
              min="1"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="5000"
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
            />
          </label>
        </div>

        <label className="block space-y-1.5 text-xs font-medium text-fg">
          <span>{hi ? "क्यों भुगतान कर रहे हैं? (कोई SMS/लिंक/वजह पेस्ट करें)" : "Reason or accompanying SMS / link"}</span>
          <textarea
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              hi
                ? "उदा. KYC अपडेट, रिफंड पाने के लिए या किसी अनजान कॉलर के कहने पर…"
                : "Paste the SMS, WhatsApp text, or reason someone asked you to pay…"
            }
            className="fl-focus-ring w-full rounded-lg border border-border bg-bg p-3.5 text-sm text-fg"
          />
        </label>

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={busy || !payee.trim()}
            className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            <Wallet className="h-4 w-4" aria-hidden="true" />
            <span>
              {busy
                ? hi
                  ? "जाँच जारी…"
                  : "Evaluating risk…"
                : hi
                ? "भुगतान जोखिम जांचें"
                : "Check payment risk"}
            </span>
          </button>

          <button
            type="button"
            disabled={!payee.trim()}
            onClick={speakPayee}
            className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full border border-border bg-bg px-5 text-sm font-medium text-fg hover:border-border-strong disabled:opacity-50"
          >
            <Volume2 className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{hi ? "नाम बोलकर सुनें" : "Announce payee"}</span>
          </button>
        </div>
      </form>

      {error ? <p className="text-sm text-red-400">{error}</p> : null}

      {result ? (
        <section className="fl-card space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SeverityBadge level={result.level} />
              <span className="font-heading text-xl font-bold text-fg">
                {result.total_score}% {hi ? "जोखिम" : "risk"}
              </span>
            </div>
            {result.total_score >= 70 ? (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full bg-red-700 px-4 text-xs font-semibold text-white hover:bg-red-600"
              >
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{hi ? "उच्च-जोखिम पुष्टि खोलें" : "Review high-risk prompt"}</span>
              </button>
            ) : null}
          </div>

          <ul className="space-y-1.5 text-sm text-fg-muted">
            {(hi ? result.reasons_hi : result.reasons_en).map((r) => (
              <li key={r} className="flex gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{r}</span>
              </li>
            ))}
          </ul>

          <p className="text-xs text-fg-muted">
            {hi
              ? "कोई भी जाँच पूरी सुरक्षा की गारंटी नहीं दे सकती। FraudLens सीधे पैसे ट्रांसफ़र नहीं करता — यह केवल भुगतान से पहले जाँच करता है।"
              : "No check can guarantee safety. FraudLens does not initiate bank transfers itself — it checks risk before you pay in your UPI/bank app."}
          </p>
        </section>
      ) : null}

      {decision === "cancelled" ? (
        <div className="fl-card flex items-center gap-3 border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>
            {hi
              ? "समझदारी भरा फ़ैसला! यह संदिग्ध भुगतान रद्द कर दिया गया।"
              : "Smart move — you cancelled this high-risk payment. No money was sent."}
          </span>
        </div>
      ) : null}

      {decision === "proceed_warning" ? (
        <div className="fl-card flex flex-wrap items-center justify-between gap-3 border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <span>
            {hi
              ? "आपने चेतावनी स्वीकार कर ली है। यदि पैसे कटने के बाद धोखाधड़ी का शक हो तो तुरंत 1930 पर कॉल करें।"
              : "You acknowledged the warning. If this turns out to be a scam after paying, call 1930 immediately."}
          </span>
          <a
            href="tel:1930"
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-red-700 px-3.5 font-semibold text-white"
          >
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            <span>1930</span>
          </a>
        </div>
      ) : null}

      {/* >= 70% Risk Yes/No + Biometric Confirmation Modal */}
      {modalOpen && result ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="fl-card max-h-[90vh] w-full max-w-lg space-y-5 overflow-y-auto p-6 shadow-2xl">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                <span>
                  {hi ? `उच्च जोखिम चेतावनी (${result.total_score}%)` : `High-Risk Payment Warning (${result.total_score}%)`}
                </span>
              </div>
              <h2 className="font-heading text-xl font-bold text-fg">
                {hi ? "क्या आप वाकई यह भुगतान करना चाहते हैं?" : "Do you really want to make this payment?"}
              </h2>
              <p className="text-xs text-fg-muted">
                {hi
                  ? `${payee} को ${amount ? `₹${amount}` : "यह भुगतान"} करने में गंभीर स्कैम संकेत पाए गए हैं।`
                  : `Serious scam indicators were detected for paying ${payee}${amount ? ` (₹${amount})` : ""}.`}
              </p>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  label: hi
                    ? "1. क्या आप इस प्राप्तकर्ता को व्यक्तिगत रूप से जानते हैं?"
                    : "1. Do you personally know and trust this payee?",
                  val: qKnowPayee,
                  set: setQKnowPayee,
                },
                {
                  label: hi
                    ? "2. क्या आपसे पैसे पाने या रिफंड के नाम पर भुगतान/स्कैन करने को कहा गया?"
                    : "2. Were you asked to pay or scan a QR to receive money or a refund?",
                  val: qRefundTrap,
                  set: setQRefundTrap,
                },
                {
                  label: hi
                    ? "3. क्या कोई कॉल पर जल्दबाज़ी कर रहा है या स्क्रीन शेयर करने को कह रहा है?"
                    : "3. Is someone rushing you on a call or asking to share your screen?",
                  val: qRushedCall,
                  set: setQRushedCall,
                },
              ].map((q) => (
                <div key={q.label} className="flex flex-col gap-2 rounded-lg border border-border bg-bg p-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-fg">{q.label}</p>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => q.set(true)}
                      className={`fl-focus-ring h-8 rounded-md border px-3 text-xs font-medium ${
                        q.val === true ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-fg"
                      }`}
                    >
                      {hi ? "हाँ" : "Yes"}
                    </button>
                    <button
                      type="button"
                      onClick={() => q.set(false)}
                      className={`fl-focus-ring h-8 rounded-md border px-3 text-xs font-medium ${
                        q.val === false ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-fg"
                      }`}
                    >
                      {hi ? "नहीं" : "No"}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Additional Biometric Check (Real WebAuthn Platform Authenticator) */}
            <div className="space-y-2.5 rounded-lg border border-border-strong bg-surface-elevated p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-semibold text-fg">
                  <Fingerprint className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>{hi ? "अतिरिक्त बायोमेट्रिक पुष्टि (Face / Fingerprint)" : "Extra biometric check (Face / Fingerprint)"}</span>
                </span>
                {bioState === "verified" ? (
                  <span className="text-[11px] font-semibold text-emerald-400">
                    {hi ? "सत्यापित" : "Verified"}
                  </span>
                ) : null}
              </div>

              {bioState !== "verified" ? (
                <button
                  type="button"
                  disabled={!allQuestionsAnswered || bioState === "checking"}
                  onClick={() => void handleBiometricVerify()}
                  className="fl-focus-ring inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-bg text-xs font-semibold text-fg hover:bg-surface disabled:opacity-50"
                >
                  <Fingerprint className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>
                    {bioState === "checking"
                      ? hi
                        ? "सत्यापित किया जा रहा है…"
                        : "Checking device biometrics…"
                      : hi
                      ? "Face ID / फ़िंगरप्रिंट से पुष्टि करें"
                      : "Verify with Face ID / Fingerprint"}
                  </span>
                </button>
              ) : null}

              {bioState === "unsupported" || bioState === "failed" ? (
                <label className="flex items-start gap-2 pt-1 text-[11px] text-amber-300">
                  <input
                    type="checkbox"
                    checked={manualAck}
                    onChange={(e) => setManualAck(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    {hi
                      ? "इस डिवाइस/ब्राउज़र पर बायोमेट्रिक सत्यापन उपलब्ध नहीं हुआ। मैं समझता हूँ कि यह भुगतान उच्च जोखिम वाला हो सकता है।"
                      : "Device biometric verification isn't available here. I confirm I understand this payment shows high-risk signals."}
                  </span>
                </label>
              ) : null}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setDecision("cancelled");
                }}
                className="fl-focus-ring h-11 flex-1 rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
              >
                {hi ? "सुरक्षित रहें, भुगतान रद्द करें" : "Cancel payment (recommended)"}
              </button>
              <button
                type="button"
                disabled={!canConfirmProceed}
                onClick={() => {
                  setModalOpen(false);
                  setDecision("proceed_warning");
                }}
                className="fl-focus-ring h-11 rounded-full border border-red-500/50 px-4 text-xs font-semibold text-red-400 hover:bg-red-500/10 disabled:opacity-40"
              >
                {hi ? "जोखिम समझकर जारी रखें" : "I understand the risk"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
