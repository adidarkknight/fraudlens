"use client";

import React, { useState } from "react";
import { AlertTriangle, Award, Cpu, EyeOff, Link2, ShieldCheck, ShieldOff } from "lucide-react";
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
          lang,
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
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge level={result.level} />
              <span className="rounded-full border border-border bg-bg px-3 py-1 text-xs font-medium text-fg-muted">
                {result.scam_type.replaceAll("_", " ")}
              </span>
            </div>
            <h2 className="text-2xl font-bold text-fg">
              {hi ? "जोखिम स्कोर:" : "Risk Score:"} {result.total_score} / 100
            </h2>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-bg px-3 py-1.5 text-xs font-medium text-fg-muted">
            <Cpu className="h-4 w-4 text-primary" aria-hidden="true" />
            {result.ai_used ? (
              <span>{hi ? "नियम + Gemini AI" : "Rules + Gemini AI"}</span>
            ) : (
              <span>
                {hi
                  ? "केवल नियम (AI अनुपलब्ध)"
                  : `Rules-only result (AI unavailable${result.ai_fallback_reason ? `: ${result.ai_fallback_reason}` : ""})`}
              </span>
            )}
          </div>
        </div>

        {/* Score Meter */}
        <div className="space-y-2">
          <div className="h-3 w-full overflow-hidden rounded-full bg-bg">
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

        {/* Component Score Breakdown */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: hi ? "नियम" : "Rules", val: result.rules_score },
            { label: hi ? "लिंक" : "Links", val: result.link_score },
            { label: hi ? "समुदाय" : "Community", val: result.community_score },
            { label: "Gemini AI", val: result.ai_score !== null ? result.ai_score : "—" },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-border bg-bg p-3">
              <p className="text-xs text-fg-muted">{item.label}</p>
              <p className="mt-1 text-lg font-bold text-fg">{item.val}</p>
            </div>
          ))}
        </div>

        {/* Recommended Action */}
        <div className="rounded-xl border border-border-strong bg-surface-tint/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            {hi ? "सुझाया गया कदम" : "Recommended action"}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-fg">{action}</p>
        </div>

        {/* Reasons */}
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-fg">
            {hi ? "यह स्कोर क्यों दिया गया?" : "Why it received this score"}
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
          <div className="flex items-center gap-2 font-semibold text-fg">
            <EyeOff className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>
              {maskedCount > 0
                ? hi
                  ? `${maskedCount} संवेदनशील मान (OTP/कार्ड/खाता/आधार/PAN) AI से पहले मास्क किए गए`
                  : `${maskedCount} sensitive value(s) masked before AI / storage`
                : hi
                ? "मास्क किया गया पाठ (कोई संवेदनशील नंबर नहीं मिला)"
                : "Masked text preview (no OTP/card/account/Aadhaar/PAN detected)"}
            </span>
          </div>
          <p className="mt-2 break-words font-mono text-xs text-fg-muted">{result.masked_text}</p>
        </div>

        {/* Persistence Honesty Note */}
        <p className="text-xs text-fg-muted">
          {result.persisted
            ? hi
              ? "यह मास्क किया गया परिणाम आपके इतिहास में सहेजा गया है।"
              : "This masked result was saved to your History."
            : hi
            ? "प्रीव्यू मोड: परिणाम आपके खाते में सहेजा नहीं गया है। इतिहास और पॉइंट्स सहेजने के लिए साइन इन करें।"
            : "Preview mode: result was not saved to an account. Sign in to save History and earn credit points."}
        </p>
      </section>

      {/* Link Inspection Table (NEVER clickable links!) */}
      {result.links.length > 0 ? (
        <section className="fl-card space-y-4 p-6">
          <div className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-primary" aria-hidden="true" />
            <h3 className="text-lg font-semibold text-fg">
              {hi ? "लिंक जाँच विवरण (लिंक निष्क्रिय रखे गए हैं)" : "Link Inspection Details (links kept non-clickable)"}
            </h3>
          </div>
          <div className="space-y-3">
            {result.links.map((lk) => (
              <div key={lk.url_hash} className="space-y-2 rounded-xl border border-border bg-bg p-4 text-xs">
                <p className="break-all font-mono text-sm text-fg">{lk.canonical_domain || lk.url}</p>
                <div className="flex flex-wrap gap-2 text-fg-muted">
                  <span className="rounded-full border border-border px-2 py-0.5">
                    {hi ? "लिंक स्कोर:" : "Link score:"} {lk.link_score}
                  </span>
                  <span className="rounded-full border border-border px-2 py-0.5">
                    {hi ? "डोमेन उम्र:" : "Domain age:"}{" "}
                    {lk.domain_age_days !== null ? `${lk.domain_age_days}d` : hi ? "अज्ञात" : "Unknown"}
                  </span>
                  {lk.is_shortener ? (
                    <span className="rounded-full border border-amber-500/40 px-2 py-0.5 text-amber-500">
                      {hi ? "शॉर्टनर" : "URL Shortener"}
                    </span>
                  ) : null}
                  {lk.lookalike_target ? (
                    <span className="rounded-full border border-red-500/40 px-2 py-0.5 text-red-400">
                      {hi ? `नकल: ${lk.lookalike_target}` : `Lookalike: ${lk.lookalike_target}`}
                    </span>
                  ) : null}
                  {lk.ssrf_blocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 px-2 py-0.5 text-red-400">
                      <ShieldOff className="h-3 w-3" aria-hidden="true" />
                      {hi ? "आंतरिक पता ब्लॉक किया गया" : "Internal/unsafe host blocked"}
                    </span>
                  ) : null}
                  <span className="rounded-full border border-border px-2 py-0.5">
                    {hi ? "रेप्यूटेशन:" : "Reputation:"}{" "}
                    {lk.reputation_source === "not_configured"
                      ? hi
                        ? "Web Risk कुंजी नहीं है"
                        : "Web Risk key not configured"
                      : `${lk.reputation_source} (${lk.reputation_verdict})`}
                  </span>
                </div>
                {lk.redirect_chain.length > 1 ? (
                  <p className="text-fg-muted">
                    {hi ? "रीडायरेक्ट श्रृंखला:" : "Redirect hops:"} {lk.redirect_chain.length}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Quick Yes/No Caution Questions */}
      <section className="fl-card space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <h3 className="text-lg font-semibold text-fg">
              {hi ? "निर्णय से पहले 3 त्वरित प्रश्न" : "3 quick questions before you decide"}
            </h3>
            <p className="text-xs text-fg-muted">
              {hi
                ? "इनका उत्तर देने पर प्रत्येक अद्वितीय लिंक के लिए जागरूकता पॉइंट मिलते हैं (चाहे उत्तर जो भी हो)। इनका कोई नकद मूल्य नहीं है।"
                : "Earn non-cash awareness points once per unique link for answering, regardless of your answer."}
            </p>
          </div>
          <Award className="h-5 w-5 text-primary" aria-hidden="true" />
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
                  className={`fl-focus-ring h-11 min-w-[72px] rounded-full border px-4 text-sm font-semibold ${
                    q.val === true
                      ? "border-border-strong bg-primary text-primary-fg"
                      : "border-border bg-surface text-fg hover:border-border-strong"
                  }`}
                >
                  {hi ? "हाँ" : "Yes"}
                </button>
                <button
                  type="button"
                  onClick={() => q.set(false)}
                  aria-pressed={q.val === false}
                  className={`fl-focus-ring h-11 min-w-[72px] rounded-full border px-4 text-sm font-semibold ${
                    q.val === false
                      ? "border-border-strong bg-primary text-primary-fg"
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
          className="fl-focus-ring inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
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
            className="space-y-3 rounded-xl border border-border-strong bg-surface-elevated p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SeverityBadge level={caution.caution_level} />
              <span className="text-xs font-semibold text-fg-muted">
                {hi ? "संयुक्त स्कोर:" : "Combined score:"} {caution.combined_score}/100
              </span>
            </div>
            <h4 className="text-base font-bold text-fg">
              {hi ? caution.title_hi : caution.title_en}
            </h4>
            <p className="text-sm leading-relaxed text-fg-muted">
              {hi ? caution.message_hi : caution.message_en}
            </p>
            <p className="text-xs font-medium text-primary">{caution.credit_note}</p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
