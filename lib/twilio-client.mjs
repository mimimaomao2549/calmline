/**
 * Twilio Programmable Voice (ConversationRelay TwiML), Outbound Call & SMS helpers.
 * Pure fetch implementation — zero bloated dependencies.
 */

export function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildConversationRelayTwiml({ host, protocol = "wss" }) {
  const cleanHost = (host || process.env.PUBLIC_HOST || "localhost:3040").replace(/^https?:\/\//, "");
  const wsUrl = `${protocol}://${cleanHost}/ws/conversation-relay`;
  const language = process.env.TWILIO_VOICE_LANGUAGE || "en-US";
  const ttsProvider = process.env.TWILIO_TTS_PROVIDER || "Google";
  const voiceAttr = process.env.TWILIO_TTS_VOICE
    ? ` voice="${escapeXml(process.env.TWILIO_TTS_VOICE)}"`
    : "";

  const welcomeGreeting =
    "Hi, you reached CalmLine. Take a breath, there is no rush. Tell me one thing on your mind, and I will turn it into a clear card for you.";

  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay
      url="${escapeXml(wsUrl)}"
      welcomeGreeting="${escapeXml(welcomeGreeting)}"
      welcomeGreetingInterruptible="any"
      language="${escapeXml(language)}"
      ttsProvider="${escapeXml(ttsProvider)}"${voiceAttr}
      interruptible="true"
      interruptSensitivity="medium"
      dtmfDetection="true"
      transcriptionProvider="Deepgram"
    />
  </Connect>
</Response>`;
}

export async function triggerOutboundCall({ to, host }) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_PHONE_NUMBER;

  if (!sid || !token || !from) {
    return {
      ok: false,
      simulated: true,
      message:
        "Twilio credentials are not set in .env.local yet. Use the built-in Interactive Voice Simulator to test the exact ConversationRelay pipeline immediately.",
    };
  }

  const publicHost = (process.env.PUBLIC_HOST || host || "").replace(/^https?:\/\//, "");
  const twimlUrl = `https://${publicHost}/twiml/voice`;

  const body = new URLSearchParams({
    To: to,
    From: from,
    Url: twimlUrl,
  });

  const auth = Buffer.from(`${sid}:${token}`).toString("base64");
  const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  const data = await resp.json();
  if (!resp.ok) {
    return {
      ok: false,
      simulated: false,
      message: data.message || `Twilio API error (${resp.status})`,
    };
  }

  return {
    ok: true,
    simulated: false,
    callSid: data.sid,
    message: `Calling ${to} via Twilio ConversationRelay...`,
  };
}

export async function sendTwilioSms({ to, body }) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_PHONE_NUMBER;

  if (!sid || !token || !from || !to) {
    return {
      ok: true,
      simulated: true,
      sid: `SM_SIM_${Date.now()}`,
      preview: body,
      message: "SMS recap saved & previewed (add TWILIO_* env vars to dispatch real SMS).",
    };
  }

  const params = new URLSearchParams({ To: to, From: from, Body: body });
  const auth = Buffer.from(`${sid}:${token}`).toString("base64");
  const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  const data = await resp.json();
  if (!resp.ok) {
    return {
      ok: false,
      simulated: false,
      message: data.message || `Twilio SMS error (${resp.status})`,
    };
  }

  return {
    ok: true,
    simulated: false,
    sid: data.sid,
    preview: body,
    message: `SMS recap sent to ${to}.`,
  };
}
