"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Fingerprint,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Square,
  Upload,
  Volume2,
  Wallet,
} from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { scanMessage, type ScanResultOut } from "@/lib/api";
import { PageHeader, SeverityBadge } from "@/components/ui";

interface ParsedUpi {
  pa: string;
  pn: string;
  am: string | null;
  tn: string | null;
}

function parseUpiUri(raw: string): ParsedUpi | null {
  const cleaned = raw.trim();
  if (!cleaned.toLowerCase().startsWith("upi://pay")) return null;
  try {
    const qIdx = cleaned.indexOf("?");
    if (qIdx === -1) return null;
    const params = new URLSearchParams(cleaned.slice(qIdx + 1));
    const pa = params.get("pa")?.trim() ?? "";
    const pn = params.get("pn")?.trim() ?? "";
    if (!pa && !pn) return null;
    return {
      pa: pa || "Not listed",
      pn: pn || "No name in QR",
      am: params.get("am")?.trim() || null,
      tn: params.get("tn")?.trim() || null,
    };
  } catch {
    return null;
  }
}

export default function PaymentGuardPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const { getIdToken } = useAuth();

  // QR scanner / announcer state
  const [parsedQr, setParsedQr] = useState<ParsedUpi | null>(null);
  const [qrInput, setQrInput] = useState("");
  const [qrError, setQrError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  // Payment risk form state
  const [payee, setPayee] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResultOut | null>(null);

  // >= 70% high-risk modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [qKnowPayee, setQKnowPayee] = useState<boolean | null>(null);
  const [qRefundTrap, setQRefundTrap] = useState<boolean | null>(null);
  const [qRushedCall, setQRushedCall] = useState<boolean | null>(null);
  const [bioState, setBioState] = useState<"idle" | "checking" | "verified" | "unsupported" | "failed">("idle");
  const [decision, setDecision] = useState<"cancelled" | "proceed_warning" | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const upi = params.get("upi")?.trim();
    const mode = params.get("mode")?.trim();
    if (upi) setPayee(upi);
    if (mode === "qr") {
      const el = document.getElementById("payment-guard-qr");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const speakPayee = useCallback(
    (name: string, amt?: string | null, upiId?: string | null) => {
      if (!name.trim() || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const text = hi
        ? `नाम: ${name}${upiId ? `, UPI आईडी: ${upiId}` : ""}${amt ? `, राशि: ${amt} रुपये` : ""}। PIN डालने से पहले UPI ऐप में असली नाम मिलाएँ।`
        : `Payee: ${name}${upiId ? `, UPI ID: ${upiId}` : ""}${amt ? `, amount ${amt} rupees` : ""}. Match the verified name inside your UPI app before entering your PIN.`;
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = hi ? "hi-IN" : "en-IN";
      utter.onstart = () => setSpeaking(true);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    },
    [hi]
  );

  const handleDecoded = useCallback(
    (data: string) => {
      const upi = parseUpiUri(data);
      if (!upi) {
        setQrError(hi ? "मान्य UPI QR लिंक नहीं मिला।" : "Not a valid UPI payment QR (upi://pay?…).");
        return;
      }
      setQrError(null);
      setParsedQr(upi);
      setPayee(upi.pa !== "Not listed" ? upi.pa : upi.pn);
      if (upi.am) setAmount(upi.am);
      if (upi.tn) setNote(upi.tn);
      stopCamera();
      speakPayee(upi.pn, upi.am, upi.pa);
    },
    [hi, speakPayee, stopCamera]
  );

  const handleQrFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
        if (!code?.data) {
          setQrError(hi ? "छवि में स्पष्ट QR नहीं मिला।" : "No QR code detected in this image.");
          return;
        }
        handleDecoded(code.data);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const startCamera = async () => {
    setQrError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setQrError(hi ? "कैमरा उपलब्ध नहीं है — QR छवि अपलोड करें।" : "Camera unavailable. Upload a QR image instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setScanning(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const tick = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !streamRef.current) return;
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const hit = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
            if (hit?.data) {
              handleDecoded(hit.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      stopCamera();
      setQrError(hi ? "कैमरा अनुमति नहीं मिली।" : "Camera permission denied.");
    }
  };

  const handleCheckPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payee.trim()) return;
    setBusy(true);
    setError(null);
    setDecision(null);
    setBioState("idle");
    setQKnowPayee(null);
    setQRefundTrap(null);
    setQRushedCall(null);

    const combinedText = [
      `Payment check to payee: ${payee.trim()}`,
      parsedQr ? `QR payee name: ${parsedQr.pn}` : "",
      amount ? `Amount: ₹${amount}` : "",
      note.trim() ? `Message/note: ${note.trim()}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      const token = await getIdToken();
      const out = await scanMessage(combinedText, lang, token);
      setResult(out);
      if (out.total_score >= 70) setModalOpen(true);
    } catch {
      setError(hi ? "भुगतान जाँच अभी पूरी नहीं हो सकी।" : "Could not check this payment right now.");
    } finally {
      setBusy(false);
    }
  };

  const handleBiometricVerify = async () => {
    if (typeof window === "undefined" || !window.PublicKeyCredential || !navigator.credentials?.create) {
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
      const userId = new Uint8Array(16);
      crypto.getRandomValues(challenge);
      crypto.getRandomValues(userId);

      await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: "FraudLens Payment Guard" },
          user: { id: userId, name: payee.trim() || "fraudlens-user", displayName: "FraudLens Confirmation" },
          pubKeyCredParams: [{ alg: -7, type: "public-key" }],
          authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
          timeout: 30000,
        },
      });
      setBioState("verified");
    } catch {
      setBioState("failed");
    }
  };

  const allAnswered = qKnowPayee !== null && qRefundTrap !== null && qRushedCall !== null;
  const canProceed = allAnswered && bioState === "verified";

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={hi ? "सुरक्षित UPI भुगतान" : "Payment Guard"}
        title={hi ? "QR सुनें और भुगतान जोखिम जांचें" : "Verify payee & check payment risk"}
        subtitle={
          hi
            ? "UPI QR स्कैन/अपलोड करें (ब्राउज़र में स्थानीय जाँच), नाम सुनें, और 70%+ जोखिम पर सुरक्षा पुष्टि पाएँ।"
            : "Scan or upload a UPI QR locally, hear the payee name, and run a risk check with a 70%+ safety brake before paying."
        }
      />

      {/* UPI QR Scan / Upload */}
      <section id="payment-guard-qr" className="fl-card scroll-mt-20 space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2.5">
            {!scanning ? (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="fl-focus-ring inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>{hi ? "QR स्कैन करें" : "Scan QR"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="fl-focus-ring inline-flex h-10 items-center gap-2 rounded-full bg-red-700 px-4 text-xs font-semibold text-white hover:bg-red-600"
              >
                <CameraOff className="h-4 w-4" aria-hidden="true" />
                <span>{hi ? "रोकें" : "Stop camera"}</span>
              </button>
            )}

            <label className="fl-focus-ring inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-border-strong bg-bg px-4 text-xs font-medium text-fg hover:bg-surface-elevated">
              <Upload className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{hi ? "QR अपलोड करें" : "Upload QR"}</span>
              <input type="file" accept="image/*" onChange={handleQrFile} className="sr-only" />
            </label>
          </div>

          <span className="flex items-center gap-1.5 text-[11px] text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
            {hi ? "QR नाम असत्यापित होता है — UPI ऐप में मिलाएँ" : "QR names are unverified — match in your UPI app"}
          </span>
        </div>

        {scanning ? (
          <div className="overflow-hidden rounded-xl border border-border bg-black">
            <video ref={videoRef} playsInline muted className="max-h-[300px] w-full object-cover" />
            <canvas ref={canvasRef} className="hidden" />
          </div>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (qrInput.trim()) handleDecoded(qrInput);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
            placeholder="upi://pay?pa=name@bank&pn=Merchant&am=250"
            className="fl-focus-ring h-9 flex-1 rounded-lg border border-border bg-bg px-3 font-mono text-xs text-fg"
          />
          <button
            type="submit"
            disabled={!qrInput.trim()}
            className="fl-focus-ring h-9 rounded-full border border-border-strong px-4 text-xs font-semibold text-primary hover:bg-surface-tint disabled:opacity-50"
          >
            {hi ? "QR पढ़ें" : "Parse UPI"}
          </button>
        </form>

        {qrError ? <p className="text-xs text-red-400">{qrError}</p> : null}

        {parsedQr ? (
          <dl className="grid gap-2.5 border-t border-border pt-4 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-bg p-3">
              <dt className="text-[11px] text-fg-muted">{hi ? "QR नाम (असत्यापित)" : "QR name (unverified)"}</dt>
              <dd className="mt-0.5 text-sm font-semibold text-fg">{parsedQr.pn}</dd>
            </div>
            <div className="rounded-lg border border-border bg-bg p-3">
              <dt className="text-[11px] text-fg-muted">UPI ID</dt>
              <dd className="mt-0.5 break-all font-mono text-xs font-medium text-primary">{parsedQr.pa}</dd>
            </div>
            <div className="rounded-lg border border-border bg-bg p-3">
              <dt className="text-[11px] text-fg-muted">{hi ? "राशि" : "Amount"}</dt>
              <dd className="mt-0.5 text-sm font-semibold text-fg">
                {parsedQr.am ? `₹${parsedQr.am}` : hi ? "खुद दर्ज करें" : "Not set"}
              </dd>
            </div>
          </dl>
        ) : null}
      </section>

      {/* Risk Check Form */}
      <form onSubmit={handleCheckPayment} className="fl-card space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs font-medium text-fg">
            <span>{hi ? "प्राप्तकर्ता या UPI ID" : "Payee name or UPI ID"}</span>
            <input
              type="text"
              value={payee}
              onChange={(e) => setPayee(e.target.value)}
              placeholder="merchant@okaxis"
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
          <span>{hi ? "संदेश / लिंक / कारण" : "Message, link, or reason"}</span>
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={hi ? "SMS, WhatsApp संदेश या भुगतान का कारण पेस्ट करें…" : "Paste accompanying SMS, link, or reason…"}
            className="fl-focus-ring w-full rounded-lg border border-border bg-bg p-3.5 text-sm text-fg"
          />
        </label>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="submit"
            disabled={busy || !payee.trim()}
            className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            <Wallet className="h-4 w-4" aria-hidden="true" />
            <span>{busy ? (hi ? "जाँच जारी…" : "Checking…") : hi ? "जोखिम जांचें" : "Check payment risk"}</span>
          </button>

          <button
            type="button"
            disabled={!payee.trim() && !parsedQr}
            onClick={() => {
              if (speaking) stopSpeech();
              else speakPayee(parsedQr?.pn || payee, amount || parsedQr?.am, parsedQr?.pa || null);
            }}
            className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full border border-border bg-bg px-5 text-sm font-medium text-fg hover:border-border-strong disabled:opacity-50"
          >
            {speaking ? <Square className="h-3.5 w-3.5 fill-current text-primary" /> : <Volume2 className="h-4 w-4 text-primary" />}
            <span>{speaking ? (hi ? "रोकें" : "Stop") : hi ? "नाम बोलकर सुनें" : "Announce payee"}</span>
          </button>
        </div>
      </form>

      {error ? <p className="text-sm text-red-400">{error}</p> : null}

      {result ? (
        <section className="fl-card space-y-3 p-6">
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
                <span>{hi ? "चेतावनी खोलें" : "Review warning"}</span>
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
              ? "कोई भी जाँच पूरी सुरक्षा की गारंटी नहीं दे सकती। FraudLens पैसे ट्रांसफ़र नहीं करता।"
              : "No check can guarantee safety. FraudLens never initiates transfers."}
          </p>
        </section>
      ) : null}

      {decision === "cancelled" ? (
        <div className="fl-card flex items-center gap-3 border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{hi ? "सुरक्षित फ़ैसला — भुगतान रद्द किया गया।" : "Payment cancelled — no money was sent."}</span>
        </div>
      ) : null}

      {decision === "proceed_warning" ? (
        <div className="fl-card flex flex-wrap items-center justify-between gap-3 border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <span>{hi ? "धोखाधड़ी का शक होने पर तुरंत 1930 पर कॉल करें।" : "If this turns out to be fraud, call 1930 immediately."}</span>
          <a href="tel:1930" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-red-700 px-3.5 font-semibold text-white">
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            <span>1930</span>
          </a>
        </div>
      ) : null}

      {/* >= 70% High-Risk Modal */}
      {modalOpen && result ? (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="fl-card max-h-[90vh] w-full max-w-lg space-y-5 overflow-y-auto p-6 shadow-2xl">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                <span>{hi ? `उच्च जोखिम (${result.total_score}%)` : `High-Risk Payment (${result.total_score}%)`}</span>
              </div>
              <h2 className="font-heading text-xl font-bold text-fg">
                {hi ? "क्या आप वाकई यह भुगतान करना चाहते हैं?" : "Do you want to make this payment?"}
              </h2>
            </div>

            <div className="space-y-2.5">
              {[
                { label: hi ? "1. क्या आप प्राप्तकर्ता को व्यक्तिगत रूप से जानते हैं?" : "1. Do you personally know this payee?", val: qKnowPayee, set: setQKnowPayee },
                { label: hi ? "2. क्या रिफंड या पैसे पाने के नाम पर भुगतान को कहा गया?" : "2. Were you asked to pay/scan to receive money or a refund?", val: qRefundTrap, set: setQRefundTrap },
                { label: hi ? "3. क्या कॉल पर जल्दबाज़ी या स्क्रीन शेयर की बात हुई?" : "3. Is someone rushing you on a call or asking to share your screen?", val: qRushedCall, set: setQRushedCall },
              ].map((q) => (
                <div key={q.label} className="flex flex-col gap-2 rounded-lg border border-border bg-bg p-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-fg">{q.label}</p>
                  <div className="flex shrink-0 gap-1.5">
                    <button type="button" onClick={() => q.set(true)} className={`fl-focus-ring h-8 rounded-md border px-3 text-xs font-medium ${q.val === true ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-fg"}`}>
                      {hi ? "हाँ" : "Yes"}
                    </button>
                    <button type="button" onClick={() => q.set(false)} className={`fl-focus-ring h-8 rounded-md border px-3 text-xs font-medium ${q.val === false ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-fg"}`}>
                      {hi ? "नहीं" : "No"}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2 rounded-lg border border-border-strong bg-surface-elevated p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-fg">
                <span className="flex items-center gap-2">
                  <Fingerprint className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>{hi ? "बायोमेट्रिक पुष्टि" : "Biometric verification"}</span>
                </span>
                {bioState === "verified" ? <span className="text-emerald-400">{hi ? "सत्यापित" : "Verified"}</span> : null}
              </div>

              {bioState !== "verified" ? (
                <button
                  type="button"
                  disabled={!allAnswered || bioState === "checking"}
                  onClick={() => void handleBiometricVerify()}
                  className="fl-focus-ring inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-bg text-xs font-semibold text-fg hover:bg-surface disabled:opacity-50"
                >
                  <Fingerprint className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>{bioState === "checking" ? (hi ? "जाँच जारी…" : "Checking…") : hi ? "Face ID / फ़िंगरप्रिंट" : "Verify with Face ID / Fingerprint"}</span>
                </button>
              ) : null}

              {bioState === "unsupported" || bioState === "failed" ? (
                <p role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-300">
                  {bioState === "unsupported"
                    ? hi
                      ? "इस डिवाइस पर बायोमेट्रिक प्रमाणक उपलब्ध नहीं है — भुगतान रद्द करने की सलाह है।"
                      : "No platform biometric authenticator available on this device. Cancelling is strongly recommended."
                    : hi
                    ? "बायोमेट्रिक सत्यापन विफल रहा।"
                    : "Biometric verification did not succeed."}
                </p>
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
                {hi ? "भुगतान रद्द करें" : "Cancel payment"}
              </button>
              <button
                type="button"
                disabled={!canProceed}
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
