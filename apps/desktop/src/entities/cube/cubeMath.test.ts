import { describe, expect, it } from "vitest";
import {
  applyMove,
  computeScrollSolveSnapshot,
  createSolvedCube,
  generateScramble,
  getInverseMove,
  getMoveHistory,
  isCubeSolved,
  toMatrix3d,
} from "./cubeMath";

describe("entities/cube/cubeMath", () => {
  it("creates a 27-cubie solved cube with exact identity matrices", () => {
    const cube = createSolvedCube();
    expect(cube.cubies).toHaveLength(27);
    expect(isCubeSolved(cube)).toBe(true);
    expect(getMoveHistory(cube)).toHaveLength(0);
  });

  it("returns to exact identity after 4 identical quarter-turns on any axis and layer", () => {
    const axes = ["x", "y", "z"] as const;
    const layers = [-1, 0, 1] as const;
    const dirs = [1, -1] as const;

    for (const axis of axes) {
      for (const layer of layers) {
        for (const dir of dirs) {
          let state = createSolvedCube();
          for (let i = 0; i < 4; i += 1) {
            state = applyMove(state, axis, layer, dir);
          }
          expect(isCubeSolved(state)).toBe(true);
        }
      }
    }
  });

  it("restores solved state identically when inverse moves are applied in reverse order", () => {
    const scramble = generateScramble(14, 42);
    let state = createSolvedCube();

    for (const move of scramble) {
      state = applyMove(state, move.axis, move.layer, move.dir);
    }
    expect(isCubeSolved(state)).toBe(false);
    expect(getMoveHistory(state)).toHaveLength(14);

    const history = [...getMoveHistory(state)].reverse();
    for (const move of history) {
      const inv = getInverseMove(move);
      state = applyMove(state, inv.axis, inv.layer, inv.dir, false);
    }

    expect(isCubeSolved(state)).toBe(true);
  });

  it("formats column-major CSS matrix3d transforms cleanly", () => {
    const cube = createSolvedCube();
    const corner = cube.cubies[0];
    expect(toMatrix3d(corner, 60)).toBe(
      "matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,-60,-60,-60,1)",
    );
  });

  it("computes deterministic bidirectional scroll-solve snapshots from scrambled to solved", () => {
    const start = computeScrollSolveSnapshot(0);
    expect(start.stageIndex).toBe(0);
    expect(start.locked).toBe(false);
    expect(isCubeSolved(start.cube)).toBe(false);

    const midMove1 = computeScrollSolveSnapshot(0.15);
    expect(midMove1.stageIndex).toBe(0);
    expect(midMove1.activeSlice).toEqual({ axis: "z", layer: 1 });
    expect(midMove1.angleDeg).toBeGreaterThan(0);

    const midMove2 = computeScrollSolveSnapshot(0.5);
    expect(midMove2.stageIndex).toBe(1);
    expect(midMove2.activeSlice).toEqual({ axis: "y", layer: -1 });
    expect(midMove2.angleDeg).toBeLessThan(0);

    const midMove3 = computeScrollSolveSnapshot(0.82);
    expect(midMove3.stageIndex).toBe(2);
    expect(midMove3.activeSlice).toEqual({ axis: "x", layer: 1 });

    const end = computeScrollSolveSnapshot(1);
    expect(end.stageIndex).toBe(3);
    expect(end.locked).toBe(true);
    expect(end.activeSlice).toBeNull();
    expect(isCubeSolved(end.cube)).toBe(true);
  });
});
