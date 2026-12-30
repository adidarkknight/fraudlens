"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ExternalLink,
  FileText,
  Mail,
  MessageCircleQuestion,
  Newspaper,
  PhoneCall,
  PhoneOff,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useAuth, useLang, useTheme } from "@/components/providers";
import { API_BASE_URL } from "@/lib/api";
import { AiGuideCard } from "@/components/ai-guide-card";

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
  const { resolved } = useTheme();
  const { isSignedIn } = useAuth();
  const router = useRouter();
  const [inputText, setInputText] = useState("");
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

  const featureIcons = [
    <SearchCheck key="f0" className="h-5 w-5 text-primary" aria-hidden="true" />,
    <Mail key="f1" className="h-5 w-5 text-primary" aria-hidden="true" />,
    <ShieldCheck key="f2" className="h-5 w-5 text-primary" aria-hidden="true" />,
    <PhoneOff key="f3" className="h-5 w-5 text-primary" aria-hidden="true" />,
    <FileText key="f4" className="h-5 w-5 text-primary" aria-hidden="true" />,
    <MessageCircleQuestion key="f5" className="h-5 w-5 text-primary" aria-hidden="true" />,
  ];

  const handleCheckSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = inputText.trim();
    if (q) {
      router.push(`/scan?q=${encodeURIComponent(q)}`);
    } else {
      router.push("/scan");
    }
  };

  return (
    <div className="flex flex-col overflow-x-hidden">
      {/* 1. CLEAN BALL LANDING HERO — no bottom card bar, no extra clutter around the orb */}
      <section
        className="fl-hero-aura relative flex min-h-[min(860px,calc(100vh-3.5rem))] w-full items-center justify-center overflow-hidden border-b border-border px-4 sm:px-6 lg:px-8"
        style={{ contain: "layout paint" }}
      >
        {/* Animated WebGL2 orb layer — unchanged component and exact props */}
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

        <div className="relative z-10 mx-auto flex w-full max-w-[520px] flex-col items-center text-center">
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
            onSubmit={handleCheckSubmit}
            className="mt-5 flex w-full max-w-[460px] items-center gap-2 rounded-full border border-border-strong bg-surface/85 p-1.5 backdrop-blur-md"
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

      {/* 2. AI VOICE GUIDE (talks through FraudLens features in English & Hindi) */}
      <AiGuideCard />

      {/* 3. REPORT & 1930 EMERGENCY */}
      <section id="report-sos" className="mx-auto w-full max-w-6xl px-6 py-12 lg:px-8">
        <div className="fl-card grid gap-8 p-6 sm:p-8 lg:grid-cols-2 lg:items-center">
          <div className="space-y-4">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-500">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              <span>1930 · National Cybercrime Helpline</span>
            </p>
            <h2 className="font-heading text-2xl font-bold tracking-tight text-fg sm:text-3xl">
              {t.reportSos.heading}
            </h2>
            <p className="text-sm text-fg-muted sm:text-base">{t.reportSos.subheading}</p>

            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href="tel:1930"
                className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-red-700 px-5 text-sm font-semibold text-white hover:bg-red-600"
              >
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                <span>{t.reportSos.sosBtnLabel}</span>
              </a>
              <Link
                href="/report"
                className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
              >
                <span>{t.reportSos.reportBuilderCta}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full border border-border bg-bg px-5 text-sm font-semibold text-fg hover:border-border-strong"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>{t.reportSos.portalLinkLabel}</span>
              </a>
            </div>
            <p className="text-xs text-fg-muted">{t.reportSos.disclaimer}</p>
          </div>

          <div className="rounded-xl border border-border bg-bg p-6">
            <h3 className="font-heading text-base font-semibold text-fg">
              {t.reportSos.checklistTitle}
            </h3>
            <ol className="mt-4 space-y-3 text-sm leading-relaxed text-fg-muted">
              {t.reportSos.checklist.map((item, idx) => (
                <li key={item} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-tint text-xs font-semibold text-primary">
                    {idx + 1}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* 4. INDIA CYBER FRAUD NEWS */}
      <section id="news-portal" className="border-t border-border bg-surface/40">
        <div className="mx-auto max-w-6xl px-6 py-16 lg:px-8">
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                <Newspaper className="h-4 w-4" aria-hidden="true" />
                <span>{lang === "hi" ? "भारत के ताज़ा अलर्ट" : "Latest India Alerts"}</span>
              </div>
              <h2 className="font-heading text-2xl font-bold tracking-tight text-fg sm:text-3xl">
                {t.news.heading}
              </h2>
              <p className="max-w-2xl text-sm text-fg-muted sm:text-base">{t.news.subheading}</p>
            </div>
            <Link
              href="/news"
              className="fl-focus-ring inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-xs font-semibold text-fg hover:border-border-strong"
            >
              <span>{t.news.viewAll}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {newsLoading ? (
            <p className="text-sm text-fg-muted">
              {lang === "hi" ? "ताज़ा समाचार लोड हो रहे हैं…" : "Loading latest reports…"}
            </p>
          ) : news.length === 0 ? (
            <div className="fl-card p-6 text-sm text-fg-muted">
              <p className="font-medium text-fg">{t.news.emptyTitle}</p>
              <p className="mt-1">{t.news.emptyDesc}</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {news.map((item) => (
                <article key={item.id} className="fl-card flex flex-col justify-between gap-4 p-5">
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
                        {lang === "hi" && item.summary_hi ? item.summary_hi : item.summary_en}
                      </p>
                    ) : null}
                  </div>
                  <a
                    href={item.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="fl-focus-ring inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                  >
                    <span>{t.news.readSource}</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </article>
              ))}
            </div>
          )}
          <p className="mt-6 text-xs text-fg-muted">{t.news.neverInventNote}</p>
        </div>
      </section>

      {/* 5. "Clear protection against everyday scams" MOVED TO THE VERY BOTTOM ABOVE FOOTER */}
      <section id="features" className="border-t border-border">
        <div className="mx-auto w-full max-w-6xl px-6 py-16 lg:px-8">
          <div className="mb-10 max-w-2xl space-y-2">
            <h2 className="font-heading text-2xl font-bold tracking-tight text-fg sm:text-3xl">
              {t.features.heading}
            </h2>
            <p className="text-sm text-fg-muted sm:text-base">{t.features.subheading}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {t.features.items.map((item, idx) => (
              <article key={item.title} className="fl-card flex flex-col gap-3 p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-tint">
                  {featureIcons[idx]}
                </span>
                <h3 className="font-heading text-base font-semibold text-fg">{item.title}</h3>
                <p className="text-sm leading-relaxed text-fg-muted">{item.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
