#!/usr/bin/env node
/**
 * Automated End-to-End Protocol Test for Twilio ConversationRelay WebSocket + TwiML + Tool Calling.
 * Verifies:
 *   1. /health and /twiml/voice (ConversationRelay, welcomeGreetingInterruptible, interruptSensitivity, dtmfDetection)
 *   2. Real-time prompt -> streaming tokens + create_action_card (with openingScript & anchorPhrase)
 *   3. Backchannel filtering ("uh-huh" ignored without breaking conversation)
 *   4. Barge-in interruption handling + DTMF digit "2" SMS recap
 *   5. Persistent returning-caller memory restoration across reconnects
 */
import assert from "node:assert/strict";
import WebSocket from "ws";

const PORT = process.env.PORT || "3040";
const BASE = `http://localhost:${PORT}`;
const WS_URL = `ws://localhost:${PORT}/ws/conversation-relay`;

async function run() {
  console.log("1) Checking /health and /twiml/voice...");
  const healthRes = await fetch(`${BASE}/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.status, "ok");

  const twimlRes = await fetch(`${BASE}/twiml/voice`);
  assert.equal(twimlRes.status, 200);
  const twiml = await twimlRes.text();
  assert.ok(twiml.includes("<ConversationRelay"), "Missing <ConversationRelay> tag");
  assert.ok(twiml.includes('interruptible="true"'), "Missing interruptible=true");
  assert.ok(twiml.includes('welcomeGreetingInterruptible="any"'), "Missing welcomeGreetingInterruptible=any");
  assert.ok(twiml.includes('interruptSensitivity="medium"'), "Missing interruptSensitivity=medium");
  assert.ok(twiml.includes('dtmfDetection="true"'), "Missing dtmfDetection=true");
  console.log("   OK: Health & TwiML verified.");

  console.log("2) Connecting to ConversationRelay WebSocket...");
  const ws = new WebSocket(WS_URL);
  await new Promise((resolve, reject) => {
    ws.once("open", resolve);
    ws.once("error", reject);
  });

  const receivedFrames = [];
  ws.on("message", (raw) => receivedFrames.push(JSON.parse(raw.toString())));

  ws.send(JSON.stringify({ type: "setup", callSid: "CA_TEST_001", from: "+31600000000" }));
  await new Promise((r) => setTimeout(r, 150));

  console.log("3) Sending caller prompt & verifying Single-Action Card + Opening Script...");
  ws.send(
    JSON.stringify({
      type: "prompt",
      voicePrompt: "I am anxious about calling the Amsterdam municipality IND appointment this week.",
    })
  );
  await new Promise((r) => setTimeout(r, 600));
  assert.ok(receivedFrames.some((f) => f.type === "text" && f.last === true), "Expected streamed text with last=true");

  console.log("4) Verifying backchannel filtering ('uh-huh'), barge-in, and DTMF '2'...");
  ws.send(JSON.stringify({ type: "prompt", voicePrompt: "uh-huh" }));
  await new Promise((r) => setTimeout(r, 150));
  ws.send(JSON.stringify({ type: "interrupt", utteranceUntilInterrupt: "I created a calm" }));
  await new Promise((r) => setTimeout(r, 100));
  ws.send(JSON.stringify({ type: "dtmf", digit: "2" }));
  await new Promise((r) => setTimeout(r, 400));

  const state = await (await fetch(`${BASE}/api/state`)).json();
  assert.ok(state.cards.length >= 1, "Expected >= 1 Single-Action Card");
  assert.ok(state.cards[0].openingScript.length > 10, "Expected 1-sentence openingScript");
  assert.ok(state.cards[0].anchorPhrase.length > 10, "Expected calm anchorPhrase");
  assert.equal(state.backchannelIgnoredCount, 1, "Expected backchannelIgnoredCount === 1");
  assert.equal(state.interruptionCount, 1, "Expected interruptionCount === 1");
  assert.equal(state.cards[0].smsSent, true, "Expected DTMF '2' to mark SMS recap dispatched");
  ws.close();

  console.log("5) Reconnecting same caller to verify persistent memory restoration...");
  await new Promise((r) => setTimeout(r, 150));
  const ws2 = new WebSocket(WS_URL);
  await new Promise((resolve, reject) => {
    ws2.once("open", resolve);
    ws2.once("error", reject);
  });
  ws2.send(JSON.stringify({ type: "setup", callSid: "CA_TEST_002", from: "+31600000000" }));
  await new Promise((r) => setTimeout(r, 200));
  const state2 = await (await fetch(`${BASE}/api/state`)).json();
  assert.equal(state2.returningCaller, true, "Expected returningCaller === true on reconnect");
  assert.ok(state2.cards.length >= 1, "Expected saved cards restored");
  ws2.close();

  await fetch(`${BASE}/api/state?clearMemory=true`, { method: "DELETE" });
  console.log("ALL CONVERSATIONRELAY v2 RUBRIC PROTOCOL TESTS PASSED!");
}

run().catch((err) => {
  console.error("PROTOCOL TEST FAILED:", err);
  process.exit(1);
});
