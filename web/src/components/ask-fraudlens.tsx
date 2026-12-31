"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Mic,
  MicOff,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useAuth, useLang, useUi } from "@/components/providers";
import { API_BASE_URL, askAssistant } from "@/lib/api";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  aiUsed?: boolean;
}

interface VoiceMessageItem {
  id: string;
  lang: string;
  transcript_masked: string;
  reply_text: string;
  has_user_audio: boolean;
  has_reply_audio: boolean;
  audio_reply_error?: string | null;
  ai_used: boolean;
  created_at: string;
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

export function AskFraudLens({ isEmbedded = false }: { isEmbedded?: boolean }) {
  const { lang } = useLang();
  const { user, getIdToken } = useAuth();
  const { chatOpen, setChatOpen, sidebarCollapsed } = useUi();
  const [chatLang, setChatLang] = useState<"en" | "hi">(lang === "hi" ? "hi" : "en");
  const hi = chatLang === "hi";
  const speechLocale = hi ? "hi-IN" : "en-IN";

  useEffect(() => {
    setChatLang(lang === "hi" ? "hi" : "en");
  }, [lang]);

  const [tab, setTab] = useState<"chat" | "voice_msg">("chat");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [speechSupported, setSpeechSupported] = useState(false);

  // Voice message recorder state
  const [recording, setRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedMime, setRecordedMime] = useState("audio/webm");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [voiceMessages, setVoiceMessages] = useState<VoiceMessageItem[]>([]);
  const [vmLoading, setVmLoading] = useState(false);
  const [vmSending, setVmSending] = useState(false);
  const [vmError, setVmError] = useState<string | null>(null);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const endRef = useRef<HTMLDivElement | null>(null);
  const audioUrlsRef = useRef<Record<string, string>>({});

  useEffect(() => {
    setSpeechSupported(Boolean(getSpeechCtor()));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, interimTranscript, chatOpen, tab]);

  useEffect(() => {
    audioUrlsRef.current = audioUrls;
  }, [audioUrls]);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(audioUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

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

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // already stopped
      }
    }
    setRecording(false);
  }, []);

  const stopAllVoice = useCallback(() => {
    stopListening();
    stopSpeaking();
    stopRecording();
  }, [stopListening, stopSpeaking, stopRecording]);

  useEffect(() => {
    return () => stopAllVoice();
  }, [stopAllVoice]);

  const loadVoiceMessages = useCallback(async () => {
    if (!user) {
      setVoiceMessages([]);
      return;
    }
    const token = await getIdToken();
    if (!token) return;
    setVmLoading(true);
    setVmError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/assistant/voice-messages`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setVoiceMessages((await res.json()) as VoiceMessageItem[]);
    } catch {
      setVmError(
        hi
          ? "सहेजे गए वॉइस संदेश लोड नहीं हो सके।"
          : "Could not load saved voice messages."
      );
    } finally {
      setVmLoading(false);
    }
  }, [user, getIdToken, hi]);

  useEffect(() => {
    if (chatOpen && tab === "voice_msg") {
      void loadVoiceMessages();
    }
  }, [chatOpen, tab, loadVoiceMessages]);

  const fetchClipUrl = useCallback(
    async (msgId: string, kind: "user" | "reply") => {
      const key = `${msgId}:${kind}`;
      if (audioUrls[key]) return;
      const token = await getIdToken();
      if (!token) return;
      try {
        const res = await fetch(`${API_BASE_URL}/assistant/voice-messages/${msgId}/audio/${kind}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        setAudioUrls((prev) => ({ ...prev, [key]: url }));
      } catch {
        setVmError(
          hi ? "ऑडियो क्लिप लोड नहीं हो सकी।" : "Could not load audio clip right now."
        );
      }
    },
    [audioUrls, getIdToken, hi]
  );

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
        const resp = await askAssistant(q, chatLang);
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
    [busy, chatLang, hi, muted, speakReply]
  );

  const switchChatLang = (next: "en" | "hi") => {
    if (next === chatLang) return;
    stopAllVoice();
    setVoiceNote(null);
    setChatLang(next);
  };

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
          ? "आपके ब्राउज़र में लाइव वॉइस इनपुट उपलब्ध नहीं है। आप टाइप करें या 'वॉइस संदेश' टैब चुनें।"
          : "Live speech input isn't supported in this browser. Type below or switch to Voice messages."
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
        hi ? "वॉइस शुरू नहीं हो सका। कृपया नीचे टाइप करें।" : "Could not start voice input. Please type below."
      );
    }
  };

  const startRecording = async () => {
    setVmError(null);
    if (!user) {
      setVmError(
        hi ? "वॉइस संदेश भेजने और सहेजने के लिए कृपया साइन इन करें।" : "Please sign in to send and save voice messages."
      );
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setVmError(
        hi ? "इस ब्राउज़र में ऑडियो रिकॉर्डिंग उपलब्ध नहीं है।" : "Audio recording is not supported in this browser."
      );
      return;
    }
    stopSpeaking();
    stopListening();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
      const picked = candidates.find((c) => MediaRecorder.isTypeSupported(c)) || "";
      const mr = picked ? new MediaRecorder(stream, { mimeType: picked }) : new MediaRecorder(stream);
      recChunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const mime = (mr.mimeType || picked || "audio/webm").split(";")[0];
        const blob = new Blob(recChunksRef.current, { type: mime });
        if (blob.size > 0) {
          setRecordedBlob(blob);
          setRecordedMime(mime);
          setPreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(blob);
          });
        }
        setRecording(false);
      };
      recorderRef.current = mr;
      setRecordedBlob(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      mr.start();
      setRecording(true);
    } catch {
      setVmError(
        hi ? "माइक्रोफ़ोन की अनुमति नहीं मिली।" : "Microphone permission was denied."
      );
    }
  };

  const cancelPreview = () => {
    setRecordedBlob(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  };

  const sendVoiceMessage = async () => {
    if (!recordedBlob || !user || vmSending) return;
    const token = await getIdToken();
    if (!token) return;
    setVmSending(true);
    setVmError(null);
    try {
      const ext = recordedMime.includes("mp4") ? "m4a" : recordedMime.includes("ogg") ? "ogg" : "webm";
      const fd = new FormData();
      fd.append("audio", recordedBlob, `voice-message.${ext}`);
      fd.append("lang", chatLang);

      const res = await fetch(`${API_BASE_URL}/assistant/voice-message`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const detail = body && typeof body.detail === "string" ? body.detail : `HTTP ${res.status}`;
        throw new Error(detail);
      }
      const created = (await res.json()) as VoiceMessageItem;
      setVoiceMessages((prev) => [created, ...prev]);
      cancelPreview();
      if (created.audio_reply_error) {
        setVmError(
          hi
            ? `जवाब का टेक्स्ट तैयार है, लेकिन ऑडियो नहीं बन सका (${created.audio_reply_error})।`
            : `Text reply saved, but spoken audio reply failed (${created.audio_reply_error}).`
        );
      }
    } catch (err) {
      setVmError(
        err instanceof Error
          ? err.message
          : hi
          ? "वॉइस संदेश भेजा नहीं जा सका।"
          : "Could not process voice message right now."
      );
    } finally {
      setVmSending(false);
    }
  };

  const handleDeleteVoiceMessage = async (id: string) => {
    const token = await getIdToken();
    if (!token) return;
    setVmError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/assistant/voice-messages/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok && res.status !== 204) throw new Error(`HTTP ${res.status}`);
      setVoiceMessages((prev) => prev.filter((m) => m.id !== id));
      setAudioUrls((prev) => {
        const next = { ...prev };
        for (const k of [`${id}:user`, `${id}:reply`]) {
          if (next[k]) {
            URL.revokeObjectURL(next[k]);
            delete next[k];
          }
        }
        return next;
      });
    } catch {
      setVmError(hi ? "संदेश हटाया नहीं जा सका।" : "Could not delete voice message.");
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    void submitQuestion(input, false);
  };

  const quickPrompts = hi
    ? [
        "क्या यह KYC लिंक सुरक्षित है?",
        "मुझे डिजिटल अरेस्ट की कॉल आई",
        "UPI QR से पैसे कटने पर क्या करें?",
      ]
    : [
        "Is this KYC message a scam?",
        "I got a digital arrest call",
        "What should I do after a wrong UPI payment?",
      ];

  const offsetClass = isEmbedded ? "" : sidebarCollapsed ? "lg:left-[80px]" : "lg:left-[248px]";

  return (
    <div className={`fixed bottom-5 left-4 z-40 ${offsetClass}`}>
      {chatOpen ? (
        <section
          aria-label="Ask FraudLens"
          className="fl-card flex h-[min(560px,calc(100vh-6rem))] w-[calc(100vw-2rem)] max-w-[400px] flex-col overflow-hidden shadow-2xl"
        >
          {/* Header with friendly robot icon + EN/HI toggle */}
          <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-elevated/95 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-tint">
                <img
                  src="/brand/ask-robot.svg"
                  alt=""
                  width={24}
                  height={24}
                  className="shrink-0"
                />
              </div>
              <div className="min-w-0">
                <p className="truncate font-heading text-sm font-semibold leading-tight text-fg">
                  {hi ? "FraudLens सहायक" : "Ask FraudLens"}
                </p>
                <p className="truncate text-[11px] text-fg-muted">
                  {hi ? "बोलें या लिखकर पूछें" : "Chat or speak · EN / हिन्दी"}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <div
                className="inline-flex h-7 items-center rounded-full border border-border bg-bg p-0.5 text-[10px] font-semibold"
                role="group"
                aria-label="Assistant language"
              >
                <button
                  type="button"
                  onClick={() => switchChatLang("en")}
                  aria-pressed={chatLang === "en"}
                  className={`fl-focus-ring h-6 rounded-full px-2 transition-colors ${
                    chatLang === "en" ? "bg-primary text-primary-fg" : "text-fg-muted hover:text-fg"
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => switchChatLang("hi")}
                  aria-pressed={chatLang === "hi"}
                  className={`fl-focus-ring h-6 rounded-full px-2 transition-colors ${
                    chatLang === "hi" ? "bg-primary text-primary-fg" : "text-fg-muted hover:text-fg"
                  }`}
                >
                  हि
                </button>
              </div>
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
              {listening || speaking || recording ? (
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

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 border-b border-border bg-bg text-xs font-medium">
            <button
              type="button"
              onClick={() => setTab("chat")}
              className={`fl-focus-ring h-9 border-b-2 transition-colors ${
                tab === "chat"
                  ? "border-primary text-primary"
                  : "border-transparent text-fg-muted hover:text-fg"
              }`}
            >
              {hi ? "चैट / लाइव वॉइस" : "Chat & live voice"}
            </button>
            <button
              type="button"
              onClick={() => setTab("voice_msg")}
              className={`fl-focus-ring h-9 border-b-2 transition-colors ${
                tab === "voice_msg"
                  ? "border-primary text-primary"
                  : "border-transparent text-fg-muted hover:text-fg"
              }`}
            >
              {hi ? "वॉइस संदेश" : "Voice messages"}
            </button>
          </div>

          <div className="border-b border-border bg-surface-tint/30 px-4 py-2 text-[11px] leading-snug text-fg-muted">
            {hi
              ? "OTP, PIN या पासवर्ड कभी साझा न करें। पैसे कटने पर 1930 पर कॉल करें।"
              : "Never share OTP, PIN, or passwords. Call 1930 if money was lost."}
          </div>

          {tab === "chat" ? (
            <>
              <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4">
                {messages.length === 0 && !interimTranscript ? (
                  <div className="space-y-4">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-tint">
                        <img src="/brand/ask-robot.svg" alt="" width={18} height={18} />
                      </span>
                      <div className="rounded-2xl rounded-tl-sm border border-border bg-bg/95 px-4 py-3 text-[13px] leading-[1.55] text-fg">
                        {hi
                          ? "नमस्ते! किसी संदिग्ध SMS, कॉल या भुगतान के बारे में पूछें — आप टाइप कर सकते हैं या माइक दबाकर बोल सकते हैं।"
                          : "Hi! Ask about a suspicious SMS, call, or UPI payment. Type below or tap the mic to speak."}
                      </div>
                    </div>

                    <div className="space-y-2 pl-9">
                      <p className="text-[11px] font-medium text-fg-muted">
                        {hi ? "जल्दी पूछें:" : "Try asking:"}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {quickPrompts.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => void submitQuestion(q, false)}
                            className="fl-focus-ring rounded-full border border-border-strong bg-surface/90 px-3 py-1.5 text-left text-xs font-medium text-fg transition-colors hover:bg-surface-tint hover:text-primary"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}

                {messages.map((m, i) =>
                  m.role === "user" ? (
                    <div key={i} className="flex justify-end">
                      <div className="max-w-[84%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-[13px] leading-[1.55] text-primary-fg shadow-xs">
                        <p className="whitespace-pre-wrap break-words">{m.text}</p>
                      </div>
                    </div>
                  ) : (
                    <div key={i} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-tint">
                        <img src="/brand/ask-robot.svg" alt="" width={18} height={18} />
                      </span>
                      <div className="max-w-[86%] rounded-2xl rounded-tl-sm border border-border bg-bg/95 px-4 py-2.5 text-[13px] leading-[1.55] text-fg">
                        <p className="whitespace-pre-wrap break-words">{m.text}</p>
                        {m.aiUsed === false ? (
                          <p className="mt-1.5 border-t border-border pt-1.5 text-[11px] text-fg-muted">
                            {hi ? "मानक सुरक्षा सलाह" : "Standard safety guidance"}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  )
                )}

                {interimTranscript ? (
                  <div className="flex justify-end">
                    <div className="max-w-[84%] rounded-2xl rounded-br-sm border border-primary/40 bg-surface-tint/50 px-4 py-2.5 text-[13px] italic leading-[1.55] text-fg">
                      {interimTranscript}
                    </div>
                  </div>
                ) : null}

                {busy ? (
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-tint">
                      <img src="/brand/ask-robot.svg" alt="" width={18} height={18} />
                    </span>
                    <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-border bg-bg/95 px-4 py-3 text-xs text-fg-muted">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary [animation-delay:150ms]" />
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary [animation-delay:300ms]" />
                      <span className="ml-1">{hi ? "लिख रहे हैं…" : "Typing…"}</span>
                    </div>
                  </div>
                ) : null}
                <div ref={endRef} />
              </div>

              {voiceNote ? (
                <p className="border-t border-border bg-bg px-4 py-2 text-xs text-amber-400">
                  {voiceNote}
                </p>
              ) : null}

              <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-border bg-surface-elevated/60 p-3">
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
                      : "Ask a question…"
                  }
                  className="fl-focus-ring h-10 flex-1 rounded-full border border-border bg-bg px-4 text-[13px] text-fg placeholder:text-fg-muted"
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
            </>
          ) : (
            <div className="flex flex-1 flex-col overflow-hidden">
              {/* Saved voice messages list styled as crisp messaging bubbles */}
              <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-[13px]">
                {!user ? (
                  <div className="space-y-3 rounded-2xl border border-border bg-bg/95 p-5 text-center">
                    <p className="leading-relaxed text-fg-muted">
                      {hi
                        ? "वॉइस संदेश भेजने और सुनने के लिए साइन इन करें।"
                        : "Sign in to record, send, play back, and delete encrypted voice messages."}
                    </p>
                    <Link
                      href={isEmbedded ? "/signin?embed=1" : "/signin"}
                      onClick={() => setChatOpen(false)}
                      className="fl-focus-ring inline-flex h-9 items-center rounded-full bg-primary px-5 text-xs font-semibold text-primary-fg"
                    >
                      {hi ? "साइन इन" : "Sign in"}
                    </Link>
                  </div>
                ) : vmLoading ? (
                  <p className="text-xs text-fg-muted">{hi ? "लोड हो रहा है…" : "Loading voice messages…"}</p>
                ) : voiceMessages.length === 0 ? (
                  <p className="leading-relaxed text-fg-muted">
                    {hi
                      ? "नीचे रिकॉर्ड बटन दबाएँ, सुनकर जाँचें, फिर भेजें। जवाब आपकी भाषा में टेक्स्ट व ऑडियो में मिलेगा।"
                      : "Record below, preview, then send. You'll get a text and audio reply in your language."}
                  </p>
                ) : (
                  voiceMessages.map((vm) => (
                    <div key={vm.id} className="space-y-2 border-b border-border/70 pb-3.5 last:border-b-0">
                      {/* User turn */}
                      <div className="flex justify-end">
                        <div className="max-w-[88%] space-y-2 rounded-2xl rounded-br-sm bg-primary/90 px-3.5 py-2.5 text-primary-fg">
                          <div className="flex items-start justify-between gap-2">
                            <p className="leading-[1.5] break-words">{vm.transcript_masked}</p>
                            <button
                              type="button"
                              onClick={() => void handleDeleteVoiceMessage(vm.id)}
                              aria-label={hi ? "वॉइस संदेश हटाएँ" : "Delete voice message"}
                              title={hi ? "हटाएँ" : "Delete"}
                              className="fl-focus-ring shrink-0 rounded-md p-1 text-primary-fg/80 hover:bg-white/15 hover:text-white"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          {vm.has_user_audio ? (
                            audioUrls[`${vm.id}:user`] ? (
                              <audio controls src={audioUrls[`${vm.id}:user`]} className="h-8 w-full" />
                            ) : (
                              <button
                                type="button"
                                onClick={() => void fetchClipUrl(vm.id, "user")}
                                className="fl-focus-ring inline-flex h-7 items-center gap-1 rounded-full bg-white/15 px-2.5 text-[11px] font-medium text-white hover:bg-white/25"
                              >
                                <Volume2 className="h-3 w-3" aria-hidden="true" />
                                <span>{hi ? "अपना ऑडियो चलाएँ" : "Play recording"}</span>
                              </button>
                            )
                          ) : null}
                        </div>
                      </div>

                      {/* Assistant turn */}
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-tint">
                          <img src="/brand/ask-robot.svg" alt="" width={16} height={16} />
                        </span>
                        <div className="max-w-[86%] space-y-2 rounded-2xl rounded-tl-sm border border-border bg-bg/95 px-3.5 py-2.5 text-fg">
                          <p className="whitespace-pre-wrap leading-[1.55] break-words">{vm.reply_text}</p>
                          {vm.has_reply_audio ? (
                            audioUrls[`${vm.id}:reply`] ? (
                              <audio controls src={audioUrls[`${vm.id}:reply`]} className="h-8 w-full" />
                            ) : (
                              <button
                                type="button"
                                onClick={() => void fetchClipUrl(vm.id, "reply")}
                                className="fl-focus-ring inline-flex h-7 items-center gap-1 rounded-full bg-surface-tint px-2.5 text-[11px] font-medium text-primary"
                              >
                                <Volume2 className="h-3 w-3" aria-hidden="true" />
                                <span>{hi ? "जवाब सुनें" : "Play reply"}</span>
                              </button>
                            )
                          ) : vm.audio_reply_error ? (
                            <p className="text-[11px] text-amber-400">
                              {hi ? "ऑडियो जवाब उपलब्ध नहीं:" : "Audio reply unavailable:"} {vm.audio_reply_error}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {vmError ? (
                <p className="border-t border-border bg-bg px-3 py-2 text-[11px] text-red-400">{vmError}</p>
              ) : null}

              {/* Recorder & Preview Controls */}
              <div className="space-y-2 border-t border-border p-3">
                {previewUrl ? (
                  <div className="space-y-2">
                    <audio controls src={previewUrl} className="h-8 w-full" />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={cancelPreview}
                        disabled={vmSending}
                        className="fl-focus-ring h-9 flex-1 rounded-full border border-border text-xs font-medium text-fg hover:border-border-strong disabled:opacity-50"
                      >
                        {hi ? "रद्द करें" : "Cancel"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendVoiceMessage()}
                        disabled={vmSending}
                        className="fl-focus-ring h-9 flex-1 rounded-full bg-primary text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
                      >
                        {vmSending ? (hi ? "भेज रहे हैं…" : "Sending…") : hi ? "भेजें" : "Send voice"}
                      </button>
                    </div>
                  </div>
                ) : recording ? (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="fl-focus-ring flex h-10 w-full items-center justify-center gap-2 rounded-full bg-red-600 text-xs font-semibold text-white hover:bg-red-500"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>{hi ? "रिकॉर्डिंग रोकें" : "Stop recording"}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!user}
                    onClick={() => void startRecording()}
                    className="fl-focus-ring flex h-10 w-full items-center justify-center gap-2 rounded-full bg-primary text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
                  >
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    <span>{hi ? "वॉइस संदेश रिकॉर्ड करें" : "Record voice message"}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          className="fl-focus-ring inline-flex h-11 items-center gap-2 rounded-full border border-border-strong bg-surface px-3.5 text-xs font-semibold text-fg shadow-md hover:bg-surface-elevated"
        >
          <img
            src="/brand/ask-robot.svg"
            alt=""
            width={24}
            height={24}
            className="shrink-0"
          />
          <span className="hidden sm:inline">{hi ? "FraudLens से पूछें" : "Ask FraudLens"}</span>
        </button>
      )}
    </div>
  );
}
