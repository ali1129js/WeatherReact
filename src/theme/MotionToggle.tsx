import { useEffect, useState } from "react";
import type { MotionName } from "../lib/storage";
import { applyMotion, prefersReducedMotion } from "./themes";

interface Props {
  value: MotionName;
  onChange: (motion: MotionName) => void;
}

function MotionIcon({ pressed }: { pressed: boolean }) {
  if (pressed) {
    return (
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
        <rect x="4.5" y="4" width="4" height="12" rx="1.2" fill="currentColor" />
        <rect x="11.5" y="4" width="4" height="12" rx="1.2" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path d="M6 4.2v11.6L16.2 10 6 4.2z" fill="currentColor" />
    </svg>
  );
}

export function MotionToggle({ value, onChange }: Props) {
  const [reduced, setReduced] = useState(() => prefersReducedMotion());

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMediaChange = () => setReduced(mq.matches);
    onMediaChange();
    mq.addEventListener("change", onMediaChange);
    return () => mq.removeEventListener("change", onMediaChange);
  }, []);

  useEffect(() => {
    applyMotion(value, document.documentElement, reduced);
  }, [value, reduced]);

  const pressed = !reduced && value === "animated";
  const label = reduced ? "Animated background (reduced motion is on)" : "Animated background";

  return (
    <button
      type="button"
      className="motion-toggle"
      aria-label={label}
      aria-pressed={pressed}
      disabled={reduced}
      onClick={() => onChange(pressed ? "static" : "animated")}
    >
      <MotionIcon pressed={pressed} />
    </button>
  );
}
