"use client";

import { useEffect, useRef } from "react";

/**
 * Diwali mode's moving part: small fireworks now and then, and a phuljhari
 * (sparkler) that follows the mouse.
 *
 * One canvas over the whole window that never takes a click
 * (pointer-events: none), drawn only while something is alight: with nothing
 * in the air and the mouse still, no frame is drawn at all. Kept small on
 * purpose, a burst every few seconds near the top, so the screen can still be
 * worked on. Nothing moves for someone whose system asks for reduced motion,
 * and nothing is drawn while the tab is hidden.
 */

type Spark = {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; color: string; size: number;
  /** A streak (sparkler) rather than a dot (firework). */
  streak: boolean;
  gravity: number;
};

type Rocket = { x: number; y: number; vy: number; targetY: number; color: string };

const BURST_COLORS = ["#FF8A00", "#FFC93C", "#FF4D6D", "#7C3AED", "#22C55E", "#38BDF8", "#F472B6", "#FDE047"];
const SPARKLER_COLORS = ["#FFF7D6", "#FFE08A", "#FFC93C", "#FF9F1C"];
const MAX_SPARKS = 700;

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]!;

export function DiwaliSky() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let width = 0;
    let height = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const sparks: Spark[] = [];
    const rockets: Rocket[] = [];
    let frame = 0;
    let last = performance.now();

    const add = (spark: Spark) => {
      if (sparks.length < MAX_SPARKS) sparks.push(spark);
    };

    const explode = (x: number, y: number, color: string) => {
      const count = 34 + Math.floor(Math.random() * 22);
      const second = Math.random() < 0.5 ? pick(BURST_COLORS) : color;
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.2;
        const speed = 1.4 + Math.random() * 2.2;
        add({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          max: 55 + Math.random() * 35,
          color: i % 3 === 0 ? second : color,
          size: 1.6 + Math.random() * 1.4,
          streak: false,
          gravity: 0.035,
        });
      }
    };

    const launch = () => {
      // Small and up top, clear of the middle of the screen.
      const x = width * (0.12 + Math.random() * 0.76);
      rockets.push({
        x,
        y: height + 10,
        vy: -(7.5 + Math.random() * 2.5),
        targetY: height * (0.08 + Math.random() * 0.22),
        color: pick(BURST_COLORS),
      });
      wake();
    };

    const sparkle = (x: number, y: number, count: number) => {
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.6 + Math.random() * 2.4;
        add({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.4,
          life: 0,
          max: 18 + Math.random() * 22,
          color: pick(SPARKLER_COLORS),
          size: 1 + Math.random() * 1.2,
          streak: true,
          gravity: 0.08,
        });
      }
      wake();
    };

    const draw = (now: number) => {
      // Steps of a 60 fps frame, so a slow machine sees the same motion.
      const step = Math.min(3, (now - last) / 16.67);
      last = now;
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";

      for (let i = rockets.length - 1; i >= 0; i -= 1) {
        const r = rockets[i]!;
        r.y += r.vy * step;
        r.vy *= 0.985;
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = "#FFD27A";
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2, 0, Math.PI * 2);
        ctx.fill();
        // A short trail of falling embers behind the rocket.
        if (Math.random() < 0.6) {
          add({ x: r.x, y: r.y, vx: (Math.random() - 0.5) * 0.4, vy: 0.6, life: 0, max: 16, color: "#FFB347", size: 1.2, streak: false, gravity: 0.02 });
        }
        if (r.y <= r.targetY || r.vy > -1.5) {
          explode(r.x, r.y, r.color);
          rockets.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i]!;
        s.life += step;
        if (s.life >= s.max) { sparks.splice(i, 1); continue; }
        s.vx *= 0.985;
        s.vy = s.vy * 0.985 + s.gravity * step;
        const px = s.x;
        const py = s.y;
        s.x += s.vx * step;
        s.y += s.vy * step;
        const fade = 1 - s.life / s.max;
        ctx.globalAlpha = Math.max(0, fade);
        if (s.streak) {
          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.size;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(px - s.vx * 1.5, py - s.vy * 1.5);
          ctx.lineTo(s.x, s.y);
          ctx.stroke();
        } else {
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size * (0.6 + fade * 0.6), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      if (sparks.length || rockets.length) frame = requestAnimationFrame(draw);
      else frame = 0;
    };

    function wake() {
      if (!frame && !document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    }

    // A firework every three to six seconds, sometimes two together.
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        if (!document.hidden) {
          launch();
          if (Math.random() < 0.3) window.setTimeout(launch, 260);
        }
        schedule();
      }, 3000 + Math.random() * 3000);
    };
    // The first one soon after opening, to say hello.
    const hello = window.setTimeout(() => { launch(); window.setTimeout(launch, 400); }, 700);
    schedule();

    // The phuljhari: sparks where the mouse is, more the faster it moves.
    let lastX = -1;
    let lastY = -1;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const moved = lastX < 0 ? 0 : Math.hypot(event.clientX - lastX, event.clientY - lastY);
      lastX = event.clientX;
      lastY = event.clientY;
      sparkle(event.clientX, event.clientY, Math.min(6, 1 + Math.floor(moved / 8)));
    };
    const onWheel = (event: WheelEvent) => sparkle(event.clientX, event.clientY, 5);
    const onTap = (event: PointerEvent) => sparkle(event.clientX, event.clientY, 14);
    const onVisible = () => { if (!document.hidden) wake(); };

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onTap, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(hello);
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onTap);
      window.removeEventListener("wheel", onWheel);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return <canvas ref={canvasRef} className="diwali-sky" aria-hidden />;
}
