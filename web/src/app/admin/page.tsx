"use client";

import React, { useEffect, useState } from "react";
import { useLang } from "@/components/providers";
import { fetchHealth, type HealthResponse } from "@/lib/api";
import { PageHeader, PhaseBanner } from "@/components/ui";

export default function AdminPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [health, setHealth] = useState<HealthResponse | null | "loading">("loading");

  useEffect(() => {
    let active = true;
    void fetchHealth().then((d) => {
      if (active) setHealth(d);
    });
    return () => {
      active = false;
    };
  }, []);

  const rows =
    health && health !== "loading"
      ? [
          { name: "Database", value: health.integrations.database === "postgresql" ? "PostgreSQL (live)" : "SQLite dev fallback (set DATABASE_URL for Postgres)" },
          { name: "Firebase Auth (Admin SDK)", value: health.integrations.firebase_auth ? "Configured" : "Not configured" },
          { name: "Dev Auth Mode (local tests only)", value: health.integrations.dev_auth_mode ? "Enabled (non-prod only)" : "Disabled" },
          { name: "Gemini API (Phase 2)", value: health.integrations.gemini_ai ? "Configured" : "Not configured" },
          { name: "Google Web Risk (Phase 2)", value: health.integrations.web_risk ? "Configured" : "Not configured" },
          { name: "Google Safe Browsing (non-commercial)", value: health.integrations.safe_browsing ? "Configured" : "Not configured" },
          { name: "Gmail OAuth (Phase 4)", value: health.integrations.gmail_oauth ? "Configured" : "Not configured" },
          { name: "News API (Phase 5)", value: health.integrations.news_api ? "Configured" : "Not configured (RSS feeds planned)" },
        ]
      : [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow={hi ? "केवल एडमिन भूमिका" : "Admin Role Required"}
        title={hi ? "एडमिन और एकीकरण स्थिति" : "Admin Console & Live Integration Status"}
        subtitle={
          hi
            ? "फ़्लैग किए गए नंबर, डोमेन, स्कैम पैटर्न और समाचार फ़ीड का प्रबंधन। नीचे वास्तविक बैकएंड स्थिति दिख रही है।"
            : "Manage flagged numbers, domains, scam patterns, and news feeds. Below is the live integration status reported directly by /api/v1/health."
        }
      />

      <section className="fl-card overflow-hidden">
        <div className="border-b border-border px-6 py-4">
          <h2 className="text-base font-semibold text-fg">
            {hi ? "लाइव बैकएंड कॉन्फ़िगरेशन जाँच" : "Live Backend Integration Check"}
          </h2>
        </div>
        {health === "loading" ? (
          <p className="p-6 text-sm text-fg-muted">{hi ? "बैकएंड से जानकारी ली जा रही है…" : "Checking backend API…"}</p>
        ) : !health ? (
          <p className="p-6 text-sm text-red-400">
            {hi
              ? "http://localhost:8000/api/v1/health से संपर्क नहीं हो सका।"
              : "Could not reach http://localhost:8000/api/v1/health. Start the FastAPI server to inspect live status."}
          </p>
        ) : (
          <dl className="divide-y divide-border">
            {rows.map((r) => (
              <div key={r.name} className="flex flex-col gap-1 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-sm font-medium text-fg">{r.name}</dt>
                <dd className="text-sm text-fg-muted">{r.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <PhaseBanner
        phase="Admin RBAC Live"
        title={hi ? "नंबर, डोमेन और समाचार रीफ़्रेश API सक्रिय हैं" : "Admin flagged-number CRUD & RSS refresh APIs are live"}
        description={
          hi
            ? "GET/POST/DELETE /api/v1/admin/numbers और POST /api/v1/admin/news/refresh सर्वर-साइड admin भूमिका से सुरक्षित हैं और ऑडिट लॉग लिखते हैं।"
            : "GET/POST/DELETE /api/v1/admin/numbers and POST /api/v1/admin/news/refresh enforce server-side admin role checks and write audit logs."
        }
      />
    </div>
  );
}
