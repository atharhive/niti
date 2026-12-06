import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
  it("renders all 5 showcase chapters without intro buttons, supports RichPopover & MorphingDialog, and triggers callbacks", async () => {
    const onEnterWorkspace = vi.fn();
    const onRunSample = vi.fn();
    const onToggleTheme = vi.fn();

    render(
      <MotionProvider>
        <WelcomePage
          theme="obsidian"
          onToggleTheme={onToggleTheme}
          onEnterWorkspace={onEnterWorkspace}
          onRunSample={onRunSample}
        />
      </MotionProvider>,
    );

    // Immediate readable hero at 0px scroll with zero blocking overlay or intro buttons
    expect(screen.getByText("00 / LOCAL CA WORKSTATION")).toBeDefined();
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /Autonomous local intelligence for Indian Chartered Accountants\./,
      }),
    ).toBeDefined();
    expect(screen.queryByRole("button", { name: /Replay intro/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Skip intro/i })).toBeNull();
    expect(
      screen.queryByRole("region", { name: "Niti workstation opening sequence" }),
    ).toBeNull();

    // Scrollable Docking Blueprint Runway + Interactive 3D Cube
    expect(
      screen.getByRole("region", {
        name: "Niti interactive docking blueprint intro",
      }),
    ).toBeDefined();
    const cube = screen.getByLabelText("Interactive 3D Niti Cube");
    expect(cube).toBeDefined();
    expect(cube.getAttribute("data-solved")).toBe("false");

    // Origin-aware Frosted RichPopover badges
    const offlineBtn = screen.getByRole("button", { name: /100% Offline/ });
    fireEvent.click(offlineBtn);
    await waitFor(() => {
      expect(screen.getByText("Air-Gapped Local CA Vault")).toBeDefined();
    });
    fireEvent.keyDown(window, { key: "Escape" });

    // Morphing Inspection Dialog for live Sharma ITR-1 / AIS ₹14,200 variance
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Inspect Sharma ITR-1 AIS variance breakdown",
      })[0]!,
    );
    await waitFor(() => {
      const dialog = screen.getByRole("dialog", {
        name: /Rajesh Sharma · Pre-Filing Variance/,
      });
      expect(dialog).toBeDefined();
      expect(within(dialog).getByText("client_01_computation.xlsx")).toBeDefined();
    });
    fireEvent.keyDown(window, { key: "Escape" });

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

    fireEvent.click(screen.getByRole("tab", { name: "Partner Governance" }));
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
  });
});
