"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  PhoneCall,
  ShieldAlert,
} from "lucide-react";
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

  const completeness = useMemo(() => {
    const checks = [
      Boolean(incidentTime),
      Boolean(amount.trim()),
      Boolean(txnId.trim()),
      Boolean(numbers.trim() || links.trim()),
      Boolean(evidence.trim()),
      Boolean(notes.trim()),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [incidentTime, amount, txnId, numbers, links, evidence, notes]);

  const parsedNumbers = numbers
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const parsedLinks = links
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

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
          ? `${data.contacts_notified_count} विश्वसनीय कॉन्टैक्ट(स) के लिए SOS अलर्ट दर्ज हुआ। तुरंत 1930 पर कॉल करें।`
          : `SOS alert logged for ${data.contacts_notified_count} trusted contact(s). Please call 1930 immediately.`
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
          suspect_numbers: parsedNumbers,
          suspect_links: parsedLinks,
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
      a.download = "FraudLens_Evidence_Dossier.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDoneMsg(
        hi
          ? "सबूत PDF डाउनलोड हो गया। यह सरकार को सबमिट नहीं हुआ है — कृपया cybercrime.gov.in पर दर्ज करें।"
          : "Evidence dossier downloaded. Reminder: this was not submitted to the government — please file at cybercrime.gov.in."
      );
    } catch {
      setError(hi ? "PDF तैयार नहीं हो सका।" : "Could not generate the PDF.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-10 lg:px-8">
      <PageHeader
        eyebrow="1930 · cybercrime.gov.in"
        title={hi ? "रिपोर्ट और सबूत PDF बिल्डर" : "Report & Evidence Dossier Builder"}
        subtitle={
          hi
            ? "पैसे जाने पर तुरंत कार्रवाई की चेकलिस्ट और डाउनलोड करने योग्य औपचारिक सबूत PDF।"
            : "Immediate recovery steps plus a clean, formatted evidence PDF ready to attach to your official complaint."
        }
      />

      {/* Emergency Top Strip */}
      <section className="fl-card flex flex-wrap items-center justify-between gap-4 border-red-500/35 bg-red-500/5 p-5">
        <div className="space-y-1">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            <span>{hi ? "पहले घंटे में शिकायत करें" : "Golden Hour Recovery"}</span>
          </p>
          <p className="text-sm text-fg">
            {hi
              ? "तुरंत अपने बैंक से खाता/UPI ब्लॉक कराएँ और 1930 पर कॉल करें।"
              : "Freeze your bank account or UPI handle first, then call 1930 immediately."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="tel:1930"
            className="fl-focus-ring inline-flex h-10 items-center gap-2 rounded-full bg-red-700 px-5 text-xs font-semibold text-white hover:bg-red-600"
          >
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            <span>1930</span>
          </a>
          <a
            href="https://cybercrime.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="fl-focus-ring inline-flex h-10 items-center gap-1.5 rounded-full border border-border-strong bg-surface px-4 text-xs font-semibold text-fg hover:bg-surface-elevated"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>cybercrime.gov.in</span>
          </a>
          {user ? (
            <button
              type="button"
              onClick={() => void handleTriggerSosContacts()}
              className="fl-focus-ring inline-flex h-10 items-center gap-1.5 rounded-full border border-red-500/40 px-4 text-xs font-medium text-red-400 hover:bg-red-500/10"
            >
              <span>{hi ? "बडी को अलर्ट करें" : "Alert Buddy"}</span>
            </button>
          ) : null}
        </div>
      </section>

      {sosMsg ? <p className="text-xs font-medium text-primary">{sosMsg}</p> : null}

      {/* Two-Column Dossier Builder + Live Document Preview */}
      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleDownloadPdf} className="fl-card space-y-5 p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
            <h2 className="flex items-center gap-2 font-heading text-lg font-semibold text-fg">
              <FileText className="h-5 w-5 text-primary" aria-hidden="true" />
              <span>{hi ? "घटना का विवरण भरें" : "Case details"}</span>
            </h2>
            <div className="flex items-center gap-2 text-xs text-fg-muted">
              <span>{completeness}% {hi ? "पूर्ण" : "complete"}</span>
              <div className="h-2 w-20 overflow-hidden rounded-full bg-bg">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${completeness}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-medium text-fg">
              <span>{hi ? "घटना का समय" : "Date & time"}</span>
              <input
                type="datetime-local"
                value={incidentTime}
                onChange={(e) => setIncidentTime(e.target.value)}
                required
                className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-fg">
              <span>{hi ? "राशि (₹ INR)" : "Amount lost (₹ INR)"}</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-fg sm:col-span-2">
              <span>{hi ? "ट्रांज़ैक्शन / UTR ID" : "Transaction / UTR ID"}</span>
              <input
                type="text"
                value={txnId}
                onChange={(e) => setTxnId(e.target.value)}
                placeholder={hi ? "बैंक SMS या UPI रसीद से लिखें" : "Copy from your bank SMS or UPI receipt"}
                className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-fg">
              <span>{hi ? "संदिग्ध नंबर" : "Suspect numbers"}</span>
              <input
                type="text"
                value={numbers}
                onChange={(e) => setNumbers(e.target.value)}
                placeholder="+91..., +91..."
                className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-fg">
              <span>{hi ? "स्क्रीनशॉट / सबूत नाम" : "Evidence filenames"}</span>
              <input
                type="text"
                value={evidence}
                onChange={(e) => setEvidence(e.target.value)}
                placeholder="sms.png, receipt.jpg"
                className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-fg sm:col-span-2">
              <span>{hi ? "संदिग्ध लिंक (कॉमा से अलग)" : "Suspect links (comma-separated, do not open)"}</span>
              <input
                type="text"
                value={links}
                onChange={(e) => setLinks(e.target.value)}
                placeholder="https://"
                className="fl-focus-ring h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-fg sm:col-span-2">
              <span>{hi ? "क्या हुआ? (OTP/कार्ड/आधार स्वतः छिपाए जाते हैं)" : "What happened? (sensitive IDs are masked automatically)"}</span>
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={hi ? "घटना का क्रमवार विवरण लिखें…" : "Describe what happened step by step…"}
                className="fl-focus-ring w-full rounded-lg border border-border bg-bg p-3 text-sm text-fg"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="fl-focus-ring inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {busy
                ? hi
                  ? "PDF तैयार हो रहा है…"
                  : "Generating dossier…"
                : hi
                ? "फ़ॉर्मेट किया गया PDF डाउनलोड करें"
                : "Download formatted PDF dossier"}
            </span>
          </button>

          {error ? <p className="text-xs text-red-400">{error}</p> : null}
          {doneMsg ? <p className="text-xs font-medium text-primary">{doneMsg}</p> : null}
        </form>

        {/* Live PDF Document Preview */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="overflow-hidden rounded-xl border border-border bg-white text-[#1c1020] shadow-xl">
            <div className="border-b-4 border-[#b0259a] bg-[#180c17] px-5 py-4 text-white">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-heading text-lg font-bold">FraudLens</p>
                  <p className="text-[11px] text-[#f6ddf1]">Cyber Fraud Evidence Dossier</p>
                </div>
                <span className="text-right text-[10px] text-[#f6ddf1]">
                  Helpline: <strong>1930</strong>
                </span>
              </div>
            </div>

            <div className="space-y-4 p-5 text-xs">
              <div className="rounded border-l-4 border-red-600 bg-red-50 p-2.5 text-[10px] text-red-900">
                Personal summary only. Not submitted to the government. File officially at cybercrime.gov.in.
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-lg border border-[#e5d2e3] bg-[#faf5f9] p-3">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[#6d5573]">Amount</p>
                  <p className="font-heading text-sm font-bold text-[#9c1f89]">
                    {amount ? `₹${Number(amount).toLocaleString("en-IN")}` : "Not set"}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[#6d5573]">Suspect items</p>
                  <p className="text-xs font-semibold text-[#1c1020]">
                    {parsedNumbers.length} num · {parsedLinks.length} link
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-[#f0e4ef] text-[11px]">
                <div className="flex justify-between gap-2 py-1.5">
                  <dt className="font-semibold text-[#4a3650]">Date</dt>
                  <dd className="text-right text-[#2d1e32]">
                    {incidentTime ? new Date(incidentTime).toLocaleString("en-IN") : "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 py-1.5">
                  <dt className="font-semibold text-[#4a3650]">UTR / Txn</dt>
                  <dd className="truncate font-mono text-[#2d1e32]">{txnId || "—"}</dd>
                </div>
                <div className="flex justify-between gap-2 py-1.5">
                  <dt className="font-semibold text-[#4a3650]">Numbers</dt>
                  <dd className="truncate text-[#2d1e32]">
                    {parsedNumbers.length ? parsedNumbers.join(", ") : "—"}
                  </dd>
                </div>
              </dl>

              {notes ? (
                <div className="rounded border border-[#e5d2e3] p-2.5 text-[10px] leading-relaxed text-[#2d1e32]">
                  {notes.slice(0, 180)}
                  {notes.length > 180 ? "…" : ""}
                </div>
              ) : null}
            </div>
          </div>

          <div className="fl-card space-y-2.5 p-5">
            <h3 className="font-heading text-sm font-semibold text-fg">{t.reportSos.checklistTitle}</h3>
            <ul className="space-y-2 text-xs text-fg-muted">
              {t.reportSos.checklist.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
