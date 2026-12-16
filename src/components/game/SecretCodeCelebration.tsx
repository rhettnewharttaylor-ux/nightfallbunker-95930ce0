import type { CSSProperties } from "react";

const COLORS = ["var(--primary)", "var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];
const pieces = Array.from({ length: 80 }, (_, index) => ({
  left: (index * 37) % 100,
  delay: (index % 12) * 0.045,
  duration: 3.4 + (index % 7) * 0.18,
  drift: ((index * 29) % 140) - 70,
  spin: 540 + (index % 5) * 180,
  color: COLORS[index % COLORS.length] ?? "var(--primary)",
}));

export function SecretCodeCelebration() {
  return <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[100] overflow-hidden">
    {pieces.map((piece, index) => <span key={index} className="nightfall-confetti-piece" style={{
      left: `${piece.left}%`,
      background: piece.color,
      animationDelay: `${piece.delay}s`,
      animationDuration: `${piece.duration}s`,
      "--confetti-drift": `${piece.drift}px`,
      "--confetti-spin": `${piece.spin}deg`,
    } as CSSProperties} />)}
  </div>;
}
