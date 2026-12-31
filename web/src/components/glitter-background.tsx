"use client";

import React, { useEffect, useRef } from "react";
import { useTheme } from "@/components/providers";

interface Speck {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  tone: number;
  driftX: number;
  driftY: number;
  sparkle: boolean;
}

const DARK_TONES = ["#FF4DD2", "#FF9BE6", "#FFFFFF", "#B0259A", "#F472B6"];
const LIGHT_TONES = ["#9C1F89", "#C22DA7", "#D946EF", "#821772", "#EC4899"];

/**
 * Lightweight full-viewport scattered glitter background echoing the particles
 * inside the CrystalizedBall hero orb. Fixed behind all page content with
 * pointer-events: none and respects prefers-reduced-motion.
 */
export function GlitterBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { resolved } = useTheme();
  const resolvedRef = useRef(resolved);
  const redrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    resolvedRef.current = resolved;
    redrawRef.current?.();
  }, [resolved]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mqMobile = window.matchMedia("(max-width: 767px)");
    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    const makeSpecks = (count: number): Speck[] => {
      // Deterministic-feeling spread across the full viewport using golden ratio offsets
      return Array.from({ length: count }, (_, i) => {
        const rand1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
        const rand2 = Math.sin(i * 93.9898 + 67.345) * 28473.2145;
        const rand3 = Math.sin(i * 41.321 + 19.876) * 19283.4712;
        const f1 = rand1 - Math.floor(rand1);
        const f2 = rand2 - Math.floor(rand2);
        const f3 = rand3 - Math.floor(rand3);
        const large = f3 > 0.86;
        return {
          x: f1,
          y: f2,
          r: large ? 1.85 + (f3 - 0.86) * 7.5 : 0.7 + f3 * 1.15,
          phase: f1 * Math.PI * 2 + f2 * 3.1,
          speed: 0.45 + f3 * 1.1,
          tone: i % 5,
          driftX: (f3 - 0.5) * 0.000014,
          driftY: (f1 - 0.5) * 0.000018,
          sparkle: large,
        };
      });
    };

    let specks = makeSpecks(mqMobile.matches ? 75 : 150);
    let width = 0;
    let height = 0;
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now: number, animate: boolean) => {
      const t = now * 0.001;
      const isLight = resolvedRef.current === "light";
      const tones = isLight ? LIGHT_TONES : DARK_TONES;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < specks.length; i += 1) {
        const s = specks[i];
        if (animate) {
          s.x = (s.x + s.driftX + 1) % 1;
          s.y = (s.y + s.driftY + 1) % 1;
        }
        const twinkle = animate
          ? 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase))
          : 0.55;
        const alpha = isLight ? twinkle * 0.34 : twinkle * 0.48;
        const px = s.x * width;
        const py = s.y * height;

        ctx.globalAlpha = alpha;
        ctx.fillStyle = tones[s.tone];
        ctx.beginPath();
        ctx.arc(px, py, s.r, 0, Math.PI * 2);
        ctx.fill();

        if (s.sparkle) {
          const arm = s.r * 2.4;
          ctx.globalAlpha = alpha * 0.45;
          ctx.fillRect(px - arm, py - 0.4, arm * 2, 0.8);
          ctx.fillRect(px - 0.4, py - arm, 0.8, arm * 2);
        }
      }

      ctx.globalAlpha = 1;
    };

    const loop = (now: number) => {
      draw(now, true);
      rafId = requestAnimationFrame(loop);
    };

    const handleBreakpoint = () => {
      specks = makeSpecks(mqMobile.matches ? 75 : 150);
      if (mqReduced.matches) draw(0, false);
    };

    resize();
    window.addEventListener("resize", resize);
    mqMobile.addEventListener("change", handleBreakpoint);

    if (mqReduced.matches) {
      draw(0, false);
      redrawRef.current = () => draw(0, false);
    } else {
      redrawRef.current = null;
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      redrawRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      mqMobile.removeEventListener("change", handleBreakpoint);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
