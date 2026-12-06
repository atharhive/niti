import {
  ArrowDown,
  ArrowRight,
  Calculator,
  FileSpreadsheet,
  Lock,
  ShieldCheck,
} from "lucide-react";
import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
} from "motion/react";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { NitiCube, type CubeAgentState } from "../../../entities/cube";
import { formatInr } from "../../../lib/format";
import type { ThemeMode } from "../../../shared/layout/theme";
import { smoothEase } from "../../../shared/motion";
import { BlurFade, Button, RichPopover } from "../../../shared/ui";
import { cn } from "../../../shared/ui/cn";
import { SharmaAuditDialog } from "./SharmaAuditDialog";

export interface DockingBlueprintRunwayProps {
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  theme: ThemeMode;
  onEnterWorkspace: () => void;
  onRunSample?: () => void;
  cubeState?: CubeAgentState;
  cubePaused?: boolean;
}

const PRACTICE_PROOF_STRIP = [
  {
    title: "Deterministic Tax Core",
    detail:
      "FY 2025-26 Old vs. New regime math executed in Python Decimal (zero LLM calculation).",
  },
  {
    title: "Cross-Document Triage",
    detail:
      "Automatic Form 16, AIS/TIS, and Bank statement variance detection before ITD filing.",
  },
  {
    title: "Local Tally & Audit Chain",
    detail:
      "On-device Ollama vision workflows with partner sign-off gates and SHA-256 tamper-evident logs.",
  },
] as const;

const LEDGER_TRACKS = [
  {
    id: "track-top",
    topClass: "top-[4.5%]",
    accentIdx: 0,
    items: [
      "FY 2025-26 · AY 2026-27",
      "FORM 16 PART B",
      "AIS / TIS STREAM",
      "SEC 115BAC",
      "PYTHON DECIMAL ENGINE",
    ],
  },
  {
    id: "track-bottom",
    topClass: "top-[91.5%]",
    accentIdx: 2,
    items: [
      "SHA-256 SEALED",
      "ZERO CLOUD EGRESS",
      "TALLY LEDGER FLOW",
      "MAILDIR OUTBOX",
      "ICAI READY",
    ],
  },
] as const;

const SVG_CX = 220;
const SVG_CY = 220;
const ISO_RADIUS = 136;

type Point2D = readonly [number, number];

function polarPoint(cx: number, cy: number, r: number, deg: number): Point2D {
  const rad = (deg * Math.PI) / 180;
  return [
    Number((cx + r * Math.cos(rad)).toFixed(2)),
    Number((cy + r * Math.sin(rad)).toFixed(2)),
  ];
}

function lerpPoint(a: Point2D, b: Point2D, t: number): Point2D {
  return [
    Number((a[0] + (b[0] - a[0]) * t).toFixed(2)),
    Number((a[1] + (b[1] - a[1]) * t).toFixed(2)),
  ];
}

function buildHexagonPath(cx: number, cy: number, r: number): string {
  const pts = Array.from({ length: 6 }, (_, i) =>
    polarPoint(cx, cy, r, -90 + i * 60),
  );
  return (
    pts
      .map(([x, y], idx) => `${idx === 0 ? "M" : "L"} ${x} ${y}`)
      .join(" ") + " Z"
  );
}

function buildEllipsePath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): string {
  return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
}

function buildIsometricAxes(
  cx: number,
  cy: number,
  r: number,
): readonly string[] {
  const top = polarPoint(cx, cy, r, -90);
  const bottomRight = polarPoint(cx, cy, r, 30);
  const bottomLeft = polarPoint(cx, cy, r, 150);
  return [
    `M ${cx} ${cy} L ${top[0]} ${top[1]}`,
    `M ${cx} ${cy} L ${bottomLeft[0]} ${bottomLeft[1]}`,
    `M ${cx} ${cy} L ${bottomRight[0]} ${bottomRight[1]}`,
  ];
}

function buildIsometricSubdivisionPaths(
  cx: number,
  cy: number,
  r: number,
): readonly string[] {
  const c: Point2D = [cx, cy];
  const v0 = polarPoint(cx, cy, r, -90);
  const v1 = polarPoint(cx, cy, r, -30);
  const v2 = polarPoint(cx, cy, r, 30);
  const v3 = polarPoint(cx, cy, r, 90);
  const v4 = polarPoint(cx, cy, r, 150);
  const v5 = polarPoint(cx, cy, r, 210);

  const seg = (a: Point2D, b: Point2D) => `M ${a[0]} ${a[1]} L ${b[0]} ${b[1]}`;
  const thirds = [1 / 3, 2 / 3] as const;
  const paths: string[] = [];

  for (const t of thirds) {
    paths.push(seg(lerpPoint(c, v1, t), lerpPoint(v5, v0, t)));
    paths.push(seg(lerpPoint(c, v5, t), lerpPoint(v1, v0, t)));
    paths.push(seg(lerpPoint(c, v5, t), lerpPoint(v3, v4, t)));
    paths.push(seg(lerpPoint(c, v3, t), lerpPoint(v5, v4, t)));
    paths.push(seg(lerpPoint(c, v1, t), lerpPoint(v3, v2, t)));
    paths.push(seg(lerpPoint(c, v3, t), lerpPoint(v1, v2, t)));
  }

  return paths;
}

const HEX_WIREFRAME = buildHexagonPath(SVG_CX, SVG_CY, ISO_RADIUS);
const HEX_FLASH = buildHexagonPath(SVG_CX, SVG_CY, ISO_RADIUS + 8);
const ORBIT_ELLIPSE = buildEllipsePath(SVG_CX, SVG_CY, ISO_RADIUS, 46);
const ISO_AXES = buildIsometricAxes(SVG_CX, SVG_CY, ISO_RADIUS);
const ISO_GRID = buildIsometricSubdivisionPaths(SVG_CX, SVG_CY, ISO_RADIUS);

function formatCalloutAmount(amount: number): string {
  return `₹${formatInr(amount)}`;
}

function computeResponsiveCubeSize(width: number, height: number): number {
  if (width < 768) {
    return height < 720 ? 112 : 132;
  }
  if (width < 1024) {
    return height < 680 ? 150 : 168;
  }
  return height < 740 ? 176 : 196;
}

export function DockingBlueprintRunway({
  scrollContainerRef,
  theme: _theme,
  onEnterWorkspace,
  onRunSample,
  cubeState = "idle",
  cubePaused = false,
}: DockingBlueprintRunwayProps) {
  const runwayRef = useRef<HTMLElement | null>(null);
  const feBlurRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const blurFilterId = useId().replace(/:/g, "");
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [cubeSizePx, setCubeSizePx] = useState<number>(() =>
    typeof window === "undefined"
      ? 196
      : computeResponsiveCubeSize(window.innerWidth, window.innerHeight),
  );
  const [dockedActive, setDockedActive] = useState(false);
  const [solveLocked, setSolveLocked] = useState(() => prefersReducedMotion);
  const [phaseLabel, setPhaseLabel] = useState<
    "Hero stage" | "Parsing ledgers" | "Solving variances" | "Cube unlocked"
  >(() => (prefersReducedMotion ? "Cube unlocked" : "Hero stage"));
  const [telemetry, setTelemetry] = useState({
    left: prefersReducedMotion ? 14200 : 8420,
    right: prefersReducedMotion ? 150000 : 112400,
    rulerPos: prefersReducedMotion ? 240 : 0,
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const handleResize = () => {
      setCubeSizePx(
        computeResponsiveCubeSize(window.innerWidth, window.innerHeight),
      );
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) {
      setSolveLocked(true);
      setPhaseLabel("Cube unlocked");
      setTelemetry({ left: 14200, right: 150000, rulerPos: 240 });
    }
  }, [prefersReducedMotion]);

  const { scrollYProgress } = useScroll({
    target: runwayRef,
    container: scrollContainerRef,
    offset: ["start start", "end end"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    mass: 0.55,
    restDelta: 0.0005,
  });

  // Guarded progress that stays 0 when container is non-scrollable (e.g. jsdom 0px height)
  const effectiveRunwayProgress = useMotionValue(0);
  const cubeSolveProgress = useMotionValue(0);

  const rawVelocity = useVelocity(scrollYProgress);
  const smoothVelocity = useSpring(rawVelocity, {
    stiffness: 320,
    damping: 38,
  });

  // Localized SVG directional motion blur strictly on flat ledger tracks (never on NitiCube)
  useMotionValueEvent(smoothVelocity, "change", (v) => {
    if (!feBlurRef.current || prefersReducedMotion) return;
    const container = scrollContainerRef.current;
    if (container && container.scrollHeight <= container.clientHeight) {
      feBlurRef.current.setAttribute("stdDeviation", "0,0");
      return;
    }
    const blurX = Math.min(7, Math.abs(v) * 6);
    feBlurRef.current.setAttribute(
      "stdDeviation",
      blurX < 0.08 ? "0,0" : `${blurX.toFixed(2)},0`,
    );
  });

  // Discrete phase & telemetry updates without per-frame React thrashing
  useMotionValueEvent(smoothProgress, "change", (p) => {
    if (prefersReducedMotion) return;

    const container = scrollContainerRef.current;
    const isScrollable =
      container !== null && container.scrollHeight > container.clientHeight;
    const clampedP = isScrollable ? Math.max(0, Math.min(1, p)) : 0;

    effectiveRunwayProgress.set(clampedP);
    cubeSolveProgress.set(Math.max(0, Math.min(1, (clampedP - 0.22) / 0.5)));

    const nextDocked = clampedP >= 0.16;
    setDockedActive((prev) => (prev === nextDocked ? prev : nextDocked));

    const nextLocked = clampedP >= 0.72;
    setSolveLocked((prev) => (prev === nextLocked ? prev : nextLocked));

    const nextPhase =
      clampedP >= 0.72
        ? "Cube unlocked"
        : clampedP >= 0.28
          ? "Solving variances"
          : clampedP >= 0.08
            ? "Parsing ledgers"
            : "Hero stage";
    setPhaseLabel((prev) => (prev === nextPhase ? prev : nextPhase));

    const tCounter = Math.max(0, Math.min(1, (clampedP - 0.14) / 0.58));
    const nextLeft = Math.round(8420 + (14200 - 8420) * tCounter);
    const nextRight = Math.round(112400 + (150000 - 112400) * tCounter);
    const nextRuler = Math.round(clampedP * 240);

    setTelemetry((prev) => {
      if (
        Math.abs(prev.left - nextLeft) < 60 &&
        Math.abs(prev.right - nextRight) < 220 &&
        Math.abs(prev.rulerPos - nextRuler) < 4 &&
        nextLocked === (prev.left === 14200)
      ) {
        return prev;
      }
      return { left: nextLeft, right: nextRight, rulerPos: nextRuler };
    });
  });

  // Hero -> Docked transition transforms
  const heroOpacity = useTransform(
    effectiveRunwayProgress,
    [0, 0.12, 0.24],
    [1, 1, 0],
  );
  const heroY = useTransform(
    effectiveRunwayProgress,
    [0, 0.12, 0.24],
    [0, 0, -24],
  );
  const heroScale = useTransform(
    effectiveRunwayProgress,
    [0, 0.12, 0.24],
    [1, 1, 0.97],
  );

  const dockedOpacity = useTransform(
    effectiveRunwayProgress,
    [0.16, 0.28, 1],
    [0, 1, 1],
  );
  const dockedY = useTransform(effectiveRunwayProgress, [0.16, 0.28], [20, 0]);

  // Velocity ledger track transforms (whisper-clean 0 opacity at 0px scroll -> illuminates during runway dock)
  const tracksOpacity = useTransform(
    effectiveRunwayProgress,
    [0, 0.08, 0.18, 0.72, 0.94, 1],
    [0, 0.22, 0.42, 0.42, 0.16, 0],
  );
  const trackXForward = useTransform(effectiveRunwayProgress, [0, 1], [-72, 72]);
  const trackXReverse = useTransform(effectiveRunwayProgress, [0, 1], [72, -72]);

  // CAD Wireframe scroll-driven draw
  const plumbLength = useTransform(
    effectiveRunwayProgress,
    [0.02, 0.22],
    [0.18, 1],
  );
  const plumbOpacity = useTransform(
    effectiveRunwayProgress,
    [0, 0.16, 0.72, 0.9],
    [0.25, 0.85, 0.85, 0],
  );
  const hexLength = useTransform(
    effectiveRunwayProgress,
    [0.04, 0.3],
    [0.22, 1],
  );
  const hexRotateA = useTransform(
    effectiveRunwayProgress,
    [0.04, 0.34],
    [-42, 0],
  );
  const hexRotateB = useTransform(
    effectiveRunwayProgress,
    [0.06, 0.36],
    [56, 0],
  );
  const hexRotateC = useTransform(
    effectiveRunwayProgress,
    [0.08, 0.38],
    [-20, 0],
  );
  const hexScale = useTransform(
    effectiveRunwayProgress,
    [0.04, 0.36],
    [1.24, 1],
  );
  const orbitLength = useTransform(
    effectiveRunwayProgress,
    [0.1, 0.42],
    [0, 1],
  );
  const orbitOpacity = useTransform(
    effectiveRunwayProgress,
    [0.08, 0.2, 0.68, 0.86],
    [0, 0.68, 0.68, 0],
  );
  const gridLength = useTransform(
    effectiveRunwayProgress,
    [0.12, 0.38],
    [0, 1],
  );
  const wireframeGroupOpacity = useTransform(
    effectiveRunwayProgress,
    [0, 0.12, 0.72, 0.96],
    [0.28, 0.95, 0.95, 0.2],
  );
  const lockFlashOpacity = useTransform(
    effectiveRunwayProgress,
    [0.69, 0.75, 0.88],
    [0, 0.9, 0],
  );
  const lockFlashScale = useTransform(
    effectiveRunwayProgress,
    [0.69, 0.76, 0.88],
    [0.95, 1.05, 1.1],
  );

  // Cube subtle breathing motion coupled with scroll
  const cubeStageY = useTransform(
    effectiveRunwayProgress,
    [0, 0.35, 0.75, 1],
    [0, -10, -10, 0],
  );
  const cubeStageScale = useTransform(
    effectiveRunwayProgress,
    [0, 0.45, 0.75, 1],
    [1, 1.04, 1.03, 1],
  );

  // Edge CAD ruler vernier marker
  const rulerMarkerY = useTransform(effectiveRunwayProgress, [0, 1], [0, 220]);

  function handleJumpToLock() {
    const container = scrollContainerRef.current;
    const runway = runwayRef.current;
    if (!container || !runway) return;
    const maxRunwayScroll = Math.max(0, runway.offsetHeight - container.clientHeight);
    const targetTop = Math.round(maxRunwayScroll * 0.78);
    if (typeof container.scrollTo === "function") {
      container.scrollTo({ top: targetTop, behavior: "smooth" });
    } else {
      container.scrollTop = targetTop;
    }
  }

  return (
    <section
      ref={runwayRef}
      aria-label="Niti interactive docking blueprint intro"
      className={cn(
        "relative w-full",
        prefersReducedMotion ? "min-h-[78vh]" : "min-h-[225svh]",
      )}
    >
      <div
        className={cn(
          "flex w-full items-center overflow-x-clip",
          prefersReducedMotion
            ? "relative min-h-[78vh] py-10"
            : "sticky top-0 min-h-[calc(100svh-3.5rem)] py-3 md:h-[calc(100svh-3.5rem)] md:py-0",
        )}
      >
        {/* Flat SVG directional motion blur filter (strictly isolated from 3D NitiCube) */}
        <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0">
          <defs>
            <filter
              id={blurFilterId}
              x="-20%"
              y="0%"
              width="140%"
              height="100%"
            >
              <feGaussianBlur
                ref={feBlurRef}
                in="SourceGraphic"
                stdDeviation="0,0"
              />
            </filter>
          </defs>
        </svg>

        {/* Layer A: Directional Motion-Blur Velocity Ledger Tracks */}
        <motion.div
          aria-hidden="true"
          style={{
            opacity: prefersReducedMotion ? 0 : tracksOpacity,
            filter: prefersReducedMotion ? undefined : `url(#${blurFilterId})`,
          }}
          className="pointer-events-none absolute inset-0 z-[0] overflow-hidden select-none"
        >
          {LEDGER_TRACKS.map((track, idx) => (
            <div
              key={track.id}
              style={{
                maskImage:
                  "linear-gradient(to right, transparent 0%, transparent 7%, black 15%, black 87%, transparent 95%, transparent 100%)",
                WebkitMaskImage:
                  "linear-gradient(to right, transparent 0%, transparent 7%, black 15%, black 87%, transparent 95%, transparent 100%)",
              }}
              className={cn("absolute inset-x-0 overflow-hidden", track.topClass)}
            >
              <motion.div
                style={{
                  x: prefersReducedMotion
                    ? 0
                    : idx === 1
                      ? trackXReverse
                      : trackXForward,
                }}
                className="font-mono-tabular flex w-full items-center justify-between gap-6 border-b border-[var(--niti-hairline-strong)] px-10 pb-2 text-[10.5px] font-medium tracking-[0.14em] uppercase sm:px-16 xl:px-36"
              >
                {track.items.map((item, itemIdx) => (
                  <span
                    key={item}
                    className={
                      itemIdx === track.accentIdx
                        ? "whitespace-nowrap font-medium text-[var(--accent-brass)]"
                        : "whitespace-nowrap text-[var(--niti-text-primary)]"
                    }
                  >
                    {item}
                  </span>
                ))}
              </motion.div>
            </div>
          ))}
        </motion.div>

        {/* Layer B: Edge CAD Architectural Ruler Ticks */}
        {!prefersReducedMotion ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-8 left-4 z-[1] hidden flex-col items-start justify-between xl:flex"
          >
            <span className="font-mono-tabular text-[10px] font-medium tracking-[0.06em] text-[var(--niti-text-tertiary)]">
              CAD · {String(telemetry.rulerPos).padStart(3, "0")}
            </span>
            <div className="relative h-[220px] w-4 border-l border-[var(--niti-hairline-strong)]">
              {[0, 55, 110, 165, 220].map((tick) => (
                <span
                  key={tick}
                  style={{ top: `${tick}px` }}
                  className="absolute left-0 h-px w-2 bg-[var(--niti-hairline-strong)]"
                />
              ))}
              <motion.span
                style={{ y: rulerMarkerY }}
                className="absolute top-0 -left-[3px] h-1.5 w-1.5 rounded-full bg-[var(--accent-brass)]"
              />
            </div>
            <span className="text-[10px] font-medium tracking-[0.04em] text-[var(--niti-text-tertiary)]">
              {phaseLabel}
            </span>
          </div>
        ) : null}

        {/* Layer C: Main Responsive 2-Column Docking Stage */}
        <div className="relative z-[2] mx-auto grid w-full max-w-[1160px] grid-cols-1 items-center gap-3 px-5 pt-1 pb-6 sm:px-8 md:grid-cols-[1.12fr_0.88fr] md:gap-8 md:py-3 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12 lg:py-4">
          {/* Left Column: Immediate Hero at 0px -> Smooth Docked Telemetry HUD */}
          <div className="relative flex items-center md:min-h-[400px] lg:min-h-[450px]">
            {/* State 1: Full Readable Hero (0px scroll) */}
            <motion.div
              aria-hidden={dockedActive && !prefersReducedMotion}
              style={
                prefersReducedMotion
                  ? undefined
                  : { opacity: heroOpacity, y: heroY, scale: heroScale }
              }
              className={cn(
                "w-full will-change-[transform,opacity]",
                dockedActive && !prefersReducedMotion
                  ? "pointer-events-none"
                  : "pointer-events-auto",
              )}
            >
              <BlurFade delay={0} duration={0.18}>
                <p className="font-mono-tabular inline-flex items-center gap-2 text-[10px] tracking-[0.06em] uppercase text-[var(--accent-viridian)] sm:text-[11px]">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-[var(--accent-viridian)]"
                  />
                  <span>00 / LOCAL CA WORKSTATION</span>
                </p>
              </BlurFade>

              <BlurFade delay={0.04} duration={0.2}>
                <h1 className="font-display-swiss mt-2 max-w-[16ch] text-[27px] text-[var(--niti-text-primary)] sm:mt-2.5 sm:text-[38px] md:text-[40px] xl:text-[52px]">
                  <span className="font-normal text-[var(--niti-text-secondary)]">
                    Autonomous{" "}
                  </span>
                  <span className="font-bold text-[var(--niti-text-primary)]">
                    local intelligence
                  </span>
                  <span className="font-normal text-[var(--niti-text-secondary)]">
                    {" "}
                    for Indian{" "}
                  </span>
                  <span className="font-bold text-[var(--accent-viridian)]">
                    Chartered{" "}
                  </span>
                  <span className="relative inline-block pb-1.5 font-bold tracking-[-0.028em] text-[var(--accent-viridian)] sm:pb-2">
                    Accountants.
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 220 5"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute right-0 bottom-0 left-0 h-[5px] w-full overflow-visible"
                    >
                      <motion.path
                        d="M 1 2.5 Q 110 4.5 219 2.5"
                        fill="none"
                        stroke="var(--accent-brass)"
                        strokeWidth={2.5}
                        strokeLinecap="round"
                        initial={{ pathLength: prefersReducedMotion ? 1 : 0 }}
                        animate={{ pathLength: 1 }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { duration: 0.62, delay: 0.18, ease: smoothEase }
                        }
                      />
                    </svg>
                  </span>
                </h1>
              </BlurFade>

              <BlurFade delay={0.08} duration={0.2}>
                <p className="mt-2.5 max-w-[54ch] text-[12.5px] leading-[1.48] text-[var(--niti-text-secondary)] sm:mt-3.5 sm:text-[14px] sm:leading-[1.58] lg:text-[15px] lg:leading-[1.6]">
                  Cross-verify Form 16 Part B against AIS/TIS statements and
                  savings passbooks, generate Old vs. New regime Excel
                  computations, and execute Tally ledger flows on your desk
                  without a single client byte leaving the firm.
                </p>
              </BlurFade>

              <BlurFade delay={0.12} duration={0.2}>
                <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-5 sm:gap-3">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={onEnterWorkspace}
                    className="sm:h-[34px] sm:px-3.5 sm:text-[13px]"
                    rightIcon={
                      <ArrowRight
                        size={14}
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    }
                  >
                    Open Workspace
                  </Button>

                  {onRunSample ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={onRunSample}
                      className="sm:h-[34px] sm:px-3.5 sm:text-[13px]"
                      leftIcon={
                        <FileSpreadsheet
                          size={14}
                          strokeWidth={1.5}
                          aria-hidden="true"
                          className="text-[var(--accent-viridian)]"
                        />
                      }
                    >
                      Try Sharma ITR Demo
                    </Button>
                  ) : null}
                </div>
              </BlurFade>

              {/* Borderless Inline RichPopover Technical Specs (elevated z-index above lower BlurFade layers) */}
              <BlurFade delay={0.16} duration={0.22} className="relative z-[30]">
                <div className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 sm:mt-4 sm:gap-x-3">
                  <RichPopover
                    variant="inline"
                    triggerLabel="100% Offline"
                    triggerIcon={
                      <Lock size={11} strokeWidth={1.6} aria-hidden="true" />
                    }
                    eyebrow="ZERO CLOUD EGRESS"
                    title="Air-Gapped Local CA Vault"
                    description="Form 16 PDFs, AIS JSON files, bank passbooks, and SQLite audit logs stay strictly on your workstation."
                    specs={[
                      { label: "Local Sidecar", value: "127.0.0.1:8642" },
                      { label: "Inference", value: "Local Ollama Runtime" },
                      { label: "Outbox Gate", value: "Maildir Partner Sign-Off" },
                    ]}
                    footerNote="No client byte ever leaves the firm"
                    align="left"
                    side="bottom"
                  />

                  <span
                    aria-hidden="true"
                    className="text-xs text-[var(--niti-text-tertiary)] select-none"
                  >
                    ·
                  </span>

                  <RichPopover
                    variant="inline"
                    triggerLabel="u/s 115BAC"
                    triggerIcon={
                      <Calculator
                        size={11}
                        strokeWidth={1.6}
                        aria-hidden="true"
                      />
                    }
                    eyebrow="FY 2025-26 · AY 2026-27"
                    title="Old vs. New Regime Audit Matrix"
                    description="Automatic statutory ceiling validation across Section 80C, 80D, and 80TTA alongside default Section 115BAC slabs."
                    specs={[
                      { label: "80C Cap", value: "₹1,50,000" },
                      { label: "80TTA Cap", value: "₹10,000 Savings" },
                      { label: "Output Artifact", value: ".xlsx Formula Workbook" },
                    ]}
                    footerNote="Side-by-side comparison before portal filing"
                    align="center"
                    side="bottom"
                  />

                  <span
                    aria-hidden="true"
                    className="text-xs text-[var(--niti-text-tertiary)] select-none"
                  >
                    ·
                  </span>

                  <RichPopover
                    variant="inline"
                    triggerLabel="Python Decimal"
                    triggerIcon={
                      <ShieldCheck
                        size={11}
                        strokeWidth={1.6}
                        aria-hidden="true"
                      />
                    }
                    eyebrow="ARCHITECTURE ADR-0004"
                    title="Zero LLM Tax Arithmetic"
                    description="The local model selects tools and workflow steps only. Every slab, cess, surcharge, and interest delta runs deterministically in Python Decimal."
                    specs={[
                      { label: "Precision", value: "Exact Decimal Rounding" },
                      { label: "Audit Trail", value: "SHA-256 Hash Chain" },
                      { label: "Verification", value: "ICAI Working-Paper Ready" },
                    ]}
                    footerNote="100% reproducible computation trace"
                    align="right"
                    side="bottom"
                  />
                </div>
              </BlurFade>

              {/* Single-Line Borderless Morphing Inspection Trigger (Sharma ITR-1 Live Breakdown) */}
              <BlurFade delay={0.19} duration={0.22} className="relative z-[10]">
                <div className="mt-3.5 max-w-[520px] sm:mt-4">
                  <SharmaAuditDialog
                    triggerVariant="strip"
                    compact={cubeSizePx < 130}
                    onRunSample={onRunSample}
                    onEnterWorkspace={onEnterWorkspace}
                  />
                </div>
              </BlurFade>

              {/* Borderless Architectural 3-Column Practice Proof Strip */}
              <BlurFade delay={0.22} duration={0.22}>
                <div className="mt-4 hidden grid-cols-3 gap-0 divide-x divide-[var(--niti-hairline)] border-t border-[var(--niti-hairline-strong)] pt-3.5 [@media(min-width:1280px)_and_(min-height:820px)]:grid">
                  {PRACTICE_PROOF_STRIP.map((proof, idx) => (
                    <div
                      key={proof.title}
                      className={
                        idx === 0
                          ? "pr-5"
                          : idx === 1
                            ? "px-5"
                            : "pl-5"
                      }
                    >
                      <p className="text-xs font-semibold text-[var(--niti-text-primary)]">
                        {proof.title}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[var(--niti-text-secondary)]">
                        {proof.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </BlurFade>
            </motion.div>

            {/* State 2: Clean SaaS Docked Telemetry Panel (Scrolls into view cleanly) */}
            {!prefersReducedMotion ? (
              <motion.div
                aria-hidden={!dockedActive}
                style={{ opacity: dockedOpacity, y: dockedY }}
                className={cn(
                  "absolute inset-x-0 top-1/2 -translate-y-1/2 will-change-[transform,opacity]",
                  dockedActive ? "pointer-events-auto" : "pointer-events-none",
                )}
              >
                <div className="flex flex-col gap-5 rounded-2xl border border-[var(--niti-dock-border)] bg-[var(--niti-dock-bg)] p-5 shadow-[var(--niti-specular-top),var(--niti-dock-shadow)] backdrop-blur-xl sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="flex items-center gap-2 text-xs font-medium text-[var(--accent-viridian)]">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            solveLocked
                              ? "bg-[var(--accent-viridian)]"
                              : "bg-[var(--accent-brass)]",
                          )}
                        />
                        <span>{phaseLabel}</span>
                      </p>
                      <h2 className="font-display-swiss mt-1.5 text-xl font-semibold tracking-[-0.02em] text-[var(--niti-text-primary)] sm:text-2xl">
                        Live Variance Calibration
                      </h2>
                    </div>

                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium",
                        solveLocked
                          ? "border-[var(--accent-viridian-border)] bg-[var(--accent-viridian-soft)] text-[var(--accent-viridian)]"
                          : "border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)] text-[var(--niti-text-secondary)]",
                      )}
                    >
                      {solveLocked ? "Cube unlocked" : "Synchronizing"}
                    </span>
                  </div>

                  {/* Clean Hairline-Separated SaaS Metric Readout */}
                  <div className="grid grid-cols-2 gap-6 border-y border-[var(--niti-hairline)] py-4 sm:py-5">
                    <div>
                      <p className="text-xs font-medium text-[var(--niti-text-secondary)]">
                        AIS interest variance
                      </p>
                      <p className="font-mono-tabular mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[var(--niti-text-primary)] sm:text-[28px]">
                        {formatCalloutAmount(telemetry.left)}
                      </p>
                      <p
                        className={cn(
                          "mt-1 text-[11px] font-medium",
                          solveLocked
                            ? "text-[var(--accent-viridian)]"
                            : "text-[var(--accent-brass)]",
                        )}
                      >
                        {solveLocked
                          ? "Flagged against Form 16"
                          : "Matching passbook"}
                      </p>
                    </div>

                    <div className="border-l border-[var(--niti-hairline)] pl-5 sm:pl-6">
                      <p className="text-xs font-medium text-[var(--niti-text-secondary)]">
                        Section 80C ceiling
                      </p>
                      <p className="font-mono-tabular mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[var(--niti-text-primary)] sm:text-[28px]">
                        {formatCalloutAmount(telemetry.right)}
                      </p>
                      <p
                        className={cn(
                          "mt-1 text-[11px] font-medium",
                          solveLocked
                            ? "text-[var(--accent-viridian)]"
                            : "text-[var(--niti-text-tertiary)]",
                        )}
                      >
                        {solveLocked
                          ? "Verified in Python Decimal"
                          : "Checking regime limits"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        className="sm:h-[34px] sm:px-3.5 sm:text-[13px]"
                        onClick={onEnterWorkspace}
                        rightIcon={
                          <ArrowRight
                            size={14}
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                        }
                      >
                        Open Workspace
                      </Button>

                      <SharmaAuditDialog
                        triggerVariant="inline"
                        onRunSample={onRunSample}
                        onEnterWorkspace={onEnterWorkspace}
                      />
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--niti-text-tertiary)]">
                      <ArrowDown size={12} strokeWidth={1.6} aria-hidden="true" />
                      <span>
                        {solveLocked
                          ? "Continue to Filing Reality"
                          : "Keep scrolling"}
                      </span>
                    </span>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </div>

          {/* Right Column: Scroll-Drawn CAD Isometric Wireframe + Single Persistent NitiCube */}
          <div className="relative flex flex-col items-center justify-center">
            {/* Single Persistent 3D NitiCube + Dead-Centered CAD Isometric Wireframe */}
            <motion.div
              style={
                prefersReducedMotion
                  ? undefined
                  : { y: cubeStageY, scale: cubeStageScale }
              }
              className="relative z-[1] flex w-full flex-col items-center"
            >
              {/* CAD Isometric Wireframe SVG aligned strictly to NitiCube scene box */}
              <div
                aria-hidden="true"
                style={{
                  height: `${Math.round(cubeSizePx * (cubeSizePx < 140 ? 1.4 : 1.46))}px`,
                }}
                className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-center"
              >
                <motion.svg
                  viewBox="0 0 440 440"
                  style={{
                    width: `${Math.round(cubeSizePx * 2.15)}px`,
                    height: `${Math.round(cubeSizePx * 2.15)}px`,
                    ...(prefersReducedMotion
                      ? { opacity: 0.28 }
                      : { opacity: wireframeGroupOpacity }),
                  }}
                  className="pointer-events-none max-w-none shrink-0"
                >
                  {/* 12 o'clock brass plumb-line */}
                  <motion.path
                    d="M 220 14 L 220 220"
                    fill="none"
                    stroke="var(--accent-brass)"
                    strokeWidth={1.5}
                    strokeLinecap="round"
                    style={
                      prefersReducedMotion
                        ? undefined
                        : { pathLength: plumbLength, opacity: plumbOpacity }
                    }
                  />

                  {/* 3 Rotated Isometric Hexagons converging on scroll */}
                  <motion.path
                    d={HEX_WIREFRAME}
                    fill="none"
                    stroke="var(--accent-brass)"
                    strokeWidth={1.5}
                    strokeLinejoin="round"
                    style={{
                      transformOrigin: "220px 220px",
                      ...(prefersReducedMotion
                        ? {}
                        : {
                            pathLength: hexLength,
                            rotate: hexRotateA,
                            scale: hexScale,
                          }),
                    }}
                  />
                  <motion.path
                    d={HEX_WIREFRAME}
                    fill="none"
                    stroke="var(--accent-brass)"
                    strokeWidth={1.15}
                    strokeOpacity={0.58}
                    strokeLinejoin="round"
                    style={{
                      transformOrigin: "220px 220px",
                      ...(prefersReducedMotion
                        ? {}
                        : {
                            pathLength: hexLength,
                            rotate: hexRotateB,
                            scale: hexScale,
                          }),
                    }}
                  />
                  <motion.path
                    d={HEX_WIREFRAME}
                    fill="none"
                    stroke="var(--accent-viridian)"
                    strokeWidth={1.1}
                    strokeOpacity={0.5}
                    strokeLinejoin="round"
                    style={{
                      transformOrigin: "220px 220px",
                      ...(prefersReducedMotion
                        ? {}
                        : {
                            pathLength: hexLength,
                            rotate: hexRotateC,
                            scale: hexScale,
                          }),
                    }}
                  />

                  {/* 2 Elliptical Orbital Tension Ribbons */}
                  <motion.path
                    d={ORBIT_ELLIPSE}
                    fill="none"
                    stroke="var(--accent-brass)"
                    strokeWidth={1.1}
                    style={{
                      transformOrigin: "220px 220px",
                      rotate: -30,
                      ...(prefersReducedMotion
                        ? { opacity: 0.2 }
                        : { pathLength: orbitLength, opacity: orbitOpacity }),
                    }}
                  />
                  <motion.path
                    d={ORBIT_ELLIPSE}
                    fill="none"
                    stroke="var(--accent-viridian)"
                    strokeWidth={1.1}
                    style={{
                      transformOrigin: "220px 220px",
                      rotate: 30,
                      ...(prefersReducedMotion
                        ? { opacity: 0.2 }
                        : { pathLength: orbitLength, opacity: orbitOpacity }),
                    }}
                  />

                  {/* Internal Cube Y-Axes & 3x3 Subdivisions */}
                  {ISO_AXES.map((d) => (
                    <motion.path
                      key={d}
                      d={d}
                      fill="none"
                      stroke="var(--accent-brass)"
                      strokeWidth={1.35}
                      strokeOpacity={0.7}
                      strokeLinecap="round"
                      style={
                        prefersReducedMotion ? undefined : { pathLength: gridLength }
                      }
                    />
                  ))}
                  {ISO_GRID.map((d) => (
                    <motion.path
                      key={d}
                      d={d}
                      fill="none"
                      stroke="var(--accent-brass)"
                      strokeWidth={0.8}
                      strokeOpacity={0.34}
                      style={
                        prefersReducedMotion ? undefined : { pathLength: gridLength }
                      }
                    />
                  ))}

                  {/* Brass Lock Flash on Cube Solve Completion */}
                  {!prefersReducedMotion ? (
                    <motion.path
                      d={HEX_FLASH}
                      fill="none"
                      stroke="var(--accent-viridian)"
                      strokeWidth={2}
                      strokeLinejoin="round"
                      style={{
                        transformOrigin: "220px 220px",
                        opacity: lockFlashOpacity,
                        scale: lockFlashScale,
                      }}
                    />
                  ) : null}
                </motion.svg>
              </div>

              <NitiCube
                variant="hero"
                sizePx={cubeSizePx}
                interactive
                showControls
                scrollSolveProgress={
                  prefersReducedMotion ? undefined : cubeSolveProgress
                }
                state={cubeState}
                paused={cubePaused}
              />

              {!solveLocked && !prefersReducedMotion ? (
                <button
                  type="button"
                  onClick={handleJumpToLock}
                  className="font-mono-tabular mt-2.5 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)]/95 px-3 py-1 text-[10.5px] text-[var(--niti-text-secondary)] transition-[transform,color,border-color] duration-150 hover:border-[var(--accent-brass-border)] hover:text-[var(--niti-text-primary)] active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none sm:text-[11px]"
                >
                  <ArrowDown size={11} strokeWidth={1.6} aria-hidden="true" />
                  <span>Scroll runway to solve · Click to lock cube</span>
                </button>
              ) : null}
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
