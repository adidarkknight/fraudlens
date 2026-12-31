"use client";

import React, { useState } from "react";
import { AlertTriangle, EyeOff, Link2, ShieldCheck, ShieldOff } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";
import { submitQuickQuestions, type QuickQuestionsOut, type ScanResultOut } from "@/lib/api";
import { SeverityBadge } from "@/components/ui";

export function ScanResultPanel({ result }: { result: ScanResultOut }) {
  const { lang } = useLang();
  const { getIdToken } = useAuth();
  const hi = lang === "hi";

  const [qReward, setQReward] = useState<boolean | null>(null);
  const [qOtp, setQOtp] = useState<boolean | null>(null);
  const [qRushed, setQRushed] = useState<boolean | null>(null);
  const [qSubmitting, setQSubmitting] = useState(false);
  const [caution, setCaution] = useState<QuickQuestionsOut | null>(null);
  const [qError, setQError] = useState<string | null>(null);

  const reasons = hi ? result.reasons_hi : result.reasons_en;
  const action = hi ? result.action_hi : result.action_en;
  const maskedCount = Object.values(result.masked_counts).reduce((a, b) => a + b, 0);

  const barColor =
    result.level === "high"
      ? "#ef4444"
      : result.level === "medium"
      ? "#f59e0b"
      : "#22c55e";

  const canSubmitQuestions = qReward !== null && qOtp !== null && qRushed !== null;

  const handleQuestionsSubmit = async () => {
    if (!canSubmitQuestions) return;
    setQSubmitting(true);
    setQError(null);
    try {
      const token = await getIdToken();
      const resp = await submitQuickQuestions(
        {
          link_url: result.links[0]?.url ?? null,
          scan_id: result.scan_id,
          base_risk_score: result.total_score,
          promised_reward_job_refund: qReward,
          asked_pay_or_otp: qOtp,
          rushed_or_threatened: qRushed,
          lang: lang === "hi" ? "hi" : "en",
        },
        token
      );
      setCaution(resp);
    } catch (err) {
      setQError(err instanceof Error ? err.message : "Unable to submit answers.");
    } finally {
      setQSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Main Verdict Card */}
      <section className="fl-card space-y-6 p-6" aria-live="polite">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge level={result.level} />
              <span className="text-xs font-medium capitalize text-fg-muted">
                {result.scam_type.replaceAll("_", " ")}
              </span>
            </div>
            <h2 className="font-heading text-2xl font-bold text-fg">
              {hi ? "जोखिम स्कोर:" : "Risk score:"} {result.total_score} / 100
            </h2>
          </div>

          <p className="text-xs text-fg-muted">
            {result.ai_used
              ? hi
                ? "स्वचालित नियम + AI जाँच"
                : "Rules + AI analysis"
              : hi
              ? "केवल नियम आधारित जाँच"
              : "Rules-only result (AI unavailable)"}
          </p>
        </div>

        {/* Score Meter */}
        <div className="space-y-2">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-bg">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${Math.max(4, result.total_score)}%`, backgroundColor: barColor }}
            />
          </div>
          <div className="flex justify-between text-xs text-fg-muted">
            <span>{hi ? "कम (0–34)" : "Low (0–34)"}</span>
            <span>{hi ? "मध्यम (35–69)" : "Medium (35–69)"}</span>
            <span>{hi ? "उच्च (70–100)" : "High (70–100)"}</span>
          </div>
        </div>

        {/* Recommended Action */}
        <div className="rounded-xl border border-border-strong bg-surface-tint/50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            {hi ? "अगला सुरक्षित कदम" : "Recommended next step"}
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-fg">{action}</p>
        </div>

        {/* Reasons */}
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-fg">
            {hi ? "यह स्कोर क्यों दिया गया" : "Why this was flagged"}
          </h3>
          <ul className="space-y-2 text-sm text-fg-muted">
            {reasons.map((r) => (
              <li key={r} className="flex gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Masking Transparency */}
        <div className="rounded-xl border border-border bg-bg p-4 text-xs text-fg-muted">
          <div className="flex items-center gap-2 font-medium text-fg">
            <EyeOff className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>
              {maskedCount > 0
                ? hi
                  ? `${maskedCount} संवेदनशील मान जाँच से पहले छिपाए गए`
                  : `${maskedCount} sensitive value(s) masked before analysis`
                : hi
                ? "मास्क किया गया पाठ"
                : "Masked text preview"}
            </span>
          </div>
          <p className="mt-2 break-words font-mono text-xs text-fg-muted">{result.masked_text}</p>
        </div>

        <p className="text-xs text-fg-muted">
          {result.persisted
            ? hi
              ? "यह परिणाम आपके इतिहास में सहेजा गया है। कोई भी जाँच पूरी सुरक्षा की गारंटी नहीं दे सकती।"
              : "Saved to your History. No automated check can guarantee safety."
            : hi
            ? "इतिहास सहेजने के लिए साइन इन करें। कोई भी जाँच पूरी सुरक्षा की गारंटी नहीं दे सकती।"
            : "Sign in to save checks to your History. No automated check can guarantee safety."}
        </p>
      </section>

      {/* Link Inspection Details (non-clickable) */}
      {result.links.length > 0 ? (
        <section className="fl-card space-y-4 p-6">
          <div className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-primary" aria-hidden="true" />
            <h3 className="font-heading text-base font-semibold text-fg">
              {hi ? "लिंक विवरण (लिंक निष्क्रिय रखे गए हैं)" : "Link details (kept non-clickable)"}
            </h3>
          </div>
          <div className="space-y-3">
            {result.links.map((lk) => (
              <div key={lk.url_hash} className="space-y-2 rounded-xl border border-border bg-bg p-4 text-xs">
                <p className="break-all font-mono text-sm text-fg">{lk.canonical_domain || lk.url}</p>
                <div className="flex flex-wrap gap-3 text-fg-muted">
                  <span>
                    {hi ? "लिंक स्कोर:" : "Risk:"} {lk.link_score}/100
                  </span>
                  <span>
                    {hi ? "डोमेन उम्र:" : "Domain age:"}{" "}
                    {lk.domain_age_days !== null ? `${lk.domain_age_days}d` : hi ? "अज्ञात" : "Unknown"}
                  </span>
                  {lk.is_shortener ? (
                    <span className="text-amber-500">{hi ? "शॉर्टनर लिंक" : "Shortened URL"}</span>
                  ) : null}
                  {lk.lookalike_target ? (
                    <span className="text-red-400">
                      {hi ? `मिलता-जुलता डोमेन: ${lk.lookalike_target}` : `Lookalike of ${lk.lookalike_target}`}
                    </span>
                  ) : null}
                  {lk.ssrf_blocked ? (
                    <span className="inline-flex items-center gap-1 text-red-400">
                      <ShieldOff className="h-3 w-3" aria-hidden="true" />
                      {hi ? "असुरक्षित पता रोका गया" : "Unsafe host blocked"}
                    </span>
                  ) : null}
                  {lk.reputation_verdict && lk.reputation_verdict !== "not_checked" ? (
                    <span>
                      {hi ? "जाँच स्थिति:" : "Reputation:"} {lk.reputation_verdict}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Quick Yes/No Caution Questions */}
      <section className="fl-card space-y-4 p-6">
        <div className="space-y-1">
          <h3 className="font-heading text-base font-semibold text-fg">
            {hi ? "भुगतान से पहले 3 आसान सवाल" : "3 quick questions before you pay"}
          </h3>
          <p className="text-xs text-fg-muted">
            {hi
              ? "अपने उत्तर चुनें ताकि हम जोखिम को और स्पष्ट रूप से बता सकें।"
              : "Answer briefly to get a clearer caution message tailored to this situation."}
          </p>
        </div>

        <div className="space-y-3">
          {[
            {
              key: "reward",
              label: hi
                ? "1. क्या आपको इनाम, नौकरी, छात्रवृत्ति या रिफंड का वादा किया जा रहा है?"
                : "1. Are you being promised a reward, job, scholarship, or refund?",
              val: qReward,
              set: setQReward,
            },
            {
              key: "otp",
              label: hi
                ? "2. क्या आपसे पैसे देने या OTP साझा करने के लिए कहा जा रहा है?"
                : "2. Are you being asked to pay or share an OTP?",
              val: qOtp,
              set: setQOtp,
            },
            {
              key: "rushed",
              label: hi
                ? "3. क्या आप पर जल्दबाज़ी का दबाव डाला जा रहा है या धमकी दी जा रही है?"
                : "3. Are you being rushed or threatened?",
              val: qRushed,
              set: setQRushed,
            },
          ].map((q) => (
            <div
              key={q.key}
              className="flex flex-col gap-3 rounded-xl border border-border bg-bg p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-sm text-fg">{q.label}</p>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => q.set(true)}
                  aria-pressed={q.val === true}
                  className={`fl-focus-ring h-10 min-w-[68px] rounded-lg border px-4 text-sm font-medium ${
                    q.val === true
                      ? "border-primary bg-primary text-primary-fg"
                      : "border-border bg-surface text-fg hover:border-border-strong"
                  }`}
                >
                  {hi ? "हाँ" : "Yes"}
                </button>
                <button
                  type="button"
                  onClick={() => q.set(false)}
                  aria-pressed={q.val === false}
                  className={`fl-focus-ring h-10 min-w-[68px] rounded-lg border px-4 text-sm font-medium ${
                    q.val === false
                      ? "border-primary bg-primary text-primary-fg"
                      : "border-border bg-surface text-fg hover:border-border-strong"
                  }`}
                >
                  {hi ? "नहीं" : "No"}
                </button>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          disabled={!canSubmitQuestions || qSubmitting}
          onClick={handleQuestionsSubmit}
          className="fl-focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>
            {qSubmitting
              ? hi
                ? "जाँच जारी…"
                : "Evaluating…"
              : hi
              ? "सावधानी सलाह देखें"
              : "Show caution guidance"}
          </span>
        </button>

        {qError ? <p className="text-xs text-red-400">{qError}</p> : null}

        {caution ? (
          <div
            role="status"
            className="space-y-2 rounded-xl border border-border-strong bg-surface-elevated p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SeverityBadge level={caution.caution_level} />
              <span className="text-xs font-medium text-fg-muted">
                {hi ? "संयुक्त स्कोर:" : "Combined score:"} {caution.combined_score}/100
              </span>
            </div>
            <h4 className="font-heading text-base font-semibold text-fg">
              {hi ? caution.title_hi : caution.title_en}
            </h4>
            <p className="text-sm leading-relaxed text-fg-muted">
              {hi ? caution.message_hi : caution.message_en}
            </p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
