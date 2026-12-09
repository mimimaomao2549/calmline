import React from "react";
import { getStore } from "@/lib/store.mjs";
import { CalmLineApp } from "@/components/CalmLineApp";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const store = getStore();
  return <CalmLineApp initialState={store.getSnapshot()} />;
}
