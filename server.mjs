import http from "http";
import fs from "fs";
import path from "path";
import next from "next";
import { WebSocketServer } from "ws";
import { getStore } from "./lib/store.mjs";
import { buildConversationRelayTwiml, sendTwilioSms } from "./lib/twilio-client.mjs";
import { generateVoiceTurnStream } from "./lib/agent-engine.mjs";
import { isBackchannelUtterance, normalizeForSpeech } from "./lib/speech-normalizer.mjs";

// Load .env.local automatically when running `node server.mjs`
for (const envName of [".env.local", ".env"]) {
  const envPath = path.join(process.cwd(), envName);
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf-8").split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (key && !(key in process.env)) {
        process.env[key] = val;
      }
    }
  }
}

const dev = process.env.NODE_ENV !== "production";
const port = parseInt(process.env.PORT || "3040", 10);
const app = next({ dev, hostname: "0.0.0.0", port });
const handle = app.getRequestHandler();

function sendCleanToken(ws, token, last) {
  if (ws.readyState !== 1) return;
  ws.send(JSON.stringify({ type: "text", token: String(token || ""), last: Boolean(last) }));
}

app.prepare().then(() => {
  const store = getStore();

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || `localhost:${port}`}`);

    if (reqUrl.pathname === "/health") {
      const snap = store.getSnapshot();
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          status: "ok",
          service: "calmline",
          twilioConfigured: snap.twilioConfigured,
          geminiConfigured: snap.geminiConfigured,
          callStatus: snap.status,
          twimlEndpoint: "/twiml/voice",
          wsEndpoint: "/ws/conversation-relay",
        })
      );
      return;
    }

    if (reqUrl.pathname === "/twiml/voice") {
      const host = process.env.PUBLIC_HOST || req.headers.host || `localhost:${port}`;
      const protocol = host.includes("localhost") || host.startsWith("127.") ? "ws" : "wss";
      const twiml = buildConversationRelayTwiml({ host, protocol });
      res.writeHead(200, { "Content-Type": "text/xml; charset=utf-8" });
      res.end(twiml);
      return;
    }

    handle(req, res);
  });

  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || `localhost:${port}`}`);
    if (reqUrl.pathname === "/ws/conversation-relay") {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    } else if (!dev) {
      socket.destroy();
    }
  });

  wss.on("connection", (ws) => {
    let activeAbort = null;
    let callerPhone = "";
    let lastAgentText = "";
    const sessionHistory = [];

    ws.on("message", async (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.type === "setup") {
        callerPhone = msg.from || "";
        const { returningCaller, priorCards } = store.startSession({
          callSid: msg.callSid,
          from: msg.from || "Browser Simulator (+31-DEMO)",
          callMode: msg.callMode || "coach",
        });

        let welcome;
        if (returningCaller && priorCards.length > 0) {
          const latest = priorCards[0];
          const remaining = latest.steps.filter((s) => !s.done).length;
          welcome = normalizeForSpeech(
            `Welcome back to CalmLine. I still have your card "${latest.title}" saved with ${remaining} steps left. Would you like to continue it or start a new one?`
          );
        } else if (msg.callMode === "roleplay") {
          welcome =
            "Practice Roleplay Mode is active. I will play a calm receptionist so you can rehearse your call safely. Whenever you are ready, try your opening sentence.";
        } else {
          welcome =
            "Hi, you reached CalmLine. Take a breath, there is no rush. Tell me one thing on your mind, and I will turn it into a clear card with an opening script.";
        }

        lastAgentText = welcome;
        sessionHistory.push({ role: "agent", text: welcome });
        store.addTranscript({ role: "agent", text: welcome });
        sendCleanToken(ws, welcome, true);
        return;
      }

      if (msg.type === "set_mode") {
        store.setCallMode(msg.callMode === "roleplay" ? "roleplay" : "coach");
        return;
      }

      if (msg.type === "interrupt") {
        if (activeAbort) {
          activeAbort.abort();
          activeAbort = null;
        }
        store.recordInterruption(msg.utteranceUntilInterrupt || "");
        return;
      }

      if (msg.type === "dtmf") {
        const digit = String(msg.digit || "");
        store.logRelayEvent("inbound", "dtmf", `Caller pressed keypad digit: ${digit}`);
        let reply = "";
        if (digit === "1") {
          store.setPaceMode("extra-slow");
          reply = lastAgentText
            ? `Repeating slowly: ${lastAgentText}`
            : "Take your time. Tell me one thing you would like to sort out.";
        } else if (digit === "2") {
          const latest = store.getSnapshot().cards[0];
          const summary = latest
            ? `CalmLine Recap: ${latest.title} | Opening script: ${latest.openingScript}`
            : "CalmLine Recap: Your session is saved.";
          store.markCardSmsSent(latest?.id);
          await sendTwilioSms({ to: callerPhone, body: summary });
          reply = "Done. I saved your card and sent the SMS recap to your phone.";
        } else if (digit === "0") {
          reply = "Taking a 10 second quiet pause for you. Speak whenever you are ready.";
        } else {
          reply = `Received key ${digit}. Press 1 to repeat slowly, 2 to send SMS recap, or 0 to pause.`;
        }
        reply = normalizeForSpeech(reply);
        store.addTranscript({ role: "caller", text: `[DTMF Key ${digit}]`, dtmfDigit: digit });
        store.addTranscript({ role: "agent", text: reply });
        store.logRelayEvent("outbound", "text", `DTMF reply (${digit}): ${reply.slice(0, 60)}`);
        sendCleanToken(ws, reply, true);
        return;
      }

      if (msg.type === "prompt") {
        const userText = String(msg.voicePrompt || "").trim();
        if (!userText) return;

        // Avoid the "Backchannel Trap" (uh-huh, yeah, mhm)
        if (isBackchannelUtterance(userText)) {
          store.recordBackchannelIgnored(userText);
          return;
        }

        if (activeAbort) {
          activeAbort.abort();
        }
        activeAbort = new AbortController();
        const turnSignal = activeAbort.signal;
        const t0 = Date.now();
        let ttftMs;

        store.logRelayEvent("inbound", "prompt", `Caller: "${userText.slice(0, 64)}"`);
        store.addTranscript({ role: "caller", text: userText });
        sessionHistory.push({ role: "caller", text: userText });

        try {
          const reply = await generateVoiceTurnStream({
            userText,
            history: sessionHistory,
            store,
            callerPhone,
            signal: turnSignal,
            onToken: (token, last) => {
              if (turnSignal.aborted) return;
              if (ttftMs === undefined && token) {
                ttftMs = Date.now() - t0;
              }
              sendCleanToken(ws, token, last);
            },
          });

          if (turnSignal.aborted) return;

          const latencyMs = Date.now() - t0;
          lastAgentText = reply;
          sessionHistory.push({ role: "agent", text: reply });
          store.addTranscript({ role: "agent", text: reply, latencyMs, ttftMs });
          store.logRelayEvent(
            "outbound",
            "text",
            `Agent (TTFT ${ttftMs ?? latencyMs}ms / total ${latencyMs}ms): "${reply.slice(0, 56)}"`,
            latencyMs
          );
        } catch (err) {
          if (err?.name !== "AbortError") {
            const fallback = "Sorry, I had a brief hiccup. Could you say that last part one more time?";
            store.addTranscript({ role: "agent", text: fallback });
            sendCleanToken(ws, fallback, true);
          }
        }
        return;
      }

      if (msg.type === "error") {
        store.logRelayEvent("inbound", "error", msg.description || "Twilio ConversationRelay error");
      }
    });

    ws.on("error", () => {
      if (activeAbort) activeAbort.abort();
    });

    ws.on("close", () => {
      if (activeAbort) activeAbort.abort();
      if (store.getSnapshot().status === "live") {
        store.endSession("WebSocket closed");
      }
    });
  });

  server.listen(port, () => {
    console.log(`> CalmLine ready on http://localhost:${port}`);
    console.log(`> Twilio Voice TwiML:   http://localhost:${port}/twiml/voice`);
    console.log(`> ConversationRelay WS: ws://localhost:${port}/ws/conversation-relay`);
  });
});
