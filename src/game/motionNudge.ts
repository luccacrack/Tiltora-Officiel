export type NudgeDirection = -1 | 0 | 1;

export interface MotionSample {
  /** Linear lateral acceleration in m/s^2 (without gravity), if provided by sensor */
  ax: number | null;
  /** Lateral acceleration including gravity in m/s^2 (fallback when linear ax is null) */
  axWithGravity: number | null;
  /** Gyroscope rotation rate around vertical/tilt axis (deg/s), used to reinforce lateral flicks */
  rotGammaDegPerSec: number | null;
  /** Monotonic timestamp in ms */
  nowMs: number;
}

export interface MotionNudgeTracker {
  gravityX: number;
  hasGravityInit: boolean;
  lastTriggerMs: number;
  lastDir: NudgeDirection;
}

export const MOTION_NUDGE_COOLDOWN_MS = 420;
export const LINEAR_ACCEL_THRESHOLD = 6.8;
export const GYRO_ROTATION_THRESHOLD = 195;

export function createMotionNudgeTracker(): MotionNudgeTracker {
  return {
    gravityX: 0,
    hasGravityInit: false,
    lastTriggerMs: -10_000,
    lastDir: 0,
  };
}

/**
 * Detects a crisp left (-1) or right (+1) lateral shake/flick from DeviceMotion
 * accelerometer + gyroscope readings, with gravity isolation and a refractory
 * cooldown to prevent hand-rebound double triggers or accidental tilt.
 */
export function evaluateMotionNudge(
  tracker: MotionNudgeTracker,
  sample: MotionSample,
): NudgeDirection {
  let linearX = 0;

  if (typeof sample.ax === 'number' && Number.isFinite(sample.ax)) {
    linearX = sample.ax;
  } else if (
    typeof sample.axWithGravity === 'number' &&
    Number.isFinite(sample.axWithGravity)
  ) {
    if (!tracker.hasGravityInit) {
      tracker.gravityX = sample.axWithGravity;
      tracker.hasGravityInit = true;
      linearX = 0;
    } else {
      tracker.gravityX = tracker.gravityX * 0.85 + sample.axWithGravity * 0.15;
      linearX = sample.axWithGravity - tracker.gravityX;
    }
  }

  const rotGamma =
    typeof sample.rotGammaDegPerSec === 'number' && Number.isFinite(sample.rotGammaDegPerSec)
      ? sample.rotGammaDegPerSec
      : 0;

  if (sample.nowMs - tracker.lastTriggerMs < MOTION_NUDGE_COOLDOWN_MS) {
    return 0;
  }

  let detected: NudgeDirection = 0;

  if (Math.abs(linearX) >= LINEAR_ACCEL_THRESHOLD) {
    detected = linearX > 0 ? 1 : -1;
  } else if (Math.abs(rotGamma) >= GYRO_ROTATION_THRESHOLD) {
    detected = rotGamma > 0 ? 1 : -1;
  }

  if (detected !== 0) {
    tracker.lastTriggerMs = sample.nowMs;
    tracker.lastDir = detected;
  }

  return detected;
}
