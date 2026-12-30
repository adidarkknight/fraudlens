"use client";

import React, { useState } from "react";
import { MessageCircleQuestion, Send, ShieldCheck, X } from "lucide-react";
import { useLang } from "@/components/providers";
import { askAssistant } from "@/lib/api";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  aiUsed?: boolean;
}

/**
 * Floating "Ask FraudLens" chat assistant (bottom-left so it never overlaps SOS bottom-right).
 */
export function AskFraudLens() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || busy) return;
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setInput("");
    setBusy(true);
    try {
      const resp = await askAssistant(q, lang);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: resp.reply, aiUsed: resp.ai_used },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: hi
            ? "अभी सहायक से संपर्क नहीं हो सका। कृपया बाद में प्रयास करें या तत्काल धोखाधड़ी सहायता के लिए 1930 पर कॉल करें।"
            : "Could not reach the assistant right now. Try again shortly, or call 1930 for urgent fraud help.",
          aiUsed: false,
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed bottom-6 left-6 z-40">
      {open ? (
        <section
          aria-label="Ask FraudLens"
          className="fl-card flex h-[420px] w-[calc(100vw-3rem)] max-w-sm flex-col overflow-hidden shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-border bg-surface-elevated px-4 py-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
              <span className="text-sm font-bold text-fg">
                {hi ? "FraudLens से पूछें" : "Ask FraudLens"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={hi ? "चैट बंद करें" : "Close chat"}
              className="fl-focus-ring flex h-9 w-9 items-center justify-center rounded-full border border-border text-fg hover:border-border-strong"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="border-b border-border bg-surface-tint/40 px-4 py-2 text-[11px] text-fg-muted">
            {hi
              ? "सुरक्षा नियम: हम कभी भी OTP, PIN, CVV या पासवर्ड नहीं माँगते।"
              : "Safety rule: FraudLens never asks for OTPs, PINs, CVV, or passwords."}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            {messages.length === 0 ? (
              <p className="text-xs leading-relaxed text-fg-muted">
                {hi
                  ? "संदिग्ध SMS, UPI अनुरोध, कॉल या अगले कदमों के बारे में कुछ भी पूछें।"
                  : "Ask about a suspicious SMS, warning sign, UPI request, or what to do next."}
              </p>
            ) : null}
            {messages.map((m, i) => (
              <div
                key={i}
                className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  m.role === "user"
                    ? "ml-8 bg-primary text-primary-fg"
                    : "mr-6 border border-border bg-bg text-fg"
                }`}
              >
                <p className="whitespace-pre-wrap">{m.text}</p>
                {m.role === "assistant" && m.aiUsed === false ? (
                  <p className="mt-1 text-[10px] text-fg-muted">
                    {hi ? "मानक सुरक्षा मार्गदर्शन (AI अनुपलब्ध)" : "Standard guidance (AI unavailable)"}
                  </p>
                ) : null}
              </div>
            ))}
            {busy ? (
              <p className="text-xs text-fg-muted">{hi ? "उत्तर तैयार हो रहा है…" : "Thinking…"}</p>
            ) : null}
          </div>

          <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-border p-3">
            <label htmlFor="ask-fl-input" className="sr-only">
              {hi ? "प्रश्न लिखें" : "Type your question"}
            </label>
            <input
              id="ask-fl-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={hi ? "सवाल लिखें…" : "Ask a safety question…"}
              className="fl-focus-ring h-11 flex-1 rounded-full border border-border bg-bg px-4 text-xs text-fg placeholder:text-fg-muted"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label={hi ? "भेजें" : "Send"}
              className="fl-focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg hover:bg-primary-hover disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fl-focus-ring inline-flex h-12 items-center gap-2 rounded-full border border-border-strong bg-surface px-4 text-sm font-semibold text-fg shadow-lg hover:bg-surface-elevated"
        >
          <MessageCircleQuestion className="h-5 w-5 text-primary" aria-hidden="true" />
          <span className="hidden sm:inline">{hi ? "FraudLens से पूछें" : "Ask FraudLens"}</span>
        </button>
      )}
    </div>
  );
}
