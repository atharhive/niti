export type CubeAgentState =
  | "idle"
  | "working"
  | "approval"
  | "verified"
  | "error";

export type CubeVariant = "hero" | "docked";

export interface NitiCubeProps {
  variant?: CubeVariant;
  state?: CubeAgentState;
  paused?: boolean;
  sizePx?: number;
  interactive?: boolean;
  showControls?: boolean;
  initialSequence?: "solved" | "intro-solve";
  className?: string;
}
