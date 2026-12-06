import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MotionProvider, staggerRow } from "../motion";
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  Kbd,
  Skeleton,
} from "./index";

describe("shared/motion presets", () => {
  it("caps staggerRow per-row delay at 0.03s and total delay at 0.24s", () => {
    expect(staggerRow(0)).toMatchObject({ delay: 0, duration: 0.22 });
    expect(staggerRow(3)).toMatchObject({ delay: 0.09 });
    expect(staggerRow(20)).toMatchObject({ delay: 0.24 });
    expect(staggerRow(12, 25)).toMatchObject({ delay: 0.12 });
  });
});

describe("shared/ui primitives", () => {
  it("renders Button variants, loading state, and defaults type='button'", () => {
    const onClick = vi.fn();
    render(
      <>
        <Button variant="primary" size="sm" onClick={onClick}>
          Approve filing
        </Button>
        <Button variant="danger" loading>
          Submitting
        </Button>
      </>,
    );

    const primary = screen.getByRole("button", { name: "Approve filing" });
    expect(primary.getAttribute("type")).toBe("button");
    fireEvent.click(primary);
    expect(onClick).toHaveBeenCalledOnce();

    const loadingBtn = screen.getByRole("button", { name: "Submitting" });
    expect(loadingBtn).toHaveProperty("disabled", true);
    expect(loadingBtn.getAttribute("aria-busy")).toBe("true");
  });

  it("renders Badge, Card slots, Kbd, and Skeleton", () => {
    render(
      <Card
        header={<span>Reconciliation Summary</span>}
        footer={
          <span>
            Press <Kbd>Esc</Kbd> to close
          </span>
        }
      >
        <Badge tone="verified" dot mono>
          CHAIN VERIFIED
        </Badge>
        <Skeleton variant="line" width="120px" />
      </Card>,
    );

    expect(screen.getByText("Reconciliation Summary")).toBeDefined();
    expect(screen.getByText("CHAIN VERIFIED")).toBeDefined();
    expect(screen.getByText("Esc").tagName).toBe("KBD");
  });

  it("renders DataTable numeric alignment, row click, skeleton, and empty state", () => {
    interface LedgerRow {
      id: string;
      client: string;
      diff: string;
    }
    const columns = [
      { key: "client", header: "Client", render: (r: LedgerRow) => r.client },
      {
        key: "diff",
        header: "Variance",
        numeric: true,
        render: (r: LedgerRow) => r.diff,
      },
    ];
    const onRowClick = vi.fn();

    const { rerender } = render(
      <DataTable
        columns={columns}
        rows={[{ id: "c1", client: "Sharma Enterprises", diff: "14,200" }]}
        getRowKey={(r) => r.id}
        onRowClick={onRowClick}
      />,
    );

    const amountCell = screen.getByText("14,200").closest("td");
    expect(amountCell?.className).toContain("text-right");
    expect(amountCell?.className).toContain("font-mono-tabular");

    fireEvent.click(screen.getByText("Sharma Enterprises"));
    expect(onRowClick).toHaveBeenCalledOnce();

    rerender(
      <DataTable
        columns={columns}
        rows={[]}
        getRowKey={(r) => r.id}
        loading
        skeletonRows={2}
      />,
    );
    expect(document.querySelectorAll("tbody tr")).toHaveLength(2);

    rerender(
      <DataTable
        columns={columns}
        rows={[]}
        getRowKey={(r) => r.id}
        emptyState={<span>No pending filings</span>}
      />,
    );
    expect(screen.getByText("No pending filings")).toBeDefined();
  });

  it("closes Drawer on Escape key and backdrop click", () => {
    const onClose = vi.fn();
    render(
      <MotionProvider>
        <Drawer open onClose={onClose} title="Step Inspection">
          <p>Details body</p>
        </Drawer>
      </MotionProvider>,
    );

    const dialog = screen.getByRole("dialog", { name: "Step Inspection" });
    expect(dialog).toBeDefined();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    const backdrop = dialog.previousElementSibling;
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop!);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
