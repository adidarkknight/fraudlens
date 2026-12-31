"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ExternalLink, Newspaper } from "lucide-react";
import { useLang } from "@/components/providers";
import { API_BASE_URL } from "@/lib/api";
import { PageHeader } from "@/components/ui";

interface NewsItem {
  id: string;
  title: string;
  source_name: string;
  source_url: string;
  published_at: string;
  summary_en: string;
  summary_hi: string | null;
}

const CATEGORIES = [
  { id: "all", en: "All", hi: "सभी", keywords: [] as string[] },
  { id: "bank", en: "Banking & UPI", hi: "बैंकिंग व UPI", keywords: ["bank", "upi", "account", "rbi", "otp", "crore", "lakh"] },
  { id: "kyc", en: "KYC & Phishing", hi: "KYC व फ़िशिंग", keywords: ["kyc", "phishing", "link", "sms", "whatsapp"] },
  { id: "arrest", en: "Digital Arrest", hi: "डिजिटल अरेस्ट", keywords: ["digital arrest", "police", "cbi", "ed", "impersonat"] },
  { id: "invest", en: "Investment & Job", hi: "निवेश व जॉब", keywords: ["investment", "trading", "stock", "loan", "job", "task"] },
];

export default function NewsPage() {
  const { lang, t } = useLang();
  const hi = lang === "hi";
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [cat, setCat] = useState("all");

  useEffect(() => {
    let active = true;
    void fetch(`${API_BASE_URL}/news?limit=40`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data: NewsItem[]) => {
        if (active) setItems(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const selected = CATEGORIES.find((c) => c.id === cat);
    if (!selected || selected.keywords.length === 0) return items;
    return items.filter((item) => {
      const blob = `${item.title} ${item.summary_en}`.toLowerCase();
      return selected.keywords.some((k) => blob.includes(k));
    });
  }, [items, cat]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-12 lg:px-8">
      <PageHeader
        eyebrow={lang === "mr" ? "भारतातील स्कॅम बातम्या" : hi ? "भारत समाचार फ़ीड" : "India Scam Alerts"}
        title={t.news.heading}
        subtitle={t.news.subheading}
      />

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCat(c.id)}
            aria-pressed={cat === c.id}
            className={`fl-focus-ring h-9 rounded-lg border px-3.5 text-xs font-medium transition-colors ${
              cat === c.id
                ? "border-primary bg-primary text-primary-fg"
                : "border-border bg-surface text-fg-muted hover:border-border-strong hover:text-fg"
            }`}
          >
            {hi ? c.hi : c.en}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-fg-muted">
          {hi ? "समाचार लोड हो रहे हैं…" : "Loading latest reports…"}
        </p>
      ) : filtered.length === 0 ? (
        <div className="fl-card flex flex-col items-start gap-2 p-6 text-sm text-fg-muted">
          <Newspaper className="h-5 w-5 text-primary" aria-hidden="true" />
          <p className="font-medium text-fg">{t.news.emptyTitle}</p>
          <p>{t.news.emptyDesc}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <article key={item.id} className="fl-card flex flex-col justify-between gap-4 p-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-fg-muted">
                  <span className="truncate font-medium text-primary">{item.source_name}</span>
                  <time dateTime={item.published_at} className="shrink-0">
                    {new Date(item.published_at).toLocaleDateString("en-IN")}
                  </time>
                </div>
                <h2 className="font-heading text-base font-semibold leading-snug text-fg">
                  {item.title}
                </h2>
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
                className="fl-focus-ring inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
              >
                <span>{t.news.readSource}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </article>
          ))}
        </div>
      )}

      <p className="text-xs text-fg-muted">{t.news.neverInventNote}</p>
    </div>
  );
}
