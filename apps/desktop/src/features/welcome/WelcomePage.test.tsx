import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { MotionProvider } from "../../shared/motion";
import { WelcomePage } from "./WelcomePage";

beforeAll(() => {
  if (typeof globalThis.IntersectionObserver === "undefined") {
    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "";
      readonly thresholds = [];
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
    }
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  }
  if (typeof window.scrollTo === "function") {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  }
});

describe("WelcomePage", () => {
  it("renders all 5 showcase chapters and triggers workspace and demo callbacks", async () => {
    const onEnterWorkspace = vi.fn();
    const onRunSample = vi.fn();
    const onToggleTheme = vi.fn();
    const onReplayIntro = vi.fn();

    render(
      <MotionProvider>
        <WelcomePage
          theme="obsidian"
          onToggleTheme={onToggleTheme}
          onEnterWorkspace={onEnterWorkspace}
          onRunSample={onRunSample}
          onReplayIntro={onReplayIntro}
        />
      </MotionProvider>,
    );

    expect(screen.getByText("00 / LOCAL CA WORKSTATION")).toBeDefined();
    expect(screen.getByText("Chartered Accountants.")).toBeDefined();
    expect(
      screen.getByText("100% Offline · Deterministic Python · Local Ollama"),
    ).toBeDefined();
    expect(
      screen.getByText("Drag any face to twist · Drag outside to orbit"),
    ).toBeDefined();
    expect(screen.queryByText(/Drag cube to turn/)).toBeNull();

    // Scroll reveal chapter & architecture beam pipeline
    expect(screen.getByText("01 / FILING REALITY")).toBeDefined();
    expect(screen.getByText("02 / DETERMINISTIC PIPELINE")).toBeDefined();
    expect(
      screen.getByRole("region", { name: "Niti local document pipeline" }),
    ).toBeDefined();

    // Reconciliation compare, AccordionOS & BentoShowcase
    expect(screen.getByText("80C / 80D / 80TTA")).toBeDefined();
    expect(screen.getByText("03 / BUILT FOR PRACTICE")).toBeDefined();
    expect(
      screen.getByRole("slider", {
        name: "Compare Before · Unreconciled Client Files and After · Niti Deterministic Reconciliation",
      }),
    ).toBeDefined();

    fireEvent.click(
      screen.getByRole("tab", { name: "Partner Governance" }),
    );
    await waitFor(() => {
      expect(
        screen.getByText("Maildir Follow-Ups & Tally ERP Partner Control"),
      ).toBeDefined();
    });

    // Closing chapter
    expect(screen.getByText("04 / WORKBENCH READY")).toBeDefined();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Open Workspace" })[0]!,
    );
    expect(onEnterWorkspace).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole("button", { name: "Launch CA Workbench" }),
    );
    expect(onEnterWorkspace).toHaveBeenCalledTimes(2);

    fireEvent.click(
      screen.getByRole("button", { name: "Try Sharma ITR Demo" }),
    );
    expect(onRunSample).toHaveBeenCalledOnce();

    fireEvent.click(
      screen.getByRole("button", { name: "Switch to Warm Stone light theme" }),
    );
    expect(onToggleTheme).toHaveBeenCalledOnce();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Replay intro" })[0]!,
    );
    expect(onReplayIntro).toHaveBeenCalledOnce();
  });
});
