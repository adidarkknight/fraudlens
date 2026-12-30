"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from "firebase/auth";
import {
  ArrowRight,
  CheckCircle2,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
  Users,
} from "lucide-react";
import { formatAuthError, useAuth, useLang } from "@/components/providers";
import { updatePreferences } from "@/lib/api";
import { getFirebaseAuth } from "@/lib/firebase";
import { PageHeader } from "@/components/ui";

type AuthTab = "mobile" | "gmail" | "social" | "create";

function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  if (/^\+\d{10,14}$/.test(digits)) return digits;
  const onlyDigits = digits.replace(/\D/g, "");
  if (/^\d{10}$/.test(onlyDigits)) return `+91${onlyDigits}`;
  if (/^91\d{10}$/.test(onlyDigits)) return `+${onlyDigits}`;
  return null;
}

function SignInInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editMode = searchParams.get("edit") === "1";

  const { lang, setLang } = useLang();
  const hi = lang === "hi";
  const {
    user,
    profile,
    demoSession,
    isSignedIn,
    signInWithGoogle,
    setDemoSession,
    getIdToken,
    refreshProfile,
    loading,
  } = useAuth();

  const [tab, setTab] = useState<AuthTab>("mobile");
  const [nameInput, setNameInput] = useState("");
  const [contactInput, setContactInput] = useState("");
  const [createCity, setCreateCity] = useState("");
  const [pendingPhone, setPendingPhone] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [confirmObj, setConfirmObj] = useState<ConfirmationResult | null>(null);
  const [demoOtpStep, setDemoOtpStep] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [is127, setIs127] = useState(false);
  const [busy, setBusy] = useState(false);

  // Profile editor fields
  const [displayName, setDisplayName] = useState("");
  const [city, setCity] = useState("");
  const [prefLang, setPrefLang] = useState<"en" | "hi">(lang);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    setIs127(window.location.hostname === "127.0.0.1");
  }, []);

  useEffect(() => {
    if (profile) {
      setDisplayName((prev) => prev || profile.display_name || user?.displayName || "");
      setCity((prev) => prev || profile.city || "");
      setPrefLang(profile.lang ?? lang);
    } else if (demoSession) {
      setDisplayName((prev) => prev || demoSession.display_name);
      setCity((prev) => prev || demoSession.city || "");
      setPrefLang(demoSession.lang ?? lang);
    } else if (user?.displayName) {
      setDisplayName((prev) => prev || user.displayName || "");
    }
  }, [profile, demoSession, user, lang]);

  useEffect(() => {
    return () => {
      recaptchaRef.current?.clear();
      recaptchaRef.current = null;
    };
  }, []);

  const handleGoogleSignIn = async (loginHint?: string) => {
    setBusy(true);
    setAuthMsg(null);
    const err = await signInWithGoogle({
      loginHint,
      preferredName: nameInput.trim() || undefined,
    });
    if (err) setAuthMsg(err);
    else if (nameInput.trim()) setDisplayName(nameInput.trim());
    setBusy(false);
  };

  const startPhoneOtp = async (phoneRaw: string) => {
    const e164 = normalizeIndianPhone(phoneRaw);
    if (!e164) {
      setAuthMsg(
        hi
          ? "कृपया 10 अंकों का मोबाइल नंबर दर्ज करें (जैसे 9876543210)।"
          : "Please enter a valid 10-digit mobile number (e.g. 9876543210)."
      );
      return;
    }
    setPendingPhone(e164);

    const auth = getFirebaseAuth();
    if (!auth || !recaptchaContainerRef.current || window.location.hostname === "127.0.0.1") {
      setDemoOtpStep(true);
      setAuthMsg(
        hi
          ? "SMS OTP अभी सक्रिय नहीं है। डेमो OTP 123456 दर्ज करके प्रीव्यू प्रोफ़ाइल से साइन इन करें।"
          : "SMS OTP isn't active here yet. Enter demo OTP 123456 to continue with a preview profile."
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
      const res = await signInWithPhoneNumber(auth, e164, recaptchaRef.current);
      setConfirmObj(res);
      setDemoOtpStep(false);
      setAuthMsg(hi ? `${e164} पर OTP भेजा गया।` : `OTP sent to ${e164}.`);
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code ?? "")
          : "";
      if (
        code === "auth/operation-not-allowed" ||
        code === "auth/billing-not-enabled" ||
        code === "auth/invalid-app-credential" ||
        code === "auth/unauthorized-domain" ||
        code === "auth/captcha-check-failed"
      ) {
        setDemoOtpStep(true);
        setAuthMsg(
          hi
            ? "SMS OTP अभी कॉन्फ़िगर नहीं है। डेमो OTP 123456 दर्ज करके प्रोफ़ाइल प्रीव्यू के साथ साइन इन करें।"
            : "SMS OTP is not enabled yet. Enter demo OTP 123456 to sign in with a local preview profile."
        );
      } else {
        setAuthMsg(formatAuthError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    const contact = contactInput.trim();
    if (!nameInput.trim() && (tab === "mobile" || tab === "create")) {
      setAuthMsg(hi ? "कृपया अपना नाम दर्ज करें।" : "Please enter your name.");
      return;
    }
    if (contact.includes("@")) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
        setAuthMsg(hi ? "कृपया सही Gmail / ईमेल पता दर्ज करें।" : "Enter a valid Gmail address.");
        return;
      }
      await handleGoogleSignIn(contact);
      return;
    }
    await startPhoneOtp(contact);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);

    if (demoOtpStep) {
      if (otp.trim() === "123456") {
        setDemoSession({
          display_name: nameInput.trim() || (hi ? "उपयोगकर्ता" : "User"),
          phone: pendingPhone,
          email: null,
          city: createCity.trim() || null,
          lang,
          isDemo: true,
        });
        setDisplayName(nameInput.trim() || (hi ? "उपयोगकर्ता" : "User"));
        if (createCity.trim()) setCity(createCity.trim());
        setDemoOtpStep(false);
        setOtp("");
      } else {
        setAuthMsg(hi ? "गलत डेमो OTP। 123456 दर्ज करें।" : "Invalid demo OTP. Enter 123456.");
      }
      return;
    }

    if (!confirmObj) return;
    setBusy(true);
    try {
      const cred = await confirmObj.confirm(otp.trim());
      const token = await cred.user.getIdToken();
      if (nameInput.trim() || createCity.trim()) {
        await updatePreferences(
          {
            display_name: nameInput.trim() || undefined,
            city: createCity.trim() || undefined,
          },
          token
        ).catch(() => null);
      }
      await refreshProfile();
      setConfirmObj(null);
      setOtp("");
    } catch (err) {
      setAuthMsg(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    setLang(prefLang);

    if (!user && demoSession) {
      setDemoSession({
        ...demoSession,
        display_name: displayName.trim() || demoSession.display_name,
        city: city.trim() || null,
        lang: prefLang,
      });
      setSavedMsg(hi ? "प्रोफ़ाइल सहेजी गई (डेमो प्रीव्यू)।" : "Profile saved (demo preview).");
      if (!editMode) setTimeout(() => router.push("/"), 600);
      return;
    }

    if (!user) return;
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
      if (!editMode) setTimeout(() => router.push("/"), 600);
    } catch {
      setSavedMsg(hi ? "प्रोफ़ाइल सहेजी नहीं जा सकी।" : "Could not save profile right now.");
    } finally {
      setBusy(false);
    }
  };

  const inOtpStep = Boolean(confirmObj || demoOtpStep);
  const showProfileForm = isSignedIn && !inOtpStep;

  const tabs: { id: AuthTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "mobile", label: hi ? "मोबाइल OTP" : "Mobile OTP", icon: Phone },
    { id: "gmail", label: hi ? "Gmail / Google" : "Gmail / Google", icon: Mail },
    { id: "social", label: hi ? "सोशल प्रोफ़ाइल" : "Social", icon: Users },
    { id: "create", label: hi ? "नया खाता" : "Create account", icon: UserPlus },
  ];

  if (loading) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-sm text-fg-muted">
        {hi ? "लोड हो रहा है…" : "Loading…"}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-6 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow={
          showProfileForm ? (hi ? "आपकी प्रोफ़ाइल" : "Your Profile") : hi ? "खाता पहुँच" : "Account"
        }
        title={
          showProfileForm
            ? editMode
              ? hi
                ? "प्रोफ़ाइल अपडेट करें"
                : "Edit profile"
              : hi
              ? "अपनी प्रोफ़ाइल पूरी करें"
              : "Complete your profile"
            : inOtpStep
            ? hi
              ? "OTP सत्यापित करें"
              : "Verify OTP"
            : hi
            ? "FraudLens में साइन इन या नया खाता बनाएँ"
            : "Sign in or create your account"
        }
        subtitle={
          showProfileForm
            ? hi
              ? "नाम, भाषा, शहर सहेजें या दूसरा Google खाता चुनें।"
              : "Update your name, language, city, or switch Google accounts."
            : hi
            ? "मोबाइल नंबर, Gmail, Google या सोशल प्रोफ़ाइल में से चुनें। हम कभी Gmail पासवर्ड नहीं माँगते।"
            : "Choose Mobile OTP, Gmail/Google, or Social sign-in. We never ask for your Gmail password."
        }
      />

      {is127 && !showProfileForm ? (
        <div className="fl-card flex flex-wrap items-center justify-between gap-3 border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-300">
          <span>
            {hi
              ? "Google साइन इन के लिए कृपया localhost:3000 खोलें।"
              : "For Google sign-in, open this app on localhost:3000 instead of 127.0.0.1."}
          </span>
          <a
            href={`http://localhost:3000/signin${searchParams.toString() ? `?${searchParams.toString()}` : ""}`}
            className="fl-focus-ring inline-flex h-8 shrink-0 items-center rounded-full bg-amber-500 px-3 font-semibold text-black hover:bg-amber-400"
          >
            {hi ? "localhost खोलें" : "Switch to localhost"}
          </a>
        </div>
      ) : null}

      {!showProfileForm ? (
        <section className="fl-card overflow-hidden">
          {!inOtpStep ? (
            <>
              {/* Clean Quick Heal-inspired Tabs */}
              <div className="grid grid-cols-2 border-b border-border bg-surface-elevated sm:grid-cols-4">
                {tabs.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTab(item.id);
                        setAuthMsg(null);
                      }}
                      className={`fl-focus-ring flex h-12 items-center justify-center gap-1.5 border-b-2 px-2 text-xs font-medium transition-colors ${
                        active
                          ? "border-primary bg-surface text-primary"
                          : "border-transparent text-fg-muted hover:text-fg"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-5 p-6">
                {(tab === "mobile" || tab === "create") && (
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <label className="block space-y-1.5 text-xs font-medium text-fg">
                      <span>{hi ? "पूरा नाम" : "Full name"}</span>
                      <input
                        type="text"
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        placeholder={hi ? "उदा. आरव वर्मा" : "e.g. Aarav Verma"}
                        required
                        className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
                      />
                    </label>

                    <label className="block space-y-1.5 text-xs font-medium text-fg">
                      <span>
                        {tab === "create"
                          ? hi
                            ? "मोबाइल नंबर या Gmail पता"
                            : "Mobile number or Gmail address"
                          : hi
                          ? "मोबाइल नंबर"
                          : "Mobile number"}
                      </span>
                      <input
                        type="text"
                        value={contactInput}
                        onChange={(e) => setContactInput(e.target.value)}
                        placeholder={
                          tab === "create"
                            ? "9876543210 or you@gmail.com"
                            : "9876543210 or +919876543210"
                        }
                        required
                        className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
                      />
                    </label>

                    {tab === "create" ? (
                      <label className="block space-y-1.5 text-xs font-medium text-fg">
                        <span>{hi ? "शहर (वैकल्पिक)" : "City (optional)"}</span>
                        <input
                          type="text"
                          value={createCity}
                          onChange={(e) => setCreateCity(e.target.value)}
                          placeholder={hi ? "मुंबई, दिल्ली, बेंगलुरु…" : "Mumbai, Delhi, Bengaluru…"}
                          className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
                        />
                      </label>
                    ) : null}

                    <button
                      type="submit"
                      disabled={busy}
                      className="fl-focus-ring flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
                    >
                      <span>
                        {tab === "create"
                          ? hi
                            ? "खाता बनाएँ"
                            : "Create account"
                          : hi
                          ? "OTP भेजें"
                          : "Request OTP"}
                      </span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </form>
                )}

                {tab === "gmail" && (
                  <div className="space-y-4">
                    <label className="block space-y-1.5 text-xs font-medium text-fg">
                      <span>{hi ? "Gmail पता (वैकल्पिक)" : "Gmail address (optional hint)"}</span>
                      <input
                        type="email"
                        value={contactInput}
                        onChange={(e) => setContactInput(e.target.value)}
                        placeholder="you@gmail.com"
                        className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm text-fg"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleGoogleSignIn(contactInput.trim() || undefined)}
                      className="fl-focus-ring flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
                    >
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      <span>{hi ? "Google / Gmail से जारी रखें" : "Continue with Google / Gmail"}</span>
                    </button>
                    <p className="text-center text-xs text-fg-muted">
                      {hi
                        ? "Google खाता चुनें या बदलें — पासवर्ड कभी नहीं माँगा जाता।"
                        : "Pick or switch any Google account safely via the official popup."}
                    </p>
                  </div>
                )}

                {tab === "social" && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleGoogleSignIn()}
                      className="fl-focus-ring flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
                    >
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      <span>{hi ? "Google प्रोफ़ाइल से साइन इन" : "Continue with Google"}</span>
                    </button>
                    <div className="rounded-lg border border-border bg-bg p-3 text-xs text-fg-muted">
                      {hi
                        ? "Apple / GitHub सोशल साइन इन अभी इस प्रोजेक्ट पर सक्षम नहीं हैं। कृपया अभी Google या मोबाइल OTP का उपयोग करें।"
                        : "Apple / GitHub social providers are not enabled on this project yet. Use Google or Mobile OTP today."}
                    </div>
                  </div>
                )}

                {tab !== "gmail" && tab !== "social" ? (
                  <>
                    <div className="flex items-center gap-3">
                      <div className="h-px flex-1 bg-border" />
                      <span className="text-xs text-fg-muted">{hi ? "या" : "or"}</span>
                      <div className="h-px flex-1 bg-border" />
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleGoogleSignIn()}
                      className="fl-focus-ring flex h-11 w-full items-center justify-center gap-2 rounded-full border border-border-strong bg-bg px-6 text-sm font-semibold text-fg hover:bg-surface-elevated disabled:opacity-50"
                    >
                      <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span>{hi ? "Gmail से साइन इन करें" : "Sign in with Gmail"}</span>
                    </button>
                  </>
                ) : null}

                <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-fg-muted">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    {hi
                      ? "हम कभी भी आपका Gmail पासवर्ड नहीं माँगते।"
                      : "Official Google sign-in — we never ask for your Gmail password."}
                  </span>
                </p>
              </div>
            </>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4 p-6">
              {demoOtpStep ? (
                <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300">
                  <strong>{hi ? "डेमो OTP मोड:" : "Demo OTP mode:"}</strong>{" "}
                  {hi
                    ? "SMS अभी चालू नहीं है। प्रोफ़ाइल प्रीव्यू के लिए 123456 दर्ज करें।"
                    : "SMS isn't enabled yet. Enter 123456 to continue with a preview profile."}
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
                  autoFocus
                  className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3.5 text-sm tracking-widest text-fg"
                />
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmObj(null);
                    setDemoOtpStep(false);
                    setOtp("");
                    setAuthMsg(null);
                  }}
                  className="fl-focus-ring h-11 rounded-full border border-border px-4 text-xs font-medium text-fg hover:border-border-strong"
                >
                  {hi ? "वापस" : "Back"}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="fl-focus-ring flex h-11 flex-1 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
                >
                  {hi ? "सत्यापित करें" : "Verify & sign in"}
                </button>
              </div>
            </form>
          )}

          <div ref={recaptchaContainerRef} />
          {authMsg ? <p className="px-6 pb-5 text-xs leading-relaxed text-primary">{authMsg}</p> : null}
        </section>
      ) : (
        <form onSubmit={handleSaveProfile} className="fl-card space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div className="flex items-center gap-3">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName || "Profile"}
                  className="h-11 w-11 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-tint text-primary">
                  <User className="h-5 w-5" aria-hidden="true" />
                </span>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-semibold text-fg">
                    {profile?.display_name || user?.displayName || demoSession?.display_name || "Account"}
                  </p>
                  {demoSession && !user ? (
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-500">
                      DEMO
                    </span>
                  ) : null}
                </div>
                <p className="truncate text-xs text-fg-muted">
                  {profile?.email_masked || user?.email || demoSession?.phone || ""}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-bg px-3.5 text-xs font-medium text-fg hover:border-border-strong"
            >
              <RefreshCw className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{hi ? "Google खाता बदलें" : "Switch Google"}</span>
            </button>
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
            <span>{busy ? (hi ? "सहेजा जा रहा है…" : "Saving…") : hi ? "प्रोफ़ाइल सहेजें" : "Save profile"}</span>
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
        <div className="mx-auto max-w-xl px-6 py-16 text-sm text-fg-muted">Loading…</div>
      }
    >
      <SignInInner />
    </Suspense>
  );
}
