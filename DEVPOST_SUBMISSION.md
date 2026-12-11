# Devpost Submission Copy — CalmLine (Ready to Copy & Paste)

## Project Title
**CalmLine — Neurodivergent-First Voice AI Action Hotline**

## Tagline (1-liner)
A Twilio ConversationRelay Voice AI hotline for ADHD & dyslexic callers that turns phone anxiety into EAA-compliant Single-Action Cards, 1-sentence opening scripts, and SMS recaps in real time.

## Track
**Track 1: The Voice AI Agent**

## Built With (Tags)
`twilio`, `twilio-conversation-relay`, `twilio-sms`, `gemini`, `nextjs`, `typescript`, `nodejs`, `websockets`, `tailwindcss`, `framer-motion`, `accessibility`

---

## Inspiration
For the 15–20% of people who are neurodivergent (living with ADHD, dyslexia, or phone anxiety), a simple 2-minute phone call—calling a municipality, doctor, or landlord—can trigger weeks of task paralysis. Phone calls demand simultaneous working memory, spontaneous speech, and zero visual scaffolding, leaving callers overwhelmed or forgetting every next step the moment they hang up.

We built **CalmLine** so calling for help feels calm, structured, and accessible—aligning real-time Voice AI with the **EU Accessibility Act (EAA)** and **WCAG 2.2 AAA** cognitive accessibility standards.

## What it does
- **Real-Time Voice Hotline (Twilio ConversationRelay)**: Callers dial CalmLine (or trigger an outbound call via **Call My Phone**) and speak naturally. CalmLine keeps every spoken response to 1–2 calm sentences and asks only one question at a time.
- **Practice Roleplay Mode**: Callers can safely rehearse a stressful call (e.g., Dutch municipality/IND appointment or landlord repair) with a patient AI clerk *before* dialing the real number.
- **Live Single-Action Cards (Real-Time Tool Calling)**: Mid-call, Gemini 2.5 Flash invokes `create_action_card` and `add_checklist_step`, pushing clean Single-Action Cards to the companion screen via Server-Sent Events—complete with a verbatim **1-Sentence Opening Script** (so you never freeze at second 0) and an **If-Caught-Off-Guard Calm Anchor Phrase**.
- **Zero-Speech Calm Keypad (DTMF) & Natural Barge-In**: Callers can interrupt naturally (`interruptible="true"`, `welcomeGreetingInterruptible="any"`) or press `1` to repeat slowly, `2` to dispatch an instant Twilio SMS recap, or `0` for a 10-second breathing pause without speaking a word.
- **Returning Caller Memory**: When a caller calls back, CalmLine restores their saved cards and greets them with live context (*"Welcome back — you have 2 steps left..."*).
- **EAA / WCAG 2.2 AAA Companion UI**: 3 switchable 60-30-10 anti-glare themes (`Warm Paper`, `Sage Mist`, `Calm Slate`) with zero `#FFFFFF`/`#000000`, `Atkinson Hyperlegible` typography, and a draggable `3:7` / `5:5` / `7:3` split pane.

## How we built it
- **Voice & Telephony Layer**: Custom Node.js HTTP + `ws` server (`server.mjs`) serving Twilio TwiML at `/twiml/voice` and a full **Twilio ConversationRelay** WebSocket server at `/ws/conversation-relay` handling `setup`, `prompt`, `interrupt`, `dtmf`, and streamed `text` token frames.
- **LLM & Streaming Tool Calling**: Direct SSE streaming to **Gemini 2.5 Flash** (`:streamGenerateContent?alt=sse`, auto-supporting both Google AI Studio and Vertex AI Express keys) with 4 live function declarations (`create_action_card`, `add_checklist_step`, `set_calm_pace`, `send_sms_recap`) and `AbortController` barge-in cancellation.
- **Voice Quality Engineering**: Custom `lib/speech-normalizer.mjs` strips Markdown, URLs, and emojis before TTS, and filters minor backchannels (`"uh-huh"`, `"mhm"`, `"yeah"`) so natural listener cues never break turn-taking.
- **Real-Time Companion Frontend**: Next.js 15 (App Router), Tailwind CSS, Framer Motion (`prefers-reduced-motion` compliant), Server-Sent Events (`/api/events`), and an in-place **Protocol Log** inspector for judges.

## Challenges we ran into
1. **Preventing TTS Artifacts & Dead Air**: LLMs naturally emit Markdown asterisks, bullet points, and URLs that sound robotic over phone TTS. Writing a dedicated streaming speech normalizer + calm filler phrases during tool execution eliminated awkward pauses and symbol readouts.
2. **Backchannel vs. Real Barge-In**: Distinguishing a caller saying *"uh-huh"* from an actual interruption required adding a lightweight backchannel filter alongside `AbortController`-backed interruption handling.
3. **True Cognitive Accessibility**: Designing a companion UI with >12:1 AAA contrast across 3 anti-glare themes while never using pure `#FFFFFF` or `#000000` required careful audit of every badge, border, and surface token.

## Accomplishments that we're proud of
- Built a production-grade, single-process Twilio ConversationRelay server with real streaming tool calling, DTMF accessibility controls, and persistent caller memory.
- Achieved verified **WCAG AAA contrast** (>12:1 on primary text and urgent badges) across all 3 switchable themes with zero horizontal overflow.
- Made the project **100% testable out-of-the-box** for judges via both live Twilio dialing and a real WebSocket browser simulator + live Protocol Inspector.

## What's next
- Multi-language European municipal call templates (Dutch, German, French, Traditional Chinese).
- Calendar & reminder webhooks so 2-minute micro-steps sync directly to Google Calendar / Apple Reminders.
- Optional outbound call delegation where CalmLine waits on hold for you and rings you only when a human picks up.
