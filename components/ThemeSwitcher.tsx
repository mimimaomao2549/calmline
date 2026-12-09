"use client";

import React from "react";
import { motion } from "framer-motion";
import { Sun, Leaf, Moon } from "lucide-react";
import { ThemeId } from "@/lib/types";

interface ThemeSwitcherProps {
  theme: ThemeId;
  onChange: (theme: ThemeId) => void;
}

const THEMES: { id: ThemeId; label: string; icon: React.ReactNode }[] = [
  { id: "warm-paper", label: "Warm Paper", icon: <Sun className="w-4 h-4 shrink-0" aria-hidden="true" /> },
  { id: "sage-mist", label: "Sage Mist", icon: <Leaf className="w-4 h-4 shrink-0" aria-hidden="true" /> },
  { id: "calm-slate", label: "Calm Slate", icon: <Moon className="w-4 h-4 shrink-0" aria-hidden="true" /> },
];

export function ThemeSwitcher({ theme, onChange }: ThemeSwitcherProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Accessible Theme Switcher"
      className="inline-flex items-center gap-1 p-1 rounded-xl border"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {THEMES.map((item) => {
        const active = theme === item.id;
        return (
          <motion.button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(item.id)}
            whileTap={{ scale: 0.94 }}
            transition={{ type: "spring", stiffness: 260, damping: 12 }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: active ? "var(--accent-primary)" : "transparent",
              color: active ? "var(--on-accent)" : "var(--text-primary)",
            }}
          >
            {item.icon}
            <span>{item.label}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
