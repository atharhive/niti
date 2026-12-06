import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MotionProvider } from "../../shared/motion";
import { Clients } from "./Clients";

describe("Clients", () => {
  it("renders accurate KPI counters, always-visible dossier inspector, and contextual actions", () => {
    const onInspectCommand = vi.fn();

    render(
      <MotionProvider>
        <Clients
          rows={[
            {
              client_id: "client_01",
              status: "Needs CA Review",
              pending_items: ["savings_interest"],
            },
            {
              client_id: "client_02",
              status: "Cleared",
              pending_items: [],
            },
          ]}
          onInspectCommand={onInspectCommand}
        />
      </MotionProvider>,
    );

    expect(screen.getByText("Tracked Filings")).toBeDefined();
    expect(screen.getByText("CA Review Queue")).toBeDefined();
    expect(screen.getByText("Open Discrepancies")).toBeDefined();
    expect(screen.getByText("2")).toBeDefined();
    expect(screen.getAllByText("1")).toHaveLength(2);
    expect(screen.getByText("1/2 cleared (50%)")).toBeDefined();

    expect(screen.getAllByText("Savings Interest")).toHaveLength(2);
    expect(
      screen.getByLabelText("Client Dossier: client_01"),
    ).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Open in Workbench" }));
    expect(onInspectCommand).toHaveBeenCalledWith(
      "Build the draft computation workbook for client_01",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Re-run Reconciliation" }),
    );
    expect(onInspectCommand).toHaveBeenCalledWith(
      "Re-run Form 16 and AIS reconciliation for client_01",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Draft Follow-Up Email" }),
    );
    expect(onInspectCommand).toHaveBeenCalledWith(
      "Draft an approval-gated follow-up email for client_01",
    );

    fireEvent.click(screen.getByText("client_02"));
    expect(
      screen.getByLabelText("Client Dossier: client_02"),
    ).toBeDefined();
  });

  it("shows empty ledger with sample run CTA and dossier pipeline preview", () => {
    const onRunSample = vi.fn();

    render(
      <MotionProvider>
        <Clients rows={[]} onRunSample={onRunSample} />
      </MotionProvider>,
    );

    expect(screen.getByText("No Client Filings Queued")).toBeDefined();
    expect(screen.getByText("4-Stage Verification Pipeline")).toBeDefined();
    fireEvent.click(
      screen.getByRole("button", { name: "Run Sharma sample (no model)" }),
    );
    expect(onRunSample).toHaveBeenCalledOnce();
  });
});
