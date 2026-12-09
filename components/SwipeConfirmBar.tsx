"use client";

import React, { useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2 } from "lucide-react";

interface SwipeConfirmBarProps {
  confirmed: boolean;
  label: string;
  confirmedLabel: string;
  onConfirm: () => void;
}

export function SwipeConfirmBar({
  confirmed,
  label,
  confirmedLabel,
  onConfirm,
}: SwipeConfirmBarProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (confirmed) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || confirmed || !trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const handleW = 48;
    const maxSlide = Math.max(rect.width - handleW - 8, 1);
    const nextX = Math.min(Math.max(e.clientX - rect.left - handleW / 2, 0), maxSlide);
    setDragX(nextX);

    if (nextX >= maxSlide * 0.85) {
      setIsDragging(false);
      setDragX(maxSlide);
      onConfirm();
    }
  };

  const handlePointerUp = () => {
    if (!isDragging) return;
    setIsDragging(false);
    if (!confirmed) setDragX(0);
  };

  if (confirmed) {
    return (
      <motion.div
        initial={{ scale: 0.96, opacity: 0.85 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 16 }}
        className="flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl border font-bold text-sm"
        style={{
          backgroundColor: "var(--accent-primary)",
          borderColor: "var(--accent-primary)",
          color: "var(--on-accent)",
        }}
        role="status"
      >
        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{confirmedLabel}</span>
      </motion.div>
    );
  }

  return (
    <div
      ref={trackRef}
      className="relative flex items-center w-full h-12 p-1 rounded-xl border select-none overflow-hidden"
      style={{
        backgroundColor: "var(--bg-canvas)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div
        className="absolute inset-y-0 left-0"
        style={{
          width: `${dragX + 50}px`,
          backgroundColor: "var(--accent-primary-tint)",
        }}
      />
      <span
        className="w-full text-center text-sm font-semibold pl-12 pr-3 pointer-events-none select-none"
        style={{ color: "var(--text-secondary)" }}
      >
        {label}
      </span>
      <motion.div
        role="slider"
        tabIndex={0}
        aria-label={`${label} (or press Enter)`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(dragX)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onConfirm();
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        animate={{ x: dragX }}
        transition={isDragging ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 18 }}
        className="absolute left-1 top-1 bottom-1 w-11 rounded-lg flex items-center justify-center cursor-grab active:cursor-grabbing touch-none"
        style={{
          backgroundColor: "var(--accent-primary)",
          color: "var(--on-accent)",
        }}
      >
        <ArrowRight className="w-4 h-4" aria-hidden="true" />
      </motion.div>
    </div>
  );
}
