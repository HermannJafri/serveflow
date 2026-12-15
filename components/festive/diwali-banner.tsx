"use client";

import { PRODUCT_NAME } from "@/constants/product";

/**
 * The greeting at the top of every page in Diwali mode: a marigold toran
 * along the top, a diya at each end and the wish in the middle. Drawn in CSS
 * (styles/diwali.css), no images to load. Compact on the working pages, so
 * the greeting does not push the table down a hand's width on every screen.
 */
export function DiwaliBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? "diwali-banner diwali-banner-compact" : "diwali-banner"} role="note" aria-label={`Happy Diwali, ${PRODUCT_NAME} Family`}>
      <div className="diwali-toran" aria-hidden />
      <div className="diwali-banner-body">
        <Diya />
        <div className="diwali-banner-text">
          <div className="diwali-banner-title">
            <span className="diwali-sparkle" aria-hidden>✨</span>
            Happy Diwali, {PRODUCT_NAME} Family
            <span className="diwali-sparkle diwali-sparkle-late" aria-hidden>✨</span>
          </div>
          {compact ? null : <div className="diwali-banner-sub">Roshni, khushiyan aur dher saari bookings. Shubh Deepavali! 🪔</div>}
        </div>
        <Diya />
      </div>
      <div className="diwali-lights" aria-hidden>
        {Array.from({ length: 24 }, (_, i) => <span key={i} style={{ animationDelay: `${(i % 6) * 0.25}s` }} />)}
      </div>
    </div>
  );
}

/** A clay diya with a flickering flame. */
export function Diya({ size = 1 }: { size?: number }) {
  return (
    <span className="diwali-diya" style={{ transform: `scale(${size})` }} aria-hidden>
      <span className="diwali-diya-glow" />
      <span className="diwali-diya-flame" />
      <span className="diwali-diya-bowl" />
    </span>
  );
}
