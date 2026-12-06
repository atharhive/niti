import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StatusBar } from "../../features/status/StatusBar";
import { MotionProvider } from "../motion";
import {
  AppShell,
  CommandPalette,
  NAV_ITEMS,
  SpatialDock,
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

  it("renders streamlined TitleBar breadcrumb, Quick Demo menu, and browser fallback", () => {
    const onRunSample = vi.fn();
    const onOpenTally = vi.fn();

    render(
      <TitleBar
        sectionLabel="Clients"
        demoActions={{
          onRunSample,
          onOpenTally,
        }}
      />,
    );

    expect(screen.getByText("Niti")).toBeDefined();
    expect(screen.getByText("Clients")).toBeDefined();
    expect(screen.queryByLabelText("Minimize window")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Quick Demo/ }));
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Run Sharma sample (no model)" }),
    );
    expect(onRunSample).toHaveBeenCalledOnce();
  });

  it("invokes guarded Tauri window controls when enabled", () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    (
      window as unknown as { __TAURI_INTERNALS__?: { invoke: typeof invoke } }
    ).__TAURI_INTERNALS__ = { invoke };

    render(<TitleBar sectionLabel="Workbench" />);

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

  it("renders SpatialDock with NAV_ITEMS, docked cubeSlot, RollingNumber approvals badge, Ctrl+K, and theme toggle", () => {
    const onSelectSection = vi.fn();
    const onCommandTrigger = vi.fn();
    const onToggleTheme = vi.fn();

    render(
      <MotionProvider>
        <SpatialDock
          activeSection="feed"
          onSelectSection={onSelectSection}
          onCommandTrigger={onCommandTrigger}
          theme="obsidian"
          onToggleTheme={onToggleTheme}
          approvalsCount={3}
          cubeSlot={<div data-testid="docked-cube">Cube</div>}
        />
      </MotionProvider>,
    );

    expect(NAV_ITEMS.map((item) => item.id)).toEqual([
      "feed",
      "approvals",
      "clients",
      "audit",
    ]);

    expect(screen.getByTestId("docked-cube")).toBeDefined();
    expect(screen.getByText("3")).toBeDefined();

    fireEvent.click(
      screen.getByRole("button", { name: "Approvals (3 pending)" }),
    );
    expect(onSelectSection).toHaveBeenCalledWith("approvals");

    fireEvent.click(
      screen.getByRole("button", { name: "Niti Workbench · Return to Feed" }),
    );
    expect(onSelectSection).toHaveBeenCalledWith("feed");

    fireEvent.click(
      screen.getByRole("button", { name: "Open Command Palette" }),
    );
    expect(onCommandTrigger).toHaveBeenCalledOnce();

    fireEvent.click(
      screen.getByRole("button", { name: "Switch to Warm Stone light theme" }),
    );
    expect(onToggleTheme).toHaveBeenCalledOnce();
  });

  it("renders AppShell with SpatialDock and StatusBar telemetry triggers", () => {
    const onApprovalsClick = vi.fn();
    const onRuntimeClick = vi.fn();
    render(
      <MotionProvider>
        <AppShell
          titleBar={<TitleBar sectionLabel="Workbench" />}
          spatialDock={
            <SpatialDock
              activeSection="feed"
              onSelectSection={vi.fn()}
              onCommandTrigger={vi.fn()}
              theme="obsidian"
              onToggleTheme={vi.fn()}
            />
          }
          statusBar={
            <StatusBar
              status={{ online: true, outbox_pending: 0, model: "qwen3:4b" }}
              hardware={{ gpu_model: "RTX 2050", total_ram_gb: 16, vram_gb: 4 }}
              pendingApprovals={2}
              onApprovalsClick={onApprovalsClick}
              onRuntimeClick={onRuntimeClick}
            />
          }
        >
          <div>Workspace body</div>
        </AppShell>
      </MotionProvider>,
    );

    expect(screen.getByText("Workspace body")).toBeDefined();
    expect(screen.getByText("Local Mode")).toBeDefined();
    fireEvent.click(
      screen.getByRole("button", { name: /Model: qwen3:4b \(4 GB VRAM\)/ }),
    );
    expect(onRuntimeClick).toHaveBeenCalledOnce();

    fireEvent.click(
      screen.getByRole("button", { name: /Pending Approvals: 2/ }),
    );
    expect(onApprovalsClick).toHaveBeenCalledOnce();
  });

  it("submits instructions and navigates from CommandPalette", () => {
    const onSubmitInstruction = vi.fn();
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(
      <MotionProvider>
        <CommandPalette
          open
          onClose={onClose}
          onSubmitInstruction={onSubmitInstruction}
          onNavigate={onNavigate}
          onRunSample={vi.fn()}
          onOpenTally={vi.fn()}
          onOpenRuntime={vi.fn()}
          onToggleTheme={vi.fn()}
        />
      </MotionProvider>,
    );

    const input = screen.getByPlaceholderText(/Type an agent instruction/);
    fireEvent.change(input, { target: { value: "Reconcile Sharma AIS" } });
    fireEvent.submit(input.closest("form")!);

    expect(onSubmitInstruction).toHaveBeenCalledWith("Reconcile Sharma AIS");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("supports CommandPalette slash commands, navigation jumps, and Up/Down/Enter keyboard nav", () => {
    const onSubmitInstruction = vi.fn();
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(
      <MotionProvider>
        <CommandPalette
          open
          onClose={onClose}
          onSubmitInstruction={onSubmitInstruction}
          onNavigate={onNavigate}
          onRunSample={vi.fn()}
          onOpenTally={vi.fn()}
          onOpenRuntime={vi.fn()}
          onToggleTheme={vi.fn()}
        />
      </MotionProvider>,
    );

    expect(screen.getByText("/itr-prep")).toBeDefined();
    expect(screen.getByText("/reconcile-ais")).toBeDefined();
    expect(screen.getByText("/tally-entry")).toBeDefined();
    expect(screen.getByText("/client-followup")).toBeDefined();
    expect(screen.getByText("/tracker-update")).toBeDefined();
    expect(screen.getByText("Go to Feed")).toBeDefined();
    expect(screen.getByText("Go to Approvals")).toBeDefined();
    expect(screen.getByText("Go to Clients")).toBeDefined();
    expect(screen.getByText("Go to Audit")).toBeDefined();

    const input = screen.getByPlaceholderText(/Type an agent instruction/);
    fireEvent.change(input, { target: { value: "/reconcile-ais" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.submit(input.closest("form")!);

    expect(onSubmitInstruction).toHaveBeenCalledWith(
      "Reconcile Form 16, AIS/TIS, and bank interest statements for client_01",
    );
    expect(onClose).toHaveBeenCalledOnce();
  });
});
