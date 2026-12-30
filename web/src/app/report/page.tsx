"use client";

import React, { useState } from "react";
import { Download, ExternalLink, FileText, PhoneCall } from "lucide-react";
import { useLang } from "@/components/providers";
import { API_BASE_URL } from "@/lib/api";
import { PageHeader } from "@/components/ui";

export default function ReportPage() {
  const { lang, t } = useLang();
  const hi = lang === "hi";

  const [incidentTime, setIncidentTime] = useState(() => new Date().toISOString().slice(0, 16));
  const [amount, setAmount] = useState("");
  const [txnId, setTxnId] = useState("");
  const [numbers, setNumbers] = useState("");
  const [links, setLinks] = useState("");
  const [evidence, setEvidence] = useState("Screenshot of SMS / UPI receipt");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const handleDownloadPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setDoneMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/reports/incident/preview-pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          incident_time: new Date(incidentTime).toISOString(),
          amount_inr: amount ? Number(amount) : null,
          txn_id: txnId.trim() || null,
          suspect_numbers: numbers
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          suspect_links: links
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          evidence_refs: evidence
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          notes: notes.trim() || null,
        }),
      });
      if (!res.ok) throw new Error(`API ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "FraudLens_Evidence_Summary.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDoneMsg(
        hi
          ? "PDF डाउनलोड हो गया। ध्यान दें: यह सरकार को सबमिट नहीं हुआ है — कृपया cybercrime.gov.in पर अपलोड करें।"
          : "PDF downloaded. Reminder: this was NOT submitted to the government — please file officially at cybercrime.gov.in."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate PDF.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow="1930 · cybercrime.gov.in"
        title={hi ? "रिपोर्ट और “मेरे पैसे चले गए” सहायता" : "Report & “I Lost Money” Help"}
        subtitle={
          hi
            ? "आपातकालीन कदम, आधिकारिक पोर्टल लिंक और डाउनलोड करने योग्य सबूत PDF बिल्डर।"
            : "Immediate recovery checklist, official portal links, and a downloadable evidence PDF builder."
        }
      />

      {/* Immediate Checklist */}
      <section className="fl-card space-y-4 p-6">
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
      </section>

      {/* Downloadable PDF Evidence Builder */}
      <form onSubmit={handleDownloadPdf} className="fl-card space-y-4 p-6">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-fg">
            <FileText className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>{hi ? "सबूत PDF रिपोर्ट बिल्डर" : "Incident Evidence PDF Builder"}</span>
          </h2>
          <p className="text-xs text-fg-muted">
            {hi
              ? "OTP, कार्ड, खाता, आधार और PAN नोट्स में स्वतः मास्क किए जाते हैं। PDF सीधे डाउनलोड होता है।"
              : "OTPs, cards, accounts, Aadhaar, and PAN inside notes are automatically masked. Generates a real PDF directly."}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-fg">
            <span>{hi ? "घटना का समय" : "Incident date & time"}</span>
            <input
              type="datetime-local"
              value={incidentTime}
              onChange={(e) => setIncidentTime(e.target.value)}
              required
              className="fl-focus-ring h-11 w-full rounded-xl border border-border bg-bg px-3 text-sm text-fg"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-fg">
            <span>{hi ? "राशि (INR)" : "Amount lost (INR)"}</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 5000"
              className="fl-focus-ring h-11 w-full rounded-xl border border-border bg-bg px-3 text-sm text-fg"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-fg">
            <span>{hi ? "ट्रांज़ैक्शन / UTR ID" : "Transaction / UTR ID"}</span>
            <input
              type="text"
              value={txnId}
              onChange={(e) => setTxnId(e.target.value)}
              placeholder="UTR..."
              className="fl-focus-ring h-11 w-full rounded-xl border border-border bg-bg px-3 text-sm text-fg"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-fg">
            <span>{hi ? "संदिग्ध नंबर (कॉमा से अलग)" : "Suspect numbers (comma-separated)"}</span>
            <input
              type="text"
              value={numbers}
              onChange={(e) => setNumbers(e.target.value)}
              placeholder="+91..."
              className="fl-focus-ring h-11 w-full rounded-xl border border-border bg-bg px-3 text-sm text-fg"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-fg sm:col-span-2">
            <span>{hi ? "संदिग्ध लिंक (कॉमा से अलग)" : "Suspect links (comma-separated, do not open)"}</span>
            <input
              type="text"
              value={links}
              onChange={(e) => setLinks(e.target.value)}
              placeholder="https://example.com/..."
              className="fl-focus-ring h-11 w-full rounded-xl border border-border bg-bg px-3 text-sm text-fg"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-fg sm:col-span-2">
            <span>{hi ? "सबूत संदर्भ / स्क्रीनशॉट नाम" : "Evidence / screenshot filenames kept on your device"}</span>
            <input
              type="text"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              className="fl-focus-ring h-11 w-full rounded-xl border border-border bg-bg px-3 text-sm text-fg"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-fg sm:col-span-2">
            <span>{hi ? "अतिरिक्त विवरण" : "Notes / what happened"}</span>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={hi ? "घटना का संक्षिप्त विवरण…" : "Briefly describe what happened…"}
              className="fl-focus-ring w-full rounded-xl border border-border bg-bg p-3 text-sm text-fg"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="fl-focus-ring inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>{busy ? (hi ? "PDF बन रहा है…" : "Generating PDF…") : hi ? "सबूत PDF डाउनलोड करें" : "Download Evidence PDF"}</span>
        </button>

        {error ? <p className="text-xs text-red-400">{error}</p> : null}
        {doneMsg ? <p className="text-xs font-medium text-primary">{doneMsg}</p> : null}
      </form>
    </div>
  );
}
