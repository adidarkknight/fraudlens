"use client";

import React from "react";
import { ExternalLink, PhoneCall } from "lucide-react";
import { useLang } from "@/components/providers";
import { PageHeader, PhaseBanner } from "@/components/ui";

export default function ReportPage() {
  const { lang, t } = useLang();
  const hi = lang === "hi";
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow="1930 · cybercrime.gov.in"
        title={hi ? "रिपोर्ट और “मेरे पैसे चले गए” सहायता" : "Report & “I Lost Money” Help"}
        subtitle={
          hi
            ? "आपातकालीन कदम, आधिकारिक पोर्टल लिंक और सबूत PDF बिल्डर (सरकार को स्वतः सबमिट नहीं किया जाता)।"
            : "Immediate recovery steps, official portal links, and an evidence PDF builder (never claims to submit to the government)."
        }
      />

      <div className="space-y-6">
        <div className="fl-card space-y-4 p-6">
          <h2 className="text-lg font-semibold text-fg">{t.reportSos.checklistTitle}</h2>
          <ol className="space-y-3 text-sm leading-relaxed text-fg-muted">
            {t.reportSos.checklist.map((step, i) => (
              <li key={step} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-tint text-xs font-bold text-primary">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href="tel:1930"
              className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-red-700 px-5 text-sm font-semibold text-white hover:bg-red-600"
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              <span>{t.sos.dial1930}</span>
            </a>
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

        <PhaseBanner
          phase={hi ? "फ़ेज़ 5" : "Phase 5"}
          title={hi ? "डाउनलोड करने योग्य PDF रिपोर्ट बिल्डर फ़ेज़ 5 में जुड़ेगा" : "Downloadable Incident PDF Builder connects in Phase 5"}
          description={
            hi
              ? "समय, राशि, ट्रांज़ैक्शन ID, संदिग्ध नंबर, लिंक और स्क्रीनशॉट संदर्भ जोड़कर एक स्वच्छ PDF डाउनलोड करने की सुविधा फ़ेज़ 5 में उपलब्ध होगी।"
              : "Collecting time, amount, encrypted transaction ID, suspect numbers, links, and evidence references into a downloadable PDF connects in Phase 5."
          }
        />
      </div>
    </div>
  );
}
