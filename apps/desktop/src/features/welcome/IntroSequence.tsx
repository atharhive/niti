import { MotionConfig, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { NitiCube, type CubeAgentState } from "../../entities/cube";
import { smoothEase, snappySpring } from "../../shared/motion";
import { Kbd } from "../../shared/ui";

export interface IntroSequenceProps {
  onComplete: () => void;
  forcePlay?: boolean;
  cubeState?: CubeAgentState;
  cubePaused?: boolean;
}

const TELEMETRY_ROWS = [
  {
    id: "r1",
    topPct: "16%",
    driftX: [-16, 18] as const,
    accentIdx: 1,
    items: ["FY 2025-26", "FORM 16B", "SEC 80C", "₹1,50,000"],
  },
  {
    id: "r2",
    topPct: "31%",
    driftX: [18, -14] as const,
    accentIdx: 1,
    items: ["AIS / TIS", "₹14,200", "SEC 80TTA", "SAVINGS INTEREST"],
  },
  {
    id: "r3",
    topPct: "69%",
    driftX: [-14, 16] as const,
    accentIdx: 0,
    items: ["OLD vs NEW", "SEC 115BAC", "234B / 234C", "DECIMAL ENGINE"],
  },
  {
    id: "r4",
    topPct: "84%",
    driftX: [14, -18] as const,
    accentIdx: 0,
    items: ["SHA-256", "PARTNER GATE", "MAILDIR OUTBOX", "ICAI READY"],
  },
] as const;

const CENTER_KNOT_PATH =
  "M 170 0 L 170 120 C 170 90, 268 88, 264 170 C 260 248, 76 252, 72 170 C 68 86, 256 82, 250 172 C 244 234, 108 238, 114 168 C 120 112, 220 118, 204 172 C 192 206, 148 202, 170 170";

function IntroStage({
  onComplete,
  forcePlay = false,
  cubeState = "idle",
  cubePaused = false,
}: IntroSequenceProps) {
  const osReducedMotion = Boolean(useReducedMotion());
  const skipImmediately = !forcePlay && osReducedMotion;
  const [phase, setPhase] = useState<"drop" | "materialize" | "handoff">(
    "drop",
  );

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const completedRef = useRef(false);
  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  }, []);

  useEffect(() => {
    completedRef.current = false;

    if (skipImmediately) {
      finishIntro();
      return undefined;
    }

    const tMaterialize = setTimeout(() => setPhase("materialize"), 840);
    const tHandoff = setTimeout(() => setPhase("handoff"), 2250);
    const tComplete = setTimeout(finishIntro, 2840);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        finishIntro();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(tMaterialize);
      clearTimeout(tHandoff);
      clearTimeout(tComplete);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [finishIntro, forcePlay, skipImmediately]);

  if (skipImmediately) {
    return null;
  }

  const telemetryVisible = phase !== "handoff";

  return (
    <motion.div
      key="niti-intro-sequence"
      role="region"
      aria-label="Niti workstation opening sequence"
      initial={{ opacity: 1 }}
      animate={{ opacity: phase === "handoff" ? 0 : 1 }}
      transition={{ duration: 0.56, ease: smoothEase }}
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center overflow-hidden bg-[var(--niti-canvas)] bg-[image:var(--niti-ambient-glow)] text-[var(--niti-text-primary)]"
    >
      <div
        aria-hidden="true"
        className="niti-anodized-noise fixed inset-0 z-0"
      />
      <div
        aria-hidden="true"
        className="niti-archival-grid fixed inset-0 z-0"
      />

      {/* Quiet Skip Intro Control */}
      <div className="fixed top-4 right-5 z-[10] flex items-center gap-2">
        <button
          type="button"
          onClick={finishIntro}
          className="font-mono-tabular inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)]/90 px-3 py-1.5 text-[11px] text-[var(--niti-text-secondary)] backdrop-blur-md transition-colors hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none"
        >
          <span>Skip intro</span>
          <Kbd>Esc</Kbd>
        </button>
      </div>

      {/* Documentary Tax Telemetry Field */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: telemetryVisible ? 1 : 0 }}
        transition={{ duration: 0.45, ease: smoothEase }}
        className="pointer-events-none fixed inset-0 z-[1]"
      >
        {TELEMETRY_ROWS.map((row, idx) => (
          <motion.div
            key={row.id}
            style={{ top: row.topPct }}
            initial={{ x: row.driftX[0], opacity: 0.16 }}
            animate={{
              x: row.driftX[1],
              opacity: phase === "materialize" ? [0.28, 0.48, 0.24] : 0.34,
            }}
            transition={{
              duration: 2.2,
              delay: idx * 0.06,
              ease: smoothEase,
            }}
            className="font-mono-tabular absolute right-6 left-6 flex items-center justify-between gap-6 border-b border-[var(--niti-hairline-strong)] pb-1.5 text-[11px] tracking-[0.08em] text-[var(--niti-text-secondary)] select-none sm:right-12 sm:left-12"
          >
            {row.items.map((tag, itemIdx) => (
              <span
                key={tag}
                className={
                  itemIdx === row.accentIdx
                    ? "whitespace-nowrap text-[var(--accent-viridian)]"
                    : "whitespace-nowrap opacity-75"
                }
              >
                {tag}
              </span>
            ))}
          </motion.div>
        ))}
      </motion.div>

      {/* 12 O'Clock Brass Thread Drop Line (Top Center y=0 -> Viewport Center) */}
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 8 400"
        preserveAspectRatio="none"
        animate={{ opacity: phase === "drop" ? 0.95 : 0 }}
        transition={{ duration: 0.38, ease: smoothEase }}
        className="pointer-events-none fixed top-0 left-1/2 z-[2] h-[50vh] w-[8px] -translate-x-1/2"
      >
        <motion.path
          d="M 4 0 L 4 400"
          fill="none"
          stroke="var(--accent-brass)"
          strokeWidth={6}
          strokeOpacity={0.2}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        />
        <motion.path
          d="M 4 0 L 4 400"
          fill="none"
          stroke="var(--accent-brass)"
          strokeWidth={2.2}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        />
      </motion.svg>

      {/* Dead-Center Organic Brass Knot -> Condenses Into Cube */}
      <div className="pointer-events-none fixed inset-0 z-[2] flex items-center justify-center">
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 340 340"
          initial={{ opacity: 0.96, scale: 1 }}
          animate={{
            opacity: phase === "drop" ? 0.96 : 0,
            scale: phase === "drop" ? 1 : 0.28,
          }}
          transition={{ duration: 0.42, ease: smoothEase }}
          className="h-[340px] w-[340px] overflow-visible"
        >
          <motion.path
            d={CENTER_KNOT_PATH}
            fill="none"
            stroke="var(--accent-brass)"
            strokeWidth={7}
            strokeOpacity={0.18}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{
              duration: 0.62,
              delay: 0.2,
              ease: [0.22, 1, 0.36, 1],
            }}
          />
          <motion.path
            d={CENTER_KNOT_PATH}
            fill="none"
            stroke="var(--accent-brass)"
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{
              duration: 0.62,
              delay: 0.2,
              ease: [0.22, 1, 0.36, 1],
            }}
          />
        </motion.svg>
      </div>

      {/* Center Knot-to-Cube Materialization & Rapid 3-Step Solve */}
      <div className="relative z-[3] flex flex-col items-center justify-center">
        {phase !== "drop" ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.72, filter: "blur(8px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            transition={{
              opacity: { duration: 0.36, ease: smoothEase },
              scale: snappySpring,
              filter: { duration: 0.42, ease: smoothEase },
            }}
            className="relative flex flex-col items-center"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-4 h-56 w-56 rounded-full bg-[var(--accent-viridian-soft)] blur-3xl"
            />
            <NitiCube
              variant="hero"
              sizePx={196}
              interactive={false}
              showControls={false}
              initialSequence="intro-solve"
              state={cubeState}
              paused={cubePaused}
            />

            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.16, ease: smoothEase }}
              className="font-mono-tabular mt-6 inline-flex items-center gap-2 rounded-full border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)]/85 px-3 py-1 text-[11px] tracking-[0.08em] uppercase text-[var(--niti-text-primary)] backdrop-blur-sm"
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-[var(--accent-viridian)]"
              />
              <span>Deterministic CA Engine · Calibrated</span>
            </motion.p>
          </motion.div>
        ) : null}
      </div>
    </motion.div>
  );
}

export function IntroSequence(props: IntroSequenceProps) {
  if (props.forcePlay) {
    return (
      <MotionConfig reducedMotion="never">
        <IntroStage {...props} />
      </MotionConfig>
    );
  }
  return <IntroStage {...props} />;
}
