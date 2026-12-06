import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
});
