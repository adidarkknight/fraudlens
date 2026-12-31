"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Eye,
  Mail,
  Play,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Upload,
} from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { API_BASE_URL, type RiskLevel } from "@/lib/api";
import { PageHeader, SeverityBadge } from "@/components/ui";

interface ResolvedDest {
  original: string;
  resolved: string;
  from_qr: boolean;
  resolved_via_local_fixture: boolean;
}

interface TimelineStep {
  stage: "email_ingested" | "qr_decoded" | "login_anomaly";
  timestamp: string;
  title_en: string;
  title_hi: string;
  detail: string;
}

interface IncidentItem {
  id: string;
  user_key: string;
  title_en: string;
  title_hi: string;
  severity: RiskLevel;
  risk_score: number;
  raw_alert_count: number;
  qr_destinations: ResolvedDest[];
  timeline: TimelineStep[];
  explanation_en: string;
  explanation_hi: string;
  status: "open" | "investigating" | "confirmed" | "false_positive";
  analyst_notes: string | null;
  sandbox_fixture_id: string | null;
}

interface IngestedEvent {
  id: string;
  user_key: string;
  source_type: string;
  subject: string;
  sender_masked: string | null;
  language: string;
  decoded_qr_urls: string[];
  resolved_destinations: ResolvedDest[];
  inline_image_count: number;
  attachment_image_count: number;
  ml_score: number;
  ml_reasons_en: string[];
  ml_reasons_hi: string[];
  severity: RiskLevel;
  processing_ms: number;
}

interface LoginLogItem {
  id: string;
  user_key: string;
  city: string;
  country: string;
  ip_masked: string;
  device_label: string;
  is_anomaly: boolean;
  anomaly_types: string[];
  anomaly_reasons_en: string[];
  anomaly_reasons_hi: string[];
  travel_speed_kmh: number | null;
  event_time: string;
}

interface EvalRunItem {
  id: string;
  dataset_name: string;
  sample_count: number;
  precision: number;
  recall: number;
  false_positive_rate: number;
  f1: number;
  correlation_accuracy: number;
  avg_latency_ms: number;
  confusion: { tp: number; fp: number; tn: number; fn: number };
  model_version: string;
  notes: string | null;
}

interface FixtureItem {
  id: string;
  title: string;
  user_key: string;
  language: string;
  qr_url: string;
  sandbox_id: string | null;
  label_is_phishing: boolean;
}

export default function QuishingPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const { user, isAdmin, loading: authLoading, getIdToken } = useAuth();

  const [tab, setTab] = useState<"incidents" | "ingest" | "logs" | "eval">("incidents");
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [selected, setSelected] = useState<IncidentItem | null>(null);
  const [events, setEvents] = useState<IngestedEvent[]>([]);
  const [logs, setLogs] = useState<LoginLogItem[]>([]);
  const [evals, setEvals] = useState<EvalRunItem[]>([]);
  const [fixtures, setFixtures] = useState<FixtureItem[]>([]);
  const [modelMeta, setModelMeta] = useState<Record<string, unknown> | null>(null);

  const [statusEdit, setStatusEdit] = useState<IncidentItem["status"]>("open");
  const [noteEdit, setNoteEdit] = useState("");
  const [sandboxHtml, setSandboxHtml] = useState<string | null>(null);

  // Ingest forms
  const [emlFile, setEmlFile] = useState<File | null>(null);
  const [emlUser, setEmlUser] = useState("usr_aarav");
  const [pasteText, setPasteText] = useState("");
  const [pasteLang, setPasteLang] = useState<"en" | "hi" | "mr">("en");
  const [qrImageFile, setQrImageFile] = useState<File | null>(null);
  const [orgFile, setOrgFile] = useState<File | null>(null);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const authHeaders = useCallback(async () => {
    const token = await getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : null;
  }, [getIdToken]);

  const loadAll = useCallback(async () => {
    const hdr = await authHeaders();
    if (!hdr) return;
    try {
      const [incR, evR, lgR, evlR, fxR, modR] = await Promise.all([
        fetch(`${API_BASE_URL}/fz1/incidents`, { headers: hdr }),
        fetch(`${API_BASE_URL}/fz1/events`, { headers: hdr }),
        fetch(`${API_BASE_URL}/fz1/logs`, { headers: hdr }),
        fetch(`${API_BASE_URL}/fz1/evaluations`, { headers: hdr }),
        fetch(`${API_BASE_URL}/fz1/fixtures`, { headers: hdr }),
        fetch(`${API_BASE_URL}/fz1/model/info`, { headers: hdr }),
      ]);
      if (incR.ok) {
        const list = (await incR.json()) as IncidentItem[];
        setIncidents(list);
        if (list.length > 0) {
          setSelected((prev) => list.find((x) => x.id === prev?.id) || list[0]);
          setStatusEdit((prev) => (selected ? prev : list[0].status));
          setNoteEdit((prev) => (selected ? prev : list[0].analyst_notes || ""));
        }
      }
      if (evR.ok) setEvents((await evR.json()) as IngestedEvent[]);
      if (lgR.ok) setLogs((await lgR.json()) as LoginLogItem[]);
      if (evlR.ok) setEvals((await evlR.json()) as EvalRunItem[]);
      if (fxR.ok) setFixtures((await fxR.json()) as FixtureItem[]);
      if (modR.ok) {
        const m = (await modR.json()) as { model: Record<string, unknown> };
        setModelMeta(m.model);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load FZ-1 console.");
    }
  }, [authHeaders]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (user && isAdmin) void loadAll();
  }, [user, isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  const runDemoPipeline = async () => {
    const hdr = await authHeaders();
    if (!hdr) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/fz1/demo/run-fixtures?seed=2027`, {
        method: "POST",
        headers: hdr,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      const d = (await res.json()) as {
        ingested_events: unknown[];
        logs_generated: number;
        incidents_created: number;
      };
      setNotice(
        hi
          ? `पाइपलाइन पूर्ण: ${d.ingested_events.length} ईमेल (EN/HI/MR), ${d.logs_generated} सिंथेटिक लॉग, ${d.incidents_created} एकीकृत घटनाएँ बनीं।`
          : `Pipeline complete: ingested ${d.ingested_events.length} EN/HI/MR fixtures, generated ${d.logs_generated} login logs, correlated ${d.incidents_created} unified incident(s).`
      );
      setTab("incidents");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo run failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleUploadEml = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emlFile) return;
    const hdr = await authHeaders();
    if (!hdr) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", emlFile);
      fd.append("user_key", emlUser);
      fd.append("language", pasteLang);
      const res = await fetch(`${API_BASE_URL}/fz1/ingest/eml`, { method: "POST", headers: hdr, body: fd });
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        throw new Error(b?.detail || `HTTP ${res.status}`);
      }
      const d = (await res.json()) as { event: IngestedEvent; correlated_incidents_created: number };
      setNotice(
        `Scanned .eml: ML Score ${d.event.ml_score}/100, decoded ${d.event.decoded_qr_urls.length} QR(s), ${d.correlated_incidents_created} new incident(s) correlated.`
      );
      setTab("incidents");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : ".eml upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const handlePasteIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim()) return;
    const hdr = await authHeaders();
    if (!hdr) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("text", pasteText);
      fd.append("user_key", emlUser);
      fd.append("language", pasteLang);
      if (qrImageFile) fd.append("qr_image", qrImageFile);
      const res = await fetch(`${API_BASE_URL}/fz1/ingest/message`, { method: "POST", headers: hdr, body: fd });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = (await res.json()) as { event: IngestedEvent };
      setNotice(`Message scored: ${d.event.ml_score}/100 (${d.event.severity.toUpperCase()}).`);
      setPasteText("");
      setQrImageFile(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Message ingest failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateIncident = async () => {
    if (!selected) return;
    const hdr = await authHeaders();
    if (!hdr) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`${API_BASE_URL}/fz1/incidents/${selected.id}`, {
        method: "PATCH",
        headers: { ...hdr, "Content-Type": "application/json" },
        body: JSON.stringify({ status: statusEdit, analyst_notes: noteEdit }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const updated = (await res.json()) as IncidentItem;
      setIncidents((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      setSelected(updated);
      setNotice(hi ? "घटना स्थिति व नोट सहेजे गए।" : "Incident status & note saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleFeedback = async (label: 0 | 1) => {
    if (!selected) return;
    const hdr = await authHeaders();
    if (!hdr) return;
    const urlSample = selected.qr_destinations[0]?.resolved || "";
    const res = await fetch(`${API_BASE_URL}/fz1/feedback`, {
      method: "POST",
      headers: { ...hdr, "Content-Type": "application/json" },
      body: JSON.stringify({
        incident_id: selected.id,
        url_sample: urlSample,
        text_sample: selected.explanation_en.slice(0, 300),
        analyst_label: label,
        note: noteEdit,
      }),
    });
    if (res.ok) {
      const d = (await res.json()) as { total_feedback: number };
      setNotice(`Feedback saved (${d.total_feedback} total sample(s) queued for retraining).`);
    }
  };

  const handleRetrain = async () => {
    const hdr = await authHeaders();
    if (!hdr) return;
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE_URL}/fz1/model/retrain`, { method: "POST", headers: hdr });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const meta = (await res.json()) as Record<string, unknown>;
      setModelMeta(meta);
      setNotice(`Model retrained (${String(meta.model_version)}, F1=${String(meta.held_out_f1)}).`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Retrain failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleEvaluate = async () => {
    const hdr = await authHeaders();
    if (!hdr) return;
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      if (orgFile) fd.append("test_file", orgFile);
      const res = await fetch(`${API_BASE_URL}/fz1/evaluate`, { method: "POST", headers: hdr, body: fd });
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        throw new Error(b?.detail || `HTTP ${res.status}`);
      }
      setNotice("Evaluation run saved.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed.");
    } finally {
      setBusy(false);
    }
  };

  const openSandboxPreview = async (fixtureId: string) => {
    const hdr = await authHeaders();
    if (!hdr) return;
    const res = await fetch(`${API_BASE_URL}/fz1/fixtures/${encodeURIComponent(fixtureId)}/sandbox-html`, { headers: hdr });
    if (res.ok) setSandboxHtml(await res.text());
    else setError("No local inert sandbox HTML fixture available for this event.");
  };

  if (authLoading) {
    return <div className="mx-auto max-w-6xl px-6 py-12 text-sm text-fg-muted">{hi ? "लोड हो रहा है…" : "Loading…"}</div>;
  }

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-6 py-12 lg:px-8">
        <PageHeader
          eyebrow={hi ? "प्रतिबंधित" : "Restricted"}
          title="FZ-1 Quishing-to-Incident"
          subtitle={hi ? "केवल एडमिन खातों के लिए उपलब्ध।" : "Restricted to administrator accounts."}
        />
        <Link href={user ? "/" : "/signin"} className="fl-focus-ring inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg">
          {user ? (hi ? "होम" : "Go home") : hi ? "साइन इन" : "Sign in"}
        </Link>
      </div>
    );
  }

  const latestEval = evals[0] || null;
  const totalRawAlerts = incidents.reduce((sum, i) => sum + i.raw_alert_count, 0);
  const anomaliesCount = logs.filter((l) => l.is_anomaly).length;
  const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-6 py-8 lg:px-8">
      {/* Prominent Flagship Header */}
      <div className="fl-card relative overflow-hidden border-primary/40 bg-gradient-to-br from-surface-tint/50 via-surface to-bg p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-3xl space-y-2.5">
            <Link href="/analyst" className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted hover:text-primary">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{hi ? "एनालिस्ट डैशबोर्ड" : "Back to Analyst Dashboard"}</span>
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-primary-fg">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Incursion 2027 · FZ-1 Flagship
              </span>
              <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                NEVER VISITS LIVE LINKS
              </span>
            </div>
            <h1 className="font-heading text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
              {hi ? "Quishing-to-Incident: एकीकृत खतरा पहचान" : "Quishing-to-Incident: Unified Threat Detection"}
            </h1>
            <p className="text-sm leading-relaxed text-fg-muted">
              {hi
                ? ".eml और संदेश इनजेस्ट करें, सर्वर पर QR डीकोड करें, स्थानीय फ़िक्सचर से शॉर्ट लिंक खोलें, स्टैटिक ML से स्कोर करें और लॉगिन विसंगति से जोड़कर 3 अलर्ट को 1 घटना में बदलें।"
                : "Ingest .eml files & messages, decode hidden QR codes server-side, unshorten via local inert fixtures, score with static-feature ML, and correlate downstream login anomalies — replacing 3 siloed alerts with 1 unified incident timeline."}
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void runDemoPipeline()}
            className="fl-focus-ring inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-primary-fg shadow-lg hover:bg-primary-hover disabled:opacity-50"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>{busy ? (hi ? "चल रहा है…" : "Running…") : hi ? "EN/HI/MR डेमो चलाएँ" : "Run EN/HI/MR Pipeline"}</span>
          </button>
        </div>

        {/* Live KPI Strip */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-bg/80 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Alert Correlation</p>
            <p className="mt-1 font-heading text-2xl font-extrabold text-primary">
              {totalRawAlerts} → {incidents.length}
            </p>
            <p className="text-[11px] text-fg-muted">{hi ? "अलग अलर्ट → एकीकृत घटनाएँ" : "raw alerts → unified incidents"}</p>
          </div>
          <div className="rounded-xl border border-border bg-bg/80 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">QRs Decoded Safely</p>
            <p className="mt-1 font-heading text-2xl font-extrabold text-fg">
              {events.reduce((s, e) => s + e.decoded_qr_urls.length, 0)}
            </p>
            <p className="text-[11px] text-fg-muted">{events.length} ingested email/msg events</p>
          </div>
          <div className="rounded-xl border border-border bg-bg/80 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Login Anomalies</p>
            <p className="mt-1 font-heading text-2xl font-extrabold text-amber-400">{anomaliesCount}</p>
            <p className="text-[11px] text-fg-muted">{logs.length} synthetic auth events</p>
          </div>
          <div className="rounded-xl border border-border bg-bg/80 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Classifier F1 / Latency</p>
            <p className="mt-1 font-heading text-2xl font-extrabold text-emerald-400">
              {latestEval ? `${pct(latestEval.f1)}` : "—"}
            </p>
            <p className="text-[11px] text-fg-muted">
              {latestEval ? `${latestEval.avg_latency_ms.toFixed(1)} ms avg · Corr ${pct(latestEval.correlation_accuracy)}` : "Run evaluation"}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {[
          { id: "incidents", label: hi ? `घटनाएँ (${incidents.length})` : `Correlated Incidents (${incidents.length})`, icon: ShieldAlert },
          { id: "ingest", label: hi ? ".eml व संदेश इनजेस्ट" : "Ingest (.eml / QR / EN·HI·MR)", icon: Mail },
          { id: "logs", label: hi ? `लॉगिन लॉग (${anomaliesCount})` : `Login Anomalies (${anomaliesCount})`, icon: Activity },
          { id: "eval", label: hi ? "मूल्यांकन व फ़ीडबैक" : "Evaluation & Feedback", icon: BarChart3 },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors ${
                tab === t.id ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-fg-muted hover:text-fg"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {notice ? <p role="status" className="fl-card border-emerald-500/40 px-4 py-3 text-xs text-emerald-300">{notice}</p> : null}
      {error ? <p role="alert" className="fl-card border-red-500/40 px-4 py-3 text-xs text-red-400">{error}</p> : null}

      {/* TAB 1: Correlated Incidents & Timeline */}
      {tab === "incidents" ? (
        incidents.length === 0 ? (
          <div className="fl-card space-y-3 p-10 text-center">
            <QrCode className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
            <p className="text-sm text-fg-muted">
              {hi
                ? "शुरू करने के लिए ऊपर 'EN/HI/MR डेमो चलाएँ' दबाएँ या '.eml व संदेश इनजेस्ट' टैब से फ़ाइल अपलोड करें।"
                : "Click 'Run EN/HI/MR Pipeline' above to ingest inert phishing emails with hidden QR codes, generate synthetic login logs, and watch 3 separate alerts collapse into 1 incident timeline."}
            </p>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-2.5 lg:col-span-4">
              {incidents.map((inc) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => {
                    setSelected(inc);
                    setStatusEdit(inc.status);
                    setNoteEdit(inc.analyst_notes || "");
                    setSandboxHtml(null);
                  }}
                  className={`fl-focus-ring w-full rounded-xl border p-4 text-left transition-colors ${
                    selected?.id === inc.id ? "border-primary bg-surface-tint/40" : "border-border bg-surface hover:border-border-strong"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <SeverityBadge level={inc.severity} />
                    <span className="rounded-md bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
                      {inc.raw_alert_count} → 1
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-semibold leading-snug text-fg">
                    {hi ? inc.title_hi : inc.title_en}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-fg-muted">
                    <span>Score: <strong className="text-fg">{inc.risk_score}</strong>/100</span>
                    <span className="capitalize">{inc.status.replaceAll("_", " ")}</span>
                  </div>
                </button>
              ))}
            </div>

            <div className="space-y-5 lg:col-span-8">
              {selected ? (
                <section className="fl-card space-y-5 p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <SeverityBadge level={selected.severity} />
                        <span className="font-heading text-lg font-bold text-fg">{selected.risk_score}/100</span>
                        <span className="rounded-full bg-surface-tint px-2.5 py-0.5 text-[11px] font-bold text-primary">
                          {selected.raw_alert_count} alerts collapsed → 1 incident
                        </span>
                      </div>
                      <h2 className="font-heading text-xl font-bold text-fg">
                        {hi ? selected.title_hi : selected.title_en}
                      </h2>
                    </div>

                    {selected.sandbox_fixture_id ? (
                      <button
                        type="button"
                        onClick={() => void openSandboxPreview(selected.sandbox_fixture_id!)}
                        className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-border-strong px-4 text-xs font-semibold text-fg hover:bg-surface-elevated"
                      >
                        <Eye className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        <span>Sandbox Preview</span>
                      </button>
                    ) : null}
                  </div>

                  {/* Unified Plain-Language Explanation */}
                  <p className="rounded-xl border border-border bg-bg p-4 text-sm leading-relaxed text-fg">
                    {hi ? selected.explanation_hi : selected.explanation_en}
                  </p>

                  {/* Unified Attack Timeline */}
                  <div className="space-y-3">
                    <h3 className="font-heading text-sm font-semibold text-fg">
                      {hi ? "एकीकृत हमला टाइमलाइन" : "Unified Cross-Channel Timeline"}
                    </h3>
                    <ol className="space-y-3 border-l-2 border-primary/50 pl-4">
                      {selected.timeline.map((step, i) => (
                        <li key={i} className="relative rounded-xl border border-border bg-bg p-3.5">
                          <span
                            aria-hidden="true"
                            className="absolute -left-[23px] top-4 h-3 w-3 rounded-full border-2 border-bg bg-primary"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-muted">
                            <span className="font-semibold uppercase tracking-wider text-primary">
                              {step.stage.replaceAll("_", " ")}
                            </span>
                            <span>{new Date(step.timestamp).toLocaleString("en-IN")}</span>
                          </div>
                          <p className="mt-1 text-sm font-semibold text-fg">{hi ? step.title_hi : step.title_en}</p>
                          <p className="mt-0.5 break-all font-mono text-[11px] text-fg-muted">{step.detail}</p>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Bonus: Sandboxed local fixture preview (scripts/forms/navigation disabled) */}
                  {sandboxHtml ? (
                    <div className="space-y-2 rounded-xl border border-amber-500/40 bg-bg p-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-amber-300">
                          Sandboxed Inert Fixture (`iframe sandbox=""` — scripts & forms disabled)
                        </span>
                        <button type="button" onClick={() => setSandboxHtml(null)} className="text-fg-muted hover:text-fg">
                          Close
                        </button>
                      </div>
                      <iframe
                        sandbox=""
                        srcDoc={sandboxHtml}
                        title="Sandboxed inert phishing fixture"
                        className="h-72 w-full rounded-lg border border-border bg-white"
                      />
                    </div>
                  ) : null}

                  {/* Analyst Review + Bonus Feedback Buttons */}
                  <div className="space-y-3 border-t border-border pt-4">
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <select
                        value={statusEdit}
                        onChange={(e) => setStatusEdit(e.target.value as IncidentItem["status"])}
                        className="fl-focus-ring h-10 rounded-lg border border-border bg-bg px-3 text-xs text-fg"
                      >
                        <option value="open">Open</option>
                        <option value="investigating">Investigating</option>
                        <option value="confirmed">Confirmed phishing</option>
                        <option value="false_positive">False positive</option>
                      </select>
                      <input
                        type="text"
                        value={noteEdit}
                        onChange={(e) => setNoteEdit(e.target.value)}
                        placeholder={hi ? "एनालिस्ट नोट लिखें…" : "Add analyst investigation note…"}
                        className="fl-focus-ring h-10 flex-1 rounded-lg border border-border bg-bg px-3 text-xs text-fg"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleUpdateIncident()}
                        className="fl-focus-ring h-10 rounded-full bg-primary px-5 text-xs font-semibold text-primary-fg"
                      >
                        {hi ? "सहेजें" : "Save"}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="text-fg-muted">Feedback for ML retraining:</span>
                      <button type="button" onClick={() => void handleFeedback(1)} className="fl-focus-ring rounded-full border border-red-500/40 px-3 py-1 font-medium text-red-400 hover:bg-red-500/10">
                        Mark True Phishing
                      </button>
                      <button type="button" onClick={() => void handleFeedback(0)} className="fl-focus-ring rounded-full border border-emerald-500/40 px-3 py-1 font-medium text-emerald-400 hover:bg-emerald-500/10">
                        Mark Benign
                      </button>
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          </div>
        )
      ) : null}

      {/* TAB 2: .eml Upload + Pasted Message + EN/HI/MR Fixtures */}
      {tab === "ingest" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleUploadEml} className="fl-card space-y-4 p-6">
            <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-fg">
              <Upload className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{hi ? ".eml ईमेल अपलोड करें" : "Upload .eml Email File"}</span>
            </h2>
            <p className="text-xs text-fg-muted">
              Extracts text links, inline MIME images (`cid:`), and image attachments; decodes QR codes server-side (`zxing-cpp`); resolves short links ONLY via local fixture map.
            </p>
            <input type="file" accept=".eml,message/rfc822" onChange={(e) => setEmlFile(e.target.files?.[0] || null)} required className="block w-full text-xs text-fg" />
            <div className="grid gap-3 sm:grid-cols-2">
              <select value={emlUser} onChange={(e) => setEmlUser(e.target.value)} className="fl-focus-ring h-10 rounded-lg border border-border bg-bg px-3 text-xs text-fg">
                <option value="usr_aarav">usr_aarav (Delhi)</option>
                <option value="usr_priya">usr_priya (Mumbai)</option>
                <option value="usr_rohan">usr_rohan (Pune)</option>
                <option value="usr_meera">usr_meera (Bengaluru)</option>
              </select>
              <select value={pasteLang} onChange={(e) => setPasteLang(e.target.value as "en" | "hi" | "mr")} className="fl-focus-ring h-10 rounded-lg border border-border bg-bg px-3 text-xs text-fg">
                <option value="en">English</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="mr">Marathi (मराठी)</option>
              </select>
            </div>
            <button type="submit" disabled={busy || !emlFile} className="fl-focus-ring h-11 w-full rounded-full bg-primary text-sm font-semibold text-primary-fg disabled:opacity-50">
              Analyze .eml & Correlate
            </button>
          </form>

          <form onSubmit={handlePasteIngest} className="fl-card space-y-4 p-6">
            <h2 className="font-heading text-base font-semibold text-fg">
              {hi ? "संदेश पेस्ट करें (+ वैकल्पिक QR छवि)" : "Paste Message (+ Optional QR Image)"}
            </h2>
            <textarea rows={4} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder="Paste English, Hindi, or Marathi message text…" required className="fl-focus-ring w-full rounded-lg border border-border bg-bg p-3 text-xs text-fg" />
            <input type="file" accept="image/*" onChange={(e) => setQrImageFile(e.target.files?.[0] || null)} className="block w-full text-xs text-fg" />
            <button type="submit" disabled={busy || !pasteText.trim()} className="fl-focus-ring h-11 w-full rounded-full border border-border-strong bg-bg text-sm font-semibold text-fg hover:bg-surface-elevated disabled:opacity-50">
              Score Message & QR
            </button>
          </form>

          <section className="fl-card space-y-3 p-6 lg:col-span-2">
            <h3 className="font-heading text-sm font-semibold text-fg">
              Prepared Inert Fixtures (English, Hindi & Marathi)
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {fixtures.map((f) => (
                <div key={f.id} className="space-y-1.5 rounded-xl border border-border bg-bg p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold uppercase text-primary">{f.language}</span>
                    <span className={`text-[10px] font-bold ${f.label_is_phishing ? "text-red-400" : "text-emerald-400"}`}>
                      {f.label_is_phishing ? "QUISHING" : "BENIGN"}
                    </span>
                  </div>
                  <p className="font-medium text-fg">{f.title}</p>
                  <p className="truncate font-mono text-[10px] text-fg-muted">{f.qr_url}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* TAB 3: Login Logs & Anomalies */}
      {tab === "logs" ? (
        <section className="fl-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-6 py-4">
            <h2 className="font-heading text-base font-semibold text-fg">
              Simulated Auth Logs (New Location, Impossible Travel, Odd Hours)
            </h2>
            <span className="text-xs text-fg-muted">{anomaliesCount} anomalies / {logs.length} logs</span>
          </div>
          <div className="max-h-[540px] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-elevated text-fg-muted">
                <tr>
                  <th className="px-4 py-3">Time (IST)</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Device / IP</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((l) => (
                  <tr key={l.id} className={l.is_anomaly ? "bg-red-500/5" : ""}>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-fg-muted">
                      {new Date(l.event_time).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                    </td>
                    <td className="px-4 py-3 font-mono text-fg">{l.user_key}</td>
                    <td className="px-4 py-3 text-fg">{l.city}, {l.country}</td>
                    <td className="px-4 py-3 text-fg-muted">{l.device_label} · {l.ip_masked}</td>
                    <td className="px-4 py-3">
                      {l.is_anomaly ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-400">
                          <AlertTriangle className="h-3 w-3" />
                          {l.anomaly_types.join(", ").replaceAll("_", " ")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" /> Normal
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* TAB 4: Evaluation, Organizer Test Upload & Model Retraining */}
      {tab === "eval" ? (
        <div className="space-y-6">
          {latestEval ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { label: "Precision", val: pct(latestEval.precision) },
                { label: "Recall", val: pct(latestEval.recall) },
                { label: "False-Positive Rate", val: pct(latestEval.false_positive_rate) },
                { label: "Correlation Accuracy", val: pct(latestEval.correlation_accuracy) },
                { label: "Avg Latency", val: `${latestEval.avg_latency_ms.toFixed(1)} ms` },
              ].map((kpi) => (
                <div key={kpi.label} className="fl-card p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{kpi.label}</p>
                  <p className="mt-1 font-heading text-2xl font-bold text-fg">{kpi.val}</p>
                </div>
              ))}
            </div>
          ) : null}

          <div className="grid gap-6 md:grid-cols-2">
            <section className="fl-card space-y-4 p-6">
              <h2 className="font-heading text-base font-semibold text-fg">
                Evaluate on Held-Out Split or Organizer Test Set
              </h2>
              <p className="text-xs text-fg-muted">
                Optional CSV/JSON columns: <code>url</code>, <code>label</code> (0 or 1), and optional <code>text</code>.
              </p>
              <input type="file" accept=".csv,.json" onChange={(e) => setOrgFile(e.target.files?.[0] || null)} className="block w-full text-xs text-fg" />
              <button type="button" disabled={busy} onClick={() => void handleEvaluate()} className="fl-focus-ring h-10 w-full rounded-full bg-primary text-xs font-semibold text-primary-fg disabled:opacity-50">
                {orgFile ? "Evaluate Organizer Test Set" : "Evaluate Held-Out Static Split"}
              </button>
            </section>

            <section className="fl-card space-y-4 p-6">
              <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-fg">
                <RefreshCw className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Saved Static-Feature ML Model</span>
              </h2>
              {modelMeta ? (
                <div className="space-y-1 text-xs text-fg-muted">
                  <p>Version: <strong className="text-fg">{String(modelMeta.model_version)}</strong> · Algorithm: <strong className="text-fg">{String(modelMeta.algorithm)}</strong></p>
                  <p>Train: {String(modelMeta.train_size)} · Test: {String(modelMeta.test_size)} · Feedback rows: {String(modelMeta.extra_feedback_rows ?? 0)}</p>
                  <p className="pt-1 text-[11px]">{String(modelMeta.dataset_note)}</p>
                </div>
              ) : null}
              <button type="button" disabled={busy} onClick={() => void handleRetrain()} className="fl-focus-ring h-10 w-full rounded-full border border-border-strong bg-bg text-xs font-semibold text-fg hover:bg-surface-elevated disabled:opacity-50">
                Retrain Classifier with Analyst Feedback
              </button>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
