import { EventEmitter } from "events";
import crypto from "crypto";
import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const MEMORY_FILE = path.join(DATA_DIR, "caller-memory.json");

function readMemoryFile() {
  try {
    if (!fs.existsSync(MEMORY_FILE)) return {};
    return JSON.parse(fs.readFileSync(MEMORY_FILE, "utf-8"));
  } catch {
    return {};
  }
}

function writeMemoryFile(memory) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(MEMORY_FILE, JSON.stringify(memory, null, 2) + "\n", "utf-8");
  } catch {
    // Graceful no-op if disk is read-only
  }
}

function createInitialState() {
  return {
    callSid: null,
    status: "idle",
    callerLabel: "Ready for Twilio ConversationRelay Call",
    callerKey: "default",
    callMode: "coach",
    returningCaller: false,
    paceMode: "calm",
    interruptionCount: 0,
    backchannelIgnoredCount: 0,
    avgLatencyMs: 0,
    latencySamples: [],
    startedAt: null,
    transcript: [],
    cards: [],
    relayEvents: [],
  };
}

class CalmLineStore extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(50);
    this.state = createInitialState();
    this.callerMemory = readMemoryFile();
  }

  getSnapshot() {
    return {
      callSid: this.state.callSid,
      status: this.state.status,
      callerLabel: this.state.callerLabel,
      callMode: this.state.callMode,
      returningCaller: this.state.returningCaller,
      paceMode: this.state.paceMode,
      interruptionCount: this.state.interruptionCount,
      backchannelIgnoredCount: this.state.backchannelIgnoredCount,
      avgLatencyMs: this.state.avgLatencyMs,
      startedAt: this.state.startedAt,
      transcript: this.state.transcript,
      cards: this.state.cards,
      relayEvents: this.state.relayEvents.slice(0, 35),
      twilioConfigured: Boolean(
        process.env.TWILIO_ACCOUNT_SID &&
          process.env.TWILIO_AUTH_TOKEN &&
          process.env.TWILIO_PHONE_NUMBER
      ),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      twilioPhoneNumber: process.env.TWILIO_PHONE_NUMBER || null,
    };
  }

  persistCallerCards() {
    const key = this.state.callerKey || "default";
    this.callerMemory[key] = {
      updatedAt: new Date().toISOString(),
      cards: this.state.cards.slice(0, 10),
    };
    writeMemoryFile(this.callerMemory);
  }

  broadcast() {
    this.emit("update", this.getSnapshot());
  }

  startSession({ callSid, from, callMode = "coach" }) {
    const callerKey = String(from || "default").trim().toLowerCase();
    const prior = this.callerMemory[callerKey];
    const priorCards = Array.isArray(prior?.cards) ? prior.cards : [];
    const returningCaller = priorCards.length > 0;

    this.state = {
      ...createInitialState(),
      callSid: callSid || `CA_${crypto.randomBytes(6).toString("hex")}`,
      status: "live",
      callerLabel: from || "Live Caller",
      callerKey,
      callMode: callMode === "roleplay" ? "roleplay" : "coach",
      returningCaller,
      cards: priorCards,
      startedAt: new Date().toISOString(),
    };

    this.logRelayEvent(
      "inbound",
      "setup",
      returningCaller
        ? `Returning caller ${this.state.callerLabel} — restored ${priorCards.length} saved card(s)`
        : `Connected ${this.state.callerLabel} (${this.state.callSid})`
    );
    this.broadcast();
    return { callSid: this.state.callSid, returningCaller, priorCards };
  }

  setCallMode(mode) {
    this.state.callMode = mode === "roleplay" ? "roleplay" : "coach";
    this.logRelayEvent("tool", "set_call_mode", `Switched hotline mode to: ${this.state.callMode}`);
    this.broadcast();
  }

  endSession(reason = "Call completed") {
    this.state.status = "ended";
    this.persistCallerCards();
    this.logRelayEvent("inbound", "close", reason);
    this.broadcast();
  }

  resetSession(clearMemory = false) {
    const key = this.state.callerKey || "default";
    if (clearMemory && this.callerMemory[key]) {
      delete this.callerMemory[key];
      writeMemoryFile(this.callerMemory);
    }
    this.state = createInitialState();
    this.broadcast();
  }

  addTranscript({ role, text, latencyMs, ttftMs, interrupted = false, dtmfDigit }) {
    const entry = {
      id: `tr_${crypto.randomBytes(4).toString("hex")}`,
      role,
      text,
      timestamp: new Date().toISOString(),
      ...(latencyMs !== undefined ? { latencyMs } : {}),
      ...(ttftMs !== undefined ? { ttftMs } : {}),
      ...(interrupted ? { interrupted: true } : {}),
      ...(dtmfDigit ? { dtmfDigit } : {}),
    };
    this.state.transcript.push(entry);

    if (typeof latencyMs === "number" && latencyMs > 0) {
      this.state.latencySamples.push(latencyMs);
      const sum = this.state.latencySamples.reduce((a, b) => a + b, 0);
      this.state.avgLatencyMs = Math.round(sum / this.state.latencySamples.length);
    }

    this.broadcast();
    return entry;
  }

  recordInterruption(utteranceUntilInterrupt = "") {
    this.state.interruptionCount += 1;
    this.logRelayEvent(
      "inbound",
      "interrupt",
      utteranceUntilInterrupt
        ? `Caller barged in after: "${utteranceUntilInterrupt.slice(0, 48)}"`
        : "Caller barged in — active TTS stream aborted gracefully"
    );
    this.addTranscript({
      role: "system",
      text: "Barge-in detected: active TTS stream aborted immediately to listen to caller.",
      interrupted: true,
    });
  }

  recordBackchannelIgnored(utterance) {
    this.state.backchannelIgnoredCount += 1;
    this.logRelayEvent(
      "inbound",
      "backchannel_ignored",
      `Ignored minor backchannel "${utterance}" to avoid cutting off conversation`
    );
    this.broadcast();
  }

  setPaceMode(mode) {
    if (["calm", "extra-slow", "brief"].includes(mode)) {
      this.state.paceMode = mode;
      this.logRelayEvent("tool", "set_calm_pace", `Speech pace adjusted to: ${mode}`);
      this.broadcast();
    }
  }

  createActionCard({
    title,
    category,
    urgency = "normal",
    deadlineHint = "This week",
    nextAction,
    openingScript,
    anchorPhrase,
    steps = [],
  }) {
    const card = {
      id: `card_${crypto.randomBytes(4).toString("hex")}`,
      title: title || "Action Item",
      category: category || "Personal Task",
      urgency: urgency === "urgent" ? "urgent" : "normal",
      deadlineHint: deadlineHint || "Within 7 days",
      nextAction: nextAction || "Review first step below",
      openingScript:
        openingScript ||
        "Hi, my name is [Name]. I am calling about one quick item — could you help me check this?",
      anchorPhrase:
        anchorPhrase ||
        "That is a good question — let me check my notes for one second.",
      steps: steps.map((label, idx) => ({
        id: `step_${Date.now()}_${idx}`,
        label: typeof label === "string" ? label : label.label,
        done: false,
      })),
      smsSent: false,
      createdAt: new Date().toISOString(),
    };
    this.state.cards.unshift(card);
    this.persistCallerCards();
    this.logRelayEvent("tool", "create_action_card", `Created card: "${card.title}" (+ Opening Script)`);
    this.broadcast();
    return card;
  }

  addChecklistStep({ cardId, label }) {
    let target = this.state.cards.find((c) => c.id === cardId) || this.state.cards[0];
    if (!target) {
      target = this.createActionCard({
        title: "Voice Call Action Plan",
        category: "Voice Note",
        urgency: "normal",
        deadlineHint: "Today",
        nextAction: label,
        steps: [],
      });
    }
    const step = {
      id: `step_${crypto.randomBytes(4).toString("hex")}`,
      label,
      done: false,
    };
    target.steps.push(step);
    this.persistCallerCards();
    this.logRelayEvent("tool", "add_checklist_step", `Added step to "${target.title}": ${label}`);
    this.broadcast();
    return { cardId: target.id, step };
  }

  toggleChecklistStep(cardId, stepId) {
    const card = this.state.cards.find((c) => c.id === cardId);
    if (!card) return null;
    card.steps = card.steps.map((s) => (s.id === stepId ? { ...s, done: !s.done } : s));
    this.persistCallerCards();
    this.broadcast();
    return card;
  }

  markCardSmsSent(cardId) {
    const card = this.state.cards.find((c) => c.id === cardId) || this.state.cards[0];
    if (card) {
      card.smsSent = true;
      this.persistCallerCards();
      this.logRelayEvent("tool", "send_sms_recap", `SMS recap dispatched for "${card.title}"`);
      this.broadcast();
    }
    return card;
  }

  logRelayEvent(direction, eventType, summary, latencyMs) {
    this.state.relayEvents.unshift({
      id: `ev_${crypto.randomBytes(4).toString("hex")}`,
      direction,
      eventType,
      summary,
      timestamp: new Date().toISOString(),
      ...(latencyMs !== undefined ? { latencyMs } : {}),
    });
    if (this.state.relayEvents.length > 40) {
      this.state.relayEvents.length = 40;
    }
  }
}

export function getStore() {
  if (!globalThis.__calmlineStore) {
    globalThis.__calmlineStore = new CalmLineStore();
  }
  return globalThis.__calmlineStore;
}
