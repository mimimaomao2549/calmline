# CalmLine — < 3-Minute YouTube Demo Script (Twilio Voice AI Hackathon)

> **Judge Tip**: Show a live working call within the first 10–15 seconds. Zero loading screens, zero dead air.

## 0:00 – 0:15 | Live Call Hook (Immediate Proof)
- **Visual**: Split screen — phone on speaker dialing CalmLine + CalmLine Companion UI (`Warm Paper` theme) on laptop.
- **Audio**: CalmLine answers immediately via Twilio ConversationRelay: *"Hi, you reached CalmLine. Take a breath, there is no rush..."*
- **Caller says**: *"I'm anxious about calling the Amsterdam municipality and IND this week, I always freeze up."*
- **Visual**: Within 1 second, a Single-Action Card (`Dutch Municipality / IND Call Prep`) pops smoothly onto the right pane with 3 bite-sized steps!

## 0:15 – 0:55 | Natural Barge-In & Calm DTMF Accessibility
- **Caller interrupts mid-sentence**: *"Wait—slow down, can you add bringing my passport?"*
- **Visual**: Show CalmLine immediately aborting TTS (`interrupt` logged in Protocol Inspector), adjusting pace, and adding the checklist step live.
- **Caller presses `2` on phone keypad (DTMF)**: Show `Zero-Speech Calm Keypad` triggering an instant Twilio SMS recap without even needing to speak.

## 0:55 – 1:45 | Why This Matters (Neurodivergent & EAA Accessibility)
- **Narrator**: Explain lived problem — 15–20% of people are neurodivergent (ADHD, dyslexia, autism) and struggle with fast phone trees and context loss.
- **Visual**: Click top-right 1-click theme switcher (`Warm Paper` -> `Sage Mist` -> `Calm Slate`), drag the split pane (`3:7` / `5:5`), check off a step with the `300ms` stroke-draw checklist, and slide the `Swipe Confirm` bar.

## 1:45 – 2:30 | Under the Hood (Twilio ConversationRelay Architecture)
- **Visual**: Open the in-place **Protocol Log** drawer showing real `inbound:setup`, `inbound:prompt`, `inbound:interrupt`, `tool:create_action_card`, and `outbound:text` frames + latency telemetry.
- **Narrator**: Walk through the clean open-source stack (`server.mjs` + Twilio ConversationRelay + Gemini 2.5 Flash Tool Calling + Next.js SSE).

## 2:30 – 2:45 | Call to Action for Judges
- **Visual**: Show the MIT-licensed GitHub repo & live phone number / "Call My Phone" button.
- **Narrator**: *"Dial CalmLine yourself or try the live web companion—because a phone call shouldn't feel like a wall of text."*
