export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

export type UserRole = "user" | "analyst" | "admin";

export interface UserProfile {
  id: string;
  email_masked: string | null;
  phone_masked: string | null;
  display_name: string | null;
  city: string | null;
  role: UserRole;
  lang: "en" | "hi";
  theme: "light" | "dark" | "system";
  created_at: string;
}

export interface IntegrationStatus {
  database: "postgresql" | "sqlite_dev_fallback";
  firebase_auth: boolean;
  dev_auth_mode: boolean;
  gemini_ai: boolean;
  web_risk: boolean;
  safe_browsing: boolean;
  gmail_oauth: boolean;
  news_api: boolean;
  phase: number;
}

export interface HealthResponse {
  status: string;
  app: string;
  env: string;
  integrations: IntegrationStatus;
}

export async function fetchHealth(): Promise<HealthResponse | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as HealthResponse;
  } catch {
    return null;
  }
}

export interface ConsentItem {
  scope: string;
  state: "ask" | "always" | "denied" | "revoked";
  updated_at: string;
}

export type RiskLevel = "low" | "medium" | "high";

export interface LinkCheckOut {
  url: string;
  url_hash: string;
  canonical_domain: string;
  scheme_is_http: boolean;
  is_shortener: boolean;
  is_ip_literal: boolean;
  is_punycode: boolean;
  suspicious_tld: boolean;
  lookalike_target: string | null;
  suspicious_keywords: string[];
  domain_age_days: number | null;
  redirect_chain: string[];
  reputation_source: string;
  reputation_verdict: string;
  ssrf_blocked: boolean;
  ssrf_reason: string | null;
  link_score: number;
}

export interface ScanResultOut {
  scan_id: string | null;
  persisted: boolean;
  masked_text: string;
  masked_counts: Record<string, number>;
  extracted_entities: {
    urls?: string[];
    phone_numbers?: string[];
    upi_ids?: string[];
    amounts?: string[];
    urgency_phrases?: string[];
    reward_phrases?: string[];
    credential_phrases?: string[];
    impersonation_terms?: string[];
  };
  links: LinkCheckOut[];
  total_score: number;
  level: RiskLevel;
  scam_type: string;
  reasons_en: string[];
  reasons_hi: string[];
  action_en: string;
  action_hi: string;
  ai_used: boolean;
  ai_fallback_reason: string | null;
  rules_score: number;
  link_score: number;
  community_score: number;
  ai_score: number | null;
  created_at: string;
}

export interface ScanHistoryItem {
  id: string;
  source: string;
  masked_content: string;
  total_score: number;
  level: RiskLevel;
  scam_type: string;
  ai_used: boolean;
  created_at: string;
  expires_at: string | null;
}

export interface QuickQuestionsOut {
  caution_level: RiskLevel;
  combined_score: number;
  title_en: string;
  title_hi: string;
  message_en: string;
  message_hi: string;
  requires_sign_in_to_save: boolean;
}

export interface AssistantAskOut {
  reply: string;
  lang: "en" | "hi";
  ai_used: boolean;
  ai_fallback_reason: string | null;
  safety_note: string;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  idToken?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (idToken) {
    headers.set("Authorization", `Bearer ${idToken}`);
  }
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`API ${res.status}: ${errText || res.statusText}`);
  }
  return (await res.json()) as T;
}

export function fetchMe(idToken: string): Promise<UserProfile> {
  return apiFetch<UserProfile>("/me", {}, idToken);
}

export function updatePreferences(
  payload: {
    display_name?: string;
    city?: string;
    lang?: "en" | "hi";
    theme?: "light" | "dark" | "system";
  },
  idToken: string
): Promise<UserProfile> {
  return apiFetch<UserProfile>(
    "/me/preferences",
    { method: "PATCH", body: JSON.stringify(payload) },
    idToken
  );
}

export function scanMessage(
  text: string,
  lang: "en" | "hi",
  idToken?: string | null
): Promise<ScanResultOut> {
  return apiFetch<ScanResultOut>(
    "/scans/message",
    {
      method: "POST",
      body: JSON.stringify({ text, lang, source: "manual_text", allow_network_link_check: true }),
    },
    idToken
  );
}

export function scanLink(
  url: string,
  lang: "en" | "hi",
  idToken?: string | null
): Promise<ScanResultOut> {
  return apiFetch<ScanResultOut>(
    "/scans/link",
    {
      method: "POST",
      body: JSON.stringify({ url, lang, allow_network_link_check: true }),
    },
    idToken
  );
}

export function submitQuickQuestions(
  payload: {
    link_url?: string | null;
    scan_id?: string | null;
    base_risk_score: number;
    promised_reward_job_refund: boolean;
    asked_pay_or_otp: boolean;
    rushed_or_threatened: boolean;
    lang: "en" | "hi";
  },
  idToken?: string | null
): Promise<QuickQuestionsOut> {
  return apiFetch<QuickQuestionsOut>(
    "/scans/questions",
    { method: "POST", body: JSON.stringify(payload) },
    idToken
  );
}

export function fetchScanHistory(idToken: string): Promise<ScanHistoryItem[]> {
  return apiFetch<ScanHistoryItem[]>("/scans", {}, idToken);
}

export function askAssistant(
  question: string,
  lang: "en" | "hi",
  contextSummary?: string
): Promise<AssistantAskOut> {
  return apiFetch<AssistantAskOut>("/assistant/ask", {
    method: "POST",
    body: JSON.stringify({ question, lang, context_summary: contextSummary }),
  });
}
