import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StatusBar } from "../../features/status/StatusBar";
import { MotionProvider } from "../motion";
import {
  AppShell,
  NavRail,
  THEME_STORAGE_KEY,
  TitleBar,
  applyTheme,
  readStoredTheme,
} from "./index";

describe("shared/layout", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it("persists theme to localStorage and applies data-theme on documentElement", () => {
    expect(readStoredTheme()).toBe("obsidian");
    applyTheme("stone");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("stone");
    expect(document.documentElement.dataset.theme).toBe("stone");
    expect(readStoredTheme()).toBe("stone");
  });

  it("renders TitleBar breadcrumb, Ctrl+K trigger, theme toggle, and browser fallback", () => {
    const onCommandTrigger = vi.fn();
    const onToggleTheme = vi.fn();

    render(
      <TitleBar
        sectionLabel="Clients"
        onCommandTrigger={onCommandTrigger}
        theme="obsidian"
        onToggleTheme={onToggleTheme}
      />,
    );

    expect(screen.getByText("Clients")).toBeDefined();
    expect(screen.queryByLabelText("Minimize window")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Focus Command Bar" }));
    expect(onCommandTrigger).toHaveBeenCalledOnce();

    fireEvent.click(
      screen.getByRole("button", { name: "Switch to Warm Stone light theme" }),
    );
    expect(onToggleTheme).toHaveBeenCalledOnce();
  });

  it("invokes guarded Tauri window controls when enabled", () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    (
      window as unknown as { __TAURI_INTERNALS__?: { invoke: typeof invoke } }
    ).__TAURI_INTERNALS__ = { invoke };

    render(
      <TitleBar
        sectionLabel="Feed"
        onCommandTrigger={vi.fn()}
        theme="obsidian"
        onToggleTheme={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Minimize window" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Toggle maximize window" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Close window" }));

    expect(invoke).toHaveBeenCalledWith("plugin:window|minimize", {
      label: "main",
    });
    expect(invoke).toHaveBeenCalledWith("plugin:window|toggle_maximize", {
      label: "main",
    });
    expect(invoke).toHaveBeenCalledWith("plugin:window|close", {
      label: "main",
    });

    delete (window as unknown as { __TAURI_INTERNALS__?: unknown })
      .__TAURI_INTERNALS__;
  });

  it("renders NavRail cubeSlot, NAV_ITEMS, approval badge, and collapse toggle", () => {
    const onSelectSection = vi.fn();
    const onToggleCollapse = vi.fn();

    render(
      <MotionProvider>
        <NavRail
          activeSection="feed"
          onSelectSection={onSelectSection}
          collapsed={false}
          onToggleCollapse={onToggleCollapse}
          approvalsCount={3}
          cubeSlot={<div data-testid="docked-cube">3D Cube Slot</div>}
        />
      </MotionProvider>,
    );

    expect(screen.getByTestId("docked-cube")).toBeDefined();
    fireEvent.click(
      screen.getByRole("button", { name: "Approvals (3 pending)" }),
    );
    expect(onSelectSection).toHaveBeenCalledWith("approvals");

    fireEvent.click(
      screen.getByRole("button", { name: "Collapse navigation rail" }),
    );
    expect(onToggleCollapse).toHaveBeenCalledOnce();
  });

  it("renders AppShell with upgraded StatusBar telemetry and clickable approvals count", () => {
    const onApprovalsClick = vi.fn();
    render(
      <MotionProvider>
        <AppShell
          titleBar={
            <TitleBar
              sectionLabel="Feed"
              onCommandTrigger={vi.fn()}
              theme="obsidian"
              onToggleTheme={vi.fn()}
            />
          }
          navRail={
            <NavRail
              activeSection="feed"
              onSelectSection={vi.fn()}
              collapsed={false}
              onToggleCollapse={vi.fn()}
            />
          }
          statusBar={
            <StatusBar
              status={{ online: true, outbox_pending: 0, model: "qwen3:4b" }}
              hardware={{ gpu_model: "RTX 2050", total_ram_gb: 16, vram_gb: 4 }}
              pendingApprovals={2}
              onApprovalsClick={onApprovalsClick}
            />
          }
        >
          <div>Workspace body</div>
        </AppShell>
      </MotionProvider>,
    );

    expect(screen.getByText("Workspace body")).toBeDefined();
    expect(screen.getByText("Local Offline Mode")).toBeDefined();
    expect(screen.getByText(/4 GB VRAM/)).toBeDefined();

    fireEvent.click(
      screen.getByRole("button", { name: /Pending Approvals: 2/ }),
    );
    expect(onApprovalsClick).toHaveBeenCalledOnce();
  });
});
