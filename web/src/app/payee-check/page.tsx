"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { AlertTriangle, Camera, CameraOff, Upload, Volume2, Square } from "lucide-react";
import { useLang } from "@/components/providers";
import { PageHeader } from "@/components/ui";

interface ParsedUpi {
  raw: string;
  pa: string;
  pn: string;
  am: string | null;
  cu: string;
  tn: string | null;
}

function parseUpiUri(raw: string): ParsedUpi | null {
  const cleaned = raw.trim();
  if (!cleaned.toLowerCase().startsWith("upi://pay")) return null;
  try {
    const queryIndex = cleaned.indexOf("?");
    if (queryIndex === -1) return null;
    const params = new URLSearchParams(cleaned.slice(queryIndex + 1));
    const pa = params.get("pa")?.trim() ?? "";
    const pn = params.get("pn")?.trim() ?? "";
    if (!pa && !pn) return null;
    return {
      raw: cleaned,
      pa: pa || "Not listed",
      pn: pn || "No payee name in QR",
      am: params.get("am")?.trim() || null,
      cu: params.get("cu")?.trim() || "INR",
      tn: params.get("tn")?.trim() || null,
    };
  } catch {
    return null;
  }
}

export default function PayeeCheckPage() {
  const { lang } = useLang();
  const hi = lang === "hi";

  const [parsed, setParsed] = useState<ParsedUpi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [rawPaste, setRawPaste] = useState("");

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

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

  const speakDetails = useCallback(
    (info: ParsedUpi) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const text = hi
        ? `QR में नाम है ${info.pn}, UPI आईडी ${info.pa}${info.am ? `, राशि ${info.am} रुपये` : ""}। ध्यान दें: QR का नाम सत्यापित नहीं होता। PIN डालने से पहले अपने UPI ऐप में दिखने वाले नाम से मिलान करें।`
        : `QR shows payee ${info.pn}, UPI ID ${info.pa}${info.am ? `, amount ${info.am} rupees` : ""}. Warning: the QR name is unverified and must match the name shown in your UPI app before entering your PIN.`;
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
        setError(
          hi
            ? "यह QR कोड मान्य UPI भुगतान QR नहीं है।"
            : "This QR code does not contain a valid UPI payment link (upi://pay?…)."
        );
        return;
      }
      setError(null);
      setParsed(upi);
      stopCamera();
      speakDetails(upi);
    },
    [hi, speakDetails, stopCamera]
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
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
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (!code?.data) {
          setError(
            hi
              ? "इस छवि में कोई स्पष्ट QR कोड नहीं मिला।"
              : "Could not read a QR code from this image. Try a clearer crop."
          );
          return;
        }
        handleDecoded(code.data);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        hi
          ? "इस ब्राउज़र में कैमरा उपलब्ध नहीं है। कृपया QR छवि अपलोड करें।"
          : "Camera is not available here. Upload a QR screenshot instead."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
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
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const hit = jsQR(img.data, img.width, img.height);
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
      setError(
        hi
          ? "कैमरा अनुमति नहीं मिली। आप नीचे QR छवि अपलोड कर सकते हैं।"
          : "Camera permission was denied. You can upload a QR screenshot instead."
      );
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={hi ? "UPI QR जाँच" : "Payee Name Announcer"}
        title={hi ? "भुगतान से पहले QR नाम सुनें" : "Scan or upload a UPI QR before paying"}
        subtitle={
          hi
            ? "QR में छिपा प्राप्तकर्ता नाम, UPI ID और राशि देखें और बोलकर सुनें।"
            : "Decodes UPI QR codes directly in your browser (never uploaded), displays details, and speaks them aloud."
        }
      />

      {/* Always-visible warning */}
      <div className="fl-card flex items-start gap-3 border-amber-500/40 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
        <span>
          {hi
            ? "महत्वपूर्ण चेतावनी: QR कोड में लिखा नाम सत्यापित नहीं होता और बदला जा सकता है। PIN डालने से पहले इसे अपने UPI ऐप में दिखने वाले असली नाम से ज़रूर मिलाएँ।"
            : "Important warning: the payee name stored inside a QR code is unverified and can be edited. Always verify that it matches the real name shown inside your UPI app before entering your PIN."}
        </span>
      </div>

      {/* Scan / Upload Controls */}
      <section className="fl-card space-y-5 p-6">
        <div className="flex flex-wrap gap-3">
          {!scanning ? (
            <button
              type="button"
              onClick={() => void startCamera()}
              className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>{hi ? "कैमरा से स्कैन करें" : "Scan with camera"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCamera}
              className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-red-700 px-5 text-sm font-semibold text-white hover:bg-red-600"
            >
              <CameraOff className="h-4 w-4" aria-hidden="true" />
              <span>{hi ? "कैमरा बंद करें" : "Stop camera"}</span>
            </button>
          )}

          <label className="fl-focus-ring inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-border-strong bg-bg px-5 text-sm font-medium text-fg hover:bg-surface-elevated">
            <Upload className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{hi ? "QR छवि अपलोड करें" : "Upload QR image"}</span>
            <input type="file" accept="image/*" onChange={handleFileUpload} className="sr-only" />
          </label>
        </div>

        {/* Live camera preview */}
        {scanning ? (
          <div className="overflow-hidden rounded-xl border border-border bg-black">
            <video ref={videoRef} playsInline muted className="max-h-[340px] w-full object-cover" />
            <canvas ref={canvasRef} className="hidden" />
          </div>
        ) : null}

        {/* Manual upi:// link fallback */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (rawPaste.trim()) handleDecoded(rawPaste);
          }}
          className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row"
        >
          <input
            type="text"
            value={rawPaste}
            onChange={(e) => setRawPaste(e.target.value)}
            placeholder="upi://pay?pa=name@bank&pn=Shop+Name&am=250"
            className="fl-focus-ring h-10 flex-1 rounded-lg border border-border bg-bg px-3 text-xs font-mono text-fg"
          />
          <button
            type="submit"
            disabled={!rawPaste.trim()}
            className="fl-focus-ring h-10 rounded-full border border-border-strong px-4 text-xs font-semibold text-primary hover:bg-surface-tint disabled:opacity-50"
          >
            {hi ? "UPI लिंक पढ़ें" : "Parse UPI link"}
          </button>
        </form>

        {error ? <p className="text-xs text-red-400">{error}</p> : null}
      </section>

      {/* Decoded Result */}
      {parsed ? (
        <section className="fl-card space-y-4 border-border-strong p-6" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-lg font-bold text-fg">
              {hi ? "QR भुगतान विवरण" : "Decoded UPI QR details"}
            </h2>
            <button
              type="button"
              onClick={() => {
                if (speaking && typeof window !== "undefined" && "speechSynthesis" in window) {
                  window.speechSynthesis.cancel();
                  setSpeaking(false);
                } else {
                  speakDetails(parsed);
                }
              }}
              className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
            >
              {speaking ? <Square className="h-3 w-3 fill-current" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span>{speaking ? (hi ? "रोकें" : "Stop") : hi ? "फिर से सुनें" : "Speak aloud"}</span>
            </button>
          </div>

          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-bg p-4">
              <dt className="text-[11px] font-medium text-fg-muted">{hi ? "QR में नाम (असत्यापित)" : "Payee name (unverified)"}</dt>
              <dd className="mt-1 font-heading text-base font-semibold text-fg">{parsed.pn}</dd>
            </div>
            <div className="rounded-xl border border-border bg-bg p-4">
              <dt className="text-[11px] font-medium text-fg-muted">UPI ID</dt>
              <dd className="mt-1 break-all font-mono text-sm font-medium text-primary">{parsed.pa}</dd>
            </div>
            <div className="rounded-xl border border-border bg-bg p-4">
              <dt className="text-[11px] font-medium text-fg-muted">{hi ? "राशि" : "Amount"}</dt>
              <dd className="mt-1 font-heading text-base font-semibold text-fg">
                {parsed.am ? `₹${parsed.am}` : hi ? "खुद दर्ज करें" : "Not pre-filled"}
              </dd>
            </div>
          </dl>

          <p className="rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
            {hi
              ? "PIN डालने से पहले हमेशा अपने UPI ऐप में दिखने वाले सत्यापित नाम से मिलान करें।"
              : "Always confirm this matches the verified recipient name displayed inside your UPI app before entering your PIN."}
          </p>
        </section>
      ) : null}
    </div>
  );
}
