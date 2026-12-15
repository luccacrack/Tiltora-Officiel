import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOTION_NUDGE_COOLDOWN_MS,
  createMotionNudgeTracker,
  evaluateMotionNudge,
} from './motionNudge.ts';

test('evaluateMotionNudge detects leftward and rightward lateral shakes cleanly', () => {
  const tracker = createMotionNudgeTracker();

  assert.equal(
    evaluateMotionNudge(tracker, {
      ax: -9.4,
      axWithGravity: null,
      rotGammaDegPerSec: 0,
      nowMs: 1000,
    }),
    -1,
  );

  // Recoil spike immediately after (within cooldown) must be ignored so 1 shake != TILT
  assert.equal(
    evaluateMotionNudge(tracker, {
      ax: 10.2,
      axWithGravity: null,
      rotGammaDegPerSec: 0,
      nowMs: 1180,
    }),
    0,
  );

  // After refractory window, rightward shake registers +1
  assert.equal(
    evaluateMotionNudge(tracker, {
      ax: 8.6,
      axWithGravity: null,
      rotGammaDegPerSec: 0,
      nowMs: 1000 + MOTION_NUDGE_COOLDOWN_MS + 30,
    }),
    1,
  );
});

test('evaluateMotionNudge filters steady tilt gravity and responds to sudden jerk', () => {
  const tracker = createMotionNudgeTracker();

  // Steady tilted phone (~4.5 m/s^2 gravity on X) should never trigger
  for (let t = 0; t < 300; t += 20) {
    assert.equal(
      evaluateMotionNudge(tracker, {
        ax: null,
        axWithGravity: 4.5,
        rotGammaDegPerSec: 5,
        nowMs: t,
      }),
      0,
    );
  }

  // Sudden lateral push to the left while tilted
  assert.equal(
    evaluateMotionNudge(tracker, {
      ax: null,
      axWithGravity: -5.5,
      rotGammaDegPerSec: -40,
      nowMs: 1000,
    }),
    -1,
  );
});

test('evaluateMotionNudge falls back to gyroscope rotationRate.gamma flicks', () => {
  const tracker = createMotionNudgeTracker();

  assert.equal(
    evaluateMotionNudge(tracker, {
      ax: 1.2,
      axWithGravity: null,
      rotGammaDegPerSec: 240,
      nowMs: 2000,
    }),
    1,
  );

  assert.equal(
    evaluateMotionNudge(tracker, {
      ax: 0.5,
      axWithGravity: null,
      rotGammaDegPerSec: -250,
      nowMs: 2000 + MOTION_NUDGE_COOLDOWN_MS + 10,
    }),
    -1,
  );
});
