import { describe, expect, it } from "vitest";
import {
  applyMove,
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
});
