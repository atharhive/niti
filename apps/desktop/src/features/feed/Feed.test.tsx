import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Feed } from "./Feed";

const events = [
  { kind: "plan", step: 0, title: "Step plan", detail: "1. Find documents", ts: "2026-12-04T00:00:00Z" },
  { kind: "tool_call", step: 1, title: "parse.form16", detail: null, ts: "2026-12-04T00:00:01Z" },
  { kind: "tool_result", step: 1, title: "parse.form16", detail: "ok", ts: "2026-12-04T00:00:02Z" },
];

describe("Feed", () => {
  it("renders plan and tool rows with kind labels", () => {
    render(<Feed events={events} />);
    expect(screen.getByText("PLAN")).toBeDefined();
    expect(screen.getByText("TOOL")).toBeDefined();
    expect(screen.getByText("RESULT")).toBeDefined();
    expect(screen.getByText("Step plan")).toBeDefined();
    expect(screen.getAllByText("parse.form16").length).toBe(2);
  });

  it("shows a waiting hint when empty", () => {
    render(<Feed events={[]} />);
    expect(screen.getByText(/Waiting for a job/)).toBeDefined();
  });

  it("never badges unverified AI summaries as Verified Math", () => {
    render(
      <Feed
        events={[
          {
            kind: "tool_result",
            step: 1,
            title: "tax.compute",
            detail: '{"total_tax":97500}',
            ts: "2026-12-04T00:00:01Z",
            provenance: "deterministic_math",
          },
          {
            kind: "job_done",
            step: 2,
            title: "Job done",
            detail: "Estimated tax is Rs. 99,999",
            ts: "2026-12-04T00:00:02Z",
            provenance: "ai_summary_unverified",
            ungrounded_figures: ["99999"],
          },
        ]}
      />,
    );
    expect(screen.getAllByText("Verified Math")).toHaveLength(1);
    expect(screen.getByText("AI Summary · Check Figures")).toBeDefined();
  });
});
