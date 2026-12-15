"use client";

import { useCallback, useEffect, useRef } from "react";

export interface HeatPoint {
  lat: number;
  lng: number;
  /** Relative intensity, clamped against `maxWeight`. */
  weight: number;
}

interface Props {
  /** The map to overlay. Null until it has loaded. */
  map: google.maps.Map | null;
  points: HeatPoint[];
  /** The weight that reads as full heat; anything above clamps to it. */
  maxWeight?: number;
  /** Blob radius in CSS pixels. */
  radius?: number;
  opacity?: number;
}

/**
 * A heat map drawn onto a canvas laid over a Google map.
 *
 * Google's own `visualization.HeatmapLayer` was REMOVED in Maps JavaScript
 * API 3.65 — asking for it now throws "no longer available" and takes the
 * page down with it, so this does the same job in about a hundred lines with
 * no extra dependency and nothing to break on the next API version.
 *
 * Two passes, the classic approach: stack translucent radial blobs so
 * overlapping points build up alpha, then recolour each pixel by how much
 * alpha stacked up there.
 */

/**
 * Cool to hot on the brand palette: Squeaky Blue where it is quiet, Ripe Plum
 * through the middle, Sunny Day where the work piles up.
 */
const RAMP: Array<[number, [number, number, number]]> = [
  [0.0, [102, 173, 255]],
  [0.4, [102, 173, 255]],
  [0.7, [128, 59, 163]],
  [1.0, [240, 162, 2]],
];

/** 256-entry lookup table, so colouring a frame is one flat pass. */
const LUT = (() => {
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i += 1) {
    const t = i / 255;
    let lo = RAMP[0];
    let hi = RAMP[RAMP.length - 1];
    for (let stop = 0; stop < RAMP.length - 1; stop += 1) {
      if (t >= RAMP[stop][0] && t <= RAMP[stop + 1][0]) {
        lo = RAMP[stop];
        hi = RAMP[stop + 1];
        break;
      }
    }
    const span = hi[0] - lo[0] || 1;
    const f = (t - lo[0]) / span;
    for (let channel = 0; channel < 3; channel += 1) {
      lut[i * 3 + channel] = lo[1][channel] + (hi[1][channel] - lo[1][channel]) * f;
    }
  }
  return lut;
})();

export function HeatCanvas({ map, points, maxWeight, radius = 26, opacity = 0.8 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<number | null>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !map || typeof window === "undefined" || !window.google) return;

    const projection = map.getProjection();
    const bounds = map.getBounds();
    const div = map.getDiv();
    // Both are undefined until the map has settled; a listener redraws us.
    if (!projection || !bounds || !div) return;

    const width = div.clientWidth;
    const height = div.clientHeight;
    if (width === 0 || height === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (points.length === 0) return;

    // World coordinates are zoom-independent; multiplying by 2^zoom puts them
    // in pixels, and subtracting the top-left corner puts them on the canvas.
    const scale = 2 ** (map.getZoom() ?? 0);
    const northEast = bounds.getNorthEast();
    const southWest = bounds.getSouthWest();
    const topLeft = projection.fromLatLngToPoint(
      new window.google.maps.LatLng(northEast.lat(), southWest.lng()),
    );
    if (!topLeft) return;

    const ceiling = Math.max(1, maxWeight ?? points.reduce((max, p) => Math.max(max, p.weight), 1));

    for (const point of points) {
      const world = projection.fromLatLngToPoint(
        new window.google.maps.LatLng(point.lat, point.lng),
      );
      if (!world) continue;
      const x = (world.x - topLeft.x) * scale;
      const y = (world.y - topLeft.y) * scale;
      if (x < -radius || y < -radius || x > width + radius || y > height + radius) continue;

      const intensity = Math.min(1, point.weight / ceiling);
      const blob = ctx.createRadialGradient(x, y, 0, x, y, radius);
      // A floor of 0.12 so a single quiet booking still shows up.
      blob.addColorStop(0, `rgba(0, 0, 0, ${0.12 + intensity * 0.88})`);
      blob.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = blob;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }

    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = image.data;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3];
      if (alpha === 0) continue;
      const offset = alpha * 3;
      data[i] = LUT[offset];
      data[i + 1] = LUT[offset + 1];
      data[i + 2] = LUT[offset + 2];
      data[i + 3] = alpha * opacity;
    }
    ctx.putImageData(image, 0, 0);
  }, [map, maxWeight, opacity, points, radius]);

  // One draw per frame at most: `bounds_changed` fires continuously while the
  // map is dragged.
  const schedule = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null;
      draw();
    });
  }, [draw]);

  useEffect(() => {
    if (!map || typeof window === "undefined" || !window.google) return;
    const listeners = ["bounds_changed", "idle", "projection_changed", "resize"].map((event) =>
      window.google.maps.event.addListener(map, event, schedule),
    );
    schedule();
    return () => {
      listeners.forEach((listener) => window.google.maps.event.removeListener(listener));
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [map, schedule]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 5 }}
    />
  );
}
