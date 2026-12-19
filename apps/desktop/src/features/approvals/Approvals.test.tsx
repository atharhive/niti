import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Approvals } from "./Approvals";

const item = {
  id: "abc123",
  tool_name: "outbox.queue_email",
  description: "Queue an email draft for CA approval",
  arguments: { to: "alpha@example.test", subject: "Interest figure" },
};

describe("Approvals", () => {
  it("shows the pending action with its arguments", () => {
    render(<Approvals items={[item]} onResolve={() => {}} />);
    expect(screen.getByText("outbox.queue_email")).toBeDefined();
    expect(screen.getByText(/alpha@example.test/)).toBeDefined();
  });

  it("approve and reject call the resolver with the right decision", () => {
    const onResolve = vi.fn();
    render(<Approvals items={[item]} onResolve={onResolve} />);
    fireEvent.click(screen.getByRole("button", { name: "Approve and queue" }));
    expect(onResolve).toHaveBeenCalledWith("abc123", "approve");
    fireEvent.click(screen.getByText("Reject"));
    expect(onResolve).toHaveBeenCalledWith("abc123", "reject");
  });

  it("shows the empty state", () => {
    render(<Approvals items={[]} onResolve={() => {}} />);
    expect(screen.getByText(/Nothing waiting/)).toBeDefined();
  });

  it("blocks approval actions until Partner PIN is unlocked", () => {
    const onResolve = vi.fn();
    render(
      <Approvals
        items={[item]}
        onResolve={onResolve}
        authStatus={{
          pin_configured: true,
          unlocked: false,
          approval_expires_at: null,
        }}
      />,
    );
    expect(screen.getByText(/Unlock Partner Desk with PIN/)).toBeDefined();
    const approveBtn = screen.getByRole("button", {
      name: "Approve and queue",
    }) as HTMLButtonElement;
    expect(approveBtn.disabled).toBe(true);
    fireEvent.click(approveBtn);
    expect(onResolve).not.toHaveBeenCalled();
  });
});
