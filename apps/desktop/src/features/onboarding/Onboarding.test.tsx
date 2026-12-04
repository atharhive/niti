import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Onboarding } from "./Onboarding";

const data = {
  hardware: { gpu_model: "RTX 2050", total_ram_gb: 16, vram_gb: 4 },
  recommendation: {
    tier_id: "standard",
    text_model: "qwen3:4b",
    vision_model: "qwen2.5vl:3b",
    label: "Standard",
    warning: null,
  },
};

describe("Onboarding", () => {
  it("shows the hardware line and the recommendation", () => {
    render(<Onboarding data={data} onInstall={() => {}} />);
    expect(screen.getByText(/RTX 2050/)).toBeDefined();
    expect(screen.getByText(/4 GB VRAM/)).toBeDefined();
    expect(screen.getByText(/qwen3:4b \+ qwen2.5vl:3b/)).toBeDefined();
  });

  it("shows the warning when the tier carries one", () => {
    render(
      <Onboarding
        data={{
          ...data,
          recommendation: { ...data.recommendation, warning: "Low-resource machine" },
        }}
        onInstall={() => {}}
      />,
    );
    expect(screen.getByText(/Low-resource machine/)).toBeDefined();
  });

  it("install button fires", () => {
    const onInstall = vi.fn();
    render(<Onboarding data={data} onInstall={onInstall} />);
    screen.getByText("Install models").click();
    expect(onInstall).toHaveBeenCalledOnce();
  });
});
