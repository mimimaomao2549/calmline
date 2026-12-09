"use client";

import React from "react";
import { motion } from "framer-motion";
import { ChecklistStep } from "@/lib/types";

interface GuanmoChecklistProps {
  items: ChecklistStep[];
  onToggle: (id: string) => void;
}

export function GuanmoChecklist({ items, onToggle }: GuanmoChecklistProps) {
  return (
    <ul className="space-y-2 list-none p-0 m-0">
      {items.map((item) => (
        <li key={item.id} className="max-w-none">
          <button
            type="button"
            role="checkbox"
            aria-checked={item.done}
            onClick={() => onToggle(item.id)}
            className="w-full flex items-start gap-3 p-3 rounded-xl border text-left cursor-pointer transition-colors duration-200"
            style={{
              backgroundColor: item.done ? "var(--bg-canvas)" : "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <motion.span
              initial={false}
              animate={{ scale: item.done ? [0.8, 1.05, 1] : 1 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="mt-0.5 flex items-center justify-center w-5 h-5 rounded-md border-2 shrink-0"
              style={{
                backgroundColor: item.done ? "var(--accent-primary)" : "transparent",
                borderColor: item.done ? "var(--accent-primary)" : "var(--text-secondary)",
              }}
            >
              {item.done && (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <motion.path
                    d="M5 13l4 4L19 7"
                    stroke="var(--on-accent)"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                  />
                </svg>
              )}
            </motion.span>
            <span
              className="text-sm sm:text-base leading-relaxed"
              style={{
                color: item.done ? "var(--text-secondary)" : "var(--text-primary)",
                textDecoration: item.done ? "line-through" : "none",
                opacity: item.done ? 0.78 : 1,
              }}
            >
              {item.label}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
