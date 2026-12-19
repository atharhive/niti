import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MotionProvider } from "../../shared/motion";
import { Audit } from "./Audit";

describe("Audit", () => {
  it("renders verified cryptographic seal, entries, and expands detail on click", () => {
    const onVerify = vi.fn();
    render(
      <MotionProvider>
        <Audit
          data={{
            verified: true,
            entries: [
              {
                seq: 1,
                action: "tax.reconcile",
                detail: '{"client_id":"client_01","mismatches":1}',
                ts: "2026-12-06T08:00:00Z",
              },
            ],
          }}
          onVerify={onVerify}
        />
      </MotionProvider>,
    );

    expect(screen.getByText("CHAIN VERIFIED")).toBeDefined();
    expect(screen.getByText("#001")).toBeDefined();
    expect(screen.getByText("tax.reconcile")).toBeDefined();
    expect(screen.getByText("Verified Math")).toBeDefined();

    fireEvent.click(screen.getByText("tax.reconcile"));
    expect(screen.getByText(/"client_id": "client_01"/)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Verify integrity" }));
    expect(onVerify).toHaveBeenCalledOnce();
  });

  it("renders Genesis Block Ready empty state when no entries exist", () => {
    render(
      <MotionProvider>
        <Audit data={null} onVerify={() => {}} />
      </MotionProvider>,
    );

    expect(screen.getByText("Genesis Block Ready")).toBeDefined();
  });

  it("does not badge pdf.extract or failed tax entries as Verified Math", () => {
    render(
      <MotionProvider>
        <Audit
          data={{
            verified: true,
            entries: [
              {
                seq: 1,
                action: "pdf.extract",
                detail: "ok",
                ts: "2026-12-06T08:00:00Z",
              },
              {
                seq: 2,
                action: "tax.compute",
                detail: "failed with ValueError: bad PDF",
                ts: "2026-12-06T08:00:01Z",
              },
            ],
          }}
          onVerify={() => {}}
        />
      </MotionProvider>,
    );

    expect(screen.queryByText("Verified Math")).toBeNull();
  });
});
