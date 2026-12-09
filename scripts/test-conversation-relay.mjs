#!/usr/bin/env node
/**
 * Automated End-to-End Protocol Test for Twilio ConversationRelay WebSocket + TwiML + Tool Calling.
 * Run while CalmLine server is running: `npm run test:protocol`
 */
import assert from "node:assert/strict";
import WebSocket from "ws";

const PORT = process.env.PORT || "3040";
const BASE = `http://localhost:${PORT}`;
const WS_URL = `ws://localhost:${PORT}/ws/conversation-relay`;

async function run() {
  console.log("1) Checking /twiml/voice returns valid ConversationRelay TwiML...");
  const twimlRes = await fetch(`${BASE}/twiml/voice`);
  assert.equal(twimlRes.status, 200);
  const twiml = await twimlRes.text();
  assert.ok(twiml.includes("<ConversationRelay"), "Missing <ConversationRelay> tag");
  assert.ok(twiml.includes('interruptible="true"'), "Missing interruptible=true");
  assert.ok(twiml.includes('dtmfDetection="true"'), "Missing dtmfDetection=true");
  console.log("   OK: TwiML verified.");

  console.log("2) Connecting to ConversationRelay WebSocket...");
  const ws = new WebSocket(WS_URL);
  await new Promise((resolve, reject) => {
    ws.once("open", resolve);
    ws.once("error", reject);
  });

  const receivedFrames = [];
  ws.on("message", (raw) => {
    receivedFrames.push(JSON.parse(raw.toString()));
  });

  ws.send(JSON.stringify({ type: "setup", callSid: "CA_TEST_001", from: "+31600000000" }));
  await new Promise((r) => setTimeout(r, 150));

  console.log("3) Sending live caller prompt & verifying tool-calling card creation...");
  ws.send(
    JSON.stringify({
      type: "prompt",
      voicePrompt: "I am anxious about calling the Amsterdam municipality IND appointment this week.",
    })
  );
  await new Promise((r) => setTimeout(r, 600));

  assert.ok(
    receivedFrames.some((f) => f.type === "text" && f.last === true),
    "Expected streamed text response with last=true"
  );

  console.log("4) Testing barge-in interrupt & DTMF digit '2' (SMS recap)...");
  ws.send(JSON.stringify({ type: "interrupt", utteranceUntilInterrupt: "I created a calm" }));
  await new Promise((r) => setTimeout(r, 100));
  ws.send(JSON.stringify({ type: "dtmf", digit: "2" }));
  await new Promise((r) => setTimeout(r, 400));

  const stateRes = await fetch(`${BASE}/api/state`);
  const state = await stateRes.json();
  assert.ok(state.cards.length >= 1, "Expected at least 1 Single-Action Card created via tool calling");
  assert.equal(state.interruptionCount, 1, "Expected interruptionCount === 1");
  assert.equal(state.cards[0].smsSent, true, "Expected DTMF '2' to mark SMS recap dispatched");

  ws.close();
  // Clean up test session
  await fetch(`${BASE}/api/state`, { method: "DELETE" });
  console.log("ALL CONVERSATIONRELAY PROTOCOL TESTS PASSED!");
}

run().catch((err) => {
  console.error("PROTOCOL TEST FAILED:", err);
  process.exit(1);
});
