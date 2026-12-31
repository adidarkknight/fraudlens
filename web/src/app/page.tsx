"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ExternalLink,
  Newspaper,
  PhoneCall,
  QrCode,
  SearchCheck,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import { useAuth, useLang, useTheme } from "@/components/providers";
import { tr } from "@/lib/i18n";
import { HomeGmailDashboard } from "@/components/home-gmail-dashboard";
import { SlideReveal } from "@/components/slide-reveal";
import { API_BASE_URL } from "@/lib/api";

const CrystalizedBall = dynamic(
  () => import("@/components/CrystalizedBall/CrystalizedBall"),
  { ssr: false }
);

interface NewsItem {
  id: string;
  title: string;
  source_name: string;
  source_url: string;
  published_at: string;
  summary_en: string;
  summary_hi: string | null;
}

export default function HomePage() {
  const { t, lang } = useLang();
  const hi = lang === "hi";
  const { resolved } = useTheme();
  const { isSignedIn } = useAuth();
  const router = useRouter();

  const [inputText, setInputText] = useState("");
  const [quickScanText, setQuickScanText] = useState("");
  const [quickUpi, setQuickUpi] = useState("");
  const [quickNumber, setQuickNumber] = useState("");
  const [isMobile, setIsMobile] = useState(false);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [newsLoading, setNewsLoading] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let active = true;
    void fetch(`${API_BASE_URL}/news?limit=6`)
      .then((r) => (r.ok ? r.json() : []))
      .then((items: NewsItem[]) => {
        if (active) setNews(Array.isArray(items) ? items : []);
      })
      .catch(() => {
        if (active) setNews([]);
      })
      .finally(() => {
        if (active) setNewsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleHeroCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const q = inputText.trim();
    router.push(q ? `/scan?q=${encodeURIComponent(q)}` : "/scan");
  };

  const handleQuickScan = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickScanText.trim();
    router.push(q ? `/scan?q=${encodeURIComponent(q)}` : "/scan");
  };

  const handleQuickUpi = (e: React.FormEvent) => {
    e.preventDefault();
    const upi = quickUpi.trim();
    router.push(upi ? `/payment-guard?upi=${encodeURIComponent(upi)}` : "/payment-guard");
  };

  const handleQuickCall = (e: React.FormEvent) => {
    e.preventDefault();
    const num = quickNumber.trim();
    router.push(num ? `/call-flags?number=${encodeURIComponent(num)}` : "/call-flags");
  };

  return (
    <div className="flex flex-col overflow-x-hidden">
      {/* 1. HERO — original CrystalizedBall component and exact props untouched */}
      <section
        className="fl-hero-aura relative flex min-h-[min(860px,calc(100vh-3.5rem))] w-full items-center justify-center overflow-hidden border-b border-border px-4 sm:px-6 lg:px-8"
        style={{ contain: "layout paint" }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center"
        >
          <CrystalizedBall
            preset="plasma"
            color="#FF4FCB"
            theme={resolved}
            size={0.95}
            crackle={0.85}
            fill={0.4}
            particleCount={isMobile ? 6000 : 15000}
            interactive
            hoverStrength={0.7}
          />
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-[500px] flex-col items-center text-center">
          <h1 className="font-heading text-3xl font-bold leading-[1.08] tracking-tight text-fg sm:text-5xl">
            {t.hero.title}
          </h1>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={isSignedIn ? "/scan" : "/signin"}
              className="fl-focus-ring inline-flex h-11 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg transition-colors hover:bg-primary-hover"
            >
              {isSignedIn ? t.hero.primaryCta : t.nav.signIn}
            </Link>
            <a
              href="tel:1930"
              className="fl-focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#140c13] shadow-sm transition-opacity hover:opacity-90"
            >
              <PhoneCall className="h-4 w-4 text-[#9c1f89]" aria-hidden="true" />
              <span>1930</span>
            </a>
          </div>

          <form
            onSubmit={handleHeroCheck}
            className="mt-5 flex w-full max-w-[440px] items-center gap-2 rounded-full border border-border-strong bg-surface/95 p-1.5"
          >
            <label htmlFor="hero-scan-input" className="sr-only">
              {t.hero.placeholder}
            </label>
            <input
              id="hero-scan-input"
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={t.hero.placeholder}
              className="fl-focus-ring h-10 flex-1 rounded-full bg-transparent px-4 text-sm text-fg placeholder:text-fg-muted"
            />
            <button
              type="submit"
              className="fl-focus-ring inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
            >
              {t.hero.checkBtn}
            </button>
          </form>
        </div>
      </section>

      {/* 2. BROAD GMAIL ALERTS DASHBOARD (clean header, no subheading) */}
      <HomeGmailDashboard />

      {/* 3. ALTERNATING LEFT-MOST / RIGHT-MOST INTERACTIVE QUICK CHECKS (shifted lower) */}
      <section id="quick-checks" className="mx-auto w-full max-w-6xl px-5 pt-16 pb-16 sm:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-heading text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            {tr(lang, "Quick checks", "तुरंत जाँच", "त्वरित तपासणी")}
          </h2>
          <p className="text-xs text-fg-muted">
            {tr(lang, "Pick a tool to open it.", "कोई भी टूल चुनते ही उसका पेज खुलेगा।", "कोणतेही साधन निवडताच त्याचे पेज उघडेल.")}
          </p>
        </div>

        <div className="flex flex-col space-y-6">
          {/* 1. Left-most — Scan Message / Link */}
          <SlideReveal from="left" delayMs={0} className="w-full max-w-[540px] md:mr-auto">
          <article className="fl-card w-full p-5 transition-colors hover:border-border-strong">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-tint text-primary">
                  <SearchCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-heading text-base font-semibold text-fg">
                    {tr(lang, "Message & link check", "मैसेज व लिंक जाँच", "मेसेज व लिंक तपासणी")}
                  </h3>
                  <p className="text-xs text-fg-muted">
                    {tr(lang, "SMS, email, or suspicious link", "SMS, ईमेल या संदिग्ध लिंक", "SMS, ईमेल किंवा संशयित लिंक")}
                  </p>
                </div>
              </div>
              <Link
                href="/scan"
                className="fl-focus-ring shrink-0 text-xs font-medium text-primary hover:underline"
              >
                {tr(lang, "Open →", "खोलें →", "उघडा →")}
              </Link>
            </div>
            <form onSubmit={handleQuickScan} className="mt-4 flex flex-col gap-2 sm:flex-row">
              <label htmlFor="home-quick-scan" className="sr-only">
                {tr(lang, "Paste message or link", "मैसेज या लिंक पेस्ट करें", "मेसेज किंवा लिंक पेस्ट करा")}
              </label>
              <input
                id="home-quick-scan"
                type="text"
                value={quickScanText}
                onChange={(e) => setQuickScanText(e.target.value)}
                placeholder={tr(lang, "Paste message or link…", "मैसेज या लिंक पेस्ट करें…", "मेसेज किंवा लिंक पेस्ट करा…")}
                className="fl-focus-ring h-10 min-w-0 flex-1 rounded-xl border border-border bg-bg/90 px-3.5 text-sm text-fg placeholder:text-fg-muted"
              />
              <button
                type="submit"
                className="fl-focus-ring inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
              >
                {t.hero.checkBtn}
              </button>
            </form>
          </article>
          </SlideReveal>

          {/* 2. Right-most — Payment Guard (UPI ID or QR) */}
          <SlideReveal from="right" delayMs={80} className="w-full max-w-[560px] md:ml-auto">
          <article className="fl-card w-full p-5 transition-colors hover:border-border-strong">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-tint text-primary">
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-heading text-base font-semibold text-fg">
                    {tr(lang, "Payment Guard", "पेमेंट गार्ड", "पेमेंट गार्ड")}
                  </h3>
                  <p className="text-xs text-fg-muted">
                    {tr(lang, "Scan a UPI QR or enter a UPI ID before paying", "भुगतान से पहले QR स्कैन करें या UPI ID लिखें", "पेमेंटपूर्वी QR स्कॅन करा किंवा UPI ID टाका")}
                  </p>
                </div>
              </div>
              <Link
                href="/payment-guard"
                className="fl-focus-ring shrink-0 text-xs font-medium text-primary hover:underline"
              >
                {tr(lang, "Open →", "खोलें →", "उघडा →")}
              </Link>
            </div>
            <form onSubmit={handleQuickUpi} className="mt-4 flex flex-col gap-2 sm:flex-row">
              <label htmlFor="home-quick-upi" className="sr-only">
                {tr(lang, "Enter UPI ID", "UPI ID लिखें", "UPI ID टाका")}
              </label>
              <input
                id="home-quick-upi"
                type="text"
                value={quickUpi}
                onChange={(e) => setQuickUpi(e.target.value)}
                placeholder={tr(lang, "name@okaxis or merchant@upi", "name@okaxis या merchant@upi", "name@okaxis किंवा merchant@upi")}
                className="fl-focus-ring h-10 min-w-0 flex-1 rounded-xl border border-border bg-bg/90 px-3.5 text-sm text-fg placeholder:text-fg-muted"
              />
              <Link
                href="/payment-guard?mode=qr"
                className="fl-focus-ring inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-bg/80 px-4 text-sm font-medium text-fg hover:bg-surface-elevated"
              >
                <QrCode className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>{tr(lang, "Scan QR", "QR स्कैन", "QR स्कॅन")}</span>
              </Link>
              <button
                type="submit"
                className="fl-focus-ring inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
              >
                {t.hero.checkBtn}
              </button>
            </form>
          </article>
          </SlideReveal>

          {/* 3. Left-most — Call Flags */}
          <SlideReveal from="left" delayMs={120} className="w-full max-w-[540px] md:mr-auto">
          <article className="fl-card w-full p-5 transition-colors hover:border-border-strong">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-tint text-primary">
                  <PhoneCall className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-heading text-base font-semibold text-fg">
                    {t.nav.callFlags}
                  </h3>
                  <p className="text-xs text-fg-muted">
                    {tr(lang, "Look up an unknown phone number", "अनजान नंबर की जाँच करें", "अनोळखी फोन नंबर तपासा")}
                  </p>
                </div>
              </div>
              <Link
                href="/call-flags"
                className="fl-focus-ring shrink-0 text-xs font-medium text-primary hover:underline"
              >
                {tr(lang, "Open →", "खोलें →", "उघडा →")}
              </Link>
            </div>
            <form onSubmit={handleQuickCall} className="mt-4 flex flex-col gap-2 sm:flex-row">
              <label htmlFor="home-quick-call" className="sr-only">
                {tr(lang, "Enter phone number", "फ़ोन नंबर लिखें", "फोन नंबर टाका")}
              </label>
              <input
                id="home-quick-call"
                type="tel"
                value={quickNumber}
                onChange={(e) => setQuickNumber(e.target.value)}
                placeholder="+91 98XXXXXXXX"
                className="fl-focus-ring h-10 min-w-0 flex-1 rounded-xl border border-border bg-bg/90 px-3.5 text-sm text-fg placeholder:text-fg-muted"
              />
              <button
                type="submit"
                className="fl-focus-ring inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
              >
                {tr(lang, "Check number", "नंबर जाँचें", "नंबर तपासा")}
              </button>
            </form>
          </article>
          </SlideReveal>

          {/* 4. Right-most — Victim Help / 1930 */}
          <SlideReveal from="right" delayMs={160} className="w-full max-w-[540px] md:ml-auto">
          <article className="fl-card w-full border-red-500/25 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-500">
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-heading text-base font-semibold text-fg">
                    {tr(lang, "Lost money?", "पैसे कट गए?", "पैसे गेले?")}
                  </h3>
                  <p className="text-xs text-fg-muted">
                    {tr(lang, "Call 1930 first, then prepare your report.", "पहले 1930 पर कॉल करें, फिर शिकायत रिपोर्ट बनाएँ।", "आधी 1930 वर कॉल करा, नंतर तक्रार तयार करा.")}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="tel:1930"
                  className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full bg-red-700 px-4 text-xs font-semibold text-white hover:bg-red-600"
                >
                  <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>1930</span>
                </a>
                <Link
                  href="/report"
                  className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-border-strong bg-bg/80 px-4 text-xs font-semibold text-fg hover:bg-surface-elevated"
                >
                  <span>{tr(lang, "Build report", "रिपोर्ट बनाएँ", "तक्रार तयार करा")}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </article>
          </SlideReveal>
        </div>
      </section>

      {/* 3. SCAM NEWS — moved to the very bottom (replaces removed "Clear protection against everyday scams") */}
      <section id="news-portal" className="border-t border-border">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                <Newspaper className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tr(lang, "Recent reports", "ताज़ा खबरें", "ताज्या बातम्या")}</span>
              </div>
              <h2 className="font-heading text-2xl font-bold tracking-tight text-fg sm:text-3xl">
                {t.news.heading}
              </h2>
            </div>
            <Link
              href="/news"
              className="fl-focus-ring inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface/85 px-4 text-xs font-medium text-fg hover:border-border-strong"
            >
              <span>{t.news.viewAll}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {newsLoading ? (
            <p className="text-sm text-fg-muted">
              {tr(lang, "Loading latest reports…", "खबरें लोड हो रही हैं…", "ताज्या बातम्या लोड होत आहेत…")}
            </p>
          ) : news.length === 0 ? (
            <div className="fl-card p-6 text-sm text-fg-muted">
              <p className="font-medium text-fg">{t.news.emptyTitle}</p>
              <p className="mt-1">{t.news.emptyDesc}</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {news.map((item) => (
                <article
                  key={item.id}
                  className="fl-card flex flex-col justify-between gap-4 p-5 transition-colors hover:border-border-strong"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-fg-muted">
                      <span className="truncate font-medium text-primary">{item.source_name}</span>
                      <time dateTime={item.published_at} className="shrink-0">
                        {new Date(item.published_at).toLocaleDateString("en-IN")}
                      </time>
                    </div>
                    <h3 className="font-heading text-base font-semibold leading-snug text-fg">
                      {item.title}
                    </h3>
                    {item.summary_en && !item.summary_en.startsWith("Open the original") ? (
                      <p className="line-clamp-3 text-sm leading-relaxed text-fg-muted">
                        {hi && item.summary_hi ? item.summary_hi : item.summary_en}
                      </p>
                    ) : null}
                  </div>
                  <a
                    href={item.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="fl-focus-ring inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                  >
                    <span>{t.news.readSource}</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </article>
              ))}
            </div>
          )}
          <p className="mt-6 text-xs text-fg-muted">
            {tr(lang, "No check can guarantee safety.", "कोई भी जाँच पूरी सुरक्षा की गारंटी नहीं देती।", "कोणतीही तपासणी पूर्ण सुरक्षिततेची हमी देत नाही.")}
          </p>
        </div>
      </section>
    </div>
  );
}
