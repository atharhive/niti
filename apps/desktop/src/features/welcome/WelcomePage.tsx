import {
  ArrowRight,
  FileSpreadsheet,
  Lock,
  Moon,
  RotateCcw,
  Sun,
} from "lucide-react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { useRef } from "react";
import { NitiCube, type CubeAgentState } from "../../entities/cube";
import type { ThemeMode } from "../../shared/layout/theme";
import { ScrollTextReveal, smoothTransition } from "../../shared/motion";
import {
  AccordionOS,
  AnimatedBeamPipeline,
  Button,
  SpotlightCard,
} from "../../shared/ui";
import { BentoShowcase } from "./components/BentoShowcase";
import { ReconciliationCompare } from "./components/ReconciliationCompare";

export interface WelcomePageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onEnterWorkspace: () => void;
  onRunSample?: () => void;
  onReplayIntro?: () => void;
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

export function WelcomePage({
  theme,
  onToggleTheme,
  onEnterWorkspace,
  onRunSample,
  onReplayIntro,
  cubeState = "idle",
  cubePaused = false,
}: WelcomePageProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const isObsidian = theme === "obsidian";

  const { scrollYProgress } = useScroll({ container: scrollRef });
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 280,
    damping: 32,
    restDelta: 0.001,
  });

  const cubeParallaxY = useTransform(scrollYProgress, [0, 0.35], [0, -44]);
  const cubeParallaxScale = useTransform(
    scrollYProgress,
    [0, 0.35],
    [1, 0.94],
  );

  function scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function heroRevealProps(step: number) {
    if (prefersReducedMotion) {
      return {};
    }
    return {
      initial: { opacity: 0, y: 12 },
      animate: { opacity: 1, y: 0 },
      transition: { duration: 0.44, delay: step * 0.065, ease: [0.22, 1, 0.36, 1] as const },
    };
  }

  return (
    <motion.div
      ref={scrollRef}
      key="niti-welcome-page"
      initial={{ opacity: 0.001 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={smoothTransition}
      className="niti-scrollbar relative h-screen w-full overflow-x-hidden overflow-y-auto bg-[var(--niti-canvas)] bg-[image:var(--niti-ambient-glow)] text-[var(--niti-text-primary)]"
    >
      <div
        aria-hidden="true"
        className="niti-anodized-noise fixed inset-0 z-0"
      />
      <div
        aria-hidden="true"
        className="niti-archival-grid fixed inset-0 z-0"
      />

      {/* Sticky Showcase Header (56px) */}
      <header className="sticky top-0 z-[var(--z-popover)] h-14 border-b border-[var(--niti-hairline)] bg-[var(--niti-canvas)]/82 backdrop-blur-md">
        <div className="mx-auto flex h-full w-full max-w-[1160px] items-center justify-between gap-4 px-6 sm:px-8">
          <div className="flex items-center gap-2.5">
            <NitiCube
              variant="docked"
              sizePx={24}
              state={cubeState}
              paused={cubePaused}
            />
            <span className="text-sm font-semibold tracking-[-0.02em] text-[var(--niti-text-primary)]">
              Niti
            </span>
            <span className="font-mono-tabular hidden text-[11px] text-[var(--niti-text-tertiary)] sm:inline">
              · Local CA Workstation
            </span>
          </div>

          <nav
            aria-label="Product overview sections"
            className="hidden items-center gap-6 text-xs text-[var(--niti-text-secondary)] md:flex"
          >
            <button
              type="button"
              onClick={() => scrollToSection("welcome-pipeline")}
              className="cursor-pointer transition-colors hover:text-[var(--niti-text-primary)]"
            >
              Pipeline
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("welcome-reconcile")}
              className="cursor-pointer transition-colors hover:text-[var(--niti-text-primary)]"
            >
              Reconcile
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("welcome-governance")}
              className="cursor-pointer transition-colors hover:text-[var(--niti-text-primary)]"
            >
              Governance
            </button>
          </nav>

          <div className="flex items-center gap-2">
            {onReplayIntro ? (
              <button
                type="button"
                onClick={onReplayIntro}
                className="font-mono-tabular inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)] px-3 text-[11px] text-[var(--niti-text-secondary)] transition-colors hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none"
              >
                <RotateCcw size={11} strokeWidth={1.5} aria-hidden="true" />
                <span>Replay intro</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                isObsidian
                  ? "Switch to Warm Stone light theme"
                  : "Switch to Obsidian dark theme"
              }
              title={
                isObsidian ? "Warm Stone (Daytime)" : "Obsidian Graphite (Dark)"
              }
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-[var(--niti-text-secondary)] transition-colors duration-150 hover:bg-[var(--niti-btn-secondary-bg)] hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none"
            >
              {isObsidian ? (
                <Sun size={15} strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <Moon size={15} strokeWidth={1.5} aria-hidden="true" />
              )}
            </button>

            <Button
              variant="primary"
              size="sm"
              onClick={onEnterWorkspace}
              rightIcon={
                <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
              }
            >
              Open Workspace
            </Button>
          </div>
        </div>

        {/* Scroll Progress Bar */}
        <motion.div
          aria-hidden="true"
          style={{ scaleX }}
          className="h-[1.5px] w-full origin-left bg-[var(--niti-accent)]"
        />
      </header>

      <div className="relative z-[1] mx-auto flex w-full max-w-[1160px] flex-col gap-20 px-6 pb-24 sm:px-8">
        {/* Chapter 1: Hero Stage */}
        <section className="grid min-h-[86vh] grid-cols-1 items-center gap-12 py-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <motion.p
              {...heroRevealProps(0)}
              className="font-mono-tabular inline-flex items-center gap-2 text-[11px] tracking-[0.06em] uppercase text-[var(--accent-viridian)]"
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-[var(--accent-viridian)]"
              />
              <span>00 / LOCAL CA WORKSTATION</span>
            </motion.p>

            <motion.h1
              {...heroRevealProps(1)}
              className="font-display-swiss mt-4 max-w-[16ch] text-[38px] text-[var(--niti-text-primary)] sm:text-[54px]"
            >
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
              <span className="relative inline-block pb-2 font-bold tracking-[-0.03em] text-[var(--accent-viridian)]">
                Chartered Accountants.
                <svg
                  aria-hidden="true"
                  viewBox="0 0 320 5"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute right-0 bottom-0 left-0 h-[5px] w-full overflow-visible"
                >
                  <motion.path
                    d="M 1 2.5 Q 160 4.5 319 2.5"
                    fill="none"
                    stroke="var(--accent-brass)"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    initial={{ pathLength: prefersReducedMotion ? 1 : 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{
                      duration: 0.72,
                      delay: prefersReducedMotion ? 0 : 0.34,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                </svg>
              </span>
            </motion.h1>

            <motion.p
              {...heroRevealProps(2)}
              className="mt-5 max-w-[54ch] text-[15px] leading-[1.65] text-[var(--niti-text-secondary)]"
            >
              Cross-verify Form 16 Part B against AIS/TIS statements and savings
              passbooks, generate Old vs. New regime Excel computations, and
              execute Tally ledger flows on your desk without a single client
              byte leaving the firm.
            </motion.p>

            <motion.div
              {...heroRevealProps(3)}
              className="mt-7 flex flex-wrap items-center gap-3"
            >
              <Button
                variant="primary"
                onClick={onEnterWorkspace}
                rightIcon={
                  <ArrowRight size={15} strokeWidth={1.5} aria-hidden="true" />
                }
              >
                Open Workspace
              </Button>

              {onRunSample ? (
                <Button
                  variant="secondary"
                  onClick={onRunSample}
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
            </motion.div>

            <motion.div {...heroRevealProps(4)}>
              <div className="font-mono-tabular mt-6 inline-flex flex-wrap items-center gap-2 rounded-full border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-3.5 py-1.5 text-[11px] text-[var(--niti-text-secondary)]">
                <Lock
                  size={12}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="text-[var(--accent-viridian)]"
                />
                <span>
                  100% Offline · Deterministic Python · Local Ollama
                </span>
              </div>

              {/* Borderless Architectural 3-Column Practice Proof Strip */}
              <div className="mt-8 grid grid-cols-1 gap-5 border-t border-[var(--niti-hairline-strong)] pt-6 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-[var(--niti-hairline)]">
                {PRACTICE_PROOF_STRIP.map((proof, idx) => (
                  <div
                    key={proof.title}
                    className={
                      idx === 0
                        ? "sm:pr-5"
                        : idx === 1
                          ? "sm:px-5"
                          : "sm:pl-5"
                    }
                  >
                    <p className="text-xs font-semibold text-[var(--niti-text-primary)]">
                      {proof.title}
                    </p>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--niti-text-secondary)]">
                      {proof.detail}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>

          <motion.div
            {...heroRevealProps(4)}
            className="relative flex flex-col items-center justify-center"
          >
            <div
              aria-hidden="true"
              className="niti-drafting-grid pointer-events-none absolute inset-0"
            />
            <motion.div
              style={
                prefersReducedMotion
                  ? undefined
                  : { y: cubeParallaxY, scale: cubeParallaxScale }
              }
              className="relative z-[1]"
            >
              <NitiCube
                variant="hero"
                sizePx={204}
                interactive
                showControls
                state={cubeState}
                paused={cubePaused}
              />
            </motion.div>
          </motion.div>
        </section>

        {/* Chapter 2: Scroll-Revealed Problem Thesis + AccordionOS Checkpoint Stage */}
        <section className="border-y border-[var(--niti-hairline)] py-16">
          <p className="font-mono-tabular mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--accent-viridian-border)] bg-[var(--accent-viridian-soft)] px-2.5 py-0.5 text-[10px] tracking-[0.06em] uppercase text-[var(--accent-viridian)]">
            01 / FILING REALITY
          </p>
          <ScrollTextReveal
            containerRef={scrollRef}
            text="Every rupee checked before the portal sees it. Zero client PDFs leave your desk, and the model never guesses tax arithmetic."
            highlightWords={["checked", "Zero", "arithmetic"]}
          />

          <AccordionOS className="mt-12" />
        </section>

        {/* Chapter 3: Live CA Workflow Pipeline */}
        <section id="welcome-pipeline" className="scroll-mt-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono-tabular inline-flex items-center gap-2 rounded-full border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-2.5 py-0.5 text-[10px] tracking-[0.06em] uppercase text-[var(--accent-brass)]">
                02 / DETERMINISTIC PIPELINE
              </p>
              <h2 className="font-display-swiss mt-2.5 text-[32px] text-[var(--niti-text-primary)] sm:text-[38px]">
                <span className="font-normal text-[var(--niti-text-secondary)]">
                  Four local inputs,{" "}
                </span>
                <span className="relative inline-block pb-0.5 font-bold text-[var(--accent-viridian)] after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:rounded-full after:bg-[var(--accent-brass)]">
                  one verified ledger.
                </span>
              </h2>
              <p className="mt-2.5 max-w-[66ch] text-xs leading-relaxed text-[var(--niti-text-secondary)]">
                Part B TDS schedules, ITD Annual Information Statements, bank
                passbook credits, and local Maildir notes flow through
                sandboxed parsers into Section 115BAC comparison workbooks
                before reaching the partner review desk.
              </p>
            </div>
            <span className="font-mono-tabular text-xs text-[var(--niti-text-tertiary)]">
              FY 2025-26 · AY 2026-27
            </span>
          </div>

          <AnimatedBeamPipeline />
        </section>

        {/* Chapter 4: Interactive Reconciliation Compare & CA Bento Grid */}
        <section id="welcome-reconcile" className="scroll-mt-20">
          <div className="mb-8">
            <p className="font-mono-tabular text-[11px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
              03 / BUILT FOR PRACTICE
            </p>
            <h2 className="font-display-swiss mt-2 text-[32px] text-[var(--niti-text-primary)] sm:text-[38px]">
              <span className="font-normal text-[var(--niti-text-secondary)]">
                Catch{" "}
              </span>
              <span className="relative inline-block pb-0.5 font-bold text-[var(--niti-text-primary)] after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:rounded-full after:bg-[var(--niti-highlight-amber)]">
                interest gaps
              </span>
              <span className="font-normal text-[var(--niti-text-secondary)]">
                {" "}
                before notices arrive.
              </span>
            </h2>
            <p className="mt-2.5 max-w-[68ch] text-xs leading-relaxed text-[var(--niti-text-secondary)]">
              Audit Section 80C, 80D, and 80TTA limits against bank savings
              interest variances, hold Maildir follow-up notices at partner
              sign-off, and retain ICAI-ready working papers with cryptographic
              provenance.
            </p>
          </div>

          <ReconciliationCompare />

          <div className="mt-8">
            <BentoShowcase />
          </div>
        </section>

        {/* Chapter 5: Closing Architectural CTA Band */}
        <section>
          <SpotlightCard
            registrationTicks
            className="flex flex-col items-start justify-between gap-6 px-6 py-8 sm:flex-row sm:items-center sm:px-8"
          >
            <div>
              <p className="font-mono-tabular text-[11px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                04 / WORKBENCH READY
              </p>
              <h2 className="font-display-swiss mt-2 text-[30px] text-[var(--niti-text-primary)] sm:text-[36px]">
                <span className="font-normal text-[var(--niti-text-secondary)]">
                  Ready for{" "}
                </span>
                <span className="relative inline-block pb-0.5 font-bold text-[var(--niti-text-primary)] after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:rounded-full after:bg-[var(--niti-accent)]">
                  AY 2026-27
                </span>
                <span className="font-bold text-[var(--niti-text-primary)]">
                  {" "}
                  filing season?
                </span>
              </h2>
            </div>

            <Button
              variant="primary"
              onClick={onEnterWorkspace}
              rightIcon={
                <ArrowRight size={15} strokeWidth={1.5} aria-hidden="true" />
              }
            >
              Launch CA Workbench
            </Button>
          </SpotlightCard>

          <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--niti-hairline)] pt-4 text-[11px] text-[var(--niti-text-tertiary)]">
            <span className="font-mono-tabular">
              Niti · Local CA Workstation · Zero Cloud Egress
            </span>
            {onReplayIntro ? (
              <button
                type="button"
                onClick={onReplayIntro}
                className="font-mono-tabular inline-flex cursor-pointer items-center gap-1.5 text-[var(--niti-text-secondary)] transition-colors hover:text-[var(--niti-text-primary)] focus-visible:outline-none"
              >
                <RotateCcw size={11} strokeWidth={1.5} aria-hidden="true" />
                <span>Replay intro</span>
              </button>
            ) : null}
          </footer>
        </section>
      </div>
    </motion.div>
  );
}
