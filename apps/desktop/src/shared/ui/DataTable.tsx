import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "./cn";
import { Skeleton } from "./Skeleton";

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  align?: "left" | "right" | "center";
  numeric?: boolean;
  width?: string;
  render: (row: T, index: number) => ReactNode;
}

export interface DataTableProps<T> {
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  getRowKey: (row: T, index: number) => string | number;
  loading?: boolean;
  skeletonRows?: number;
  emptyState?: ReactNode;
  onRowClick?: (row: T, index: number) => void;
  caption?: string;
  className?: string;
}

const ALIGN_CLASSES: Record<"left" | "right" | "center", string> = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
};

function resolveAlign<T>(column: DataTableColumn<T>): "left" | "right" | "center" {
  if (column.align) return column.align;
  return column.numeric ? "right" : "left";
}

export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  loading = false,
  skeletonRows = 5,
  emptyState,
  onRowClick,
  caption,
  className,
}: DataTableProps<T>) {
  function handleRowKeyDown(
    event: KeyboardEvent<HTMLTableRowElement>,
    row: T,
    index: number,
  ) {
    if (!onRowClick) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowClick(row, index);
    }
  }

  if (!loading && rows.length === 0) {
    return (
      <div
        className={cn(
          "flex min-h-[140px] items-center justify-center rounded-[var(--radius-lg)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-4 py-8 text-center text-sm text-[var(--niti-text-secondary)]",
          className,
        )}
      >
        {emptyState ?? "No records available."}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative overflow-auto rounded-[var(--radius-lg)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] shadow-[var(--niti-specular-top)]",
        className,
      )}
    >
      <table className="w-full border-collapse text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead className="sticky top-0 z-[var(--z-sticky)] bg-[var(--niti-surface-elevated)] shadow-[inset_0_-1px_0_var(--niti-hairline)]">
          <tr>
            {columns.map((column) => {
              const align = resolveAlign(column);
              return (
                <th
                  key={column.key}
                  scope="col"
                  style={column.width ? { width: column.width } : undefined}
                  className={cn(
                    "px-4 py-2.5 text-[11px] font-semibold tracking-[0.06em] uppercase whitespace-nowrap text-[var(--niti-text-secondary)]",
                    ALIGN_CLASSES[align],
                    column.numeric && "font-mono-tabular",
                  )}
                >
                  {column.header}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--niti-hairline)]">
          {loading
            ? Array.from({ length: skeletonRows }, (_, rowIndex) => (
                <tr key={`skeleton-${rowIndex}`} className="h-11">
                  {columns.map((column) => {
                    const align = resolveAlign(column);
                    return (
                      <td
                        key={column.key}
                        className={cn("px-4 py-2.5", ALIGN_CLASSES[align])}
                      >
                        <div
                          className={cn(
                            "flex",
                            align === "right"
                              ? "justify-end"
                              : align === "center"
                                ? "justify-center"
                                : "justify-start",
                          )}
                        >
                          <Skeleton
                            variant="line"
                            width={column.numeric ? "4.5rem" : "70%"}
                            height={14}
                          />
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))
            : rows.map((row, rowIndex) => {
                const interactive = Boolean(onRowClick);
                return (
                  <tr
                    key={getRowKey(row, rowIndex)}
                    tabIndex={interactive ? 0 : undefined}
                    onClick={
                      onRowClick ? () => onRowClick(row, rowIndex) : undefined
                    }
                    onKeyDown={
                      onRowClick
                        ? (event) => handleRowKeyDown(event, row, rowIndex)
                        : undefined
                    }
                    className={cn(
                      "group h-11 transition-[background-color] duration-[120ms] ease-out",
                      "hover:bg-[var(--niti-surface-hover)]",
                      interactive &&
                        "cursor-pointer focus-visible:bg-[var(--niti-surface-hover)] focus-visible:outline-none focus-visible:shadow-[inset_2px_0_0_var(--niti-accent)]",
                    )}
                  >
                    {columns.map((column) => {
                      const align = resolveAlign(column);
                      return (
                        <td
                          key={column.key}
                          className={cn(
                            "px-4 py-2.5 align-middle text-[var(--niti-text-primary)]",
                            ALIGN_CLASSES[align],
                            column.numeric && "font-mono-tabular",
                          )}
                        >
                          <div className="transition-transform duration-[120ms] ease-out group-hover:translate-x-[2px]">
                            {column.render(row, rowIndex)}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
        </tbody>
      </table>
    </div>
  );
}
