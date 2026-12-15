import { ImageResponse } from "next/og";

// Use paths so the two sizes share the same letterforms without loading a font.
export function serveFlowIcon(size: { width: number; height: number }) {
  return new ImageResponse(
    <svg width={size.width} height={size.height} viewBox="0 0 128 128">
      <rect width="128" height="128" rx="24" fill="#087F8C" />
      <path
        d="M53 41H35a12 12 0 0 0 0 24h7a12 12 0 0 1 0 24H21 M70 95V41h34 M70 64h27"
        fill="none"
        stroke="#fff"
        strokeWidth="11"
      />
      <circle cx="101" cy="89" r="7" fill="#F0A202" />
    </svg>,
    size,
  );
}
