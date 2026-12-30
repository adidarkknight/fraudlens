"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  ExternalLink,
  Mail,
  MessageSquareWarning,
  Newspaper,
  PhoneCall,
  PhoneOff,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useLang } from "@/components/providers";
import { API_BASE_URL, fetchHealth, type HealthResponse } from "@/lib/api";
import { PhaseBanner, SeverityBadge } from "@/components/ui";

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
  const router = useRouter();
  const [inputText, setInputText] = useState("");
  const [health, setHealth] = useState<HealthResponse | null | "loading">("loading");
  const [news, setNews] = useState<NewsItem[]>([]);
  const [newsLoading, setNewsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void fetchHealth().then((data) => {
      if (active) setHealth(data);
    });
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
    <MessageSquareWarning key="f1" className="h-5 w-5 text-primary" aria-hidden="true" />,
    <PhoneOff key="f2" className="h-5 w-5 text-primary" aria-hidden="true" />,
    <Mail key="f3" className="h-5 w-5 text-primary" aria-hidden="true" />,
    <ShieldCheck key="f4" className="h-5 w-5 text-primary" aria-hidden="true" />,
    <Activity key="f5" className="h-5 w-5 text-primary" aria-hidden="true" />,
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
    <div className="flex flex-col">
      {/* 1. HERO with paste message / link checker */}
      <section className="fl-hero-aura relative overflow-hidden border-b border-border">
        <div className="mx-auto max-w-5xl px-4 py-16 text-center sm:px-6 sm:py-24 lg:px-8">
          <div className="mb-6 inline-flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center rounded-full border border-border-strong bg-surface px-4 py-1 text-xs font-semibold text-primary">
              {t.hero.eyebrow}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs text-fg-muted">
              <span
                className={`h-2 w-2 rounded-full ${
                  health === "loading"
                    ? "bg-amber-400"
                    : health
                    ? "bg-emerald-500"
                    : "bg-red-500"
                }`}
                aria-hidden="true"
              />
              {health === "loading"
                ? t.status.checking
                : health
                ? `${t.status.backendConnected} (${health.integrations.database === "postgresql" ? "PostgreSQL" : "SQLite dev"})`
                : t.status.backendOffline}
            </span>
          </div>

          <h1 className="mx-auto max-w-3xl text-3xl font-bold tracking-tight text-fg sm:text-5xl sm:leading-tight">
            {t.hero.title}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-fg-muted sm:text-lg">
            {t.hero.subtitle}
          </p>

          {/* Paste Checker Input Bar */}
          <form
            onSubmit={handleCheckSubmit}
            className="mx-auto mt-8 flex max-w-2xl flex-col gap-3 rounded-2xl border border-border-strong bg-surface p-2 shadow-lg sm:flex-row sm:items-center sm:rounded-full"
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
              className="fl-focus-ring h-12 flex-1 rounded-full bg-transparent px-4 text-sm text-fg placeholder:text-fg-muted"
            />
            <button
              type="submit"
              className="fl-focus-ring inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
            >
              <span>{t.hero.checkBtn}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
            <a
              href="tel:1930"
              className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full border border-border bg-surface px-5 text-sm font-semibold text-fg hover:border-border-strong"
            >
              <PhoneCall className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{t.hero.secondaryCta}</span>
            </a>
            <p className="text-xs text-fg-muted">{t.hero.helperNote}</p>
          </div>

          {/* Severity Scale Preview */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
            <SeverityBadge level="low" />
            <SeverityBadge level="medium" />
            <SeverityBadge level="high" />
          </div>
        </div>
      </section>

      {/* 2. FEATURE OVERVIEW */}
      <section id="features" className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-10 max-w-2xl space-y-2">
          <h2 className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            {t.features.heading}
          </h2>
          <p className="text-base text-fg-muted">{t.features.subheading}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {t.features.items.map((item, idx) => (
            <article key={item.title} className="fl-card flex flex-col gap-4 p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-tint">
                  {featureIcons[idx]}
                </span>
                <span className="rounded-full border border-border px-2.5 py-1 text-xs font-medium text-fg-muted">
                  {item.phase}
                </span>
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-semibold text-fg">{item.title}</h3>
                <p className="text-sm leading-relaxed text-fg-muted">{item.desc}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 3. HOW IT WORKS */}
      <section id="how-it-works" className="border-y border-border bg-surface/60">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl space-y-2">
            <h2 className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">
              {t.howItWorks.heading}
            </h2>
            <p className="text-base text-fg-muted">{t.howItWorks.subheading}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {t.howItWorks.steps.map((s) => (
              <div key={s.step} className="fl-card space-y-3 p-6">
                <span className="text-xs font-bold tracking-widest text-primary">
                  {s.step}
                </span>
                <h3 className="text-lg font-semibold text-fg">{s.title}</h3>
                <p className="text-sm leading-relaxed text-fg-muted">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. REPORT AND SOS */}
      <section id="report-sos" className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="fl-card grid gap-8 p-6 sm:p-8 lg:grid-cols-2 lg:items-center">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full bg-red-600/15 px-3 py-1 text-xs font-semibold text-red-500">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              <span>1930 · cybercrime.gov.in</span>
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">
              {t.reportSos.heading}
            </h2>
            <p className="text-base text-fg-muted">{t.reportSos.subheading}</p>

            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href="tel:1930"
                className="fl-focus-ring inline-flex h-12 items-center gap-2 rounded-full bg-red-700 px-6 text-sm font-semibold text-white hover:bg-red-600"
              >
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                <span>{t.reportSos.sosBtnLabel}</span>
              </a>
              <Link
                href="/report"
                className="fl-focus-ring inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
              >
                <span>{t.reportSos.reportBuilderCta}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="fl-focus-ring inline-flex h-12 items-center gap-2 rounded-full border border-border bg-bg px-5 text-sm font-semibold text-fg hover:border-border-strong"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>{t.reportSos.portalLinkLabel}</span>
              </a>
            </div>
            <p className="text-xs text-fg-muted">{t.reportSos.disclaimer}</p>
          </div>

          <div className="rounded-2xl border border-border bg-bg p-6">
            <h3 className="text-base font-semibold text-fg">{t.reportSos.checklistTitle}</h3>
            <ol className="mt-4 space-y-3 text-sm leading-relaxed text-fg-muted">
              {t.reportSos.checklist.map((item, idx) => (
                <li key={item} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-tint text-xs font-bold text-primary">
                    {idx + 1}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* 5. NEWS PORTAL — LAST SECTION BEFORE FOOTER */}
      <section id="news-portal" className="border-t border-border bg-surface/40">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
                <Newspaper className="h-4 w-4" aria-hidden="true" />
                <span>News Portal</span>
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">
                {t.news.heading}
              </h2>
              <p className="max-w-2xl text-base text-fg-muted">{t.news.subheading}</p>
            </div>
            <span className="text-xs font-medium text-fg-muted">{t.news.neverInventNote}</span>
          </div>

          {newsLoading ? (
            <p className="text-sm text-fg-muted">
              {lang === "hi" ? "ताज़ा समाचार फ़ीड लोड हो रहे हैं…" : "Loading live advisories from RSS feeds…"}
            </p>
          ) : news.length === 0 ? (
            <PhaseBanner
              phase="RSS News Feed"
              title={lang === "hi" ? "अभी कोई समाचार उपलब्ध नहीं है" : "No live RSS articles fetched yet"}
              description={t.news.neverInventNote}
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {news.map((item) => (
                <article key={item.id} className="fl-card flex flex-col justify-between gap-4 p-5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-fg-muted">
                      <span className="font-semibold text-primary">{item.source_name}</span>
                      <time dateTime={item.published_at}>
                        {new Date(item.published_at).toLocaleDateString()}
                      </time>
                    </div>
                    <h3 className="text-base font-semibold leading-snug text-fg">{item.title}</h3>
                    <p className="text-sm leading-relaxed text-fg-muted">
                      {lang === "hi" && item.summary_hi ? item.summary_hi : item.summary_en}
                    </p>
                  </div>
                  <a
                    href={item.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="fl-focus-ring inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                  >
                    <span>{lang === "hi" ? "स्रोत पढ़ें" : "Read source"}</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
