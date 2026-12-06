export type CubeAxis = "x" | "y" | "z";
export type CubeLayer = -1 | 0 | 1;
export type CubeDir = 1 | -1;

export type FaceKey = "top" | "front" | "right" | "left" | "back" | "bottom";

/** 3x3 integer rotation matrix stored row-major. */
export type IntMat3 = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface GridVec3 {
  readonly x: CubeLayer;
  readonly y: CubeLayer;
  readonly z: CubeLayer;
}

export interface CubieState {
  readonly id: number;
  readonly home: GridVec3;
  readonly pos: GridVec3;
  readonly mat: IntMat3;
  readonly stickers: Readonly<Partial<Record<FaceKey, string>>>;
}

export interface CubeMove {
  readonly axis: CubeAxis;
  readonly layer: CubeLayer;
  readonly dir: CubeDir;
}

export interface CubeState {
  readonly cubies: readonly CubieState[];
  readonly history: readonly CubeMove[];
}

export const IDENTITY_MAT3: IntMat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export const FACE_NORMALS: Record<FaceKey, readonly [number, number, number]> = {
  top: [0, -1, 0],
  bottom: [0, 1, 0],
  right: [1, 0, 0],
  left: [-1, 0, 0],
  front: [0, 0, 1],
  back: [0, 0, -1],
};

export const FACE_KEYS: readonly FaceKey[] = [
  "top",
  "front",
  "right",
  "left",
  "back",
  "bottom",
];

/**
 * Deterministic 3-move intro scramble (R, U, F') affecting all three
 * front-facing isometric planes (Top, Front, Right) so the speed-solve
 * unwind (F, U', R') is unmistakably visible.
 */
export const INTRO_SCRAMBLE_MOVES: readonly CubeMove[] = [
  { axis: "x", layer: 1, dir: 1 }, // R
  { axis: "y", layer: -1, dir: 1 }, // U
  { axis: "z", layer: 1, dir: -1 }, // F'
];

export const INTRO_UNWIND_MOVES: readonly CubeMove[] = [
  ...INTRO_SCRAMBLE_MOVES,
]
  .reverse()
  .map((m) => ({
    axis: m.axis,
    layer: m.layer,
    dir: (m.dir === 1 ? -1 : 1) as CubeDir,
  }));

export interface ScrollSolveSnapshot {
  readonly stageIndex: 0 | 1 | 2 | 3;
  readonly cube: CubeState;
  readonly activeSlice: {
    readonly axis: CubeAxis;
    readonly layer: CubeLayer;
  } | null;
  readonly angleDeg: number;
  readonly locked: boolean;
}

const COORDS: readonly CubeLayer[] = [-1, 0, 1];

function toLayer(n: number): CubeLayer {
  if (n <= -1) return -1;
  if (n >= 1) return 1;
  return 0;
}

function buildStickers(
  home: GridVec3,
): Readonly<Partial<Record<FaceKey, string>>> {
  const stickers: Partial<Record<FaceKey, string>> = {};
  if (home.y === -1) stickers.top = "top";
  if (home.y === 1) stickers.bottom = "bottom";
  if (home.x === 1) stickers.right = "right";
  if (home.x === -1) stickers.left = "left";
  if (home.z === 1) stickers.front = "front";
  if (home.z === -1) stickers.back = "back";
  return stickers;
}

export function createSolvedCube(): CubeState {
  const cubies: CubieState[] = [];
  let id = 0;
  for (const y of COORDS) {
    for (const z of COORDS) {
      for (const x of COORDS) {
        const home: GridVec3 = { x, y, z };
        cubies.push({
          id,
          home,
          pos: home,
          mat: IDENTITY_MAT3,
          stickers: buildStickers(home),
        });
        id += 1;
      }
    }
  }
  return { cubies, history: [] };
}

function rotationMat3(axis: CubeAxis, dir: CubeDir): IntMat3 {
  if (axis === "x") {
    return [1, 0, 0, 0, 0, -dir, 0, dir, 0];
  }
  if (axis === "y") {
    return [0, 0, dir, 0, 1, 0, -dir, 0, 0];
  }
  return [0, -dir, 0, dir, 0, 0, 0, 0, 1];
}

function mulMat3(a: IntMat3, b: IntMat3): IntMat3 {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],

    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],

    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

export function transformVecByMat3(
  m: IntMat3,
  v: readonly [number, number, number],
): readonly [number, number, number] {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

function rotateGridPos(pos: GridVec3, rot: IntMat3): GridVec3 {
  const [nx, ny, nz] = transformVecByMat3(rot, [pos.x, pos.y, pos.z]);
  return {
    x: toLayer(nx),
    y: toLayer(ny),
    z: toLayer(nz),
  };
}

export function applyMove(
  state: CubeState,
  axis: CubeAxis,
  layer: CubeLayer,
  dir: CubeDir,
  recordHistory = true,
): CubeState {
  const rot = rotationMat3(axis, dir);
  const cubies = state.cubies.map((cubie) => {
    if (cubie.pos[axis] !== layer) return cubie;
    return {
      ...cubie,
      pos: rotateGridPos(cubie.pos, rot),
      mat: mulMat3(rot, cubie.mat),
    };
  });

  return {
    cubies,
    history: recordHistory
      ? [...state.history, { axis, layer, dir }]
      : state.history,
  };
}

export function getMoveHistory(state: CubeState): readonly CubeMove[] {
  return state.history;
}

export function getInverseMove(move: CubeMove): CubeMove {
  return {
    axis: move.axis,
    layer: move.layer,
    dir: (move.dir === 1 ? -1 : 1) as CubeDir,
  };
}

export function generateScramble(
  count = 10,
  seed?: number,
): readonly CubeMove[] {
  const axes: readonly CubeAxis[] = ["x", "y", "z"];
  const layers: readonly CubeLayer[] = [-1, 0, 1];
  const dirs: readonly CubeDir[] = [1, -1];
  const moves: CubeMove[] = [];

  let rng = seed ?? Date.now();
  const nextRand = (): number => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  let lastAxis: CubeAxis | null = null;
  for (let i = 0; i < count; i += 1) {
    const candidateAxes: readonly CubeAxis[] = lastAxis
      ? axes.filter((a) => a !== lastAxis)
      : axes;
    const axis: CubeAxis =
      candidateAxes[Math.floor(nextRand() * candidateAxes.length)] ?? "y";
    const layer = layers[Math.floor(nextRand() * layers.length)] ?? -1;
    const dir = dirs[Math.floor(nextRand() * dirs.length)] ?? 1;
    moves.push({ axis, layer, dir });
    lastAxis = axis;
  }

  return moves;
}

export function isCubeSolved(state: CubeState): boolean {
  return state.cubies.every(
    (cubie) =>
      cubie.pos.x === cubie.home.x &&
      cubie.pos.y === cubie.home.y &&
      cubie.pos.z === cubie.home.z &&
      cubie.mat.every((val, idx) => val === IDENTITY_MAT3[idx]),
  );
}

/**
 * Return a CSS `matrix3d(...)` transform string in column-major order
 * placing a cubie at `pos * tileSize` with orientation `mat`.
 */
export function toMatrix3d(cubie: CubieState, tileSize: number): string {
  const m = cubie.mat;
  const tx = cubie.pos.x * tileSize;
  const ty = cubie.pos.y * tileSize;
  const tz = cubie.pos.z * tileSize;

  return `matrix3d(${m[0]},${m[3]},${m[6]},0,${m[1]},${m[4]},${m[7]},0,${m[2]},${m[5]},${m[8]},0,${tx},${ty},${tz},1)`;
}

let cachedScrollSolveStages:
  | readonly [CubeState, CubeState, CubeState, CubeState]
  | null = null;

function getScrollSolveStages(): readonly [
  CubeState,
  CubeState,
  CubeState,
  CubeState,
] {
  if (cachedScrollSolveStages) return cachedScrollSolveStages;
  let stage0 = createSolvedCube();
  for (const m of INTRO_SCRAMBLE_MOVES) {
    stage0 = applyMove(stage0, m.axis, m.layer, m.dir, false);
  }
  const m0 = INTRO_UNWIND_MOVES[0]!;
  const m1 = INTRO_UNWIND_MOVES[1]!;
  const stage1 = applyMove(stage0, m0.axis, m0.layer, m0.dir, false);
  const stage2 = applyMove(stage1, m1.axis, m1.layer, m1.dir, false);
  const stage3 = createSolvedCube();
  cachedScrollSolveStages = [stage0, stage1, stage2, stage3] as const;
  return cachedScrollSolveStages;
}

export function computeScrollSolveSnapshot(
  progress: number,
): ScrollSolveSnapshot {
  const stages = getScrollSolveStages();
  const t = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));

  if (t >= 0.995) {
    return {
      stageIndex: 3,
      cube: stages[3],
      activeSlice: null,
      angleDeg: 0,
      locked: true,
    };
  }

  if (t <= 0) {
    return {
      stageIndex: 0,
      cube: stages[0],
      activeSlice: null,
      angleDeg: 0,
      locked: false,
    };
  }

  const scaled = t * 3;
  const segment = Math.min(2, Math.floor(scaled)) as 0 | 1 | 2;
  const local = Math.max(0, Math.min(1, scaled - segment));
  const move = INTRO_UNWIND_MOVES[segment]!;
  const eased = 1 - Math.pow(1 - local, 3);

  return {
    stageIndex: segment,
    cube: stages[segment],
    activeSlice: { axis: move.axis, layer: move.layer },
    angleDeg: move.dir * 90 * eased,
    locked: false,
  };
}
