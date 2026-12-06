import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MotionProvider } from "../../shared/motion";
import { IntroSequence } from "./IntroSequence";

describe("IntroSequence", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders telemetry backdrop, preserves timeline across parent rerenders, and completes reveal", () => {
    const onCompleteA = vi.fn();
    const { rerender } = render(
      <MotionProvider>
        <IntroSequence onComplete={onCompleteA} forcePlay />
      </MotionProvider>,
    );

    expect(screen.getByText("FY 2025-26")).toBeDefined();
    expect(screen.getByText("SEC 80C")).toBeDefined();
    expect(screen.getByText("AIS / TIS")).toBeDefined();

    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(screen.getByLabelText("Interactive 3D Niti Cube")).toBeDefined();

    // Parent rerender with fresh callback identity must NOT reset timers
    const onCompleteB = vi.fn();
    rerender(
      <MotionProvider>
        <IntroSequence onComplete={onCompleteB} forcePlay />
      </MotionProvider>,
    );

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onCompleteB).toHaveBeenCalledOnce();
  });

  it("allows skipping immediately via button or Escape key", () => {
    const onCompleteBtn = vi.fn();
    const { unmount } = render(
      <MotionProvider>
        <IntroSequence onComplete={onCompleteBtn} />
      </MotionProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Skip intro/ }));
    expect(onCompleteBtn).toHaveBeenCalledOnce();
    unmount();

    const onCompleteEsc = vi.fn();
    render(
      <MotionProvider>
        <IntroSequence onComplete={onCompleteEsc} />
      </MotionProvider>,
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCompleteEsc).toHaveBeenCalledOnce();
  });
});
