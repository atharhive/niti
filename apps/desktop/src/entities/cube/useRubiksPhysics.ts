import type { MotionValue } from "motion/react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import {
  FACE_NORMALS,
  INTRO_SCRAMBLE_MOVES,
  applyMove,
  computeScrollSolveSnapshot,
  createSolvedCube,
  generateScramble,
  getInverseMove,
  isCubeSolved,
  transformVecByMat3,
  type CubeAxis,
  type CubeDir,
  type CubeLayer,
  type CubeMove,
  type CubeState,
  type CubieState,
  type FaceKey,
} from "./cubeMath";
import type { CubeAgentState, CubeVariant } from "./types";

type Quat = readonly [number, number, number, number]; // [x, y, z, w]

export interface ActiveSlice {
  readonly axis: CubeAxis;
  readonly layer: CubeLayer;
}

interface PendingDrag {
  cubieId: number;
  faceKey: FaceKey;
  startX: number;
  startY: number;
  pointerId: number;
}

interface LockedSliceDrag {
  axis: CubeAxis;
  layer: CubeLayer;
  sign: CubeDir;
  screenAxisX: number;
  screenAxisY: number;
  startX: number;
  startY: number;
  pointerId: number;
}

interface OrbitDrag {
  lastX: number;
  lastY: number;
  pointerId: number;
}

interface SliceAnim {
  axis: CubeAxis;
  layer: CubeLayer;
  angle: number;
  velocity: number;
  target: number;
  commitDir: CubeDir | null;
  recordHistory: boolean;
  hold?: boolean;
  durationMs?: number;
  elapsedMs?: number;
}

interface QueuedMove {
  move: CubeMove;
  recordHistory: boolean;
  durationMs?: number;
  pauseBeforeMs?: number;
}

const DEG_TO_RAD = Math.PI / 180;
const ORBIT_SENSITIVITY = 0.0075;
const SLICE_DEG_PER_PX = 0.72;
const SLICE_SNAP_THRESHOLD_DEG = 25;
const DRAG_DEADZONE_PX = 6;
const VELOCITY_DAMPING_60FPS = 0.92;
const SPRING_STIFFNESS = 340;
const SPRING_DAMPING = 32;
const AUTO_SCRAMBLE_LEN = 5;
const AUTO_TURN_INTERVAL_MS = 750;
const AUTO_PAUSE_BEFORE_SOLVE_MS = 400;
const AUTO_PAUSE_SOLVED_MS = 1400;
const USER_IDLE_RESUME_MS = 4000;
const IDLE_ORBIT_YAW_PER_SEC = 0.22;
const IDLE_ORBIT_PITCH_AMP = 0.06;
const INTRO_HOLD_MS = 100;
const INTRO_MOVE_DURATION_MS = 180;
const INTRO_INTER_MOVE_PAUSE_MS = 45;

function sampleCubicBezier(
  t: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  let u = t;
  for (let i = 0; i < 6; i += 1) {
    const x = ((ax * u + bx) * u + cx) * u - t;
    const dx = (3 * ax * u + 2 * bx) * u + cx;
    if (Math.abs(x) < 1e-5 || Math.abs(dx) < 1e-6) break;
    u -= x / dx;
  }
  const clamped = Math.max(0, Math.min(1, u));
  return ((ay * clamped + by) * clamped + cy) * clamped;
}

type AutoCyclePhase =
  | "scramble"
  | "pause_before_solve"
  | "solve"
  | "pause_solved";

interface AutoCycleState {
  phase: AutoCyclePhase;
  moves: readonly CubeMove[];
  index: number;
}

function normalizeQuat(q: Quat): Quat {
  const len = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
}

function mulQuat(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

function axisAngleQuat(
  ux: number,
  uy: number,
  uz: number,
  angleRad: number,
): Quat {
  const half = angleRad * 0.5;
  const s = Math.sin(half);
  return [ux * s, uy * s, uz * s, Math.cos(half)];
}

function rotateVecByQuat(
  q: Quat,
  v: readonly [number, number, number],
): readonly [number, number, number] {
  const [qx, qy, qz, qw] = q;
  const [vx, vy, vz] = v;
  const ix = qw * vx + qy * vz - qz * vy;
  const iy = qw * vy + qz * vx - qx * vz;
  const iz = qw * vz + qx * vy - qy * vx;
  const iw = -qx * vx - qy * vy - qz * vz;

  return [
    ix * qw + iw * -qx + iy * -qz - iz * -qy,
    iy * qw + iw * -qy + iz * -qx - ix * -qz,
    iz * qw + iw * -qz + ix * -qy - iy * -qx,
  ];
}

export function quatToMatrix3d(q: Quat): string {
  const [x, y, z, w] = q;
  const xx = x * x;
  const yy = y * y;
  const zz = z * z;
  const xy = x * y;
  const xz = x * z;
  const yz = y * z;
  const wx = w * x;
  const wy = w * y;
  const wz = w * z;

  const r00 = 1 - 2 * (yy + zz);
  const r01 = 2 * (xy - wz);
  const r02 = 2 * (xz + wy);

  const r10 = 2 * (xy + wz);
  const r11 = 1 - 2 * (xx + zz);
  const r12 = 2 * (yz - wx);

  const r20 = 2 * (xz - wy);
  const r21 = 2 * (yz + wx);
  const r22 = 1 - 2 * (xx + yy);

  return `matrix3d(${r00.toFixed(5)},${r10.toFixed(5)},${r20.toFixed(5)},0,${r01.toFixed(5)},${r11.toFixed(5)},${r21.toFixed(5)},0,${r02.toFixed(5)},${r12.toFixed(5)},${r22.toFixed(5)},0,0,0,0,1)`;
}

function createInitialQuaternion(): Quat {
  const qx = axisAngleQuat(1, 0, 0, -22 * DEG_TO_RAD);
  const qy = axisAngleQuat(0, 1, 0, -34 * DEG_TO_RAD);
  const qz = axisAngleQuat(0, 0, 1, -4 * DEG_TO_RAD);
  return normalizeQuat(mulQuat(qz, mulQuat(qx, qy)));
}

function sliceTransform(axis: CubeAxis, angleDeg: number): string {
  if (axis === "x") return `rotateX(${angleDeg.toFixed(3)}deg)`;
  if (axis === "y") return `rotateY(${angleDeg.toFixed(3)}deg)`;
  return `rotateZ(${angleDeg.toFixed(3)}deg)`;
}

function crossVec(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): readonly [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function tangentPairForNormal(
  n: readonly [number, number, number],
): [readonly [number, number, number], readonly [number, number, number]] {
  if (Math.abs(n[0]) > 0.5) {
    return [
      [0, 1, 0],
      [0, 0, 1],
    ];
  }
  if (Math.abs(n[1]) > 0.5) {
    return [
      [1, 0, 0],
      [0, 0, 1],
    ];
  }
  return [
    [1, 0, 0],
    [0, 1, 0],
  ];
}

function createIntroScrambledCube(): CubeState {
  let cube = createSolvedCube();
  for (const m of INTRO_SCRAMBLE_MOVES) {
    cube = applyMove(cube, m.axis, m.layer, m.dir, true);
  }
  return cube;
}

function readScrollProgressValue(
  source: MotionValue<number> | number | undefined,
): number | null {
  if (source === undefined) return null;
  if (typeof source === "number") return source;
  return source.get();
}

export interface UseRubiksPhysicsOptions {
  variant: CubeVariant;
  agentState: CubeAgentState;
  paused: boolean;
  reducedMotion: boolean;
  interactive: boolean;
  introSolveSequence?: boolean;
  onIntroSolveComplete?: () => void;
  scrollSolveProgress?: MotionValue<number> | number;
  initialSequence?: "solved" | "intro-solve";
  stageRef: RefObject<HTMLDivElement | null>;
  coreRef: RefObject<HTMLDivElement | null>;
  pivotRef: RefObject<HTMLDivElement | null>;
}

export interface RubiksPhysicsController {
  cubeState: CubeState;
  activeSlice: ActiveSlice | null;
  isSolved: boolean;
  isInteracting: boolean;
  scrollLocked: boolean;
  initialTransform: string;
  onStagePointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onStickerPointerDown: (
    cubieId: number,
    faceKey: FaceKey,
    event: ReactPointerEvent<HTMLElement>,
  ) => void;
  onStagePointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onStagePointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
  scramble: () => void;
  solve: () => void;
  reset: () => void;
}

export function useRubiksPhysics({
  variant,
  agentState,
  paused,
  reducedMotion,
  interactive,
  introSolveSequence = false,
  onIntroSolveComplete,
  scrollSolveProgress,
  initialSequence = "solved",
  stageRef,
  coreRef,
  pivotRef,
}: UseRubiksPhysicsOptions): RubiksPhysicsController {
  const isIntroSolve = introSolveSequence || initialSequence === "intro-solve";
  const hasScrollSolve = !isIntroSolve && scrollSolveProgress !== undefined;

  const initialScrollVal = hasScrollSolve
    ? readScrollProgressValue(scrollSolveProgress)
    : null;
  const initialScrollSnap =
    initialScrollVal !== null
      ? computeScrollSolveSnapshot(reducedMotion ? 1 : initialScrollVal)
      : null;

  const [scrollLocked, setScrollLocked] = useState<boolean>(() =>
    initialScrollSnap ? initialScrollSnap.locked : true,
  );
  const effectiveInteractive = isIntroSolve
    ? false
    : hasScrollSolve
      ? interactive && scrollLocked
      : interactive;

  const [model, setModel] = useState<{
    cube: CubeState;
    activeSlice: ActiveSlice | null;
  }>(() => {
    if (initialScrollSnap) {
      return {
        cube: initialScrollSnap.cube,
        activeSlice: initialScrollSnap.activeSlice,
      };
    }
    return {
      cube:
        isIntroSolve && !reducedMotion
          ? createIntroScrambledCube()
          : createSolvedCube(),
      activeSlice: null,
    };
  });
  const [isInteracting, setIsInteracting] = useState(false);
  const [docVisible, setDocVisible] = useState<boolean>(() =>
    typeof document === "undefined"
      ? true
      : document.visibilityState !== "hidden",
  );

  const cubeRef = useRef<CubeState>(model.cube);

  const docVisibleRef = useRef(docVisible);
  docVisibleRef.current = docVisible;

  const isInteractingRef = useRef(isInteracting);
  isInteractingRef.current = isInteracting;

  const effectiveAgentState: CubeAgentState = isIntroSolve ? "idle" : agentState;

  const quatRef = useRef<Quat>(createInitialQuaternion());
  const velRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const pendingDragRef = useRef<PendingDrag | null>(null);
  const lockedSliceRef = useRef<LockedSliceDrag | null>(null);
  const orbitDragRef = useRef<OrbitDrag | null>(null);
  const sliceAnimRef = useRef<SliceAnim | null>(
    initialScrollSnap?.activeSlice
      ? {
          axis: initialScrollSnap.activeSlice.axis,
          layer: initialScrollSnap.activeSlice.layer,
          angle: initialScrollSnap.angleDeg,
          velocity: 0,
          target: initialScrollSnap.angleDeg,
          commitDir: null,
          recordHistory: false,
          hold: true,
        }
      : null,
  );
  const moveQueueRef = useRef<QueuedMove[]>([]);
  const pauseRemainingMsRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const prevAgentStateRef = useRef<CubeAgentState>(agentState);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userIdleUntilRef = useRef<number>(0);
  const introSolveTriggeredRef = useRef(false);
  const introSolveNotifiedRef = useRef(false);
  const onIntroSolveCompleteRef = useRef(onIntroSolveComplete);
  onIntroSolveCompleteRef.current = onIntroSolveComplete;
  const scrollStateRef = useRef<{
    stageIndex: 0 | 1 | 2 | 3;
    locked: boolean;
    manualOverride: boolean;
    activeSliceKey: string | null;
  }>({
    stageIndex: initialScrollSnap?.stageIndex ?? 3,
    locked: initialScrollSnap?.locked ?? true,
    manualOverride: false,
    activeSliceKey: initialScrollSnap?.activeSlice
      ? `${initialScrollSnap.activeSlice.axis}:${initialScrollSnap.activeSlice.layer}`
      : null,
  });
  const autoCycleRef = useRef<AutoCycleState>({
    phase: "scramble",
    moves: [],
    index: 0,
  });

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const onVisibilityChange = () => {
      setDocVisible(document.visibilityState !== "hidden");
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  const applyCoreTransform = useCallback(() => {
    if (coreRef.current) {
      coreRef.current.style.transform = quatToMatrix3d(quatRef.current);
    }
  }, [coreRef]);

  const applyPivotTransform = useCallback(() => {
    if (!pivotRef.current) return;
    const anim = sliceAnimRef.current;
    if (anim) {
      pivotRef.current.style.transform = sliceTransform(anim.axis, anim.angle);
      return;
    }
    pivotRef.current.style.transform = "";
  }, [pivotRef]);

  useLayoutEffect(() => {
    applyCoreTransform();
    applyPivotTransform();
  });

  const clearAutoTimer = useCallback(() => {
    if (autoTimerRef.current !== null) {
      clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastFrameTimeRef.current = 0;
  }, []);

  const dequeueNextMove = useCallback(() => {
    if (sliceAnimRef.current || lockedSliceRef.current) return false;
    const head = moveQueueRef.current[0];
    if (!head) return false;

    if (head.pauseBeforeMs && head.pauseBeforeMs > 0) {
      pauseRemainingMsRef.current = head.pauseBeforeMs;
      head.pauseBeforeMs = 0;
      return true;
    }

    if (pauseRemainingMsRef.current > 0) {
      return true;
    }

    const next = moveQueueRef.current.shift();
    if (!next) return false;

    const { move, recordHistory, durationMs } = next;
    sliceAnimRef.current = {
      axis: move.axis,
      layer: move.layer,
      angle: 0,
      velocity: 0,
      target: move.dir * 90,
      commitDir: move.dir,
      recordHistory,
      durationMs,
      elapsedMs: durationMs !== undefined ? 0 : undefined,
    };
    setModel((prev) => ({
      ...prev,
      activeSlice: { axis: move.axis, layer: move.layer },
    }));
    return true;
  }, []);

  const tick = useCallback(
    (now: number) => {
      rafRef.current = null;

      if (paused || reducedMotion) {
        lastFrameTimeRef.current = 0;
        return;
      }

      const prevTime = lastFrameTimeRef.current || now;
      const rawDtMs = Math.max(1, now - prevTime);
      const dt = Math.min(0.05, rawDtMs / 1000);
      const timedDtMs = Math.min(200, rawDtMs);
      lastFrameTimeRef.current = now;

      let needsMore = false;

      const scrollLockedByRunway =
        hasScrollSolve && !scrollStateRef.current.locked && !scrollStateRef.current.manualOverride;

      // 1. Inertial whole-cube orbit coast or gentle ambient hero orbit
      if (!orbitDragRef.current && !scrollLockedByRunway) {
        const { vx, vy } = velRef.current;
        if (Math.abs(vx) > 0.00015 || Math.abs(vy) > 0.00015) {
          const qy = axisAngleQuat(0, 1, 0, vx * (dt * 60));
          const qx = axisAngleQuat(1, 0, 0, vy * (dt * 60));
          quatRef.current = normalizeQuat(
            mulQuat(qy, mulQuat(qx, quatRef.current)),
          );
          const damp = Math.pow(VELOCITY_DAMPING_60FPS, dt * 60);
          velRef.current = { vx: vx * damp, vy: vy * damp };
          applyCoreTransform();
          needsMore = true;
        } else {
          velRef.current = { vx: 0, vy: 0 };
          const shouldAmbientOrbit =
            !isIntroSolve &&
            variant === "hero" &&
            effectiveInteractive &&
            effectiveAgentState === "idle" &&
            docVisibleRef.current &&
            !isInteractingRef.current &&
            !lockedSliceRef.current &&
            Date.now() >= userIdleUntilRef.current;

          if (shouldAmbientOrbit) {
            const yaw = IDLE_ORBIT_YAW_PER_SEC * dt;
            const pitch = Math.sin(now * 0.00045) * IDLE_ORBIT_PITCH_AMP * dt;
            const qy = axisAngleQuat(0, 1, 0, yaw);
            const qx = axisAngleQuat(1, 0, 0, pitch);
            quatRef.current = normalizeQuat(
              mulQuat(qy, mulQuat(qx, quatRef.current)),
            );
            applyCoreTransform();
            needsMore = true;
          }
        }
      } else if (orbitDragRef.current) {
        needsMore = true;
      }

      // 2. Active slice spring snap, timed speedcube move, or queued pause
      const anim = sliceAnimRef.current;
      if (scrollLockedByRunway) {
        if (anim?.hold) {
          applyPivotTransform();
        }
      } else if (anim && !lockedSliceRef.current) {
        let moveSettled = false;

        if (anim.durationMs !== undefined) {
          const nextElapsed = (anim.elapsedMs ?? 0) + timedDtMs;
          anim.elapsedMs = nextElapsed;
          const progress = Math.min(1, nextElapsed / anim.durationMs);
          const eased = sampleCubicBezier(progress, 0.22, 1, 0.36, 1);
          anim.angle = anim.target * eased;
          if (progress >= 1) {
            moveSettled = true;
          }
        } else {
          const disp = anim.target - anim.angle;
          const accel = SPRING_STIFFNESS * disp - SPRING_DAMPING * anim.velocity;
          anim.velocity += accel * dt;
          anim.angle += anim.velocity * dt;
          if (Math.abs(disp) < 0.35 && Math.abs(anim.velocity) < 1.2) {
            moveSettled = true;
          }
        }

        if (moveSettled) {
          anim.angle = anim.target;
          anim.velocity = 0;
          if (!anim.hold) {
            const committedCube =
              anim.commitDir !== null
                ? applyMove(
                    cubeRef.current,
                    anim.axis,
                    anim.layer,
                    anim.commitDir,
                    anim.recordHistory,
                  )
                : cubeRef.current;
            cubeRef.current = committedCube;
            sliceAnimRef.current = null;
            if (pivotRef.current) {
              pivotRef.current.style.transform = "";
            }
            setModel({ cube: committedCube, activeSlice: null });

            if (
              isIntroSolve &&
              moveQueueRef.current.length === 0 &&
              isCubeSolved(committedCube) &&
              !introSolveNotifiedRef.current
            ) {
              introSolveNotifiedRef.current = true;
              onIntroSolveCompleteRef.current?.();
            } else if (dequeueNextMove()) {
              needsMore = true;
            }
          } else {
            applyPivotTransform();
          }
        } else {
          applyPivotTransform();
          needsMore = true;
        }
      } else if (!lockedSliceRef.current && moveQueueRef.current.length > 0) {
        if (pauseRemainingMsRef.current > 0) {
          pauseRemainingMsRef.current = Math.max(
            0,
            pauseRemainingMsRef.current - timedDtMs,
          );
          if (pauseRemainingMsRef.current > 0) {
            needsMore = true;
          }
        }
        if (pauseRemainingMsRef.current <= 0 && dequeueNextMove()) {
          needsMore = true;
        }
      }

      if (needsMore) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        lastFrameTimeRef.current = 0;
      }
    },
    [
      applyCoreTransform,
      applyPivotTransform,
      dequeueNextMove,
      effectiveAgentState,
      effectiveInteractive,
      hasScrollSolve,
      isIntroSolve,
      paused,
      pivotRef,
      reducedMotion,
      variant,
    ],
  );

  const ensureLoop = useCallback(() => {
    if (paused || reducedMotion) return;
    if (rafRef.current === null) {
      if (lastFrameTimeRef.current === 0) {
        lastFrameTimeRef.current =
          typeof performance !== "undefined" ? performance.now() : Date.now();
      }
      rafRef.current = requestAnimationFrame(tick);
    }
  }, [paused, reducedMotion, tick]);

  useEffect(() => {
    const heroAutoActive =
      !isIntroSolve &&
      variant === "hero" &&
      effectiveInteractive &&
      effectiveAgentState === "idle" &&
      docVisible &&
      !isInteracting;

    if (paused || reducedMotion || !docVisible) {
      stopLoop();
    } else if (
      heroAutoActive ||
      sliceAnimRef.current ||
      pauseRemainingMsRef.current > 0 ||
      moveQueueRef.current.length > 0 ||
      Math.abs(velRef.current.vx) > 0.0002 ||
      Math.abs(velRef.current.vy) > 0.0002
    ) {
      ensureLoop();
    }
    return () => stopLoop();
  }, [
    docVisible,
    effectiveAgentState,
    effectiveInteractive,
    ensureLoop,
    isInteracting,
    isIntroSolve,
    paused,
    reducedMotion,
    stopLoop,
    variant,
  ]);

  const queueMoves = useCallback(
    (
      moves: readonly CubeMove[],
      recordHistory: boolean,
      replaceExisting = false,
      timing?: { durationMs: number; interMovePauseMs?: number },
    ) => {
      if (replaceExisting) {
        moveQueueRef.current = [];
        pauseRemainingMsRef.current = 0;
      }
      if (reducedMotion || paused) {
        let nextCube = cubeRef.current;
        for (const m of moves) {
          nextCube = applyMove(nextCube, m.axis, m.layer, m.dir, recordHistory);
        }
        cubeRef.current = nextCube;
        sliceAnimRef.current = null;
        setModel({ cube: nextCube, activeSlice: null });
        if (
          isIntroSolve &&
          isCubeSolved(nextCube) &&
          !introSolveNotifiedRef.current
        ) {
          introSolveNotifiedRef.current = true;
          onIntroSolveCompleteRef.current?.();
        }
        return;
      }

      moves.forEach((m, index) => {
        moveQueueRef.current.push({
          move: m,
          recordHistory,
          durationMs: timing?.durationMs,
          pauseBeforeMs:
            index > 0 ? (timing?.interMovePauseMs ?? 0) : 0,
        });
      });
      if (!sliceAnimRef.current && !lockedSliceRef.current) {
        dequeueNextMove();
      }
      ensureLoop();
    },
    [dequeueNextMove, ensureLoop, isIntroSolve, paused, reducedMotion],
  );

  const settleAutoTurnForManualControl = useCallback(() => {
    clearAutoTimer();
    moveQueueRef.current = [];
    userIdleUntilRef.current = Date.now() + USER_IDLE_RESUME_MS;

    const anim = sliceAnimRef.current;
    if (anim && !lockedSliceRef.current) {
      if (anim.commitDir !== null) {
        const committedCube = applyMove(
          cubeRef.current,
          anim.axis,
          anim.layer,
          anim.commitDir,
          anim.recordHistory,
        );
        cubeRef.current = committedCube;
        sliceAnimRef.current = null;
        if (pivotRef.current) {
          pivotRef.current.style.transform = "";
        }
        setModel({ cube: committedCube, activeSlice: null });
      } else {
        sliceAnimRef.current = null;
        if (pivotRef.current) {
          pivotRef.current.style.transform = "";
        }
        setModel((prev) => ({ ...prev, activeSlice: null }));
      }
    }
  }, [clearAutoTimer, pivotRef]);

  const scramble = useCallback(() => {
    if (hasScrollSolve) {
      scrollStateRef.current.manualOverride = true;
    }
    settleAutoTurnForManualControl();
    const moves = generateScramble(variant === "docked" ? 6 : 10);
    queueMoves(moves, true, true);
  }, [hasScrollSolve, queueMoves, settleAutoTurnForManualControl, variant]);

  const solve = useCallback(() => {
    if (lockedSliceRef.current) return;
    settleAutoTurnForManualControl();

    const combinedHistory = [...cubeRef.current.history];
    if (combinedHistory.length === 0) {
      sliceAnimRef.current = null;
      const solved = createSolvedCube();
      cubeRef.current = solved;
      setModel({ cube: solved, activeSlice: null });
      return;
    }

    const unwind = [...combinedHistory].reverse().map(getInverseMove);
    const cleared = { ...cubeRef.current, history: [] as readonly CubeMove[] };
    cubeRef.current = cleared;
    setModel((prev) => ({ ...prev, cube: cleared }));
    queueMoves(unwind, false, true);
  }, [queueMoves, settleAutoTurnForManualControl]);

  const reset = useCallback(() => {
    if (hasScrollSolve) {
      scrollStateRef.current.manualOverride = false;
    }
    clearAutoTimer();
    stopLoop();
    userIdleUntilRef.current = Date.now() + USER_IDLE_RESUME_MS;
    autoCycleRef.current = { phase: "scramble", moves: [], index: 0 };
    moveQueueRef.current = [];
    sliceAnimRef.current = null;
    lockedSliceRef.current = null;
    pendingDragRef.current = null;
    orbitDragRef.current = null;
    velRef.current = { vx: 0, vy: 0 };
    quatRef.current = createInitialQuaternion();
    const solved = createSolvedCube();
    cubeRef.current = solved;
    setModel({ cube: solved, activeSlice: null });
    applyCoreTransform();
    applyPivotTransform();
  }, [
    applyCoreTransform,
    applyPivotTransform,
    clearAutoTimer,
    hasScrollSolve,
    stopLoop,
  ]);

  const applyScrollProgress = useCallback(
    (rawValue: number) => {
      if (!hasScrollSolve) return;
      const effectiveVal = reducedMotion ? 1 : rawValue;

      let exitingOverride = false;
      if (scrollStateRef.current.manualOverride) {
        if (effectiveVal < 0.88 && !isInteractingRef.current) {
          scrollStateRef.current.manualOverride = false;
          exitingOverride = true;
        } else {
          return;
        }
      }

      const snap = computeScrollSolveSnapshot(effectiveVal);
      const leavingLocked = scrollStateRef.current.locked && !snap.locked;

      if (exitingOverride || leavingLocked || !snap.locked) {
        clearAutoTimer();
        moveQueueRef.current = [];
        pauseRemainingMsRef.current = 0;
        autoCycleRef.current = { phase: "scramble", moves: [], index: 0 };
        velRef.current = { vx: 0, vy: 0 };
        lockedSliceRef.current = null;
        pendingDragRef.current = null;
        orbitDragRef.current = null;
        if (exitingOverride || leavingLocked) {
          setIsInteracting(false);
        }
      }

      const clampedT = Math.max(0, Math.min(1, effectiveVal));
      const baseQuat = createInitialQuaternion();

      if (!reducedMotion && clampedT < 0.995) {
        const arch = Math.sin(clampedT * Math.PI);
        const qYaw = axisAngleQuat(0, 1, 0, (clampedT - 0.5) * 0.22);
        const qPitch = axisAngleQuat(1, 0, 0, arch * 0.08);
        quatRef.current = normalizeQuat(
          mulQuat(qYaw, mulQuat(qPitch, baseQuat)),
        );
        applyCoreTransform();
      } else if (
        clampedT >= 0.995 &&
        !scrollStateRef.current.locked &&
        !isInteractingRef.current &&
        !orbitDragRef.current
      ) {
        quatRef.current = baseQuat;
        applyCoreTransform();
      }

      if (snap.activeSlice) {
        sliceAnimRef.current = {
          axis: snap.activeSlice.axis,
          layer: snap.activeSlice.layer,
          angle: snap.angleDeg,
          velocity: 0,
          target: snap.angleDeg,
          commitDir: null,
          recordHistory: false,
          hold: true,
        };
      } else {
        sliceAnimRef.current = null;
        if (pivotRef.current) {
          pivotRef.current.style.transform = "";
        }
      }

      const nextSliceKey = snap.activeSlice
        ? `${snap.activeSlice.axis}:${snap.activeSlice.layer}`
        : null;
      const stageChanged = snap.stageIndex !== scrollStateRef.current.stageIndex;
      const lockChanged = snap.locked !== scrollStateRef.current.locked;
      const sliceChanged = nextSliceKey !== scrollStateRef.current.activeSliceKey;
      const cubeDiverged = !snap.locked && cubeRef.current !== snap.cube;

      if (
        stageChanged ||
        lockChanged ||
        sliceChanged ||
        exitingOverride ||
        leavingLocked ||
        cubeDiverged
      ) {
        scrollStateRef.current.stageIndex = snap.stageIndex;
        scrollStateRef.current.locked = snap.locked;
        scrollStateRef.current.activeSliceKey = nextSliceKey;
        cubeRef.current = snap.cube;
        setModel({ cube: snap.cube, activeSlice: snap.activeSlice });
        if (lockChanged) {
          setScrollLocked(snap.locked);
          if (snap.locked) {
            userIdleUntilRef.current = Date.now() + 900;
          }
        }
      } else {
        applyPivotTransform();
      }
    },
    [
      applyCoreTransform,
      applyPivotTransform,
      clearAutoTimer,
      hasScrollSolve,
      pivotRef,
      reducedMotion,
    ],
  );

  useEffect(() => {
    if (!hasScrollSolve || scrollSolveProgress === undefined) return undefined;
    if (typeof scrollSolveProgress === "number") {
      applyScrollProgress(scrollSolveProgress);
      return undefined;
    }
    applyScrollProgress(scrollSolveProgress.get());
    return scrollSolveProgress.on("change", applyScrollProgress);
  }, [applyScrollProgress, hasScrollSolve, scrollSolveProgress]);

  // Rapid 3-step mechanical solve sequence when introSolveSequence is true
  useEffect(() => {
    if (!isIntroSolve || paused || introSolveTriggeredRef.current) {
      return undefined;
    }

    if (reducedMotion) {
      introSolveTriggeredRef.current = true;
      if (!isCubeSolved(cubeRef.current)) {
        const solved = createSolvedCube();
        cubeRef.current = solved;
        setModel({ cube: solved, activeSlice: null });
      }
      if (!introSolveNotifiedRef.current) {
        introSolveNotifiedRef.current = true;
        onIntroSolveCompleteRef.current?.();
      }
      return undefined;
    }

    const timer = setTimeout(() => {
      if (introSolveTriggeredRef.current) return;
      introSolveTriggeredRef.current = true;
      const history = [...cubeRef.current.history];
      if (history.length === 0) return;
      const unwind = history.reverse().map(getInverseMove);
      const cleared = { ...cubeRef.current, history: [] as readonly CubeMove[] };
      cubeRef.current = cleared;
      setModel((prev) => ({ ...prev, cube: cleared }));
      queueMoves(unwind, false, true, {
        durationMs: INTRO_MOVE_DURATION_MS,
        interMovePauseMs: INTRO_INTER_MOVE_PAUSE_MS,
      });
    }, INTRO_HOLD_MS);

    return () => clearTimeout(timer);
  }, [isIntroSolve, paused, queueMoves, reducedMotion]);

  // Continuous autonomous self-solving idle sequence on hero cube
  useEffect(() => {
    const canAutoPlay =
      !isIntroSolve &&
      variant === "hero" &&
      effectiveInteractive &&
      agentState === "idle" &&
      !paused &&
      !reducedMotion &&
      docVisible &&
      !isInteracting;

    if (!canAutoPlay) {
      clearAutoTimer();
      return undefined;
    }

    let cancelled = false;

    const scheduleStep = (delayMs: number) => {
      clearAutoTimer();
      autoTimerRef.current = setTimeout(() => {
        if (cancelled || !docVisibleRef.current || isInteractingRef.current) {
          return;
        }
        if (lockedSliceRef.current || orbitDragRef.current) {
          scheduleStep(500);
          return;
        }
        const nowMs = Date.now();
        if (nowMs < userIdleUntilRef.current) {
          scheduleStep(userIdleUntilRef.current - nowMs);
          return;
        }
        if (sliceAnimRef.current || moveQueueRef.current.length > 0) {
          scheduleStep(200);
          return;
        }

        const cycle = autoCycleRef.current;

        // If user left the cube manually scrambled before walking away, solve it back cleanly first
        if (
          cycle.phase === "scramble" &&
          cycle.index === 0 &&
          cubeRef.current.history.length > 0
        ) {
          cycle.phase = "solve";
          cycle.moves = [...cubeRef.current.history]
            .reverse()
            .map(getInverseMove);
          const cleared = { ...cubeRef.current, history: [] as readonly CubeMove[] };
          cubeRef.current = cleared;
          setModel((prev) => ({ ...prev, cube: cleared }));
          cycle.index = 0;
        }

        if (cycle.phase === "scramble") {
          if (cycle.index === 0 || cycle.moves.length === 0) {
            cycle.moves = generateScramble(AUTO_SCRAMBLE_LEN);
            cycle.index = 0;
          }
          const nextMove = cycle.moves[cycle.index];
          if (nextMove) {
            queueMoves([nextMove], true, false);
            cycle.index += 1;
            if (cycle.index >= cycle.moves.length) {
              cycle.phase = "pause_before_solve";
              scheduleStep(AUTO_PAUSE_BEFORE_SOLVE_MS + 280);
            } else {
              scheduleStep(AUTO_TURN_INTERVAL_MS);
            }
            return;
          }
        }

        if (cycle.phase === "pause_before_solve") {
          const hist = cubeRef.current.history;
          cycle.phase = "solve";
          cycle.moves = [...hist].reverse().map(getInverseMove);
          const cleared = { ...cubeRef.current, history: [] as readonly CubeMove[] };
          cubeRef.current = cleared;
          setModel((prev) => ({ ...prev, cube: cleared }));
          cycle.index = 0;
          scheduleStep(120);
          return;
        }

        if (cycle.phase === "solve") {
          const nextInv = cycle.moves[cycle.index];
          if (nextInv) {
            queueMoves([nextInv], false, false);
            cycle.index += 1;
            if (cycle.index >= cycle.moves.length) {
              cycle.phase = "pause_solved";
              scheduleStep(AUTO_PAUSE_SOLVED_MS + 280);
            } else {
              scheduleStep(AUTO_TURN_INTERVAL_MS);
            }
            return;
          }
          cycle.phase = "pause_solved";
          scheduleStep(AUTO_PAUSE_SOLVED_MS);
          return;
        }

        // pause_solved -> start a fresh scramble-and-solve cycle
        cycle.phase = "scramble";
        cycle.moves = generateScramble(AUTO_SCRAMBLE_LEN);
        cycle.index = 0;
        scheduleStep(120);
      }, delayMs);
    };

    const initialWait = Math.max(550, userIdleUntilRef.current - Date.now());
    scheduleStep(initialWait);

    return () => {
      cancelled = true;
      clearAutoTimer();
    };
  }, [
    agentState,
    clearAutoTimer,
    docVisible,
    effectiveInteractive,
    isIntroSolve,
    isInteracting,
    paused,
    queueMoves,
    reducedMotion,
    variant,
  ]);

  // React cleanly to agentState choreography changes
  useEffect(() => {
    if (isIntroSolve) {
      prevAgentStateRef.current = agentState;
      return undefined;
    }

    const prev = prevAgentStateRef.current;
    prevAgentStateRef.current = agentState;

    if (agentState === "approval") {
      moveQueueRef.current = [];
      if (!lockedSliceRef.current) {
        sliceAnimRef.current = {
          axis: "y",
          layer: 0,
          angle: sliceAnimRef.current?.angle ?? 0,
          velocity: 0,
          target: -45,
          commitDir: null,
          recordHistory: false,
          hold: true,
        };
        setModel((m) => ({ ...m, activeSlice: { axis: "y", layer: 0 } }));
        ensureLoop();
      }
      return;
    }

    if (prev === "approval" && sliceAnimRef.current?.hold) {
      sliceAnimRef.current = {
        ...sliceAnimRef.current,
        target: 0,
        commitDir: null,
        hold: false,
      };
      ensureLoop();
    }

    if (agentState === "verified") {
      if (!isCubeSolved(cubeRef.current) && cubeRef.current.history.length > 0) {
        solve();
      }
      return;
    }

    if (agentState === "working" && !paused && !reducedMotion) {
      const enqueueCycle = () => {
        if (
          !lockedSliceRef.current &&
          !sliceAnimRef.current &&
          moveQueueRef.current.length === 0
        ) {
          const moves = generateScramble(3);
          queueMoves(moves, true, false);
        }
      };
      enqueueCycle();
      const timer = setInterval(enqueueCycle, 1600);
      return () => clearInterval(timer);
    }

    return undefined;
  }, [agentState, ensureLoop, isIntroSolve, paused, queueMoves, reducedMotion, solve]);

  const capturePointer = useCallback(
    (pointerId: number) => {
      const el = stageRef.current;
      if (!el || typeof el.setPointerCapture !== "function") return;
      try {
        el.setPointerCapture(pointerId);
      } catch {
        // Ignore in jsdom or synthetic pointer tests
      }
    },
    [stageRef],
  );

  const releasePointer = useCallback(
    (pointerId: number) => {
      const el = stageRef.current;
      if (!el || typeof el.releasePointerCapture !== "function") return;
      try {
        if (el.hasPointerCapture?.(pointerId)) {
          el.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore in jsdom
      }
    },
    [stageRef],
  );

  const onStagePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!effectiveInteractive) return;
      if (pendingDragRef.current || lockedSliceRef.current) return;

      if (hasScrollSolve) {
        scrollStateRef.current.manualOverride = true;
      }
      event.preventDefault();
      settleAutoTurnForManualControl();
      capturePointer(event.pointerId);
      velRef.current = { vx: 0, vy: 0 };
      orbitDragRef.current = {
        lastX: event.clientX,
        lastY: event.clientY,
        pointerId: event.pointerId,
      };
      setIsInteracting(true);
      ensureLoop();
    },
    [
      capturePointer,
      ensureLoop,
      effectiveInteractive,
      hasScrollSolve,
      settleAutoTurnForManualControl,
    ],
  );

  const onStickerPointerDown = useCallback(
    (
      cubieId: number,
      faceKey: FaceKey,
      event: ReactPointerEvent<HTMLElement>,
    ) => {
      if (!effectiveInteractive) return;
      event.stopPropagation();

      if (hasScrollSolve) {
        scrollStateRef.current.manualOverride = true;
      }

      if (event.button === 2 || event.shiftKey) {
        event.preventDefault();
        settleAutoTurnForManualControl();
        capturePointer(event.pointerId);
        velRef.current = { vx: 0, vy: 0 };
        orbitDragRef.current = {
          lastX: event.clientX,
          lastY: event.clientY,
          pointerId: event.pointerId,
        };
        setIsInteracting(true);
        ensureLoop();
        return;
      }

      if (event.button !== 0) return;

      event.preventDefault();
      settleAutoTurnForManualControl();
      capturePointer(event.pointerId);
      pendingDragRef.current = {
        cubieId,
        faceKey,
        startX: event.clientX,
        startY: event.clientY,
        pointerId: event.pointerId,
      };
      setIsInteracting(true);
    },
    [
      capturePointer,
      ensureLoop,
      effectiveInteractive,
      hasScrollSolve,
      settleAutoTurnForManualControl,
    ],
  );

  const onStagePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!effectiveInteractive) return;
      if (
        orbitDragRef.current?.pointerId === event.pointerId ||
        pendingDragRef.current?.pointerId === event.pointerId ||
        lockedSliceRef.current?.pointerId === event.pointerId
      ) {
        userIdleUntilRef.current = Date.now() + USER_IDLE_RESUME_MS;
      }

      const orbit = orbitDragRef.current;
      if (orbit && orbit.pointerId === event.pointerId) {
        const dx = event.clientX - orbit.lastX;
        const dy = event.clientY - orbit.lastY;
        orbit.lastX = event.clientX;
        orbit.lastY = event.clientY;

        const dvx = dx * ORBIT_SENSITIVITY;
        const dvy = -dy * ORBIT_SENSITIVITY;
        const qy = axisAngleQuat(0, 1, 0, dvx);
        const qx = axisAngleQuat(1, 0, 0, dvy);
        quatRef.current = normalizeQuat(
          mulQuat(qy, mulQuat(qx, quatRef.current)),
        );
        velRef.current = {
          vx: velRef.current.vx * 0.45 + dvx * 0.55,
          vy: velRef.current.vy * 0.45 + dvy * 0.55,
        };
        applyCoreTransform();
        return;
      }

      const pending = pendingDragRef.current;
      if (pending && pending.pointerId === event.pointerId) {
        const totalDx = event.clientX - pending.startX;
        const totalDy = event.clientY - pending.startY;
        const dist = Math.hypot(totalDx, totalDy);
        if (dist < DRAG_DEADZONE_PX) return;

        const cubie: CubieState | undefined = cubeRef.current.cubies.find(
          (c) => c.id === pending.cubieId,
        );
        if (!cubie) {
          pendingDragRef.current = null;
          return;
        }

        const nCube = transformVecByMat3(
          cubie.mat,
          FACE_NORMALS[pending.faceKey],
        );
        const [t1, t2] = tangentPairForNormal(nCube);
        const s1 = rotateVecByQuat(quatRef.current, t1);
        const s2 = rotateVecByQuat(quatRef.current, t2);

        const len1 = Math.hypot(s1[0], s1[1]);
        const len2 = Math.hypot(s2[0], s2[1]);
        const dragNx = totalDx / dist;
        const dragNy = totalDy / dist;

        const score1 =
          len1 > 0.12 ? Math.abs((dragNx * s1[0] + dragNy * s1[1]) / len1) : -1;
        const score2 =
          len2 > 0.12 ? Math.abs((dragNx * s2[0] + dragNy * s2[1]) / len2) : -1;

        if (score1 < 0 && score2 < 0) return;

        const useFirst = score1 >= score2;
        const chosenTangent = useFirst ? t1 : t2;
        const chosenScreen = useFirst ? s1 : s2;
        const chosenLen = useFirst ? len1 : len2;

        const rawDot = dragNx * chosenScreen[0] + dragNy * chosenScreen[1];
        const swipeSign = rawDot >= 0 ? 1 : -1;
        const u: readonly [number, number, number] = [
          chosenTangent[0] * swipeSign,
          chosenTangent[1] * swipeSign,
          chosenTangent[2] * swipeSign,
        ];

        const cross = crossVec(nCube, u);
        let axis: CubeAxis = "y";
        let sign: CubeDir = 1;
        if (Math.abs(cross[0]) > 0.5) {
          axis = "x";
          sign = cross[0] > 0 ? 1 : -1;
        } else if (Math.abs(cross[1]) > 0.5) {
          axis = "y";
          sign = cross[1] > 0 ? 1 : -1;
        } else {
          axis = "z";
          sign = cross[2] > 0 ? 1 : -1;
        }

        const screenAxisX = (chosenScreen[0] / chosenLen) * swipeSign;
        const screenAxisY = (chosenScreen[1] / chosenLen) * swipeSign;
        const layer = cubie.pos[axis];

        pendingDragRef.current = null;
        lockedSliceRef.current = {
          axis,
          layer,
          sign,
          screenAxisX,
          screenAxisY,
          startX: pending.startX,
          startY: pending.startY,
          pointerId: pending.pointerId,
        };
        sliceAnimRef.current = {
          axis,
          layer,
          angle: 0,
          velocity: 0,
          target: 0,
          commitDir: null,
          recordHistory: true,
        };
        setModel((prev) => ({ ...prev, activeSlice: { axis, layer } }));
      }

      const locked = lockedSliceRef.current;
      if (locked && locked.pointerId === event.pointerId) {
        const dx = event.clientX - locked.startX;
        const dy = event.clientY - locked.startY;
        const projPx = dx * locked.screenAxisX + dy * locked.screenAxisY;
        const rawAngle = locked.sign * projPx * SLICE_DEG_PER_PX;
        const clamped = Math.max(-115, Math.min(115, rawAngle));

        if (sliceAnimRef.current) {
          sliceAnimRef.current.angle = clamped;
          applyPivotTransform();
        }
      }
    },
    [applyCoreTransform, applyPivotTransform, effectiveInteractive],
  );

  const onStagePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      releasePointer(event.pointerId);
      userIdleUntilRef.current = Date.now() + USER_IDLE_RESUME_MS;

      if (orbitDragRef.current?.pointerId === event.pointerId) {
        orbitDragRef.current = null;
        setIsInteracting(false);
        ensureLoop();
        return;
      }

      if (pendingDragRef.current?.pointerId === event.pointerId) {
        pendingDragRef.current = null;
        setIsInteracting(false);
        return;
      }

      const locked = lockedSliceRef.current;
      if (locked && locked.pointerId === event.pointerId) {
        lockedSliceRef.current = null;
        setIsInteracting(false);

        const anim = sliceAnimRef.current;
        if (anim) {
          const absAngle = Math.abs(anim.angle);
          if (absAngle >= SLICE_SNAP_THRESHOLD_DEG) {
            const snapSign = (anim.angle >= 0 ? 1 : -1) as CubeDir;
            anim.target = snapSign * 90;
            anim.commitDir = snapSign;
          } else {
            anim.target = 0;
            anim.commitDir = null;
          }
          ensureLoop();
        }
      }
    },
    [ensureLoop, releasePointer],
  );

  return {
    cubeState: model.cube,
    activeSlice: model.activeSlice,
    isSolved: isCubeSolved(model.cube),
    isInteracting,
    scrollLocked,
    initialTransform: quatToMatrix3d(quatRef.current),
    onStagePointerDown,
    onStickerPointerDown,
    onStagePointerMove,
    onStagePointerUp,
    scramble,
    solve,
    reset,
  };
}
