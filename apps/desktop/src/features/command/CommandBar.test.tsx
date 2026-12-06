import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MotionProvider } from "../../shared/motion";
import { CommandBar } from "./CommandBar";

describe("CommandBar", () => {
  it("converts Permission dismissed mic errors into a dismissible guidance pill that clears on typing", async () => {
    const getUserMedia = vi
      .fn()
      .mockRejectedValue(new DOMException("Permission dismissed", "NotAllowedError"));

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });

    render(
      <MotionProvider>
        <CommandBar onSubmit={vi.fn()} />
      </MotionProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "MIC" }));
    });

    await waitFor(() => {
      expect(
        screen.getByText(
          "Microphone access blocked: allow mic permission or type your instruction directly",
        ),
      ).toBeDefined();
    });

    expect(screen.queryByText("Permission dismissed")).toBeNull();

    // Typing auto-clears the mic notice
    const input = screen.getByPlaceholderText("Sharma ji ka ITR ready karo");
    fireEvent.change(input, { target: { value: "Reconcile AIS" } });
    expect(
      screen.queryByText(
        "Microphone access blocked: allow mic permission or type your instruction directly",
      ),
    ).toBeNull();

    // Triggering again lets explicit dismiss button clear it
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "MIC" }));
    });
    const dismiss = await screen.findByRole("button", {
      name: "Dismiss microphone notice",
    });
    fireEvent.click(dismiss);
    expect(
      screen.queryByText(
        "Microphone access blocked: allow mic permission or type your instruction directly",
      ),
    ).toBeNull();
  });
});
