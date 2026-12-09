"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import {
  PhoneCall,
  PhoneOff,
  Radio,
  Hourglass,
  Clock,
  Send,
  Hand,
  Terminal,
  X,
  RotateCcw,
  GripVertical,
  Sparkles,
  Volume2,
  PhoneOutgoing,
  Mic,
  MicOff,
  Copy,
  Check,
  ShieldCheck,
  MessageSquareQuote,
} from "lucide-react";
import { CallMode, CallSessionState, ThemeId } from "@/lib/types";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { StretchToggle } from "./StretchToggle";
import { GuanmoChecklist } from "./GuanmoChecklist";
import { SwipeConfirmBar } from "./SwipeConfirmBar";

interface CalmLineAppProps {
  initialState: CallSessionState;
}

const SNAP_PRESETS = [
  { label: "3:7", ratio: 35 },
  { label: "5:5", ratio: 50 },
  { label: "7:3", ratio: 65 },
] as const;

const SCENARIOS = [
  {
    label: "🇳🇱 Dutch IND / Municipality Call",
    prompt:
      "I am really anxious about calling the Amsterdam municipality and IND about my residence appointment this week. I always freeze and forget what to ask.",
  },
  {
    label: "🏠 Landlord Heating Repair",
    prompt:
      "My apartment heater stopped working and I have been putting off messaging my landlord because I do not know how to phrase it calmly.",
  },
  {
    label: "🧠 ADHD Brain Dump",
    prompt:
      "My head is spinning. I need to prepare my hackathon demo video and send my tax form before Friday, and I cannot figure out where to start.",
  },
];

export function CalmLineApp({ initialState }: CalmLineAppProps) {
  const [theme, setTheme] = useState<ThemeId>("warm-paper");
  const [session, setSession] = useState<CallSessionState>(initialState);
  const [leftPercent, setLeftPercent] = useState<number>(50);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [speakReplies, setSpeakReplies] = useState<boolean>(false);
  const [showInspector, setShowInspector] = useState<boolean>(false);
  const [showOutbound, setShowOutbound] = useState<boolean>(false);
  const [phoneInput, setPhoneInput] = useState<string>("");
  const [outboundMsg, setOutboundMsg] = useState<string | null>(null);
  const [customInput, setCustomInput] = useState<string>("");
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [callMode, setCallMode] = useState<CallMode>(initialState.callMode || "coach");
  const [isListeningMic, setIsListeningMic] = useState<boolean>(false);
  const [copiedCardId, setCopiedCardId] = useState<string | null>(null);

  const splitRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const tokenBufferRef = useRef<string>("");

  // Sync persisted theme
  useEffect(() => {
    const saved = window.localStorage.getItem("calmline-theme");
    if (saved === "warm-paper" || saved === "sage-mist" || saved === "calm-slate") {
      setTheme(saved);
      document.documentElement.setAttribute("data-theme", saved);
    }
  }, []);

  // Subscribe to live Server-Sent Events from Twilio ConversationRelay server
  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onmessage = (event) => {
      try {
        const nextState = JSON.parse(event.data) as CallSessionState;
        setSession(nextState);
      } catch {
        // ignore malformed heartbeat
      }
    };
    return () => es.close();
  }, []);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [session.transcript.length]);

  const handleThemeChange = (nextTheme: ThemeId) => {
    setTheme(nextTheme);
    document.documentElement.setAttribute("data-theme", nextTheme);
    window.localStorage.setItem("calmline-theme", nextTheme);
  };

  const speakCalmly = (text: string) => {
    if (!speakReplies || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = session.paceMode === "extra-slow" ? 0.84 : 0.96;
    utter.lang = /[\u4e00-\u9fff]/.test(text) ? "zh-TW" : "en-US";
    window.speechSynthesis.speak(utter);
  };

  const startSimulatedRelayCall = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;

    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${window.location.host}/ws/conversation-relay`);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      ws.send(
        JSON.stringify({
          type: "setup",
          callSid: `CA_SIM_${Date.now().toString(36)}`,
          from: "Browser Simulator (+31-DEMO)",
          callMode,
        })
      );
    };

    ws.onmessage = (event) => {
      try {
        const frame = JSON.parse(event.data);
        if (frame.type === "text") {
          tokenBufferRef.current += frame.token || "";
          if (frame.last) {
            const full = tokenBufferRef.current.trim();
            tokenBufferRef.current = "";
            speakCalmly(full);
          }
        }
      } catch {
        // ignore
      }
    };

    ws.onclose = () => {
      setWsConnected(false);
      wsRef.current = null;
    };
  };

  const endSimulatedRelayCall = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setWsConnected(false);
  };

  const sendRelayPrompt = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      startSimulatedRelayCall();
      window.setTimeout(() => {
        wsRef.current?.send(JSON.stringify({ type: "prompt", voicePrompt: trimmed }));
      }, 350);
    } else {
      wsRef.current.send(JSON.stringify({ type: "prompt", voicePrompt: trimmed }));
    }
    setCustomInput("");
  };

  const sendRelayInterrupt = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "interrupt",
          utteranceUntilInterrupt: "Caller barged in via CalmLine Live Control",
        })
      );
    }
  };

  const sendRelayDtmf = (digit: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "dtmf", digit }));
    }
  };

  const handleToggleStep = async (cardId: string, stepId: string) => {
    await fetch(`/api/cards/${cardId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_step", stepId }),
    });
  };

  const handleSendSms = async (cardId: string) => {
    await fetch(`/api/cards/${cardId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send_sms", phoneNumber: phoneInput }),
    });
  };

  const handleReset = async () => {
    endSimulatedRelayCall();
    await fetch("/api/state?clearMemory=true", { method: "DELETE" });
  };

  const handleModeChange = (nextMode: CallMode) => {
    setCallMode(nextMode);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "set_mode", callMode: nextMode }));
    }
  };

  const toggleLiveMic = () => {
    if (isListeningMic) {
      recognitionRef.current?.stop();
      setIsListeningMic(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setOutboundMsg("Browser SpeechRecognition is unavailable here — use the text input or 1-click scenarios.");
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript;
      if (spoken) {
        sendRelayPrompt(spoken);
      }
    };
    rec.onend = () => setIsListeningMic(false);
    rec.onerror = () => setIsListeningMic(false);
    recognitionRef.current = rec;
    setIsListeningMic(true);
    rec.start();
  };

  const handleCopyScript = async (cardId: string, script: string) => {
    try {
      await navigator.clipboard.writeText(script);
      setCopiedCardId(cardId);
      window.setTimeout(() => setCopiedCardId((curr) => (curr === cardId ? null : curr)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleOutboundCall = async (e: React.FormEvent) => {
    e.preventDefault();
    setOutboundMsg(null);
    const res = await fetch("/api/outbound-call", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phoneNumber: phoneInput }),
    });
    const data = await res.json();
    setOutboundMsg(data.message || "Request processed.");
  };

  // Draggable split pane handlers
  const handleDividerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSplit || !splitRef.current) return;
    const rect = splitRef.current.getBoundingClientRect();
    const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
    setLeftPercent(Math.min(Math.max(rawPct, 30), 70));
  };

  const handleDividerUp = () => {
    if (!isDraggingSplit) return;
    setIsDraggingSplit(false);
    const nearest = SNAP_PRESETS.reduce((prev, curr) =>
      Math.abs(curr.ratio - leftPercent) < Math.abs(prev.ratio - leftPercent) ? curr : prev
    );
    setLeftPercent(nearest.ratio);
  };

  const isLive = session.status === "live" || wsConnected;

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="min-h-screen w-full"
        style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
      >
        {/* Top Minimal Navigation Bar */}
        <header
          className="sticky top-0 z-30 border-b"
          style={{ backgroundColor: "var(--bg-canvas)", borderColor: "var(--border-subtle)" }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
            {/* Left: Brand + Call Status Badge (Icon + Text, never color alone) */}
            <div className="flex flex-wrap items-center gap-3">
              <div
                className="flex items-center justify-center w-10 h-10 rounded-xl border"
                style={{
                  backgroundColor: "var(--accent-primary-tint)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent-primary)",
                }}
              >
                <PhoneCall className="w-5 h-5" aria-hidden="true" />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-xl font-bold tracking-tight m-0">CalmLine</h1>
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    border: isLive
                      ? "2px solid var(--accent-primary)"
                      : "1px solid var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Radio
                    className="w-4 h-4 shrink-0"
                    style={{
                      color: isLive ? "var(--accent-primary)" : "var(--text-secondary)",
                    }}
                    aria-hidden="true"
                  />
                  <span>
                    {isLive
                      ? `Live ConversationRelay (${session.avgLatencyMs || 0}ms)`
                      : "Standby — Ready for Call"}
                  </span>
                </span>
              </div>
            </div>

            {/* Right: 1-Click Theme Switcher + Judges Protocol Inspector */}
            <div className="flex flex-wrap items-center gap-3">
              <ThemeSwitcher theme={theme} onChange={handleThemeChange} />
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.94 }}
                transition={{ type: "spring", stiffness: 260, damping: 12 }}
                onClick={() => setShowInspector((v) => !v)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: showInspector ? "var(--accent-primary)" : "var(--bg-surface)",
                  color: showInspector ? "var(--on-accent)" : "var(--text-primary)",
                  borderColor: showInspector ? "var(--accent-primary)" : "var(--border-subtle)",
                }}
              >
                <Terminal className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Protocol Log ({session.relayEvents.length})</span>
              </motion.button>
            </div>
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* Calm Intro + Split Presets Row */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-base font-medium m-0" style={{ color: "var(--text-secondary)" }}>
                Twilio ConversationRelay Voice AI hotline for ADHD &amp; dyslexic callers — speak calmly, get Single-Action Cards live.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <StretchToggle
                checked={speakReplies}
                onChange={setSpeakReplies}
                label="Speak AI Replies"
              />

              <div
                className="hidden lg:inline-flex items-center gap-1 p-1 rounded-xl border"
                style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
                role="group"
                aria-label="Split pane ratio presets"
              >
                {SNAP_PRESETS.map((preset) => {
                  const active = Math.abs(leftPercent - preset.ratio) < 6;
                  return (
                    <motion.button
                      key={preset.label}
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => setLeftPercent(preset.ratio)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: active ? "var(--accent-primary)" : "transparent",
                        color: active ? "var(--on-accent)" : "var(--text-primary)",
                      }}
                    >
                      {preset.label}
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* In-Place Judges Protocol Inspector Drawer */}
          <AnimatePresence>
            {showInspector && (
              <motion.section
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="overflow-hidden"
              >
                <div
                  className="rounded-2xl border p-5 space-y-4"
                  style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <h2 className="text-base font-bold m-0">
                        Twilio ConversationRelay Protocol Inspector
                      </h2>
                      <p className="text-xs m-0" style={{ color: "var(--text-secondary)" }}>
                        TwiML: <code>/twiml/voice</code> | WS: <code>/ws/conversation-relay</code> | Barge-ins: {session.interruptionCount} | Backchannels ignored: {session.backchannelIgnoredCount} | Pace: {session.paceMode} | Memory: {session.returningCaller ? "Restored" : "Fresh"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowInspector(false)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer"
                      style={{ backgroundColor: "var(--bg-canvas)", borderColor: "var(--border-subtle)" }}
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                      <span>Close</span>
                    </button>
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-2">
                    {session.relayEvents.length === 0 ? (
                      <p className="text-sm m-0" style={{ color: "var(--text-secondary)" }}>
                        Start a live call or click a scenario below to inspect real-time ConversationRelay frames and Gemini tool calls.
                      </p>
                    ) : (
                      session.relayEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex flex-wrap items-center gap-2 text-xs px-3 py-2 rounded-lg border"
                          style={{ backgroundColor: "var(--bg-canvas)", borderColor: "var(--border-subtle)" }}
                        >
                          <span
                            className="px-2 py-0.5 rounded font-bold uppercase"
                            style={{
                              backgroundColor: "var(--accent-primary-tint)",
                              color: "var(--accent-primary)",
                            }}
                          >
                            {ev.direction}:{ev.eventType}
                          </span>
                          <span className="font-medium">{ev.summary}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          {/* Draggable Split Pane: Left = Live Voice Hotline | Right = Live Single-Action Cards */}
          <div ref={splitRef} className="flex flex-col lg:flex-row gap-6 lg:gap-0 items-stretch">
            {/* LEFT PANE: Voice Hotline Controls + Live Transcript */}
            <section
              aria-label="Live Voice Hotline"
              className="lg:pr-5 space-y-5 min-w-0"
              style={{ flexBasis: `${leftPercent}%`, flexGrow: 0, flexShrink: 0 }}
            >
              <div
                className="rounded-2xl border p-5 sm:p-6 space-y-5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  boxShadow: "var(--shadow-soft)",
                }}
              >
                {/* Primary Call Control Row */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {!isLive ? (
                      <motion.button
                        type="button"
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.94 }}
                        transition={{ type: "spring", stiffness: 260, damping: 12 }}
                        onClick={startSimulatedRelayCall}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-base cursor-pointer"
                        style={{
                          backgroundColor: "var(--accent-primary)",
                          color: "var(--on-accent)",
                          boxShadow: "var(--shadow-soft)",
                        }}
                      >
                        <PhoneCall className="w-5 h-5" aria-hidden="true" />
                        <span>Start Live Hotline Call</span>
                      </motion.button>
                    ) : (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        onClick={endSimulatedRelayCall}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          border: "2px solid var(--accent-alert)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <PhoneOff
                          className="w-4 h-4"
                          style={{ color: "var(--accent-alert)" }}
                          aria-hidden="true"
                        />
                        <span>End Call</span>
                      </motion.button>
                    )}

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => setShowOutbound((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-sm font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <PhoneOutgoing className="w-4 h-4" aria-hidden="true" />
                      <span>Call My Phone</span>
                    </motion.button>
                  </div>

                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                </div>

                {/* Collapsible Judge Real Phone Outbound Call Form */}
                {showOutbound && (
                  <form
                    onSubmit={handleOutboundCall}
                    className="rounded-xl border p-4 space-y-3"
                    style={{ backgroundColor: "var(--bg-canvas)", borderColor: "var(--border-subtle)" }}
                  >
                    <div className="text-sm font-bold">
                      Trigger Real Twilio Outbound Call (ConversationRelay)
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="tel"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="+31 6 1234 5678"
                        className="flex-1 px-3.5 py-2 rounded-lg border text-sm"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg text-sm font-bold cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: "var(--accent-primary)",
                          color: "var(--on-accent)",
                        }}
                      >
                        Dial Now
                      </button>
                    </div>
                    {outboundMsg && (
                      <p className="text-xs font-medium m-0" style={{ color: "var(--text-secondary)" }}>
                        {outboundMsg}
                      </p>
                    )}
                  </form>
                )}

                {/* Hotline Mode Switcher: Action Coach vs Practice Roleplay */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5"
                  style={{ backgroundColor: "var(--bg-canvas)", borderColor: "var(--border-subtle)" }}
                >
                  <span className="text-xs font-bold px-1" style={{ color: "var(--text-secondary)" }}>
                    Hotline Mode
                  </span>
                  <div className="inline-flex items-center gap-1" role="radiogroup" aria-label="Hotline Mode">
                    {(
                      [
                        { id: "coach", label: "Action Coach" },
                        { id: "roleplay", label: "Practice Roleplay" },
                      ] as const
                    ).map((m) => {
                      const active = callMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => handleModeChange(m.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: active ? "var(--accent-primary)" : "transparent",
                            color: active ? "var(--on-accent)" : "var(--text-primary)",
                          }}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 1-Click Realistic Caller Scenarios (for instant judge testing) */}
                <div className="space-y-2.5">
                  <span className="block text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
                    1-Click Caller Scenarios (Real WebSocket Pipeline)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {SCENARIOS.map((sc) => (
                      <motion.button
                        key={sc.label}
                        type="button"
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.94 }}
                        transition={{ type: "spring", stiffness: 260, damping: 12 }}
                        onClick={() => sendRelayPrompt(sc.prompt)}
                        className="px-3.5 py-2 rounded-xl border text-sm font-semibold cursor-pointer text-left"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      >
                        {sc.label}
                      </motion.button>
                    ))}
                  </div>
                </div>

                {/* Live Barge-In & Calm DTMF Accessibility Keypad */}
                <div
                  className="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-2"
                  style={{ backgroundColor: "var(--bg-canvas)", borderColor: "var(--border-subtle)" }}
                >
                  <span className="text-xs font-bold" style={{ color: "var(--text-secondary)" }}>
                    Zero-Speech Calm Keypad &amp; Barge-In
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!isLive}
                      onClick={sendRelayInterrupt}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        border: "1px solid var(--accent-alert)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <Hand className="w-3.5 h-3.5" style={{ color: "var(--accent-alert)" }} aria-hidden="true" />
                      <span>Interrupt</span>
                    </button>
                    {[
                      { d: "1", t: "1 · Slow Repeat" },
                      { d: "2", t: "2 · SMS Recap" },
                      { d: "0", t: "0 · 10s Pause" },
                    ].map((k) => (
                      <button
                        key={k.d}
                        type="button"
                        disabled={!isLive}
                        onClick={() => sendRelayDtmf(k.d)}
                        className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer disabled:opacity-50"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      >
                        {k.t}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Transcript Stream */}
                <div
                  className="rounded-xl border p-4 space-y-3 max-h-80 overflow-y-auto"
                  style={{ backgroundColor: "var(--bg-canvas)", borderColor: "var(--border-subtle)" }}
                >
                  {session.transcript.length === 0 ? (
                    <div className="py-6 space-y-2">
                      <div className="flex items-center gap-2 font-bold text-base">
                        <Volume2 className="w-5 h-5" style={{ color: "var(--accent-primary)" }} aria-hidden="true" />
                        <span>Ready for your first calm call</span>
                      </div>
                      <p className="text-sm m-0" style={{ color: "var(--text-secondary)" }}>
                        Click <strong>Start Live Hotline Call</strong> or pick any scenario above. Watch CalmLine listen, handle interruptions, and generate Single-Action Cards in real time.
                      </p>
                    </div>
                  ) : (
                    session.transcript.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-xl border p-3.5 space-y-1"
                        style={{
                          backgroundColor:
                            msg.role === "caller" ? "var(--bg-surface)" : "var(--bg-elevated)",
                          borderColor: msg.interrupted
                            ? "var(--accent-alert)"
                            : "var(--border-subtle)",
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-bold">
                          <span style={{ color: "var(--accent-primary)" }}>
                            {msg.role === "caller"
                              ? "Caller"
                              : msg.role === "agent"
                              ? "CalmLine Voice AI"
                              : "ConversationRelay Event"}
                          </span>
                          {msg.latencyMs !== undefined && (
                            <span style={{ color: "var(--text-secondary)" }}>
                              {msg.latencyMs}ms
                            </span>
                          )}
                        </div>
                        <p className="text-sm sm:text-base m-0 leading-relaxed">{msg.text}</p>
                      </div>
                    ))
                  )}
                  <div ref={transcriptEndRef} />
                </div>

                {/* Manual Voice Prompt Input + Live Browser Microphone */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendRelayPrompt(customInput);
                  }}
                  className="flex gap-2"
                >
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={toggleLiveMic}
                    aria-label={isListeningMic ? "Stop microphone" : "Speak using microphone"}
                    className="inline-flex items-center justify-center px-3.5 py-2.5 rounded-xl border cursor-pointer shrink-0"
                    style={{
                      backgroundColor: isListeningMic ? "var(--accent-alert)" : "var(--bg-canvas)",
                      borderColor: isListeningMic ? "var(--accent-alert)" : "var(--border-subtle)",
                      color: isListeningMic ? "var(--on-accent)" : "var(--text-primary)",
                    }}
                  >
                    {isListeningMic ? (
                      <MicOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Mic className="w-4 h-4" aria-hidden="true" />
                    )}
                  </motion.button>
                  <input
                    type="text"
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder={isListeningMic ? "Listening..." : "Speak or type what is on your mind..."}
                    className="flex-1 px-4 py-2.5 rounded-xl border text-base min-w-0"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.94 }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm cursor-pointer shrink-0"
                    style={{
                      backgroundColor: "var(--accent-primary)",
                      color: "var(--on-accent)",
                    }}
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>Send</span>
                  </motion.button>
                </form>
              </div>
            </section>

            {/* Draggable Center Divider */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Drag to resize voice and action card panes"
              tabIndex={0}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setIsDraggingSplit(true);
              }}
              onPointerMove={handleDividerMove}
              onPointerUp={handleDividerUp}
              onPointerCancel={handleDividerUp}
              className="hidden lg:flex items-center justify-center w-5 shrink-0 cursor-col-resize select-none touch-none"
            >
              <div
                className="w-1.5 h-24 rounded-full flex items-center justify-center"
                style={{
                  backgroundColor: isDraggingSplit
                    ? "var(--accent-primary)"
                    : "var(--border-subtle)",
                }}
              >
                <GripVertical
                  className="w-4 h-4"
                  style={{ color: isDraggingSplit ? "var(--on-accent)" : "var(--text-secondary)" }}
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* RIGHT PANE: Live Single-Action Cards */}
            <section aria-label="Live Single-Action Cards" className="flex-1 lg:pl-5 space-y-4 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold m-0">
                  Live Single-Action Cards ({session.cards.length})
                </h2>
                <span
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--accent-primary)" }} aria-hidden="true" />
                  <span>Auto-synced via Tool Calling</span>
                </span>
              </div>

              {session.cards.length === 0 ? (
                <div
                  className="rounded-2xl border p-8 space-y-3"
                  style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
                >
                  <h3 className="text-lg font-bold m-0">Zero Walls of Text — Cards Appear Here</h3>
                  <p className="text-base m-0" style={{ color: "var(--text-secondary)" }}>
                    As soon as the caller describes a stressful task over the phone, CalmLine calls <code>create_action_card</code> and renders a focused card with 1 next step and 2-minute micro-actions.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  <AnimatePresence>
                    {session.cards.map((card) => {
                      const isUrgent = card.urgency === "urgent";
                      return (
                        <motion.article
                          key={card.id}
                          layout
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.22, ease: "easeOut" }}
                          className="hover-lift rounded-2xl border p-6 space-y-5"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: isUrgent ? "var(--accent-alert)" : "var(--border-subtle)",
                            boxShadow: "var(--shadow-soft)",
                          }}
                        >
                          {/* Metric 1 & 2: Category + Urgency/Deadline (AAA Contrast) */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className="px-3 py-1 rounded-lg text-xs font-bold border"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              {card.category}
                            </span>

                            <span
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                border: isUrgent
                                  ? "2px solid var(--accent-alert)"
                                  : "1px solid var(--border-subtle)",
                                color: "var(--text-primary)",
                              }}
                            >
                              {isUrgent ? (
                                <Hourglass
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: "var(--accent-alert)" }}
                                  aria-hidden="true"
                                />
                              ) : (
                                <Clock
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: "var(--text-secondary)" }}
                                  aria-hidden="true"
                                />
                              )}
                              <span>{card.deadlineHint}</span>
                            </span>
                          </div>

                          <h3 className="text-xl font-bold m-0 leading-snug">{card.title}</h3>

                          {/* Metric 3: Single Smallest Next Action */}
                          <div
                            className="rounded-xl border p-4 space-y-1"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <span
                              className="block text-xs font-bold uppercase tracking-wider"
                              style={{ color: "var(--accent-primary)" }}
                            >
                              Smallest Next Action
                            </span>
                            <p className="text-base font-bold m-0">{card.nextAction}</p>
                          </div>

                          {/* ADHD Phone-Anxiety Shield: 1-Sentence Opening Script + Calm Anchor */}
                          {card.openingScript && (
                            <div
                              className="rounded-xl border p-4 space-y-2.5"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
                                  style={{ color: "var(--accent-primary)" }}
                                >
                                  <MessageSquareQuote className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>1-Sentence Opening Script</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyScript(card.id, card.openingScript)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                    color: "var(--text-primary)",
                                  }}
                                >
                                  {copiedCardId === card.id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" style={{ color: "var(--accent-primary)" }} aria-hidden="true" />
                                      <span>Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>
                              </div>
                              <p className="text-sm sm:text-base font-medium m-0 leading-relaxed">
                                “{card.openingScript}”
                              </p>
                              {card.anchorPhrase && (
                                <div
                                  className="pt-2 border-t flex items-start gap-2 text-xs"
                                  style={{
                                    borderColor: "var(--border-subtle)",
                                    color: "var(--text-secondary)",
                                  }}
                                >
                                  <ShieldCheck
                                    className="w-4 h-4 mt-0.5 shrink-0"
                                    style={{ color: "var(--accent-primary)" }}
                                    aria-hidden="true"
                                  />
                                  <span>
                                    <strong>If caught off-guard:</strong> “{card.anchorPhrase}”
                                  </span>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Metric 4: Interactive Checklist */}
                          <GuanmoChecklist
                            items={card.steps}
                            onToggle={(stepId) => handleToggleStep(card.id, stepId)}
                          />

                          {/* Bottom Swipe Confirm for Twilio SMS Recap */}
                          <SwipeConfirmBar
                            confirmed={card.smsSent}
                            label="Slide to dispatch Twilio SMS recap"
                            confirmedLabel="SMS recap dispatched & archived"
                            onConfirm={() => handleSendSms(card.id)}
                          />
                        </motion.article>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </section>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}
