import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import App from "../../App";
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

describe("DockingBlueprintRunway & App landing flow", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("unlocks cube and locks telemetry immediately under prefers-reduced-motion", async () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      render(
        <MotionProvider>
          <WelcomePage
            theme="obsidian"
            onToggleTheme={vi.fn()}
            onEnterWorkspace={vi.fn()}
            onRunSample={vi.fn()}
          />
        </MotionProvider>,
      );

      await waitFor(() => {
        const cube = screen.getByLabelText("Interactive 3D Niti Cube");
        expect(cube.getAttribute("data-solved")).toBe("true");
        expect(cube.getAttribute("data-interactive")).toBe("true");
      });
      expect(
        screen.queryByRole("button", {
          name: /Scroll runway to solve/,
        }),
      ).toBeNull();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it("bypasses welcome runway directly to workspace when ?workspace=1 is set", async () => {
    const originalUrl = window.location.href;
    window.history.replaceState({}, "", "/?workspace=1");

    try {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockImplementation(() =>
          Promise.resolve(
            new Response(JSON.stringify({}), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }),
          ),
        ),
      );

      let unmountApp = () => {};
      await act(async () => {
        const rendered = render(<App />);
        unmountApp = rendered.unmount;
        await Promise.resolve();
      });

      expect(
        screen.queryByRole("region", {
          name: "Niti interactive docking blueprint intro",
        }),
      ).toBeNull();
      expect(screen.queryByText("00 / LOCAL CA WORKSTATION")).toBeNull();
      expect(screen.getByText("01 / WORKBENCH")).toBeDefined();

      unmountApp();
    } finally {
      window.history.replaceState({}, "", originalUrl);
      vi.unstubAllGlobals();
    }
  });
});
