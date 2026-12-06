import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MotionProvider } from "../../shared/motion";
import { Approvals } from "./Approvals";

describe("Approvals governance desk", () => {
  it("renders policy rail and interactive 3-gate simulation accordion when empty", () => {
    const onRunSample = vi.fn();

    render(
      <MotionProvider>
        <Approvals items={[]} onResolve={vi.fn()} onRunSample={onRunSample} />
      </MotionProvider>,
    );

    expect(screen.getByText("Partner Desk Clear")).toBeDefined();
    expect(screen.getByText(/Nothing waiting for approval/)).toBeDefined();
    expect(
      screen.getByLabelText("Firm Governance and Policy Rail"),
    ).toBeDefined();
    expect(screen.getByText("Zero LLM Arithmetic")).toBeDefined();
    expect(screen.getByText("Human Sign-Off Required")).toBeDefined();
    expect(screen.getByText("Local Data Boundary")).toBeDefined();

    // Gate 01 selected by default; switching to Gate 02 updates tabbed preview
    expect(screen.getByText(/sharma\.family@example\.local/)).toBeDefined();
    fireEvent.click(
      screen.getByRole("tab", { name: /02\. Tally ERP Vision Ledger Entry/ }),
    );
    expect(screen.getByText(/Sharma Advisory FY25-26/)).toBeDefined();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Run Sharma Sample to Trigger Live Flow",
      }),
    );
    expect(onRunSample).toHaveBeenCalledOnce();
  });
});
