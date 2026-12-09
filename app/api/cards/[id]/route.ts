import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store.mjs";
import { sendTwilioSms } from "@/lib/twilio-client.mjs";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = (await request.json()) as {
    action: "toggle_step" | "send_sms";
    stepId?: string;
    phoneNumber?: string;
  };
  const store = getStore();

  if (body.action === "toggle_step" && body.stepId) {
    const card = store.toggleChecklistStep(id, body.stepId);
    if (!card) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }
    return NextResponse.json({ card, state: store.getSnapshot() });
  }

  if (body.action === "send_sms") {
    const snapshot = store.getSnapshot();
    const target = snapshot.cards.find((c: { id: string }) => c.id === id);
    if (!target) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }
    const smsBody = `CalmLine Recap: ${target.title} | Next step: ${target.nextAction} (${target.steps.filter((s: { done: boolean }) => s.done).length}/${target.steps.length} done)`;
    const smsResult = await sendTwilioSms({
      to: body.phoneNumber || "",
      body: smsBody,
    });
    store.markCardSmsSent(id);
    return NextResponse.json({ smsResult, state: store.getSnapshot() });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
