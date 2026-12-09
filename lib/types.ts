export type ThemeId = "warm-paper" | "sage-mist" | "calm-slate";

export type PaceMode = "calm" | "extra-slow" | "brief";

export type CallMode = "coach" | "roleplay";

export interface ChecklistStep {
  id: string;
  label: string;
  done: boolean;
}

export interface ActionCard {
  id: string;
  title: string;
  category: string;
  urgency: "normal" | "urgent";
  deadlineHint: string;
  nextAction: string;
  openingScript: string;
  anchorPhrase: string;
  steps: ChecklistStep[];
  smsSent: boolean;
  createdAt: string;
}

export interface TranscriptEntry {
  id: string;
  role: "caller" | "agent" | "system";
  text: string;
  timestamp: string;
  latencyMs?: number;
  ttftMs?: number;
  interrupted?: boolean;
  dtmfDigit?: string;
}

export interface RelayEvent {
  id: string;
  direction: "inbound" | "outbound" | "tool";
  eventType: string;
  summary: string;
  timestamp: string;
  latencyMs?: number;
}

export interface CallSessionState {
  callSid: string | null;
  status: "idle" | "live" | "ended";
  callerLabel: string;
  callMode: CallMode;
  returningCaller: boolean;
  paceMode: PaceMode;
  interruptionCount: number;
  backchannelIgnoredCount: number;
  avgLatencyMs: number;
  startedAt: string | null;
  transcript: TranscriptEntry[];
  cards: ActionCard[];
  relayEvents: RelayEvent[];
  twilioConfigured: boolean;
  geminiConfigured: boolean;
  twilioPhoneNumber: string | null;
}
