"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";

interface StretchToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

export function StretchToggle({ checked, onChange, label }: StretchToggleProps) {
  const [stretching, setStretching] = useState(false);

  const handleToggle = () => {
    setStretching(true);
    onChange(!checked);
    window.setTimeout(() => setStretching(false), 160);
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={handleToggle}
      className="inline-flex items-center gap-2.5 cursor-pointer select-none py-1 shrink-0"
      style={{ color: "var(--text-primary)" }}
    >
      <span
        className="relative inline-flex items-center w-12 h-7 rounded-full p-1 border transition-colors duration-200 shrink-0"
        style={{
          backgroundColor: checked ? "var(--accent-primary)" : "var(--bg-canvas)",
          borderColor: checked ? "var(--accent-primary)" : "var(--border-subtle)",
        }}
      >
        <motion.span
          layout
          animate={{ x: checked ? 20 : 0, scaleX: stretching ? 1.35 : 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 14 }}
          className="block w-5 h-5 rounded-full"
          style={{
            backgroundColor: checked ? "var(--on-accent)" : "var(--text-secondary)",
          }}
        />
      </span>
      <span className="text-sm font-medium whitespace-nowrap">{label}</span>
    </button>
  );
}
