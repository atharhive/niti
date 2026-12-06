import { ArrowRight, Moon, Sun } from "lucide-react";
import { motion, useReducedMotion, useScroll, useSpring } from "motion/react";
import { useRef } from "react";
import { NitiCube, type CubeAgentState } from "../../entities/cube";
import type { ThemeMode } from "../../shared/layout/theme";
import { ScrollTextReveal, smoothTransition } from "../../shared/motion";
import {
  AccordionOS,
  AnimatedBeamPipeline,
  BlurFade,
  Button,
  InteractiveGridBackground,
  ProgressiveBlur,
  SpotlightCard,
} from "../../shared/ui";
import { BentoShowcase } from "./components/BentoShowcase";
import { DockingBlueprintRunway } from "./components/DockingBlueprintRunway";
import { ReconciliationCompare } from "./components/ReconciliationCompare";

export interface WelcomePageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onEnterWorkspace: () => void;
  onRunSample?: () => void;
  cubeState?: CubeAgentState;
  cubePaused?: boolean;
}

export function WelcomePage({
  theme,
  onToggleTheme,
  onEnterWorkspace,
  onRunSample,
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

  function scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <motion.div
      key="niti-welcome-page"
      initial={{ opacity: 0.001 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={smoothTransition}
      className="relative flex h-screen w-full flex-col overflow-hidden bg-[var(--niti-canvas)] bg-[image:var(--niti-ambient-glow)] text-[var(--niti-text-primary)]"
    >
      <div
        aria-hidden="true"
        className="niti-anodized-noise fixed inset-0 z-0"
      />
      <InteractiveGridBackground intensity="hero" />

      {/* Sticky Showcase Header (56px, isolated above scrollRef for exact 0px runway calibration) */}
      <header className="relative z-[var(--z-popover)] h-14 shrink-0 border-b border-[var(--niti-hairline)] bg-[var(--niti-canvas)]/86 backdrop-blur-md">
        <div className="mx-auto flex h-full w-full max-w-[1160px] items-center justify-between gap-4 px-5 sm:px-8">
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
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-[var(--niti-text-secondary)] transition-[transform,background-color,color] duration-150 hover:bg-[var(--niti-btn-secondary-bg)] hover:text-[var(--niti-text-primary)] active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none"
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

        {/* Smooth Scroll Progress Rail */}
        <motion.div
          aria-hidden="true"
          style={{ scaleX: prefersReducedMotion ? 1 : scaleX }}
          className="h-[1.5px] w-full origin-left bg-[var(--niti-accent)]"
        />
      </header>

      {/* Main Scroll Viewport */}
      <div
        ref={scrollRef}
        className="niti-scrollbar relative z-[1] flex-1 overflow-x-clip overflow-y-auto"
      >
        {/* Chapter 0: Seamless Docking Blueprint Intro Runway */}
        <DockingBlueprintRunway
          scrollContainerRef={scrollRef}
          theme={theme}
          onEnterWorkspace={onEnterWorkspace}
          onRunSample={onRunSample}
          cubeState={cubeState}
          cubePaused={cubePaused}
        />

        <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-20 px-5 pb-28 sm:px-8">
          {/* Chapter 2: Scroll-Revealed Problem Thesis + AccordionOS Checkpoint Stage */}
          <section className="border-y border-[var(--niti-hairline)] py-16">
            <BlurFade inView delay={0} duration={0.2}>
              <p className="font-mono-tabular mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--accent-viridian-border)] bg-[var(--accent-viridian-soft)] px-2.5 py-0.5 text-[10px] tracking-[0.06em] uppercase text-[var(--accent-viridian)]">
                01 / FILING REALITY
              </p>
            </BlurFade>

            <ScrollTextReveal
              containerRef={scrollRef}
              text="Every rupee checked before the portal sees it. Zero client PDFs leave your desk, and the model never guesses tax arithmetic."
              highlightWords={["checked", "Zero", "arithmetic"]}
            />

            <AccordionOS className="mt-12" />
          </section>

          {/* Chapter 3: Live CA Workflow Pipeline */}
          <section id="welcome-pipeline" className="scroll-mt-10">
            <BlurFade inView delay={0.02} duration={0.22}>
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
                    Part B TDS schedules, ITD Annual Information Statements,
                    bank passbook credits, and local Maildir notes flow through
                    sandboxed parsers into Section 115BAC comparison workbooks
                    before reaching the partner review desk.
                  </p>
                </div>
                <span className="font-mono-tabular text-xs text-[var(--niti-text-tertiary)]">
                  FY 2025-26 · AY 2026-27
                </span>
              </div>
            </BlurFade>

            <AnimatedBeamPipeline />
          </section>

          {/* Chapter 4: Interactive Reconciliation Compare & CA Bento Grid */}
          <section id="welcome-reconcile" className="scroll-mt-10">
            <BlurFade inView delay={0.02} duration={0.22}>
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
                  sign-off, and retain ICAI-ready working papers with
                  cryptographic provenance.
                </p>
              </div>
            </BlurFade>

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
              <span className="font-mono-tabular">
                Python Decimal · SHA-256 Audited
              </span>
            </footer>
          </section>
        </div>
      </div>

      {/* Bottom Viewport Progressive Optical Edge Blur Scrim */}
      <ProgressiveBlur direction="bottom" heightClassName="h-7 sm:h-12" />
    </motion.div>
  );
}
