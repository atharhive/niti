import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type ShortcutSection, useGlobalShortcuts } from "./shortcuts";

function Harness({
  onCommandBar,
  onNavigate,
}: {
  onCommandBar: () => void;
  onNavigate: (section: ShortcutSection) => void;
}) {
  useGlobalShortcuts({ onCommandBar, onNavigate });
  return (
    <div>
      <input aria-label="cmd-input" />
      <textarea aria-label="notes-area" />
      <select aria-label="client-select">
        <option value="1">One</option>
      </select>
      <div contentEditable aria-label="rich-editor" />
    </div>
  );
}

describe("useGlobalShortcuts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("handles Ctrl+K and Cmd+K command bar triggers", () => {
    const onCommandBar = vi.fn();
    const onNavigate = vi.fn();
    render(<Harness onCommandBar={onCommandBar} onNavigate={onNavigate} />);

    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(onCommandBar).toHaveBeenCalledTimes(2);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("handles G-prefix two-key navigation chords", () => {
    const onCommandBar = vi.fn();
    const onNavigate = vi.fn();
    render(<Harness onCommandBar={onCommandBar} onNavigate={onNavigate} />);

    const pairs: Array<[string, ShortcutSection]> = [
      ["c", "clients"],
      ["a", "approvals"],
      ["f", "feed"],
      ["u", "audit"],
    ];

    for (const [secondKey, expected] of pairs) {
      fireEvent.keyDown(window, { key: "g" });
      fireEvent.keyDown(window, { key: secondKey });
      expect(onNavigate).toHaveBeenLastCalledWith(expected);
    }
    expect(onNavigate).toHaveBeenCalledTimes(4);
  });

  it("expires chord after timeout", () => {
    const onNavigate = vi.fn();
    render(<Harness onCommandBar={vi.fn()} onNavigate={onNavigate} />);

    fireEvent.keyDown(window, { key: "g" });
    vi.advanceTimersByTime(1000);
    fireEvent.keyDown(window, { key: "c" });
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("ignores shortcuts inside input, textarea, select, and contenteditable", () => {
    const onCommandBar = vi.fn();
    const onNavigate = vi.fn();
    const { getByLabelText } = render(
      <Harness onCommandBar={onCommandBar} onNavigate={onNavigate} />,
    );

    const editableControls = [
      getByLabelText("cmd-input"),
      getByLabelText("notes-area"),
      getByLabelText("client-select"),
      getByLabelText("rich-editor"),
    ];

    for (const el of editableControls) {
      fireEvent.keyDown(el, { key: "k", ctrlKey: true });
      fireEvent.keyDown(el, { key: "g" });
      fireEvent.keyDown(el, { key: "c" });
    }

    expect(onCommandBar).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
  });
});
