import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { motionValue } from "motion/react";
import { describe, expect, it, vi } from "vitest";
import { MotionProvider } from "../../shared/motion";
import {
  NitiCube,
  deriveCubeAgentState,
  useCubeAgentState,
} from "./index";

describe("entities/cube", () => {
  it("renders 27 cubies and 54 outer pastel ceramic stickers in both hero and docked variants", () => {
    const { container, rerender } = render(
      <MotionProvider>
        <NitiCube variant="hero" state="idle" />
      </MotionProvider>,
    );

    const heroScene = container.querySelector(".niti-cube-scene");
    expect(heroScene?.getAttribute("data-variant")).toBe("hero");
    expect(heroScene?.getAttribute("data-state")).toBe("idle");
    expect(container.querySelectorAll(".niti-cubie")).toHaveLength(27);
    expect(container.querySelectorAll(".niti-cubie-face")).toHaveLength(162);
    expect(container.querySelectorAll(".niti-sticker")).toHaveLength(54);

    // Scramble / Solve / Reset utility buttons exist on hero
    fireEvent.click(screen.getByRole("button", { name: "Scramble" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    rerender(
      <MotionProvider>
        <NitiCube variant="docked" state="approval" paused />
      </MotionProvider>,
    );

    const docked = screen.getByLabelText("Niti 3D Cube: Approval Required");
    expect(docked.getAttribute("data-variant")).toBe("docked");
    expect(docked.getAttribute("data-state")).toBe("approval");
    expect(docked.getAttribute("data-paused")).toBe("true");
  });

  it("supports sticker pointer swipe and stage orbit pointer lifecycle", () => {
    const originalPointerEvent = globalThis.PointerEvent;
    class TestPointerEvent extends MouseEvent {
      readonly pointerId: number;
      constructor(
        type: string,
        params: MouseEventInit & { pointerId?: number } = {},
      ) {
        super(type, params);
        this.pointerId = params.pointerId ?? 1;
      }
    }
    globalThis.PointerEvent =
      TestPointerEvent as unknown as typeof PointerEvent;

    try {
      const { container } = render(
        <MotionProvider>
          <NitiCube variant="hero" state="idle" />
        </MotionProvider>,
      );

      const stage = container.querySelector(".niti-cube-scene")!;
      const frontSticker = container.querySelector(
        '.niti-sticker[data-sticker="front"]',
      )!;

      fireEvent.pointerDown(frontSticker, {
        button: 0,
        clientX: 100,
        clientY: 100,
        pointerId: 1,
      });
      fireEvent.pointerMove(stage, {
        clientX: 145,
        clientY: 100,
        pointerId: 1,
      });
      expect(container.querySelector(".niti-slice-pivot")).not.toBeNull();
      fireEvent.pointerUp(stage, { pointerId: 1 });
    } finally {
      globalThis.PointerEvent = originalPointerEvent;
    }
  });

  it("derives deterministic cube states from agent/approval/event inputs", () => {
    expect(
      deriveCubeAgentState({ busy: false, approvalsCount: 0, events: [] }),
    ).toBe("idle");

    expect(
      deriveCubeAgentState({ busy: true, approvalsCount: 0, events: [] }),
    ).toBe("working");

    expect(
      deriveCubeAgentState({ busy: true, approvalsCount: 1, events: [] }),
    ).toBe("approval");

    expect(
      deriveCubeAgentState({
        busy: false,
        approvalsCount: 0,
        events: [
          {
            kind: "error",
            step: 1,
            title: "Failed",
            detail: null,
            ts: "2026-12-06T00:00:00Z",
          },
        ],
      }),
    ).toBe("error");

    expect(
      deriveCubeAgentState({
        busy: false,
        approvalsCount: 0,
        events: [
          {
            kind: "job_done",
            step: 2,
            title: "Done",
            detail: null,
            ts: "2026-12-06T00:00:00Z",
          },
        ],
      }),
    ).toBe("verified");
  });

  it("returns live state and visibility pause flag from useCubeAgentState", () => {
    const { result } = renderHook(() =>
      useCubeAgentState({
        busy: true,
        approvalsCount: 0,
        events: [],
      }),
    );

    expect(result.current.state).toBe("working");
    expect(result.current.paused).toBe(false);
  });

  it("initializes synchronously in 3-move scramble and executes 180ms inverse solve when introSolveSequence is true", () => {
    vi.useFakeTimers();
    try {
      const onSolveComplete = vi.fn();
      const { container } = render(
        <MotionProvider>
          <NitiCube
            variant="hero"
            introSolveSequence
            onIntroSolveComplete={onSolveComplete}
          />
        </MotionProvider>,
      );

      const scene = container.querySelector(".niti-cube-scene")!;
      expect(scene.getAttribute("data-intro-solve")).toBe("true");
      expect(scene.getAttribute("data-interactive")).toBe("false");
      expect(scene.getAttribute("data-solved")).toBe("false");
      expect(screen.queryByRole("button", { name: "Scramble" })).toBeNull();

      // Holds scrambled during initial 120ms settle window
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(scene.getAttribute("data-solved")).toBe("false");
      expect(onSolveComplete).not.toHaveBeenCalled();

      // Executes F, U', R' at 180ms each (+ 45ms inter-move beats) -> 100% solved
      act(() => {
        vi.advanceTimersByTime(900);
      });
      expect(scene.getAttribute("data-solved")).toBe("true");
      expect(onSolveComplete).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it("ignores external agentState transitions (approval/working/verified) during and after introSolveSequence", () => {
    vi.useFakeTimers();
    try {
      const onSolveComplete = vi.fn();
      const { container, rerender } = render(
        <MotionProvider>
          <NitiCube
            variant="hero"
            introSolveSequence
            state="idle"
            onIntroSolveComplete={onSolveComplete}
          />
        </MotionProvider>,
      );

      const scene = container.querySelector(".niti-cube-scene")!;
      expect(scene.getAttribute("data-solved")).toBe("false");

      // Mid-solve: external state changes to "approval" then "working" then "verified"
      act(() => {
        vi.advanceTimersByTime(320);
      });
      rerender(
        <MotionProvider>
          <NitiCube
            variant="hero"
            introSolveSequence
            state="approval"
            onIntroSolveComplete={onSolveComplete}
          />
        </MotionProvider>,
      );
      act(() => {
        vi.advanceTimersByTime(150);
      });
      rerender(
        <MotionProvider>
          <NitiCube
            variant="hero"
            introSolveSequence
            state="working"
            onIntroSolveComplete={onSolveComplete}
          />
        </MotionProvider>,
      );
      act(() => {
        vi.advanceTimersByTime(150);
      });
      rerender(
        <MotionProvider>
          <NitiCube
            variant="hero"
            introSolveSequence
            state="verified"
            onIntroSolveComplete={onSolveComplete}
          />
        </MotionProvider>,
      );

      // Finish solve + wait extra 1200ms: must stay 100% solved without re-scrambling
      act(() => {
        vi.advanceTimersByTime(1600);
      });
      expect(scene.getAttribute("data-solved")).toBe("true");
      expect(container.querySelector(".niti-slice-pivot")).toBeNull();
      expect(onSolveComplete).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it("synchronizes 3-move solve bidirectionally with scrollSolveProgress and unlocks interactive controls without remounting", () => {
    const progress = motionValue(0);
    const { container } = render(
      <MotionProvider>
        <NitiCube variant="hero" scrollSolveProgress={progress} />
      </MotionProvider>,
    );

    const scene = container.querySelector(".niti-cube-scene")!;
    expect(scene.getAttribute("data-solved")).toBe("false");
    expect(scene.getAttribute("data-interactive")).toBe("false");
    expect(scene.getAttribute("data-scroll-locked")).toBe("false");
    expect(screen.queryByRole("button", { name: "Scramble" })).toBeNull();

    act(() => {
      progress.set(0.5);
    });
    expect(scene.getAttribute("data-solved")).toBe("false");
    expect(container.querySelector(".niti-slice-pivot")).not.toBeNull();

    act(() => {
      progress.set(1);
    });
    expect(container.querySelector(".niti-cube-scene")).toBe(scene);
    expect(scene.getAttribute("data-solved")).toBe("true");
    expect(scene.getAttribute("data-interactive")).toBe("true");
    expect(scene.getAttribute("data-scroll-locked")).toBe("true");
    expect(screen.getByRole("button", { name: "Scramble" })).toBeDefined();
    expect(
      screen.getByText("Drag any face to twist · Drag outside to orbit"),
    ).toBeDefined();

    // Scrubbing backwards reverses cleanly without remounting
    act(() => {
      progress.set(0.18);
    });
    expect(container.querySelector(".niti-cube-scene")).toBe(scene);
    expect(scene.getAttribute("data-solved")).toBe("false");
    expect(scene.getAttribute("data-interactive")).toBe("false");
    expect(container.querySelector(".niti-slice-pivot")).not.toBeNull();

    // Returning all the way to 0 removes the slice pivot inside stage 0
    act(() => {
      progress.set(0);
    });
    expect(container.querySelector(".niti-slice-pivot")).toBeNull();
  });

  it("clears queued Scramble moves and orphaned slice pivots when scrubbing back below lock", () => {
    vi.useFakeTimers();
    try {
      const progress = motionValue(0);
      const { container } = render(
        <MotionProvider>
          <NitiCube variant="hero" scrollSolveProgress={progress} />
        </MotionProvider>,
      );

      const scene = container.querySelector(".niti-cube-scene")!;
      act(() => {
        progress.set(1);
      });
      expect(scene.getAttribute("data-scroll-locked")).toBe("true");

      // Trigger manual scramble while locked, then immediately scrub back to 0
      fireEvent.click(screen.getByRole("button", { name: "Scramble" }));
      act(() => {
        vi.advanceTimersByTime(120);
      });

      act(() => {
        progress.set(0);
      });
      act(() => {
        vi.advanceTimersByTime(1500);
      });

      expect(scene.getAttribute("data-scroll-locked")).toBe("false");
      expect(scene.getAttribute("data-interactive")).toBe("false");
      expect(scene.getAttribute("data-solved")).toBe("false");
      expect(container.querySelector(".niti-slice-pivot")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
