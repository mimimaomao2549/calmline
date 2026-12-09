import { NextRequest, NextResponse } from "next/server";
import { triggerOutboundCall } from "@/lib/twilio-client.mjs";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { phoneNumber?: string };
    const to = (body.phoneNumber || "").trim();
    if (!to) {
      return NextResponse.json(
        { ok: false, message: "Please enter a phone number in E.164 format (e.g. +31612345678)." },
        { status: 400 }
      );
    }

    const host = request.headers.get("host") || "localhost:3040";
    const result = await triggerOutboundCall({ to, host });
    return NextResponse.json(result, { status: result.ok || result.simulated ? 200 : 502 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: String(error) },
      { status: 500 }
    );
  }
}
