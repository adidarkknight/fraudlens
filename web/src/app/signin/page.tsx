"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from "firebase/auth";
import { ArrowRight, CheckCircle2, Mail, Phone, ShieldCheck, User } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { updatePreferences } from "@/lib/api";
import { getFirebaseAuth } from "@/lib/firebase";
import { PageHeader } from "@/components/ui";

function SignInInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editMode = searchParams.get("edit") === "1";

  const { lang, setLang } = useLang();
  const hi = lang === "hi";
  const { user, profile, signInWithGoogle, getIdToken, refreshProfile, loading } = useAuth();

  const [tab, setTab] = useState<"google" | "phone">("google");
  const [phone, setPhone] = useState("+91");
  const [otp, setOtp] = useState("");
  const [confirmObj, setConfirmObj] = useState<ConfirmationResult | null>(null);
  const [demoOtpStep, setDemoOtpStep] = useState(false);
  const [demoOtpVerified, setDemoOtpVerified] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Onboarding / Profile fields
  const [displayName, setDisplayName] = useState("");
  const [city, setCity] = useState("");
  const [prefLang, setPrefLang] = useState<"en" | "hi">(lang);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName((prev) => prev || profile.display_name || user?.displayName || "");
      setCity((prev) => prev || profile.city || "");
      setPrefLang(profile.lang ?? lang);
    } else if (user?.displayName) {
      setDisplayName((prev) => prev || user.displayName || "");
    }
  }, [profile, user, lang]);

  useEffect(() => {
    return () => {
      recaptchaRef.current?.clear();
      recaptchaRef.current = null;
    };
  }, []);

  const handleGoogle = async () => {
    setBusy(true);
    setAuthMsg(null);
    const err = await signInWithGoogle();
    if (err) setAuthMsg(err);
    setBusy(false);
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    const cleaned = phone.trim();
    if (!/^\+\d{10,14}$/.test(cleaned)) {
      setAuthMsg(
        hi
          ? "कृपया देश कोड के साथ मान्य मोबाइल नंबर दर्ज करें (जैसे +919876543210)।"
          : "Enter a valid mobile number with country code (e.g. +919876543210)."
      );
      return;
    }

    const auth = getFirebaseAuth();
    if (!auth || !recaptchaContainerRef.current) {
      setDemoOtpStep(true);
      setAuthMsg(
        hi
          ? "SMS सेवा अभी चालू नहीं है। डेमो OTP प्रीव्यू: 123456 (केवल पूर्वावलोकन, सर्वर सत्र नहीं बनता)।"
          : "SMS delivery is not configured yet. Demo OTP preview: 123456 (preview only — does not create a server session)."
      );
      return;
    }

    setBusy(true);
    try {
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
          size: "invisible",
        });
      }
      const res = await signInWithPhoneNumber(auth, cleaned, recaptchaRef.current);
      setConfirmObj(res);
      setDemoOtpStep(false);
      setAuthMsg(hi ? "OTP आपके फ़ोन पर भेजा गया है।" : "OTP sent to your phone.");
    } catch {
      setDemoOtpStep(true);
      setAuthMsg(
        hi
          ? "SMS सेवा अभी उपलब्ध नहीं है। डेमो OTP प्रीव्यू: 123456 (केवल पूर्वावलोकन, सर्वर सत्र नहीं बनता)।"
          : "SMS OTP is not enabled on this project yet. Demo OTP preview: 123456 (preview only — does not create a server session)."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);

    if (demoOtpStep) {
      if (otp.trim() === "123456") {
        setDemoOtpVerified(true);
        setAuthMsg(
          hi
            ? "डेमो OTP सत्यापित हुआ (केवल पूर्वावलोकन)। स्थायी खाते के लिए Google साइन इन का उपयोग करें।"
            : "Demo OTP accepted (preview only). Use Google sign-in to save your profile and history."
        );
      } else {
        setAuthMsg(hi ? "अमान्य डेमो OTP। 123456 दर्ज करें।" : "Invalid demo OTP. Enter 123456.");
      }
      return;
    }

    if (!confirmObj) return;
    setBusy(true);
    try {
      await confirmObj.confirm(otp.trim());
      await refreshProfile();
      setConfirmObj(null);
      setOtp("");
    } catch {
      setAuthMsg(hi ? "गलत OTP। कृपया पुनः प्रयास करें।" : "Incorrect OTP. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    setLang(prefLang);

    if (!user) {
      setSavedMsg(
        hi
          ? "भाषा सहेज ली गई (डेमो पूर्वावलोकन)। नाम और शहर खाते में सहेजने के लिए Google साइन इन करें।"
          : "Language saved locally (demo preview). Sign in with Google to save your name and city to your account."
      );
      return;
    }

    const token = await getIdToken();
    if (!token) return;
    setBusy(true);
    try {
      await updatePreferences(
        {
          display_name: displayName.trim() || undefined,
          city: city.trim() || undefined,
          lang: prefLang,
        },
        token
      );
      await refreshProfile();
      setSavedMsg(hi ? "प्रोफ़ाइल सहेज ली गई।" : "Profile saved.");
      if (!editMode) {
        setTimeout(() => router.push("/"), 700);
      }
    } catch {
      setSavedMsg(hi ? "प्रोफ़ाइल सहेजी नहीं जा सकी।" : "Could not save profile right now.");
    } finally {
      setBusy(false);
    }
  };

  const showOnboarding = Boolean(user) || demoOtpVerified;

  if (loading) {
    return (
      <div className="mx-auto max-w-md px-6 py-16 text-sm text-fg-muted">
        {hi ? "लोड हो रहा है…" : "Loading…"}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-6 px-6 py-12 lg:px-8">
      <PageHeader
        eyebrow={showOnboarding ? (hi ? "आपकी प्रोफ़ाइल" : "Your Profile") : hi ? "सुरक्षित साइन इन" : "Sign In"}
        title={
          showOnboarding
            ? editMode
              ? hi
                ? "प्रोफ़ाइल अपडेट करें"
                : "Edit profile"
              : hi
              ? "अपना विवरण पूरा करें"
              : "Finish setting up your account"
            : hi
            ? "FraudLens में साइन इन करें"
            : "Sign in to FraudLens"
        }
        subtitle={
          showOnboarding
            ? hi
              ? "आपका नाम, पसंदीदा भाषा और शहर बताएं।"
              : "Tell us your name, preferred language, and city."
            : hi
            ? "हम कभी भी आपका Gmail पासवर्ड नहीं माँगते।"
            : "Continue with Google or your mobile number. We never ask for your Gmail password."
        }
      />

      {!showOnboarding ? (
        <section className="fl-card space-y-5 p-6">
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-bg p-1">
            <button
              type="button"
              onClick={() => {
                setTab("google");
                setAuthMsg(null);
              }}
              className={`fl-focus-ring flex h-9 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors ${
                tab === "google" ? "bg-surface text-fg shadow-xs" : "text-fg-muted hover:text-fg"
              }`}
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Google (Gmail)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("phone");
                setAuthMsg(null);
              }}
              className={`fl-focus-ring flex h-9 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors ${
                tab === "phone" ? "bg-surface text-fg shadow-xs" : "text-fg-muted hover:text-fg"
              }`}
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{hi ? "फ़ोन OTP" : "Phone OTP"}</span>
            </button>
          </div>

          {tab === "google" ? (
            <div className="space-y-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogle()}
                className="fl-focus-ring flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>{hi ? "Google से जारी रखें" : "Continue with Google"}</span>
              </button>
              <p className="flex items-center justify-center gap-1.5 text-center text-xs text-fg-muted">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>
                  {hi
                    ? "सुरक्षित Google साइन इन — कभी पासवर्ड नहीं माँगा जाता।"
                    : "Official Google sign-in — we never ask for your Gmail password."}
                </span>
              </p>
            </div>
          ) : !confirmObj && !demoOtpStep ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <label className="block space-y-1.5 text-xs font-medium text-fg">
                <span>{hi ? "मोबाइल नंबर" : "Mobile number"}</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919876543210"
                  required
                  className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="fl-focus-ring flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
              >
                <span>{busy ? (hi ? "भेजा जा रहा है…" : "Sending…") : hi ? "OTP भेजें" : "Send OTP"}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              {demoOtpStep ? (
                <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-400">
                  <strong>{hi ? "डेमो OTP मोड:" : "Demo OTP mode:"}</strong>{" "}
                  {hi
                    ? "SMS अभी कॉन्फ़िगर नहीं है। आगे देखने के लिए 123456 दर्ज करें।"
                    : "SMS is not configured yet. Enter 123456 to preview onboarding."}
                </div>
              ) : null}
              <label className="block space-y-1.5 text-xs font-medium text-fg">
                <span>{hi ? "6 अंकों का OTP दर्ज करें" : "Enter 6-digit OTP"}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="123456"
                  required
                  className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm tracking-widest text-fg"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="fl-focus-ring flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
              >
                <span>{hi ? "सत्यापित करें" : "Verify OTP"}</span>
              </button>
            </form>
          )}

          <div ref={recaptchaContainerRef} />

          {authMsg ? <p className="text-xs text-primary">{authMsg}</p> : null}
        </section>
      ) : (
        <form onSubmit={handleSaveProfile} className="fl-card space-y-5 p-6">
          <div className="flex items-center gap-3 border-b border-border pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-tint text-primary">
              <User className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-fg">
                {profile?.email_masked || user?.email || (demoOtpVerified ? phone : "Account")}
              </p>
              <p className="text-xs text-fg-muted">
                {demoOtpVerified && !user
                  ? hi
                    ? "डेमो OTP पूर्वावलोकन"
                    : "Demo OTP preview"
                  : hi
                  ? "सत्यापित खाता"
                  : "Signed in"}
              </p>
            </div>
          </div>

          <label className="block space-y-1.5 text-xs font-medium text-fg">
            <span>{hi ? "आपका नाम" : "Full name"}</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={hi ? "उदा. आरव वर्मा" : "e.g. Aarav Verma"}
              required
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
            />
          </label>

          <label className="block space-y-1.5 text-xs font-medium text-fg">
            <span>{hi ? "पसंदीदा भाषा" : "Preferred language"}</span>
            <select
              value={prefLang}
              onChange={(e) => setPrefLang(e.target.value === "hi" ? "hi" : "en")}
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
          </label>

          <label className="block space-y-1.5 text-xs font-medium text-fg">
            <span>{hi ? "शहर" : "City"}</span>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder={hi ? "उदा. मुंबई, दिल्ली, बेंगलुरु" : "e.g. Mumbai, Delhi, Bengaluru"}
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
            />
          </label>

          <button
            type="submit"
            disabled={busy || !displayName.trim()}
            className="fl-focus-ring flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{busy ? (hi ? "सहेजा जा रहा है…" : "Saving…") : hi ? "सहेजें" : "Save profile"}</span>
          </button>

          {savedMsg ? <p className="text-xs font-medium text-primary">{savedMsg}</p> : null}
        </form>
      )}
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-lg px-6 py-16 text-sm text-fg-muted">Loading…</div>
      }
    >
      <SignInInner />
    </Suspense>
  );
}
