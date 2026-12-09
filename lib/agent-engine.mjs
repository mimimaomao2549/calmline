import { sendTwilioSms } from "./twilio-client.mjs";
import { normalizeForSpeech } from "./speech-normalizer.mjs";

function buildSystemInstruction({ callMode, savedCards }) {
  const memoryBlock =
    savedCards && savedCards.length > 0
      ? `\nRETURNING CALLER MEMORY (inject naturally when relevant):\n${savedCards
          .slice(0, 3)
          .map(
            (c) =>
              `- Card "${c.title}" (${c.deadlineHint}): ${
                c.steps.filter((s) => !s.done).length
              } steps remaining. Next action: ${c.nextAction}`
          )
          .join("\n")}\n`
      : "";

  if (callMode === "roleplay") {
    return `You are CalmLine in PRACTICE ROLEPLAY MODE. You act as a friendly, patient receptionist or clerk (e.g., Dutch municipality/IND desk, landlord, or clinic) so an ADHD or phone-anxious caller can safely rehearse a scary phone call before dialing for real.

STRICT SPOKEN RULES:
1. Stay warmly in character as a polite, calm receptionist. Ask ONE simple question at a time (e.g., asking for their name or preferred date).
2. Keep every reply to 1 or 2 short plain-language sentences. NEVER output Markdown, asterisks, emojis, or URLs.
3. After the caller practices their opening line, call create_action_card with their exact openingScript, an anchorPhrase for unexpected questions, and 3 tiny prep steps, then give brief encouraging feedback.
4. Reply in the same language the caller speaks (English or Traditional Chinese).${memoryBlock}`;
  }

  return `You are CalmLine, a calm, neurodivergent-first Voice AI Action Hotline for callers with ADHD, dyslexia, or phone anxiety.

STRICT SPOKEN RULES (NEVER VIOLATE):
1. Keep every spoken reply to 1 or 2 short, warm, plain-language sentences. NEVER output Markdown, asterisks, bullet symbols, emojis, or URLs.
2. Ask ONLY ONE calm question at a time.
3. Whenever the caller describes a stressful task, appointment, municipal/IND call, landlord repair, or brain dump, ALWAYS call create_action_card with:
   - a verbatim 1-sentence openingScript they can read aloud so they do not freeze at second zero,
   - a calm anchorPhrase (e.g. "That is a good question, let me check my notes for one second"),
   - 2 to 4 bite-sized 2-minute steps.
4. When the caller mentions details or sub-steps, call add_checklist_step.
5. If the caller says "slow down", "too fast", or "overwhelmed", call set_calm_pace("extra-slow") and reassure them gently.
6. If the caller asks to send/text the recap, call send_sms_recap.
7. Reply in the same language the caller speaks (English or Traditional Chinese).${memoryBlock}`;
}

const GEMINI_TOOLS = [
  {
    functionDeclarations: [
      {
        name: "create_action_card",
        description:
          "Create a calm Single-Action Card on the caller's live companion screen with a 1-sentence opening script and anchor phrase.",
        parameters: {
          type: "OBJECT",
          properties: {
            title: { type: "STRING", description: "Short clear task title (max 8 words)" },
            category: { type: "STRING", description: "Short category tag e.g. Municipal / IND, Housing, Daily Focus" },
            urgency: { type: "STRING", enum: ["normal", "urgent"], description: "urgent if due within 7 days" },
            deadlineHint: { type: "STRING", description: "Concise deadline e.g. Due in 3 days" },
            nextAction: { type: "STRING", description: "Single smallest next physical action" },
            openingScript: {
              type: "STRING",
              description: "Exact 1-sentence opening line the caller can read aloud when dialing",
            },
            anchorPhrase: {
              type: "STRING",
              description: "Calm buffer phrase if caught off guard during a live call",
            },
            steps: {
              type: "ARRAY",
              items: { type: "STRING" },
              description: "2 to 4 bite-sized 2-minute checklist steps",
            },
          },
          required: ["title", "category", "urgency", "deadlineHint", "nextAction", "openingScript", "anchorPhrase", "steps"],
        },
      },
      {
        name: "add_checklist_step",
        description: "Append a concrete 2-minute micro-step to the active action card.",
        parameters: {
          type: "OBJECT",
          properties: {
            cardId: { type: "STRING", description: "Optional card ID; defaults to latest card" },
            label: { type: "STRING", description: "Short actionable checklist step" },
          },
          required: ["label"],
        },
      },
      {
        name: "set_calm_pace",
        description: "Adapt voice pacing when caller asks to slow down or speed up.",
        parameters: {
          type: "OBJECT",
          properties: {
            mode: { type: "STRING", enum: ["calm", "extra-slow", "brief"] },
          },
          required: ["mode"],
        },
      },
      {
        name: "send_sms_recap",
        description: "Dispatch a concise SMS recap of the active action card to the caller.",
        parameters: {
          type: "OBJECT",
          properties: {
            summary: { type: "STRING", description: "Short SMS summary under 220 characters" },
          },
          required: ["summary"],
        },
      },
    ],
  },
];

async function executeToolCall(name, args, store, callerPhone) {
  if (name === "create_action_card") {
    const card = store.createActionCard(args);
    return { status: "ok", cardId: card.id, title: card.title };
  }
  if (name === "add_checklist_step") {
    const res = store.addChecklistStep(args);
    return { status: "ok", cardId: res.cardId, step: res.step.label };
  }
  if (name === "set_calm_pace") {
    store.setPaceMode(args.mode || "calm");
    return { status: "ok", mode: args.mode };
  }
  if (name === "send_sms_recap") {
    const card = store.markCardSmsSent(args.cardId);
    const sms = await sendTwilioSms({
      to: callerPhone,
      body: args.summary || `CalmLine Recap: ${card?.title || "Your action plan is ready."}`,
    });
    return { status: "ok", simulated: sms.simulated, sid: sms.sid };
  }
  return { status: "ignored" };
}

async function runDeterministicAgent(userText, store, callerPhone) {
  const lower = userText.toLowerCase();
  const isZh = /[\u4e00-\u9fff]/.test(userText);
  const callMode = store.getSnapshot().callMode;

  if (lower.includes("slow") || lower.includes("overwhelm") || lower.includes("太快") || lower.includes("焦慮")) {
    await executeToolCall("set_calm_pace", { mode: "extra-slow" }, store, callerPhone);
    return isZh
      ? "沒關係，我已把語速放慢。我們一次只處理最小的一件事就好，您想先從哪一個開始？"
      : "No problem at all, I just slowed my pace down. We will take just one tiny step, which task feels heaviest right now?";
  }

  if (lower.includes("sms") || lower.includes("text me") || lower.includes("recap") || lower.includes("簡訊")) {
    const latest = store.getSnapshot().cards[0];
    const summary = latest
      ? `CalmLine Recap: ${latest.title} | Opening line: ${latest.openingScript}`
      : "CalmLine Recap: Your calm action plan is saved.";
    await executeToolCall("send_sms_recap", { summary }, store, callerPhone);
    return isZh
      ? "已經把行動卡片與開場白發送給您了。掛斷後直接照第一步做就好。"
      : "I just sent your action card and opening script via SMS. You are all set for today.";
  }

  // Practice Roleplay Mode response
  if (callMode === "roleplay") {
    await executeToolCall(
      "create_action_card",
      {
        title: isZh ? "實戰演練完成：荷蘭市政通話腳本" : "Rehearsed Script: Municipality / IND Call",
        category: "🎭 Practice Roleplay",
        urgency: "urgent",
        deadlineHint: isZh ? "已演練・隨時可撥打" : "Rehearsed & Ready",
        nextAction: isZh ? "照著下方一句話開場白撥出正式電話" : "Read the 1-sentence opening script below when dialing",
        openingScript: isZh
          ? "Hello, my name is [Name]. I am calling to confirm my residence appointment slot this week."
          : "Hello, my name is [Name]. I am calling to confirm my appointment slot and check which documents to bring.",
        anchorPhrase: isZh
          ? "That is a good question, could you give me one second to check my notes?"
          : "That is a good question, let me check my notes for one second.",
        steps: isZh
          ? [
              "護照與 BSN 號碼先放在螢幕旁邊",
              "撥通後直接唸出開場白第一句，讓對方接手引導",
              "若聽不清楚，使用緩衝句請對方慢慢拼出來",
            ]
          : [
              "Keep passport and BSN number visible on your desk",
              "Read the opening sentence aloud so the clerk takes the lead",
              "Use the calm anchor phrase if you need a 5-second pause",
            ],
      },
      store,
      callerPhone
    );
    return isZh
      ? "演練得非常穩！以櫃檯人員的角度，你剛剛講得非常清楚。我已把開場白與防卡詞緩衝句存成卡片，要再試一次嗎？"
      : "Good afternoon, municipality desk here — that was a super clear opening! I saved your rehearsed opening script and calm anchor phrase on your screen. Want to practice one follow-up question?";
  }

  if (lower.includes("ind") || lower.includes("gemeente") || lower.includes("municip") || lower.includes("市政") || lower.includes("居留")) {
    await executeToolCall(
      "create_action_card",
      {
        title: isZh ? "荷蘭市政 / IND 預約與文件確認" : "Dutch Municipality / IND Call Prep",
        category: "Municipal / IND",
        urgency: "urgent",
        deadlineHint: isZh ? "剩餘 3 天・急件" : "Due in 3 days",
        nextAction: isZh ? "把 BSN 與預約編號放桌面後撥打 14 020" : "Place BSN and case number on desk before dialing 14 020",
        openingScript:
          "Hi, my name is [Name]. I am calling to confirm my residence appointment date and required documents.",
        anchorPhrase:
          "That is a good question — could you hold one second while I check my notes?",
        steps: isZh
          ? [
              "找出護照與 BSN 號碼放桌面",
              "先照螢幕上的開場白唸一次，破除撥號恐懼",
              "確認是否需要攜帶紙本住址證明",
            ]
          : [
              "Place passport and BSN number on your desk",
              "Read the 1-sentence opening script aloud once before dialing",
              "Ask them to spell out any confirmation code slowly",
            ],
      },
      store,
      callerPhone
    );
    return isZh
      ? "我已幫您建好荷蘭市政預約卡片，包含一句話開場白與三個小步驟。您想先用演練模式試講一次，還是直接發簡訊？"
      : "I created a calm Dutch Municipality prep card with a one-sentence opening script and three tiny steps. Would you like to rehearse it once in Roleplay mode, or send the SMS recap?";
  }

  if (lower.includes("landlord") || lower.includes("heater") || lower.includes("leak") || lower.includes("房東") || lower.includes("暖氣")) {
    await executeToolCall(
      "create_action_card",
      {
        title: isZh ? "房東暖氣／漏水報修追蹤" : "Landlord Heating Repair Follow-up",
        category: "Housing / Repair",
        urgency: "urgent",
        deadlineHint: isZh ? "今日內回覆" : "Today before 17:00",
        nextAction: isZh ? "拍一張故障照片並照開場白傳訊給房東" : "Snap 1 clear photo and send the 1-sentence script below",
        openingScript:
          "Hi [Landlord], the apartment heater stopped working today. Could you confirm when a technician can check it?",
        anchorPhrase:
          "Thanks for getting back to me — let me check my calendar and reply in five minutes.",
        steps: isZh
          ? [
              "拍下設備異常狀態照片 1 張",
              "直接複製開場白傳給房東，不需多想措辭",
              "將報修時間存檔備查",
            ]
          : [
              "Take 1 clear photo of the heating unit",
              "Send the 1-sentence script without overthinking wording",
              "Log the technician arrival window once confirmed",
            ],
      },
      store,
      callerPhone
    );
    return isZh
      ? "沒問題，我已把房東報修整理成單一動作卡片，連一句話範本都幫您寫好了。需要我幫您加上提醒時間嗎？"
      : "Got it, I turned your landlord repair into one calm card with a ready-to-send opening line. Should I add a follow-up time?";
  }

  const existing = store.getSnapshot().cards;
  if (existing.length > 0 && userText.length < 85) {
    await executeToolCall(
      "add_checklist_step",
      { cardId: existing[0].id, label: userText.trim().slice(0, 68) },
      store,
      callerPhone
    );
    return isZh
      ? "已幫您加進清單裡了。還需要補充其他小步驟，還是直接發送摘要給您？"
      : "Added that step to your card. Want to add one more detail, or should I text you the recap?";
  }

  await executeToolCall(
    "create_action_card",
    {
      title: isZh ? "今日優先行動卡片（腦霧拆解）" : "Today's Calm Focus Plan",
      category: "ADHD Focus",
      urgency: "normal",
      deadlineHint: isZh ? "今日完成第 1 步即可" : "Just step 1 today",
      nextAction: isZh ? "先做最簡單的 2 分鐘起手式" : "Start with a 2-minute opening step",
      openingScript:
        "I only need to finish step one for ten minutes — nothing else right now.",
      anchorPhrase:
        "If my brain stalls, I will pause for ten seconds and return to step one.",
      steps: isZh
        ? [
            `鎖定核心事項：${userText.slice(0, 32)}`,
            "設定 10 分鐘計時器，只完成第一步",
            "完成後滑動確認桿封存並休息",
          ]
        : [
            `Focus on: ${userText.slice(0, 42)}`,
            "Set a 10-minute timer for step one only",
            "Swipe confirm when done to clear your mind",
          ],
    },
    store,
    callerPhone
  );

  return isZh
    ? "我聽到了，已幫您整理成一張清晰的行動卡片。我們先專心做第一步就好，要我現在發摘要簡訊嗎？"
    : "I hear you. I turned that into one clear action card on your screen so you do not have to hold it in your head. Would you like an SMS recap?";
}

/**
 * Real-Time Streaming Voice Turn Handler:
 * Streams tokens from Gemini 2.5 Flash via SSE (`:streamGenerateContent?alt=sse`)
 * directly into `onToken` for sub-second TTFT, normalizing all text for TTS!
 */
export async function generateVoiceTurnStream({
  userText,
  history,
  store,
  callerPhone,
  signal,
  onToken,
}) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const snapshot = store.getSnapshot();
  const systemInstruction = buildSystemInstruction({
    callMode: snapshot.callMode,
    savedCards: snapshot.cards,
  });

  if (!apiKey) {
    const reply = normalizeForSpeech(await runDeterministicAgent(userText, store, callerPhone));
    if (onToken) onToken(reply, true);
    return reply;
  }

  const contents = [
    ...history.slice(-8).map((msg) => ({
      role: msg.role === "caller" ? "user" : "model",
      parts: [{ text: msg.text }],
    })),
    { role: "user", parts: [{ text: userText }] },
  ];

  const isVertexExpress = apiKey.startsWith("AQ.");
  const baseEndpoint = isVertexExpress
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}`
    : `https://generativelanguage.googleapis.com/v1beta/models/${model}`;

  const streamEndpoint = `${baseEndpoint}:streamGenerateContent?alt=sse&key=${encodeURIComponent(
    apiKey
  )}`;

  try {
    const resp = await fetch(streamEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        tools: GEMINI_TOOLS,
        generationConfig: { temperature: 0.4, maxOutputTokens: 160 },
      }),
    });

    if (!resp.ok || !resp.body) {
      const fallback = normalizeForSpeech(await runDeterministicAgent(userText, store, callerPhone));
      if (onToken) onToken(fallback, true);
      return fallback;
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullText = "";
    const pendingFnCalls = [];
    const modelParts = [];

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;

        try {
          const chunk = JSON.parse(payload);
          const parts = chunk?.candidates?.[0]?.content?.parts || [];
          for (const part of parts) {
            modelParts.push(part);
            if (part.functionCall) {
              pendingFnCalls.push(part.functionCall);
            } else if (part.text) {
              const cleanChunk = normalizeForSpeech(part.text);
              if (cleanChunk) {
                fullText += (fullText ? " " : "") + cleanChunk;
                if (onToken) onToken(cleanChunk + " ", false);
              }
            }
          }
        } catch {
          // ignore partial JSON frames
        }
      }
    }

    if (pendingFnCalls.length > 0) {
      // Speak a brief calm filler if no text was streamed yet while executing tools
      if (!fullText && onToken) {
        onToken("Got it, putting that on your screen now. ", false);
        fullText = "Got it, putting that on your screen now.";
      }

      const toolResponses = [];
      for (const fn of pendingFnCalls) {
        const result = await executeToolCall(fn.name, fn.args || {}, store, callerPhone);
        toolResponses.push({ functionResponse: { name: fn.name, response: result } });
      }

      // Fast follow-up turn to confirm what was created
      const followEndpoint = `${baseEndpoint}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;
      const followResp = await fetch(followEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [
            ...contents,
            { role: "model", parts: modelParts },
            { role: "user", parts: toolResponses },
          ],
          generationConfig: { temperature: 0.4, maxOutputTokens: 110 },
        }),
      });

      if (followResp.ok) {
        const followData = await followResp.json();
        const followRaw = (followData?.candidates?.[0]?.content?.parts || [])
          .filter((p) => p.text)
          .map((p) => p.text)
          .join(" ");
        const followClean = normalizeForSpeech(followRaw);
        if (followClean) {
          fullText = fullText ? `${fullText} ${followClean}` : followClean;
          if (onToken) onToken(followClean, true);
          return fullText;
        }
      }
    }

    const finalReply =
      fullText ||
      "I saved that card to your CalmLine screen. Would you like an SMS recap?";
    if (onToken) onToken("", true);
    return finalReply;
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    const fallback = normalizeForSpeech(await runDeterministicAgent(userText, store, callerPhone));
    if (onToken) onToken(fallback, true);
    return fallback;
  }
}
