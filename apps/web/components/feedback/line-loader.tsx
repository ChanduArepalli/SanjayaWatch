import type { ReactNode } from "react";

/** The SanjayaWatch mark (an eye-like pulse line) drawn with stroke-dashoffset. Static under
 *  prefers-reduced-motion. Use for whole-page or route loading; cards keep their last frame. */
export function LineLoader({ label }: { label: string }): ReactNode {
  return (
    <div role="status" className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
      <svg width="96" height="32" viewBox="0 0 96 32" aria-hidden="true">
        <path
          d="M2 16h22l6-12 10 24 8-18 6 6h40"
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
          className="sw-line-loader"
        />
      </svg>
      <span className="text-sm">{label}</span>
      <style>{`
        .sw-line-loader { stroke-dasharray: 100; animation: sw-draw 1.4s ease-in-out infinite; }
        @keyframes sw-draw { 0% { stroke-dashoffset: 100; } 60% { stroke-dashoffset: 0; } 100% { stroke-dashoffset: -100; } }
        @media (prefers-reduced-motion: reduce) { .sw-line-loader { animation: none; stroke-dasharray: none; } }
      `}</style>
    </div>
  );
}
