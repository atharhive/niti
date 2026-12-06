import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "./cn";

export interface InteractiveGridBackgroundProps {
  /** Hero landing mode renders the sweeping Cloudflare-style halftone wave & horizon glow; subtle mode keeps workspace calmer. */
  intensity?: "hero" | "subtle";
  className?: string;
}

interface HalftoneThemePalette {
  baseRgb: string;
  accentRgb: string;
  peakRgb: string;
  horizonInner: string;
  horizonMid: string;
  minAlpha: number;
  maxWaveAlpha: number;
  maxCursorAlpha: number;
}

const HALFTONE_PALETTES: Record<"obsidian" | "stone", HalftoneThemePalette> = {
  obsidian: {
    // Strictly Obsidian Slate -> Sovereign Viridian -> Mint-Silver (zero orange)
    baseRgb: "184, 200, 198",
    accentRgb: "50, 184, 136",
    peakRgb: "128, 224, 188",
    horizonInner: "rgba(50, 184, 136, 0.065)",
    horizonMid: "rgba(22, 96, 74, 0.024)",
    minAlpha: 0.015,
    maxWaveAlpha: 0.075,
    maxCursorAlpha: 0.18,
  },
  stone: {
    // Crisp Graphite Ink + Deep Viridian on Warm Archival Paper (zero orange)
    baseRgb: "17, 22, 20",
    accentRgb: "19, 111, 80",
    peakRgb: "14, 92, 66",
    horizonInner: "rgba(19, 111, 80, 0.045)",
    horizonMid: "rgba(19, 111, 80, 0.015)",
    minAlpha: 0.02,
    maxWaveAlpha: 0.08,
    maxCursorAlpha: 0.17,
  },
};

interface ClickRipple {
  x: number;
  y: number;
  age: number;
}

const BUCKET_COUNT = 6;
const TWO_PI = Math.PI * 2;

function readThemeName(): "obsidian" | "stone" {
  if (typeof document === "undefined") return "obsidian";
  return document.documentElement.getAttribute("data-theme") === "stone"
    ? "stone"
    : "obsidian";
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * Cloudflare-inspired interactive halftone dot-matrix wave background.
 * Uses Niti's Sovereign Viridian & Titanium/Graphite palette (zero orange),
 * with soft optical canvas blur in Obsidian Dark mode and sharp halftone dots
 * in Warm Stone Light mode.
 */
export function InteractiveGridBackground({
  intensity = "hero",
  className,
}: InteractiveGridBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [themeMode, setThemeMode] = useState<"obsidian" | "stone">(() =>
    readThemeName(),
  );
  const paletteRef = useRef<HalftoneThemePalette>(
    HALFTONE_PALETTES[readThemeName()],
  );
  paletteRef.current = HALFTONE_PALETTES[themeMode];

  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
      return undefined;
    }
    const syncTheme = () => {
      const nextTheme = readThemeName();
      setThemeMode(nextTheme);
      paletteRef.current = HALFTONE_PALETTES[nextTheme];
    };
    syncTheme();
    const themeObserver = new MutationObserver(syncTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => themeObserver.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (typeof window === "undefined" || !canvas) return undefined;
    if (
      typeof navigator !== "undefined" &&
      /\bjsdom\b/i.test(navigator.userAgent)
    ) {
      return undefined;
    }

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return undefined;

    const context = ctx;
    const isHero = intensity === "hero";
    const pitch = isHero ? 11 : 15;
    const baseRadius = isHero ? 0.75 : 0.65;
    const maxRadius = isHero ? 1.75 : 1.35;
    const cursorRadiusPx = isHero ? 210 : 150;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId: number | null = null;
    let lastTime = 0;
    let pointerInfluence = 0;
    let pointerInside = false;

    const pointer = {
      targetX: -1000,
      targetY: -1000,
      x: -1000,
      y: -1000,
    };
    const ripples: ClickRipple[] = [];

    // Reusable per-bucket coordinate arrays (batched draw calls = 6 fills/frame)
    const bucketX: number[][] = Array.from({ length: BUCKET_COUNT }, () => []);
    const bucketY: number[][] = Array.from({ length: BUCKET_COUNT }, () => []);

    const resize = () => {
      width = window.innerWidth + 24;
      height = window.innerHeight + 24;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (timeSec: number, dtSec: number) => {
      const palette = paletteRef.current;
      context.clearRect(0, 0, width, height);

      // Update click wave ripples
      for (let r = ripples.length - 1; r >= 0; r -= 1) {
        ripples[r]!.age += dtSec;
        if (ripples[r]!.age > 0.85) {
          ripples.splice(r, 1);
        }
      }

      const targetInfluence = pointerInside ? 1 : 0;
      pointerInfluence +=
        (targetInfluence - pointerInfluence) * (1 - Math.exp(-dtSec * 7));

      if (pointerInside) {
        if (pointer.x < -500) {
          pointer.x = pointer.targetX + 12;
          pointer.y = pointer.targetY + 12;
        } else {
          const lerp = 1 - Math.exp(-dtSec * 14);
          pointer.x += (pointer.targetX + 12 - pointer.x) * lerp;
          pointer.y += (pointer.targetY + 12 - pointer.y) * lerp;
        }
      }

      // Soft bottom-center atmospheric horizon luminescence (matches Cloudflare pattern luminance flow, Viridian tinted)
      if (isHero) {
        const glowX = width * 0.5;
        const glowY = height * 1.02;
        const glowRadius = Math.max(width, height) * 0.58;
        const horizonGrad = context.createRadialGradient(
          glowX,
          glowY,
          0,
          glowX,
          glowY,
          glowRadius,
        );
        horizonGrad.addColorStop(0, palette.horizonInner);
        horizonGrad.addColorStop(0.45, palette.horizonMid);
        horizonGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        context.fillStyle = horizonGrad;
        context.fillRect(0, 0, width, height);
      }

      for (let b = 0; b < BUCKET_COUNT; b += 1) {
        bucketX[b]!.length = 0;
        bucketY[b]!.length = 0;
      }

      const t = prefersReducedMotion ? 0 : timeSec * 0.85;
      const horizonCenterX = width * 0.5;
      const invWidth = 1 / Math.max(1, width);
      const invHeight = 1 / Math.max(1, height);
      const scaleAlpha = isHero ? 1 : 0.62;

      for (let y = pitch * 0.5; y < height; y += pitch) {
        const ny = y * invHeight;
        // Horizon lift concentrated gently along lower third so upper hero copy stays quiet
        const horizonFactor =
          isHero ? Math.pow(clamp01((ny - 0.28) / 0.72), 2.1) * 0.3 : 0;

        for (let x = pitch * 0.5; x < width; x += pitch) {
          const nx = x * invWidth;

          // Layered continuous halftone wave interference matching Cloudflare pattern
          const w1 = Math.sin(x * 0.011 - t * 0.85 + Math.cos(y * 0.008) * 1.3);
          const w2 = Math.cos((x * 0.72 + y * 0.86) * 0.009 + t * 0.55);
          const w3 = Math.sin((nx - 0.5) * 4.4 + (ny - 0.78) * 3.8 - t * 0.7);
          const waveMix = clamp01(0.5 + 0.24 * w1 + 0.17 * w2 + 0.14 * w3);

          // Radial horizon falloff centered toward bottom middle
          const hx = (x - horizonCenterX) * invWidth;
          const horizonMound =
            horizonFactor * Math.max(0, 1 - Math.abs(hx) * 1.35);

          // Keep ambient texture softer in primary text reading zone while leaving cursor interaction lively
          const readingDamp =
            isHero && nx < 0.62 && ny > 0.14 && ny < 0.86 ? 0.52 : 1;

          // Pointer cursor field
          let cursorBoost = 0;
          if (pointerInfluence > 0.01 && pointer.x > -200) {
            const dx = x - pointer.x;
            const dy = y - pointer.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < cursorRadiusPx * cursorRadiusPx) {
              const dist = Math.sqrt(distSq);
              const prox = 1 - dist / cursorRadiusPx;
              const ringPulse =
                Math.sin(dist * 0.055 - timeSec * 3.2) * 0.12 + 0.88;
              cursorBoost = Math.pow(prox, 1.55) * ringPulse * pointerInfluence;
            }
          }

          // Click wave ring ripple
          let rippleBoost = 0;
          for (let r = 0; r < ripples.length; r += 1) {
            const wave = ripples[r]!;
            const dx = x - (wave.x + 12);
            const dy = y - (wave.y + 12);
            const dist = Math.sqrt(dx * dx + dy * dy);
            const front = wave.age * 460;
            const band = Math.abs(dist - front);
            if (band < 64) {
              const strength =
                (1 - band / 64) * (1 - wave.age / 0.85) * 0.9;
              if (strength > rippleBoost) rippleBoost = strength;
            }
          }

          const energy = clamp01(
            (waveMix * 0.42 + horizonMound) * readingDamp +
              Math.max(cursorBoost, rippleBoost * 0.85) * 0.92,
          );

          const bucket = Math.min(
            BUCKET_COUNT - 1,
            Math.floor(energy * BUCKET_COUNT),
          );
          bucketX[bucket]!.push(x);
          bucketY[bucket]!.push(y);
        }
      }

      // Draw all halftone buckets in 6 ultra-fast GPU fill passes
      for (let b = 0; b < BUCKET_COUNT; b += 1) {
        const xs = bucketX[b]!;
        const ys = bucketY[b]!;
        const count = xs.length;
        if (count === 0) continue;

        const ratio = b / (BUCKET_COUNT - 1);
        const radius =
          baseRadius + (maxRadius - baseRadius) * Math.pow(ratio, 1.25);

        // Smooth progression: subtle slate base -> soft Sovereign Viridian -> restrained mint peak
        let fillColor: string;
        if (b <= 1) {
          const alpha =
            (palette.minAlpha + ratio * palette.maxWaveAlpha * 0.4) *
            scaleAlpha;
          fillColor = `rgba(${palette.baseRgb}, ${alpha.toFixed(3)})`;
        } else if (b <= 3) {
          const alpha =
            (palette.minAlpha + ratio * palette.maxWaveAlpha * 0.85) *
            scaleAlpha;
          fillColor = `rgba(${palette.accentRgb}, ${alpha.toFixed(3)})`;
        } else {
          const alpha =
            (palette.maxWaveAlpha * 0.48 +
              Math.pow(ratio, 1.45) * palette.maxCursorAlpha * 0.56) *
            scaleAlpha;
          fillColor = `rgba(${palette.peakRgb}, ${alpha.toFixed(3)})`;
        }

        context.beginPath();
        for (let i = 0; i < count; i += 1) {
          const cx = xs[i]!;
          const cy = ys[i]!;
          context.moveTo(cx + radius, cy);
          context.arc(cx, cy, radius, 0, TWO_PI);
        }
        context.fillStyle = fillColor;
        context.fill();
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTime = 0;
    };

    const tick = (now: number) => {
      rafId = null;
      if (document.visibilityState === "hidden") {
        lastTime = 0;
        return;
      }
      const prev = lastTime || now;
      const dtSec = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      lastTime = now;

      drawFrame(now / 1000, dtSec);
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (prefersReducedMotion) {
        drawFrame(0, 0.016);
        return;
      }
      if (rafId === null && document.visibilityState !== "hidden") {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      pointer.targetX = event.clientX;
      pointer.targetY = event.clientY;
      pointerInside = true;
    };

    const onPointerDown = (event: PointerEvent) => {
      if (prefersReducedMotion) return;
      if (ripples.length >= 4) ripples.shift();
      ripples.push({ x: event.clientX, y: event.clientY, age: 0 });
    };

    const onPointerLeave = () => {
      pointerInside = false;
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const themeObserver = new MutationObserver(() => {
      if (prefersReducedMotion) drawFrame(0, 0.016);
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(resize)
        : null;
    resizeObserver?.observe(document.documentElement);

    resize();
    startLoop();

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave);
    window.addEventListener("blur", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      stopLoop();
      themeObserver.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("mouseleave", onPointerLeave);
      window.removeEventListener("blur", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [intensity, prefersReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="interactive-grid-bg"
      data-theme-mode={themeMode}
      style={
        themeMode === "obsidian"
          ? { filter: "blur(1.75px)" }
          : undefined
      }
      className={cn(
        // -inset-3 provides seamless overscan bleed so dark-mode CSS blur never dims viewport edges
        "pointer-events-none fixed -inset-3 z-0 h-[calc(100%+24px)] w-[calc(100%+24px)] select-none will-change-[filter]",
        className,
      )}
    />
  );
}
