"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  MessageCircleQuestion,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useLang, useUi } from "@/components/providers";
import { askAssistant } from "@/lib/api";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  aiUsed?: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Ask FraudLens text + voice assistant.
 * - Requests mic permission ONLY on explicit mic button tap.
 * - Supports en-IN and hi-IN speech-to-text & spoken replies (TTS).
 * - Stop & Mute controls + visible transcript + clean typing fallback.
 * - Never asks for OTP, PIN, or passwords.
 */
export function AskFraudLens() {
  const { lang } = useLang();
  const { chatOpen, setChatOpen, sidebarCollapsed } = useUi();
  const hi = lang === "hi";
  const speechLocale = hi ? "hi-IN" : "en-IN";

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [speechSupported, setSpeechSupported] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSpeechSupported(Boolean(getSpeechCtor()));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, interimTranscript, chatOpen]);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // already stopped
      }
      recognitionRef.current = null;
    }
    setListening(false);
    setInterimTranscript("");
  }, []);

  const stopAllVoice = useCallback(() => {
    stopListening();
    stopSpeaking();
  }, [stopListening, stopSpeaking]);

  useEffect(() => {
    return () => stopAllVoice();
  }, [stopAllVoice]);

  const speakReply = useCallback(
    (text: string) => {
      if (muted || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = speechLocale;
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => v.lang.toLowerCase() === speechLocale.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(hi ? "hi" : "en-in")) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(hi ? "hi" : "en"));
      if (preferred) utter.voice = preferred;
      utter.onstart = () => setSpeaking(true);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    },
    [muted, speechLocale, hi]
  );

  const submitQuestion = useCallback(
    async (raw: string, fromVoice = false) => {
      const q = raw.trim();
      if (!q || busy) return;
      setMessages((prev) => [...prev, { role: "user", text: q }]);
      setInput("");
      setInterimTranscript("");
      setVoiceNote(null);
      setBusy(true);
      try {
        const resp = await askAssistant(q, lang);
        setMessages((prev) => [
          ...prev,
          { role: "assistant", text: resp.reply, aiUsed: resp.ai_used },
        ]);
        if (fromVoice && !muted) {
          speakReply(resp.reply);
        }
      } catch {
        const fallback = hi
          ? "अभी सहायक से संपर्क नहीं हो सका। तुरंत धोखाधड़ी सहायता के लिए 1930 पर कॉल करें।"
          : "Could not reach the assistant right now. For urgent fraud help, call 1930.";
        setMessages((prev) => [...prev, { role: "assistant", text: fallback, aiUsed: false }]);
      } finally {
        setBusy(false);
      }
    },
    [busy, lang, hi, muted, speakReply]
  );

  const handleMicToggle = () => {
    setVoiceNote(null);
    if (listening) {
      stopListening();
      return;
    }

    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setVoiceNote(
        hi
          ? "आपके ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है। कृपया नीचे टाइप करें।"
          : "Voice input isn't supported in this browser. Please type your question below."
      );
      return;
    }

    stopSpeaking();
    try {
      const rec = new Ctor();
      rec.lang = speechLocale;
      rec.interimResults = true;
      rec.continuous = false;

      let finalText = "";
      rec.onresult = (ev) => {
        let interim = "";
        let finalized = "";
        for (let i = 0; i < ev.results.length; i += 1) {
          const res = ev.results[i];
          const chunk = res[0]?.transcript ?? "";
          if (res.isFinal) finalized += chunk;
          else interim += chunk;
        }
        if (finalized) finalText = finalized.trim();
        setInterimTranscript((finalized || interim).trim());
      };

      rec.onerror = () => {
        stopListening();
        setVoiceNote(
          hi
            ? "माइक्रोफ़ोन की अनुमति नहीं मिली या आवाज़ स्पष्ट नहीं थी। आप टाइप भी कर सकते हैं।"
            : "Microphone permission was denied or speech wasn't heard. You can type instead."
        );
      };

      rec.onend = () => {
        recognitionRef.current = null;
        setListening(false);
        setInterimTranscript("");
        if (finalText) {
          void submitQuestion(finalText, true);
        }
      };

      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      stopListening();
      setVoiceNote(
        hi
          ? "वॉइस शुरू नहीं हो सका। कृपया नीचे टाइप करें।"
          : "Could not start voice input. Please type below."
      );
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    void submitQuestion(input, false);
  };

  const offsetClass = sidebarCollapsed ? "lg:left-[88px]" : "lg:left-[264px]";

  return (
    <div className={`fixed bottom-5 left-4 z-40 transition-[left] duration-200 ${offsetClass}`}>
      {chatOpen ? (
        <section
          aria-label="Ask FraudLens"
          className="fl-card flex h-[480px] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border bg-surface-elevated px-4 py-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="font-heading text-sm font-semibold text-fg">
                {hi ? "FraudLens से पूछें" : "Ask FraudLens"}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !muted;
                  setMuted(next);
                  if (next) stopSpeaking();
                }}
                aria-label={muted ? (hi ? "आवाज़ चालू करें" : "Unmute voice replies") : hi ? "म्यूट करें" : "Mute voice replies"}
                title={muted ? (hi ? "आवाज़ चालू करें" : "Unmute") : hi ? "म्यूट करें" : "Mute"}
                className="fl-focus-ring flex h-8 w-8 items-center justify-center rounded-lg border border-border text-fg-muted hover:text-fg"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
              {listening || speaking ? (
                <button
                  type="button"
                  onClick={stopAllVoice}
                  aria-label={hi ? "वॉइस रोकें" : "Stop voice"}
                  title={hi ? "रोकें" : "Stop"}
                  className="fl-focus-ring flex h-8 w-8 items-center justify-center rounded-lg border border-red-500/40 text-red-400 hover:bg-red-500/10"
                >
                  <Square className="h-3 w-3 fill-current" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  stopAllVoice();
                  setChatOpen(false);
                }}
                aria-label={hi ? "चैट बंद करें" : "Close chat"}
                className="fl-focus-ring flex h-8 w-8 items-center justify-center rounded-lg border border-border text-fg-muted hover:text-fg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="border-b border-border bg-surface-tint/40 px-4 py-2 text-[11px] text-fg-muted">
            {hi
              ? "कभी भी OTP, PIN या पासवर्ड साझा न करें। पैसे कट गए हों तो 1930 पर कॉल करें।"
              : "Never share OTP, PIN, or passwords. Call 1930 if money was lost."}
          </div>

          {/* Transcript / Conversation */}
          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            {messages.length === 0 && !interimTranscript ? (
              <p className="text-xs leading-relaxed text-fg-muted">
                {hi
                  ? "माइक दबाकर बोलें (हिंदी/English) या नीचे टाइप करें — किसी संदिग्ध संदेश, कॉल या भुगतान के बारे में पूछें।"
                  : "Tap the mic to speak (en-IN / hi-IN) or type below about a suspicious message, call, or payment."}
              </p>
            ) : null}
            {messages.map((m, i) => (
              <div
                key={i}
                className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  m.role === "user"
                    ? "ml-8 bg-primary text-primary-fg"
                    : "mr-6 border border-border bg-bg text-fg"
                }`}
              >
                <p className="whitespace-pre-wrap">{m.text}</p>
                {m.role === "assistant" && m.aiUsed === false ? (
                  <p className="mt-1 text-[10px] text-fg-muted">
                    {hi ? "मानक सुरक्षा सलाह" : "Standard safety guidance"}
                  </p>
                ) : null}
              </div>
            ))}
            {interimTranscript ? (
              <div className="ml-8 rounded-xl border border-primary/40 bg-surface-tint/40 px-3.5 py-2 text-xs italic text-fg">
                {interimTranscript}
              </div>
            ) : null}
            {busy ? (
              <p className="text-xs text-fg-muted">{hi ? "सोच रहे हैं…" : "Thinking…"}</p>
            ) : null}
            <div ref={endRef} />
          </div>

          {voiceNote ? (
            <p className="border-t border-border bg-bg px-4 py-2 text-[11px] text-amber-400">
              {voiceNote}
            </p>
          ) : null}

          {/* Input + Mic + Send */}
          <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-border p-3">
            <button
              type="button"
              onClick={handleMicToggle}
              aria-label={
                listening
                  ? hi
                    ? "सुनना बंद करें"
                    : "Stop listening"
                  : hi
                  ? "बोलकर पूछें"
                  : `Speak (${speechLocale})`
              }
              title={
                speechSupported
                  ? listening
                    ? hi
                      ? "सुन रहे हैं… रोकने के लिए दबाएं"
                      : "Listening… tap to stop"
                    : hi
                    ? "बोलकर पूछें (हिन्दी)"
                    : "Speak (English India)"
                  : hi
                  ? "वॉइस समर्थित नहीं है"
                  : "Voice not supported in this browser"
              }
              className={`fl-focus-ring flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
                listening
                  ? "border-red-500 bg-red-600 text-white"
                  : "border-border bg-bg text-fg hover:border-border-strong"
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <label htmlFor="ask-fl-input" className="sr-only">
              {hi ? "सवाल लिखें" : "Type your question"}
            </label>
            <input
              id="ask-fl-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                listening
                  ? hi
                    ? "सुन रहे हैं…"
                    : "Listening…"
                  : hi
                  ? "सवाल लिखें या बोलें…"
                  : "Type or speak your question…"
              }
              className="fl-focus-ring h-10 flex-1 rounded-full border border-border bg-bg px-3.5 text-xs text-fg placeholder:text-fg-muted"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label={hi ? "भेजें" : "Send"}
              className="fl-focus-ring flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg hover:bg-primary-hover disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full border border-border-strong bg-surface/95 px-4 text-xs font-semibold text-fg shadow-lg backdrop-blur hover:bg-surface-elevated"
        >
          <MessageCircleQuestion className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="hidden sm:inline">{hi ? "FraudLens से पूछें" : "Ask FraudLens"}</span>
        </button>
      )}
    </div>
  );
}
