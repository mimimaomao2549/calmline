import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store.mjs";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = getStore();
  return NextResponse.json(store.getSnapshot());
}

export async function DELETE(request: NextRequest) {
  const clearMemory = request.nextUrl.searchParams.get("clearMemory") === "true";
  const store = getStore();
  store.resetSession(clearMemory);
  return NextResponse.json(store.getSnapshot());
}
