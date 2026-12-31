"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Database,
  Download,
  FileText,
  GitBranch,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { API_BASE_URL, type RiskLevel } from "@/lib/api";
import { PageHeader, SeverityBadge } from "@/components/ui";
import { MuleTraceGraph, type GraphPayload } from "@/components/muletrace-graph";

interface DatasetSummary {
  id: string;
  name: string;
  source: string;
  is_synthetic: boolean;
  seed: number | null;
  account_count: number;
  transfer_count: number;
  created_at: string;
}

interface TrailEvent {
  tx_key: string;
  src: string;
  dst: string;
  amount_inr: number;
  timestamp: string;
  channel: string;
  role: "inflow" | "outflow";
  tag: "merge" | "split" | "hop";
}

interface MtAlertItem {
  id: string;
  dataset_id: string;
  account_key: string;
  region: string | null;
  risk_score: number;
  severity: RiskLevel;
  flagged: boolean;
  detector_used: string;
  signals: Record<string, unknown>;
  reasons_en: string[];
  reasons_hi: string[];
  supporting_tx_keys: string[];
  trail_events: TrailEvent[];
  review_status: "needs_review" | "reviewing" | "escalated" | "cleared" | "unflagged";
  analyst_notes: string | null;
  disclaimer_en: string;
  disclaimer_hi: string;
}

interface BinaryMetrics {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number;
  recall: number;
  f1: number;
  false_alert_rate: number;
}

interface EvalRun {
  id: string;
  active_detector: string;
  rules_metrics: BinaryMetrics;
  baseline_metrics: BinaryMetrics;
  ml_metrics: BinaryMetrics | null;
  ml_beat_rules: boolean;
  test_account_count: number;
  train_account_count: number;
  threshold_rule: number;
  threshold_baseline_amount: number;
  notes: string | null;
}

interface LegitExample {
  account_key: string;
  account_type: string;
  pattern_tag: string | null;
  alert: MtAlertItem;
  why_not_flagged_en: string;
  why_not_flagged_hi: string;
}

export default function MuleTracePage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const { user, isAdmin, loading: authLoading, getIdToken } = useAuth();

  const [tab, setTab] = useState<"alerts" | "legit" | "eval" | "data">("alerts");
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [activeDsId, setActiveDsId] = useState<string>("");
  const [alerts, setAlerts] = useState<MtAlertItem[]>([]);
  const [selectedAlert, setSelectedAlert] = useState<MtAlertItem | null>(null);
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [evalRun, setEvalRun] = useState<EvalRun | null>(null);
  const [legitEx, setLegitEx] = useState<LegitExample | null>(null);
  const [legitGraph, setLegitGraph] = useState<GraphPayload | null>(null);

  const [reviewStatus, setReviewStatus] = useState<string>("needs_review");
  const [reviewNote, setReviewNote] = useState("");
  const [caseSummary, setCaseSummary] = useState<string | null>(null);

  // Replay slider over supporting trail events
  const [replayIdx, setReplayIdx] = useState<number>(999);
  const [replaying, setReplaying] = useState(false);

  // Dataset loader state
  const [genSeed, setGenSeed] = useState("2027");
  const [genName, setGenName] = useState("Synthetic India Payment Graph");
  const [txFile, setTxFile] = useState<File | null>(null);
  const [accFile, setAccFile] = useState<File | null>(null);
  const [colMapping, setColMapping] = useState(
    JSON.stringify(
      {
        src_account: "src_account",
        dst_account: "dst_account",
        amount_inr: "amount",
        timestamp: "timestamp",
        device_id: "device_id",
        beneficiary_id: "beneficiary_id",
      },
      null,
      2
    )
  );

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const authHeaders = useCallback(async () => {
    const token = await getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : null;
  }, [getIdToken]);

  const loadWorkspace = useCallback(
    async (dsId?: string) => {
      const hdr = await authHeaders();
      if (!hdr) return;
      setError(null);
      try {
        const dsRes = await fetch(`${API_BASE_URL}/muletrace/datasets`, { headers: hdr });
        if (!dsRes.ok) throw new Error(`HTTP ${dsRes.status}`);
        const dsList = (await dsRes.json()) as DatasetSummary[];
        setDatasets(dsList);
        const picked = dsId || activeDsId || dsList[0]?.id || "";
        setActiveDsId(picked);
        if (!picked) {
          setAlerts([]);
          setSelectedAlert(null);
          setEvalRun(null);
          setLegitEx(null);
          return;
        }

        const [alRes, evRes, lgRes] = await Promise.all([
          fetch(`${API_BASE_URL}/muletrace/alerts?dataset_id=${encodeURIComponent(picked)}&flagged_only=true`, { headers: hdr }),
          fetch(`${API_BASE_URL}/muletrace/evaluation?dataset_id=${encodeURIComponent(picked)}`, { headers: hdr }),
          fetch(`${API_BASE_URL}/muletrace/legitimate-example?dataset_id=${encodeURIComponent(picked)}`, { headers: hdr }),
        ]);

        if (alRes.ok) {
          const d = (await alRes.json()) as { alerts: MtAlertItem[] };
          setAlerts(d.alerts);
          if (d.alerts.length > 0) {
            const first = d.alerts[0];
            setSelectedAlert(first);
            setReviewStatus(first.review_status);
            setReviewNote(first.analyst_notes || "");
            setReplayIdx(first.trail_events.length);
            const gRes = await fetch(
              `${API_BASE_URL}/muletrace/accounts/${encodeURIComponent(first.account_key)}/graph?dataset_id=${encodeURIComponent(picked)}`,
              { headers: hdr }
            );
            if (gRes.ok) setGraph((await gRes.json()) as GraphPayload);
          } else {
            setSelectedAlert(null);
            setGraph(null);
          }
        }
        if (evRes.ok) {
          const evData = (await evRes.json()) as { evaluation: EvalRun };
          setEvalRun(evData.evaluation);
        }
        if (lgRes.ok) {
          const lgData = (await lgRes.json()) as LegitExample;
          setLegitEx(lgData);
          const lgGRes = await fetch(
            `${API_BASE_URL}/muletrace/accounts/${encodeURIComponent(lgData.account_key)}/graph?dataset_id=${encodeURIComponent(picked)}`,
            { headers: hdr }
          );
          if (lgGRes.ok) setLegitGraph((await lgGRes.json()) as GraphPayload);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load MuleTrace workspace.");
      }
    },
    [authHeaders, activeDsId]
  );

  useEffect(() => {
    if (user && isAdmin) void loadWorkspace();
  }, [user, isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectAlert = async (al: MtAlertItem) => {
    setSelectedAlert(al);
    setReviewStatus(al.review_status);
    setReviewNote(al.analyst_notes || "");
    setCaseSummary(null);
    setReplaying(false);
    setReplayIdx(al.trail_events.length);
    const hdr = await authHeaders();
    if (!hdr) return;
    const gRes = await fetch(
      `${API_BASE_URL}/muletrace/accounts/${encodeURIComponent(al.account_key)}/graph?dataset_id=${encodeURIComponent(al.dataset_id)}`,
      { headers: hdr }
    );
    if (gRes.ok) setGraph((await gRes.json()) as GraphPayload);
  };

  // Time replay timer
  useEffect(() => {
    if (!replaying || !selectedAlert) return;
    const total = selectedAlert.trail_events.length;
    if (replayIdx >= total) {
      setReplaying(false);
      return;
    }
    const timer = window.setTimeout(() => setReplayIdx((i) => Math.min(total, i + 1)), 650);
    return () => window.clearTimeout(timer);
  }, [replaying, replayIdx, selectedAlert]);

  const visibleTxKeys = useMemo(() => {
    if (!selectedAlert) return null;
    if (replayIdx >= selectedAlert.trail_events.length) return null;
    return new Set(selectedAlert.trail_events.slice(0, replayIdx).map((e) => e.tx_key));
  }, [selectedAlert, replayIdx]);

  const handleGenerate = async () => {
    const hdr = await authHeaders();
    if (!hdr) return;
    setBusy(true);
    setMsg(null);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/muletrace/datasets/generate`, {
        method: "POST",
        headers: { ...hdr, "Content-Type": "application/json" },
        body: JSON.stringify({ name: genName.trim() || "Synthetic India Graph", seed: Number(genSeed) || 2027 }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      const d = (await res.json()) as { dataset: DatasetSummary; flagged_count: number };
      setMsg(
        hi
          ? `सिंथेटिक ग्राफ़ तैयार (${d.dataset.account_count} खाते, ${d.dataset.transfer_count} ट्रांसफ़र, ${d.flagged_count} संभावित जोखिम अलर्ट)।`
          : `Generated synthetic graph (${d.dataset.account_count} accounts, ${d.dataset.transfer_count} transfers, ${d.flagged_count} potential-risk alerts).`
      );
      setTab("alerts");
      await loadWorkspace(d.dataset.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txFile) return;
    const hdr = await authHeaders();
    if (!hdr) return;
    setBusy(true);
    setMsg(null);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("name", txFile.name.replace(/\.[^.]+$/, ""));
      fd.append("transfers_file", txFile);
      if (accFile) fd.append("accounts_file", accFile);
      if (colMapping.trim()) fd.append("transfer_mapping_json", colMapping);
      const res = await fetch(`${API_BASE_URL}/muletrace/datasets/upload`, {
        method: "POST",
        headers: hdr,
        body: fd,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.detail || `HTTP ${res.status}`);
      }
      const d = (await res.json()) as { dataset: DatasetSummary; flagged_count: number };
      setMsg(`Uploaded & analysed ${d.dataset.name}: ${d.flagged_count} flagged for review.`);
      setTab("alerts");
      await loadWorkspace(d.dataset.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveReview = async () => {
    if (!selectedAlert) return;
    const hdr = await authHeaders();
    if (!hdr) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/muletrace/alerts/${selectedAlert.id}`, {
        method: "PATCH",
        headers: { ...hdr, "Content-Type": "application/json" },
        body: JSON.stringify({ review_status: reviewStatus, note: reviewNote }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const updated = (await res.json()) as MtAlertItem;
      setAlerts((prev) => prev.map((a) => (a.id === updated.id ? { ...a, ...updated } : a)));
      setSelectedAlert((prev) => (prev ? { ...prev, ...updated } : updated));
      setMsg(hi ? "समीक्षा स्थिति व नोट सहेजे गए।" : "Review status and note saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save review.");
    } finally {
      setBusy(false);
    }
  };

  const handleCaseSummary = async () => {
    if (!selectedAlert) return;
    const hdr = await authHeaders();
    if (!hdr) return;
    const res = await fetch(`${API_BASE_URL}/muletrace/alerts/${selectedAlert.id}/case-summary`, { headers: hdr });
    if (res.ok) {
      const d = (await res.json()) as { summary_en: string; summary_hi: string };
      setCaseSummary(hi ? d.summary_hi : d.summary_en);
    }
  };

  const handleExportGraphml = async () => {
    if (!activeDsId) return;
    const hdr = await authHeaders();
    if (!hdr) return;
    const res = await fetch(`${API_BASE_URL}/muletrace/datasets/${activeDsId}/export/graphml?flagged_only=true`, { headers: hdr });
    if (!res.ok) {
      setError("Could not export GraphML.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `muletrace-${activeDsId.slice(0, 8)}.graphml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (authLoading) {
    return <div className="mx-auto max-w-6xl px-6 py-12 text-sm text-fg-muted">{hi ? "लोड हो रहा है…" : "Loading…"}</div>;
  }

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-6 py-12 lg:px-8">
        <PageHeader
          eyebrow={hi ? "प्रतिबंधित" : "Restricted"}
          title="FZ-2 MuleTrace India"
          subtitle={hi ? "केवल एडमिन खातों के लिए उपलब्ध।" : "Restricted to administrator accounts."}
        />
        <Link href={user ? "/" : "/signin"} className="fl-focus-ring inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg">
          {user ? (hi ? "होम" : "Go home") : hi ? "साइन इन" : "Sign in"}
        </Link>
      </div>
    );
  }

  const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-6 py-8 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link href="/analyst" className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted hover:text-primary">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{hi ? "एनालिस्ट डैशबोर्ड पर लौटें" : "Back to Analyst Dashboard"}</span>
          </Link>
          <PageHeader
            eyebrow="FZ-2 · MuleTrace India"
            title={hi ? "सिंथेटिक म्यूल-नेटवर्क व मनी ट्रेल विश्लेषण" : "Mule-Network & Money Trail Investigation"}
            subtitle={
              hi
                ? "सिंथेटिक डेटा केवल — अलर्ट का अर्थ 'संभावित जोखिम, समीक्षा आवश्यक' है, किसी के दोषी होने का प्रमाण नहीं।"
                : "Synthetic data only — alerts indicate potential risk needing analyst review, never proof of wrongdoing."
            }
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-400">
            SYNTHETIC DATA ONLY
          </span>
          {activeDsId ? (
            <button
              type="button"
              onClick={() => void handleExportGraphml()}
              className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-border-strong bg-surface px-4 text-xs font-semibold text-fg hover:bg-surface-elevated"
            >
              <Download className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Export GraphML</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {[
          { id: "alerts", label: hi ? `अलर्ट (${alerts.length})` : `Alerts (${alerts.length})`, icon: GitBranch },
          { id: "legit", label: hi ? "वैध खाता उदाहरण" : "Legitimate Example", icon: ShieldCheck },
          { id: "eval", label: hi ? "मूल्यांकन" : "Evaluation", icon: BarChart3 },
          { id: "data", label: hi ? "डेटा लोड करें" : "Load Dataset", icon: Database },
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

        {datasets.length > 0 ? (
          <select
            value={activeDsId}
            onChange={(e) => void loadWorkspace(e.target.value)}
            aria-label="Select dataset"
            className="fl-focus-ring ml-auto h-9 rounded-full border border-border bg-bg px-3 text-xs text-fg"
          >
            {datasets.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.account_count}a / {d.transfer_count}tx)
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {msg ? <p role="status" className="fl-card border-emerald-500/40 px-4 py-3 text-xs text-emerald-300">{msg}</p> : null}
      {error ? <p role="alert" className="fl-card border-red-500/40 px-4 py-3 text-xs text-red-400">{error}</p> : null}

      {/* Empty prompt */}
      {datasets.length === 0 && tab !== "data" ? (
        <div className="fl-card space-y-4 p-8 text-center">
          <p className="text-sm text-fg-muted">
            {hi
              ? "अभी कोई सिंथेटिक ग्राफ़ लोड नहीं हुआ है। शुरू करने के लिए सिंथेटिक डेटासेट जनरेट करें।"
              : "No synthetic transaction graph loaded yet. Generate the seeded synthetic graph (mule rings, fan-in, fan-out, rapid sweeps, and legitimate look-alikes) to begin."}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGenerate()}
            className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            <Database className="h-4 w-4" aria-hidden="true" />
            <span>{busy ? (hi ? "तैयार हो रहा है…" : "Generating…") : hi ? "सिंथेटिक ग्राफ़ जनरेट करें" : "Generate Synthetic Graph"}</span>
          </button>
        </div>
      ) : null}

      {/* Tab 1: Alerts + Cytoscape Graph + Money Trail Replay + Review */}
      {tab === "alerts" && datasets.length > 0 ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
              {hi ? "प्राथमिकता सूची (संभावित जोखिम)" : "Prioritised Alerts (Potential Risk)"}
            </p>
            <div className="max-h-[760px] space-y-2 overflow-y-auto pr-1">
              {alerts.map((a) => {
                const active = selectedAlert?.id === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => void selectAlert(a)}
                    className={`fl-focus-ring w-full rounded-xl border p-3.5 text-left transition-colors ${
                      active ? "border-primary bg-surface-tint/40" : "border-border bg-surface hover:border-border-strong"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-fg">{a.account_key}</span>
                      <SeverityBadge level={a.severity} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-fg-muted">
                      <span>Score: <strong className="text-fg">{a.risk_score}</strong>/100</span>
                      <span className="capitalize">{a.review_status.replaceAll("_", " ")}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-5 lg:col-span-8">
            {selectedAlert ? (
              <>
                <section className="fl-card space-y-4 p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-mono text-lg font-bold text-fg">{selectedAlert.account_key}</h2>
                        <SeverityBadge level={selectedAlert.severity} />
                        <span className="text-sm font-bold text-primary">{selectedAlert.risk_score}/100</span>
                      </div>
                      <p className="text-[11px] text-amber-300">
                        {hi ? selectedAlert.disclaimer_hi : selectedAlert.disclaimer_en}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCaseSummary()}
                      className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-border-strong px-3.5 text-xs font-semibold text-fg hover:bg-surface-elevated"
                    >
                      <FileText className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      <span>{hi ? "केस सारांश" : "Case Summary"}</span>
                    </button>
                  </div>

                  {/* Plain-language EN / HI reasons */}
                  <ul className="space-y-1.5 rounded-xl border border-border bg-bg p-4 text-xs leading-relaxed text-fg">
                    {(hi ? selectedAlert.reasons_hi : selectedAlert.reasons_en).map((r) => (
                      <li key={r}>• {r}</li>
                    ))}
                  </ul>

                  {caseSummary ? (
                    <pre className="whitespace-pre-wrap rounded-xl border border-primary/40 bg-bg p-4 font-mono text-[11px] leading-relaxed text-fg">
                      {caseSummary}
                    </pre>
                  ) : null}

                  {/* Cytoscape.js Connected-Account Graph + Replay */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-heading text-sm font-semibold text-fg">
                        {hi ? "जुड़े खाते, डिवाइस और मनी ट्रेल" : "Connected Accounts & Fund-Movement Graph"}
                      </h3>
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            if (replayIdx >= selectedAlert.trail_events.length) setReplayIdx(0);
                            setReplaying((v) => !v);
                          }}
                          className="fl-focus-ring inline-flex h-8 items-center gap-1 rounded-full bg-primary px-3 text-[11px] font-semibold text-primary-fg"
                        >
                          {replaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 fill-current" />}
                          <span>{replaying ? "Pause" : "Replay"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReplaying(false);
                            setReplayIdx(selectedAlert.trail_events.length);
                          }}
                          className="fl-focus-ring inline-flex h-8 items-center gap-1 rounded-full border border-border px-2.5 text-[11px] text-fg-muted hover:text-fg"
                        >
                          <RotateCcw className="h-3 w-3" /> Reset
                        </button>
                      </div>
                    </div>

                    <input
                      type="range"
                      min={0}
                      max={selectedAlert.trail_events.length}
                      value={Math.min(replayIdx, selectedAlert.trail_events.length)}
                      onChange={(e) => {
                        setReplaying(false);
                        setReplayIdx(Number(e.target.value));
                      }}
                      aria-label="Replay fund movement timeline"
                      className="w-full accent-fuchsia-600"
                    />
                    <p className="text-[11px] text-fg-muted">
                      {hi ? "दिखाए जा रहे ट्रांसफ़र:" : "Replay steps shown:"}{" "}
                      {Math.min(replayIdx, selectedAlert.trail_events.length)} / {selectedAlert.trail_events.length}
                    </p>

                    {graph ? (
                      <MuleTraceGraph
                        graph={graph}
                        visibleTxKeys={visibleTxKeys}
                        onSelectAccount={(ak) => {
                          const found = alerts.find((a) => a.account_key === ak);
                          if (found) void selectAlert(found);
                        }}
                      />
                    ) : null}
                  </div>
                </section>

                {/* Money Trail Splits & Merges */}
                <section className="fl-card space-y-3 p-5">
                  <h3 className="font-heading text-sm font-semibold text-fg">
                    {hi ? "मनी ट्रेल (स्प्लिट और मर्ज)" : "Money Trail Timeline (Splits & Merges)"}
                  </h3>
                  <div className="max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border text-fg-muted">
                        <tr>
                          <th className="py-2 pr-2">Time</th>
                          <th className="py-2 pr-2">From → To</th>
                          <th className="py-2 pr-2">Amount</th>
                          <th className="py-2">Pattern</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border font-mono text-[11px]">
                        {selectedAlert.trail_events.slice(0, replayIdx).map((e) => (
                          <tr key={e.tx_key}>
                            <td className="py-2 pr-2 text-fg-muted">{new Date(e.timestamp).toLocaleString("en-IN")}</td>
                            <td className="py-2 pr-2 text-fg">{e.src} → {e.dst}</td>
                            <td className="py-2 pr-2 text-fg">₹{e.amount_inr.toLocaleString("en-IN")}</td>
                            <td className="py-2">
                              <span className="rounded bg-surface-tint px-1.5 py-0.5 text-[10px] font-semibold uppercase text-primary">
                                {e.tag}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Analyst Review Form */}
                <section className="fl-card space-y-3 p-5">
                  <h3 className="font-heading text-sm font-semibold text-fg">
                    {hi ? "समीक्षा स्थिति व नोट" : "Analyst Review Status & Notes"}
                  </h3>
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <select
                      value={reviewStatus}
                      onChange={(e) => setReviewStatus(e.target.value)}
                      className="fl-focus-ring h-10 rounded-lg border border-border bg-bg px-3 text-xs text-fg"
                    >
                      <option value="needs_review">Needs review</option>
                      <option value="reviewing">Reviewing</option>
                      <option value="escalated">Escalated</option>
                      <option value="cleared">Cleared (benign)</option>
                    </select>
                    <input
                      type="text"
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder={hi ? "संक्षिप्त नोट जोड़ें…" : "Add concise analyst note…"}
                      className="fl-focus-ring h-10 flex-1 rounded-lg border border-border bg-bg px-3 text-xs text-fg"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveReview()}
                      className="fl-focus-ring h-10 rounded-full bg-primary px-5 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
                    >
                      {hi ? "सहेजें" : "Save"}
                    </button>
                  </div>
                </section>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Tab 2: Legitimate Account Correctly NOT Flagged */}
      {tab === "legit" && legitEx ? (
        <section className="fl-card space-y-4 p-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            <h2 className="font-mono text-lg font-bold text-fg">{legitEx.account_key}</h2>
            <SeverityBadge level="low" />
            <span className="rounded-md border border-border bg-bg px-2 py-0.5 text-[11px] capitalize text-fg-muted">
              {legitEx.account_type.replaceAll("_", " ")}
            </span>
          </div>
          <p className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-sm leading-relaxed text-emerald-200">
            {hi ? legitEx.why_not_flagged_hi : legitEx.why_not_flagged_en}
          </p>
          {legitGraph ? <MuleTraceGraph graph={legitGraph} /> : null}
        </section>
      ) : null}

      {/* Tab 3: Held-Out Evaluation Metrics vs Baseline */}
      {tab === "eval" && evalRun ? (
        <div className="space-y-4">
          <div className="fl-card p-5 text-xs leading-relaxed text-fg-muted">
            <strong className="text-fg">Active detector:</strong> <code>{evalRun.active_detector}</code> ·{" "}
            Held-out test split: <strong>{evalRun.test_account_count}</strong> accounts (train: {evalRun.train_account_count}) ·{" "}
            Rule threshold: <code>{evalRun.threshold_rule}</code> · Baseline amount threshold: <code>₹{evalRun.threshold_baseline_amount.toLocaleString("en-IN")}</code>.
            <p className="mt-2">{evalRun.notes}</p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {[
              { name: "Rules + Graph (MuleTrace)", m: evalRun.rules_metrics },
              { name: "Baseline (Amount Threshold)", m: evalRun.baseline_metrics },
              ...(evalRun.ml_metrics
                ? [{ name: `Optional ML (LogReg${evalRun.ml_beat_rules ? " · Active" : " · Not selected"})`, m: evalRun.ml_metrics }]
                : []),
            ].map((card) => (
              <section key={card.name} className="fl-card space-y-3 p-5">
                <h3 className="font-heading text-sm font-semibold text-fg">{card.name}</h3>
                <dl className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-bg p-3">
                    <dt className="text-fg-muted">Precision</dt>
                    <dd className="font-heading text-xl font-bold text-fg">{pct(card.m.precision)}</dd>
                  </div>
                  <div className="rounded-lg bg-bg p-3">
                    <dt className="text-fg-muted">Recall</dt>
                    <dd className="font-heading text-xl font-bold text-fg">{pct(card.m.recall)}</dd>
                  </div>
                  <div className="rounded-lg bg-bg p-3">
                    <dt className="text-fg-muted">False-Alert Rate</dt>
                    <dd className="font-heading text-xl font-bold text-amber-400">{pct(card.m.false_alert_rate)}</dd>
                  </div>
                  <div className="rounded-lg bg-bg p-3">
                    <dt className="text-fg-muted">F1 Score</dt>
                    <dd className="font-heading text-xl font-bold text-primary">{pct(card.m.f1)}</dd>
                  </div>
                </dl>
                <p className="font-mono text-[11px] text-fg-muted">
                  TP={card.m.tp} · FP={card.m.fp} · TN={card.m.tn} · FN={card.m.fn}
                </p>
              </section>
            ))}
          </div>
        </div>
      ) : null}

      {/* Tab 4: Generate or Upload Dataset */}
      {tab === "data" ? (
        <div className="grid gap-6 md:grid-cols-2">
          <section className="fl-card space-y-4 p-6">
            <h2 className="font-heading text-base font-semibold text-fg">
              {hi ? "सिंथेटिक ग्राफ़ जनरेट करें" : "Generate Seeded Synthetic Graph"}
            </h2>
            <p className="text-xs leading-relaxed text-fg-muted">
              Generates mule rings/cycles, fan-in aggregators, fan-out splitters, rapid onward sweeps, shared devices/beneficiaries, and legitimate look-alikes (busy merchants, payroll accounts, high-value one-offs).
            </p>
            <input type="text" value={genName} onChange={(e) => setGenName(e.target.value)} className="fl-focus-ring h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg" />
            <input type="number" value={genSeed} onChange={(e) => setGenSeed(e.target.value)} className="fl-focus-ring h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg" />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGenerate()}
              className="fl-focus-ring inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              <span>{busy ? "Generating…" : "Generate & Run Detection"}</span>
            </button>
          </section>

          <form onSubmit={handleUpload} className="fl-card space-y-4 p-6">
            <h2 className="font-heading text-base font-semibold text-fg">
              {hi ? "ऑर्गनाइज़र CSV/JSON अपलोड करें" : "Upload Organizer Graph (CSV/JSON)"}
            </h2>
            <label className="block space-y-1 text-xs text-fg-muted">
              <span>Transfers file (required)</span>
              <input type="file" accept=".csv,.json" onChange={(e) => setTxFile(e.target.files?.[0] || null)} required className="block w-full text-xs text-fg" />
            </label>
            <label className="block space-y-1 text-xs text-fg-muted">
              <span>Accounts / labels file (optional, for evaluation)</span>
              <input type="file" accept=".csv,.json" onChange={(e) => setAccFile(e.target.files?.[0] || null)} className="block w-full text-xs text-fg" />
            </label>
            <label className="block space-y-1 text-xs text-fg-muted">
              <span>Configurable column mapping JSON</span>
              <textarea rows={5} value={colMapping} onChange={(e) => setColMapping(e.target.value)} className="fl-focus-ring w-full rounded-lg border border-border bg-bg p-2.5 font-mono text-[11px] text-fg" />
            </label>
            <button
              type="submit"
              disabled={busy || !txFile}
              className="fl-focus-ring inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-border-strong bg-bg text-sm font-semibold text-fg hover:bg-surface-elevated disabled:opacity-50"
            >
              <Upload className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Validate, Load & Evaluate</span>
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
