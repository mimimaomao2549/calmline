# CalmLine — Neurodivergent-First Voice AI Action Hotline

> Built for the **Twilio Voice AI Hackathon (Track 1: The Voice AI Agent)**  
> Licensed under the **MIT License** ([LICENSE](./LICENSE))

**CalmLine** is a real-time Voice AI phone hotline powered by **Twilio ConversationRelay** and **Gemini 2.5 Flash** that helps callers with **ADHD, dyslexia, or phone anxiety** turn overwhelming tasks (municipal/IND calls, landlord repairs, chaotic brain dumps) into **EAA / WCAG 2.2 AAA Single-Action Cards** in real time—with zero walls of text and zero context loss.

---

## Architecture

```mermaid
flowchart LR
    Caller["Caller Phone / Judge Dial-In"] <-->|"Real-Time Voice + Barge-In + DTMF"| Twilio["Twilio ConversationRelay"]
    Twilio <-->|"WebSocket /ws/conversation-relay"| Server["Node.js Custom Server (server.mjs)"]
    Server <-->|"Function Calling (4 Tools)"| Gemini["Gemini 2.5 Flash"]
    Server -->|"Server-Sent Events (/api/events)"| UI["CalmLine EAA Companion UI (Next.js)"]
    Server -->|"Programmable SMS"| SMS["Twilio SMS Recap"]
```

### Key Twilio Capabilities Used
1. **Twilio ConversationRelay (`/twiml/voice` + `/ws/conversation-relay`)**:
   - Streams text tokens over WebSocket with native low-latency STT/TTS.
   - **Graceful Barge-In (`interrupt`)**: Immediately aborts active LLM generation via `AbortController` when the caller speaks mid-sentence.
   - **Zero-Speech Calm Keypad (`dtmf`)**: `Press 1` to repeat slowly, `Press 2` to dispatch SMS recap immediately, `Press 0` for a 10-second breathing pause.
2. **Real-Time Tool Calling**:
   - `create_action_card`: Instantly pushes a focused Single-Action Card onto the companion screen.
   - `add_checklist_step`: Breaks complex tasks into 2-minute micro-steps.
   - `set_calm_pace`: Dynamically slows speech pacing when a caller feels overwhelmed.
   - `send_sms_recap`: Sends a concise Twilio SMS follow-up so the caller hangs up with everything saved.
3. **EU Accessibility Act (EAA) / WCAG 2.2 AAA Companion UI**:
   - 3 switchable 60-30-10 anti-glare themes (`Warm Paper`, `Sage Mist`, `Calm Slate`) with zero pure `#FFFFFF` / `#000000`.
   - `Atkinson Hyperlegible` typography, left-aligned `65ch` max width, draggable `3:7` / `5:5` / `7:3` split pane, and tactile `guanmo-ai` micro-interactions.

---

## 5-Minute Quickstart

```bash
git clone <your-repo-url>
cd calmline
npm install
cp .env.example .env.local
npm run dev
```

Open **http://localhost:3040**.

### Testing Immediately (No API Keys Needed)
Click **Start Live Hotline Call** or pick any of the **1-Click Caller Scenarios**. The browser opens a real WebSocket to `/ws/conversation-relay`, runs the exact ConversationRelay `setup` / `prompt` / `interrupt` / `dtmf` protocol, and updates the Single-Action Cards live via SSE.

### Connecting a Real Twilio Phone Number
1. Add `GEMINI_API_KEY`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, and `PUBLIC_HOST` to `.env.local`.
2. Expose port `3040` with ngrok: `ngrok http 3040`.
3. In the Twilio Console, set your phone number's Voice Webhook ("A call comes in") to:
   `https://<your-ngrok-domain>/twiml/voice` (HTTP POST).
4. Dial your Twilio number—or click **Call My Phone** right inside the CalmLine UI!

### Automated Protocol Verification
```bash
npm run test:protocol
```
