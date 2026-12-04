import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusBar } from "./StatusBar";

describe("StatusBar", () => {
  it("shows the offline badge with the outbox count", () => {
    render(<StatusBar status={{ online: false, outbox_pending: 1, model: "qwen3:4b" }} />);
    expect(screen.getByText(/Offline · 1 in outbox/)).toBeDefined();
  });

  it("shows online without a count", () => {
    render(<StatusBar status={{ online: true, outbox_pending: 0, model: "qwen3:4b" }} />);
    expect(screen.getByText("Online")).toBeDefined();
    expect(screen.queryByText(/outbox/)).toBeNull();
  });

  it("renders a connecting state when the sidecar has not answered", () => {
    render(<StatusBar status={null} />);
    expect(screen.getByText(/Connecting/)).toBeDefined();
  });
});
