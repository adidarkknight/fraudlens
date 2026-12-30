"use client";

import React, { useState } from "react";
import { Download, ExternalLink, FileText, PhoneCall, ShieldAlert } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { API_BASE_URL } from "@/lib/api";
import { PageHeader } from "@/components/ui";

export default function ReportPage() {
  const { lang, t } = useLang();
  const { user, getIdToken } = useAuth();
  const hi = lang === "hi";

  const [incidentTime, setIncidentTime] = useState(() => new Date().toISOString().slice(0, 16));
  const [amount, setAmount] = useState("");
  const [txnId, setTxnId] = useState("");
  const [numbers, setNumbers] = useState("");
  const [links, setLinks] = useState("");
  const [evidence, setEvidence] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [sosMsg, setSosMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const handleTriggerSosContacts = async () => {
    setSosMsg(null);
    const token = await getIdToken();
    if (!token) {
      setSosMsg(
        hi
          ? "विश्वसनीय कॉन्टैक्ट्स को अलर्ट करने के लिए पहले साइन इन करें।"
          : "Sign in first to alert your trusted contacts."
      );
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/sos/alert`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ include_location: false }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as { contacts_notified_count: number };
      setSosMsg(
        hi
          ? `${data.contacts_notified_count} विश्वसनीय कॉन्टैक्ट(स) के लिए SOS अलर्ट तैयार किया गया। कृपया तुरंत 1930 पर भी कॉल करें।`
          : `SOS alert logged for ${data.contacts_notified_count} trusted contact(s). Please also call 1930 immediately.`
      );
    } catch {
      setSosMsg(hi ? "अलर्ट नहीं भेजा जा सका।" : "Could not send trusted-contact alert.");
    }
  };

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
      if (!res.ok) throw new Error("Failed");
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
          ? "PDF डाउनलोड हो गया। यह सरकार को सबमिट नहीं हुआ है — कृपया cybercrime.gov.in पर दर्ज करें।"
          : "PDF downloaded. Reminder: this was not submitted to the government. Please file officially at cybercrime.gov.in."
      );
    } catch {
      setError(hi ? "PDF तैयार नहीं हो सका।" : "Could not generate the PDF.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-12 lg:px-8">
      <PageHeader
        eyebrow="1930 · cybercrime.gov.in"
        title={hi ? "रिपोर्ट और SOS सहायता" : "Report & 1930 Help"}
        subtitle={
          hi
            ? "पैसे चले जाने पर तुरंत किए जाने वाले कदम, आधिकारिक लिंक और सबूत PDF बिल्डर।"
            : "Immediate steps if money is gone, official reporting links, and a downloadable evidence PDF."
        }
      />

      {/* Immediate Checklist */}
      <section className="fl-card space-y-4 p-6">
        <h2 className="font-heading text-lg font-semibold text-fg">{t.reportSos.checklistTitle}</h2>
        <ol className="space-y-3 text-sm leading-relaxed text-fg-muted">
          {t.reportSos.checklist.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-tint text-xs font-semibold text-primary">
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
          {user ? (
            <button
              type="button"
              onClick={() => void handleTriggerSosContacts()}
              className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full border border-red-500/40 px-5 text-sm font-medium text-red-400 hover:bg-red-500/10"
            >
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              <span>{hi ? "विश्वसनीय कॉन्टैक्ट्स को सूचित करें" : "Alert trusted contacts"}</span>
            </button>
          ) : null}
        </div>
        {sosMsg ? <p className="text-xs font-medium text-primary">{sosMsg}</p> : null}
        <p className="text-xs text-fg-muted">{t.reportSos.disclaimer}</p>
      </section>

      {/* Downloadable PDF Evidence Builder */}
      <form onSubmit={handleDownloadPdf} className="fl-card space-y-4 p-6">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 font-heading text-lg font-semibold text-fg">
            <FileText className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>{hi ? "सबूत PDF बिल्डर" : "Evidence PDF Builder"}</span>
          </h2>
          <p className="text-xs text-fg-muted">
            {hi
              ? "नोट्स में मौजूद OTP, कार्ड, खाता, आधार और PAN स्वतः छिपा दिए जाते हैं।"
              : "OTPs, cards, accounts, Aadhaar, and PAN inside notes are automatically masked before creating your PDF."}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-fg">
            <span>{hi ? "घटना का समय" : "Date & time"}</span>
            <input
              type="datetime-local"
              value={incidentTime}
              onChange={(e) => setIncidentTime(e.target.value)}
              required
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg"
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
              placeholder="0"
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-fg">
            <span>{hi ? "ट्रांज़ैक्शन / UTR ID" : "Transaction / UTR ID"}</span>
            <input
              type="text"
              value={txnId}
              onChange={(e) => setTxnId(e.target.value)}
              placeholder={hi ? "वैकल्पिक" : "Optional"}
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-fg">
            <span>{hi ? "संदिग्ध नंबर (कॉमा से अलग)" : "Suspect numbers (comma-separated)"}</span>
            <input
              type="text"
              value={numbers}
              onChange={(e) => setNumbers(e.target.value)}
              placeholder="+91..."
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-fg sm:col-span-2">
            <span>{hi ? "संदिग्ध लिंक (कॉमा से अलग)" : "Suspect links (comma-separated, do not open)"}</span>
            <input
              type="text"
              value={links}
              onChange={(e) => setLinks(e.target.value)}
              placeholder="https://"
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-fg sm:col-span-2">
            <span>{hi ? "सबूत / स्क्रीनशॉट नाम" : "Evidence or screenshot filenames you kept"}</span>
            <input
              type="text"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder={hi ? "जैसे sms_screenshot.png" : "e.g. sms_screenshot.png, upi_receipt.jpg"}
              className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-fg sm:col-span-2">
            <span>{hi ? "क्या हुआ?" : "What happened"}</span>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={hi ? "घटना का संक्षिप्त विवरण लिखें…" : "Briefly describe what happened…"}
              className="fl-focus-ring w-full rounded-lg border border-border bg-bg p-3 text-sm text-fg"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>{busy ? (hi ? "PDF बन रहा है…" : "Preparing PDF…") : hi ? "PDF डाउनलोड करें" : "Download PDF"}</span>
        </button>

        {error ? <p className="text-xs text-red-400">{error}</p> : null}
        {doneMsg ? <p className="text-xs font-medium text-primary">{doneMsg}</p> : null}
      </form>
    </div>
  );
}
