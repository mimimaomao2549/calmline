# CalmLine — Neurodivergent-First Voice AI Action Hotline

> **Twilio Voice AI Hackathon — Track 1: The Voice AI Agent**  
> Open-source under the **MIT License** ([LICENSE](./LICENSE))

**CalmLine** is a real-time Voice AI phone hotline powered by **Twilio ConversationRelay** and **Gemini 2.5 Flash** that helps callers with **ADHD, dyslexia, or phone anxiety** break call paralysis—turning stressful tasks (municipal/IND calls, landlord repairs, chaotic brain dumps) into **EAA / WCAG 2.2 AAA Single-Action Cards** with a verbatim **1-Sentence Opening Script**, a **Calm Anchor Phrase**, and an instant **Twilio SMS Recap**.

---

## Architecture

```mermaid
flowchart LR
    Caller["Caller Phone / Judge Dial-In"] <-->|"Voice + Barge-In + DTMF"| Twilio["Twilio ConversationRelay"]
    Twilio <-->|"WebSocket /ws/conversation-relay"| Server["Node.js Custom Server (server.mjs)"]
    Server <-->|"SSE Token Stream + 4 Tools"| Gemini["Gemini 2.5 Flash (AI Studio / Vertex Express)"]
    Server -->|"Persistent Caller Memory"| Memory["caller-memory.json"]
    Server -->|"Server-Sent Events (/api/events)"| UI["CalmLine EAA Companion UI (Next.js)"]
    Server -->|"Programmable SMS"| SMS["Twilio SMS Recap"]
```

---

## Why CalmLine Is Engineered for Real Phone Calls (Not a Toy Demo)

| Twilio Voice AI Challenge | CalmLine Implementation |
| :--- | :--- |
| **Sub-second TTFT & Streaming** | Streams Gemini 2.5 Flash SSE tokens (`:streamGenerateContent?alt=sse`) directly into ConversationRelay `{ type: "text", token, last }` frames, auto-supporting both AI Studio (`AIza...`) and Vertex AI Express (`AQ....`) keys. |
| **Natural Barge-In & Backchannel Guard** | Configures `interruptible="true"`, `welcomeGreetingInterruptible="any"`, and `interruptSensitivity="medium"`; aborts active LLM streams via `AbortController` on `interrupt`, while filtering minor backchannels (`"uh-huh"`, `"mhm"`, `"yeah"`) so the agent never stumbles. |
| **TTS Speech Normalization** | `lib/speech-normalizer.mjs` strips Markdown, asterisks, emojis, and raw URLs and normalizes currencies (`$30,000` → `30,000 dollars`) before tokens reach Twilio TTS. |
| **Zero-Speech Calm Keypad (DTMF)** | When phone anxiety peaks, callers don't even have to speak: `Press 1` repeats slowly, `Press 2` dispatches an SMS recap immediately, `Press 0` pauses for 10 quiet seconds. |
| **Returning Caller Memory** | Persists open Single-Action Cards by caller ID (`data/caller-memory.json`) and injects them into the greeting and system prompt when a caller calls back. |
| **ADHD Phone-Anxiety Superpowers** | **Practice Roleplay Mode** lets callers safely rehearse scary calls with a calm AI receptionist first; every card includes a copyable **1-Sentence Opening Script** and an **If-Caught-Off-Guard Anchor Phrase**. |
| **EAA / WCAG 2.2 AAA Companion UI** | 3 switchable 60-30-10 anti-glare themes (`Warm Paper`, `Sage Mist`, `Calm Slate`), zero `#FFFFFF`/`#000000`, `Atkinson Hyperlegible` typography, draggable `3:7` / `5:5` / `7:3` split pane, live Protocol Inspector, and Web Speech API microphone input. |

---

## 5-Minute Quickstart

```bash
git clone https://github.com/mimimaomao2549/calmline.git
cd calmline
npm install
cp .env.example .env.local
npm run dev
```

Open **http://localhost:3040**.

### Instant Testing for Judges (Zero Setup Required)
1. Click **Start Live Hotline Call** (or switch to **Practice Roleplay** mode).
2. Click any **1-Click Caller Scenario** or click the **Microphone** icon to speak out loud.
3. Open **Protocol Log** in the top-right bar to inspect real-time `inbound:setup`, `inbound:prompt`, `inbound:backchannel_ignored`, `inbound:interrupt`, `inbound:dtmf`, `tool:create_action_card`, and `outbound:text` frames.

### Connecting a Live Twilio Phone Number
1. Fill `GEMINI_API_KEY`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, and `PUBLIC_HOST` in `.env.local`.
2. Deploy 24/7 via the included `render.yaml` / `Dockerfile` (health check at `/health`) or run `ngrok http 3040`.
3. Set your Twilio Phone Number Voice Webhook (`A call comes in`) to `https://<your-host>/twiml/voice` (`HTTP POST`).
4. Dial your Twilio number—or click **Call My Phone** in the UI to trigger a live outbound ConversationRelay call!

### Automated Protocol Verification
```bash
npm run test:protocol
```
