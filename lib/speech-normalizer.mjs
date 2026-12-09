/**
 * TTS Speech Normalizer for Twilio ConversationRelay.
 * Prevents TTS engines from reading Markdown asterisks, raw URLs, emojis,
 * or awkward symbols literally over a phone call.
 */

const BACKCHANNEL_SET = new Set([
  "uh-huh",
  "uh huh",
  "mhm",
  "mm",
  "mmm",
  "hmm",
  "yeah",
  "yep",
  "ok",
  "okay",
  "right",
  "sure",
  "嗯",
  "嗯嗯",
  "喔",
  "好",
  "對",
]);

export function isBackchannelUtterance(text) {
  const cleaned = String(text || "")
    .toLowerCase()
    .replace(/[.,!?。，！？\s]+/g, " ")
    .trim();
  if (!cleaned) return true;
  return BACKCHANNEL_SET.has(cleaned);
}

export function normalizeForSpeech(raw) {
  if (!raw) return "";
  let text = String(raw);

  // Strip code blocks & inline backticks
  text = text.replace(/```[\s\S]*?```/g, " ");
  text = text.replace(/`([^`]+)`/g, "$1");

  // Strip Markdown links [label](url) -> label, and bare URLs
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  text = text.replace(/https?:\/\/\S+/g, "the link on your screen");

  // Strip Markdown bold/italic/headings/bullets
  text = text.replace(/[*_~#]+/g, "");
  text = text.replace(/^\s*[-•]\s+/gm, "");

  // Normalize common currency symbols for natural speech
  text = text.replace(/€\s?(\d[\d,]*)/g, "$1 euros");
  text = text.replace(/\$\s?(\d[\d,]*)/g, "$1 dollars");
  text = text.replace(/#\s?(\d+)/g, "number $1");

  // Remove emojis & pictographs so TTS never reads "flag of Netherlands"
  text = text.replace(/\p{Extended_Pictographic}/gu, "");

  // Collapse whitespace
  text = text.replace(/\s+/g, " ").trim();
  return text;
}
