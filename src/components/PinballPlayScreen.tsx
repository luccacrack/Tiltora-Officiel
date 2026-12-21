import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Coins,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BONUS_CREDITS_REWARD,
  MAX_CREDITS,
  canTableGrantBonus,
  evaluateBonusEligibility,
  formatScore,
  formatThresholdCompact,
  type RunMode,
} from '../shared/credits';
import {
  PLAYFIELD_HEIGHT,
  PLAYFIELD_WIDTH,
  getAllRuleTargetOptions,
  normalizeTableData,
  type PinballTableRecord,
} from '../shared/tableTypes';
import {
  createPinballSimulation,
  getActiveGoalHighlights,
  getPlayfieldGoalHint,
  stepPinballSimulation,
  type PinballSimulation,
  type SimInputState,
} from '../game/physics';
import { renderPinballFrame } from '../game/renderer';
import { pinballSound } from '../game/sound';
import { getThemeVisualMeta } from '../game/themeArt';
import {
  createMotionNudgeTracker,
  evaluateMotionNudge,
  type NudgeDirection,
} from '../game/motionNudge';
import { authFetch } from '../lib/supabase';
import type { PlayerProfile, RunFinishResponse } from '../types/app';

type DeviceMotionPermissionCtor = typeof DeviceMotionEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

interface PinballPlayScreenProps {
  table: PinballTableRecord;
  profile: PlayerProfile | null;
  isTestMode?: boolean;
  autostart?: boolean;
  onExit: () => void;
  onTestCompleted?: () => void;
  onRequireSignIn: () => void;
  onProfileUpdated: (credits: number, totalBestScore?: number) => void;
}

type ScreenState = 'title' | 'playing' | 'paused' | 'gameover';

interface ActiveUnlockedObjectHud {
  id: string;
  label: string;
  sec: number | null;
}

interface HudRuleStatus {
  seqIndex: number;
  seqCompletedIds: string[];
  mbCompletedIds: string[];
  jackpotsCollected: number;
  kickbackLit: boolean;
  ballSaverSec: number;
  bumperSurgeSec: number;
  bumperSurgeFactor: number;
  doubleScoringSec: number;
  doubleScoringFactor: number;
  activeUnlockedObjects: ActiveUnlockedObjectHud[];
  goalHint: string;
}

function buildRuleStatusFromSim(
  sim: PinballSimulation,
  ruleOptionsMap?: Map<string, string>,
): HudRuleStatus {
  const activeUnlockedObjects: ActiveUnlockedObjectHud[] = Object.entries(
    sim.elementActivationTimers,
  )
    .filter(([, t]) => t > 0)
    .map(([id, t]) => ({
      id,
      label: ruleOptionsMap?.get(id) ?? id,
      sec: Number.isFinite(t) ? Math.ceil(t) : null,
    }));

  return {
    seqIndex: sim.sequenceIndex,
    seqCompletedIds: [...sim.sequenceCompletedIds],
    mbCompletedIds: [...sim.multiballCompletedIds],
    jackpotsCollected: sim.jackpotsCollected,
    kickbackLit: sim.kickbackLit,
    ballSaverSec: Math.ceil(sim.ballSaverTimer),
    bumperSurgeSec: Math.ceil(sim.bumperSurgeTimer),
    bumperSurgeFactor: sim.bumperSurgeFactor,
    doubleScoringSec: Math.ceil(sim.doubleScoringTimer),
    doubleScoringFactor: sim.doubleScoringFactor,
    activeUnlockedObjects,
    goalHint: getPlayfieldGoalHint(sim),
  };
}

function countCompletedPrefix(required: string[], completed: string[], ordered: boolean): boolean[] {
  if (ordered) {
    return required.map((_, idx) => idx < completed.length);
  }
  const pool = [...completed];
  return required.map((id) => {
    const foundIdx = pool.indexOf(id);
    if (foundIdx >= 0) {
      pool.splice(foundIdx, 1);
      return true;
    }
    return false;
  });
}

export function PinballPlayScreen({
  table,
  profile,
  isTestMode = false,
  autostart = false,
  onExit,
  onTestCompleted,
  onRequireSignIn,
  onProfileUpdated,
}: PinballPlayScreenProps) {
  const normalizedData = useMemo(() => normalizeTableData(table.tableData), [table.tableData]);
  const themeMeta = useMemo(
    () => getThemeVisualMeta(normalizedData.theme.id),
    [normalizedData.theme.id],
  );
  const ruleOptionsMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of getAllRuleTargetOptions(normalizedData)) {
      map.set(opt.id, opt.displayName);
    }
    return map;
  }, [normalizedData]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<PinballSimulation>(createPinballSimulation(normalizedData));
  const inputRef = useRef<SimInputState>({
    leftFlipper: false,
    rightFlipper: false,
    plungerHeld: false,
    nudgeDir: 0,
  });

  const [screenState, setScreenState] = useState<ScreenState>('title');
  const screenStateRef = useRef<ScreenState>('title');

  const [activeMode, setActiveMode] = useState<RunMode | 'test'>(isTestMode ? 'test' : 'free');
  const activeModeRef = useRef<RunMode | 'test'>(isTestMode ? 'test' : 'free');
  const activeRunIdRef = useRef<number | null>(null);

  const [hudScore, setHudScore] = useState(0);
  const [hudBall, setHudBall] = useState(1);
  const [hudActiveBalls, setHudActiveBalls] = useState(1);
  const [hudMultiplier, setHudMultiplier] = useState(1);
  const [hudCombo, setHudCombo] = useState(0);
  const [hudRuleStatus, setHudRuleStatus] = useState<HudRuleStatus>(() =>
    buildRuleStatusFromSim(simRef.current, ruleOptionsMap),
  );
  const [hudBallSaver, setHudBallSaver] = useState(false);
  const [hudTilted, setHudTilted] = useState(false);
  const [hudBonusClaimed, setHudBonusClaimed] = useState(false);
  const [hudWaitingInShooter, setHudWaitingInShooter] = useState(true);
  const [pressedLeft, setPressedLeft] = useState(false);
  const [pressedRight, setPressedRight] = useState(false);
  const [pressedPlunger, setPressedPlunger] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false,
  );
  const isMobileViewportRef = useRef(isMobileViewport);
  isMobileViewportRef.current = isMobileViewport;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobileViewport(mobile);
      isMobileViewportRef.current = mobile;
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [muted, setMuted] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [submittingScore, setSubmittingScore] = useState(false);
  const [finishResult, setFinishResult] = useState<RunFinishResponse | null>(null);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [mobileMissionsOpen, setMobileMissionsOpen] = useState(false);

  const motionSupported = typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
  const requiresMotionPermission =
    motionSupported &&
    typeof (DeviceMotionEvent as unknown as DeviceMotionPermissionCtor).requestPermission ===
      'function';
  const [gyroEnabled, setGyroEnabled] = useState(
    () => motionSupported && !requiresMotionPermission,
  );
  const [gyroError, setGyroError] = useState<string | null>(null);
  const [motionPulse, setMotionPulse] = useState<NudgeDirection>(0);
  const motionTrackerRef = useRef(createMotionNudgeTracker());
  const motionPulseTimerRef = useRef<number | null>(null);
  const activePointersRef = useRef<Map<number, 'left' | 'right' | 'plunger'>>(new Map());

  const onTestCompletedRef = useRef(onTestCompleted);
  onTestCompletedRef.current = onTestCompleted;
  const equippedBallSkinRef = useRef(profile?.equippedBallSkin ?? 'classic');
  equippedBallSkinRef.current = profile?.equippedBallSkin ?? 'classic';

  const bonusEligibleTable = !isTestMode && canTableGrantBonus(table);

  const updateBodyState = useCallback((next: ScreenState) => {
    screenStateRef.current = next;
    setScreenState(next);
    document.body.dataset['state'] = next;
  }, []);

  const syncPointersToInput = useCallback(() => {
    let left = false;
    let right = false;
    let plunger = false;
    for (const action of activePointersRef.current.values()) {
      if (action === 'left') left = true;
      else if (action === 'right') right = true;
      else if (action === 'plunger') plunger = true;
    }
    const newlyPressed =
      (left && !inputRef.current.leftFlipper) ||
      (right && !inputRef.current.rightFlipper);
    if (newlyPressed && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }
    inputRef.current.leftFlipper = left;
    inputRef.current.rightFlipper = right;
    inputRef.current.plungerHeld = plunger;
    setPressedLeft(left);
    setPressedRight(right);
    setPressedPlunger(plunger);
  }, []);

  const resetInputs = useCallback(() => {
    activePointersRef.current.clear();
    inputRef.current.leftFlipper = false;
    inputRef.current.rightFlipper = false;
    inputRef.current.plungerHeld = false;
    inputRef.current.nudgeDir = 0;
    setPressedLeft(false);
    setPressedRight(false);
    setPressedPlunger(false);
  }, []);

  const finalizeRunOnServer = useCallback(
    async (finalScore: number) => {
      const runId = activeRunIdRef.current;
      const mode = activeModeRef.current;
      if (mode === 'test') {
        onTestCompletedRef.current?.();
        return;
      }
      if (!runId || !profile) {
        return;
      }

      setSubmittingScore(true);
      setFinishError(null);
      try {
        const res = await authFetch(`/api/runs/${runId}/finish`, {
          method: 'POST',
          body: JSON.stringify({ score: finalScore }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Enregistrement du score impossible.');
        }
        const summary = data as RunFinishResponse;
        setFinishResult(summary);
        onProfileUpdated(summary.credits, summary.totalBestScore);
        if (summary.bonusAwarded) {
          pinballSound.playBonusFanfare();
        }
      } catch (err) {
        setFinishError(err instanceof Error ? err.message : 'Erreur réseau.');
      } finally {
        setSubmittingScore(false);
      }
    },
    [onProfileUpdated, profile],
  );

  const launchSimulation = useCallback(
    async (requestedMode: RunMode | 'test') => {
      if (starting) return;
      setStartError(null);
      setFinishResult(null);
      setFinishError(null);

      if (requestedMode === 'ranked') {
        if (!profile) {
          onRequireSignIn();
          return;
        }
        if (profile.credits < 1) {
          setStartError('Vous n’avez plus de crédit. Jouez en Mode Libre ou attendez la recharge.');
          return;
        }
      }

      let runId: number | null = null;
      if (requestedMode !== 'test' && profile) {
        setStarting(true);
        try {
          const res = await authFetch('/api/runs/start', {
            method: 'POST',
            body: JSON.stringify({ tableId: table.id, mode: requestedMode }),
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Impossible de démarrer la partie.');
          }
          runId = data.runId;
          onProfileUpdated(data.credits);
        } catch (err) {
          setStartError(err instanceof Error ? err.message : 'Erreur au lancement.');
          setStarting(false);
          return;
        } finally {
          setStarting(false);
        }
      }

      activeRunIdRef.current = runId;
      activeModeRef.current = requestedMode;
      setActiveMode(requestedMode);

      const nextSim = createPinballSimulation(normalizedData);
      simRef.current = nextSim;
      setHudScore(0);
      setHudBall(1);
      setHudActiveBalls(1);
      setHudMultiplier(1);
      setHudCombo(0);
      setHudRuleStatus(buildRuleStatusFromSim(nextSim, ruleOptionsMap));
      setHudBallSaver(false);
      setHudTilted(false);
      setHudBonusClaimed(false);
      setMobileMissionsOpen(false);
      motionTrackerRef.current = createMotionNudgeTracker();
      resetInputs();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      updateBodyState('playing');
    },
    [normalizedData, onProfileUpdated, onRequireSignIn, profile, resetInputs, starting, table.id, updateBodyState],
  );

  useEffect(() => {
    document.body.dataset['state'] = 'title';
    if (autostart || isTestMode) {
      launchSimulation(isTestMode ? 'test' : 'free');
    }
    return () => {
      delete document.body.dataset['state'];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table.id]);

  // Boucle 60Hz isolée de React
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastHudSync = 0;
    let prevScore = -1;
    let prevBall = -1;
    let prevActiveBalls = -1;
    let prevMult = -1;
    let prevCombo = -1;
    let prevSeqIdx = -1;
    let prevSeqLen = -1;
    let prevMbLen = -1;
    let prevJp = -1;
    let prevKb = false;
    let prevSaverSec = 0;
    let prevSurgeSec = 0;
    let prevDoubleSec = 0;
    let prevUnlockedKey = '';
    let prevGoalHint = '';
    let prevTilted = false;
    let prevBonusReached = false;
    let prevWaitingShooter = true;

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;

      const sim = simRef.current;
      const state = screenStateRef.current;

      if (state === 'playing') {
        stepPinballSimulation(sim, rawDt, inputRef.current);
        inputRef.current.nudgeDir = 0;

        for (const sound of sim.pendingSounds) {
          pinballSound.play(sound);
        }

        if (
          !sim.bonusNotified &&
          activeModeRef.current === 'ranked' &&
          evaluateBonusEligibility({
            mode: 'ranked',
            isOfficial: table.isOfficial,
            isAdminVerified: table.isAdminVerified,
            score: sim.score,
            bonusThreshold: table.bonusThreshold,
            bonusClaimedThisRun: false,
          })
        ) {
          sim.bonusNotified = true;
          pinballSound.playBonusFanfare();
        }

        const saverSec = Math.ceil(sim.ballSaverTimer);
        const surgeSec = Math.ceil(sim.bumperSurgeTimer);
        const doubleSec = Math.ceil(sim.doubleScoringTimer);
        const unlockedKey = Object.entries(sim.elementActivationTimers)
          .filter(([, t]) => t > 0)
          .map(([id, t]) => `${id}:${Number.isFinite(t) ? Math.ceil(t) : 'inf'}`)
          .join(',');
        const tiltedOn = sim.tiltTimer > 0;
        const nextHint = getPlayfieldGoalHint(sim);
        const waitingInShooter = sim.balls.some(
          (b) => b.inShooterLane && Math.abs(b.vy) < 25,
        );

        const shouldSyncScore = sim.score !== prevScore && now - lastHudSync > 70;
        const shouldSyncDiscrete =
          sim.ballNumber !== prevBall ||
          sim.balls.length !== prevActiveBalls ||
          sim.multiplier !== prevMult ||
          sim.comboCount !== prevCombo ||
          sim.sequenceIndex !== prevSeqIdx ||
          sim.sequenceCompletedIds.length !== prevSeqLen ||
          sim.multiballCompletedIds.length !== prevMbLen ||
          sim.jackpotsCollected !== prevJp ||
          sim.kickbackLit !== prevKb ||
          saverSec !== prevSaverSec ||
          surgeSec !== prevSurgeSec ||
          doubleSec !== prevDoubleSec ||
          unlockedKey !== prevUnlockedKey ||
          nextHint !== prevGoalHint ||
          tiltedOn !== prevTilted ||
          sim.bonusNotified !== prevBonusReached ||
          waitingInShooter !== prevWaitingShooter;

        if (shouldSyncScore || shouldSyncDiscrete) {
          lastHudSync = now;
          prevScore = sim.score;
          prevBall = sim.ballNumber;
          prevActiveBalls = sim.balls.length;
          prevMult = sim.multiplier;
          prevCombo = sim.comboCount;
          prevSeqIdx = sim.sequenceIndex;
          prevSeqLen = sim.sequenceCompletedIds.length;
          prevMbLen = sim.multiballCompletedIds.length;
          prevJp = sim.jackpotsCollected;
          prevKb = sim.kickbackLit;
          prevSaverSec = saverSec;
          prevSurgeSec = surgeSec;
          prevDoubleSec = doubleSec;
          prevUnlockedKey = unlockedKey;
          prevGoalHint = nextHint;
          prevTilted = tiltedOn;
          prevBonusReached = sim.bonusNotified;
          prevWaitingShooter = waitingInShooter;

          setHudScore(sim.score);
          setHudBall(sim.ballNumber);
          setHudActiveBalls(sim.balls.length);
          setHudMultiplier(sim.multiplier);
          setHudCombo(sim.comboCount);
          setHudRuleStatus(buildRuleStatusFromSim(sim, ruleOptionsMap));
          setHudBallSaver(saverSec > 0);
          setHudTilted(tiltedOn);
          setHudBonusClaimed(sim.bonusNotified);
          setHudWaitingInShooter(waitingInShooter);
        }

        if (sim.isGameOver) {
          setHudScore(sim.score);
          updateBodyState('gameover');
          finalizeRunOnServer(sim.score);
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderPinballFrame(
            ctx,
            sim,
            false,
            equippedBallSkinRef.current,
            isMobileViewportRef.current,
          );
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [finalizeRunOnServer, table.bonusThreshold, table.isAdminVerified, table.isOfficial, updateBodyState]);

  // Clavier : batteurs, lanceur, nudge (W/X ou Shift), pause, son
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const state = screenStateRef.current;

      if (state === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          const defaultMode =
            isTestMode ? 'test' : profile && profile.credits >= 1 ? 'ranked' : 'free';
          launchSimulation(defaultMode);
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (state === 'playing') {
          resetInputs();
          updateBodyState('paused');
        } else if (state === 'paused') {
          updateBodyState('playing');
        }
        return;
      }

      if (e.code === 'KeyS') {
        setMuted((prev) => {
          const next = !prev;
          pinballSound.setMuted(next);
          return next;
        });
        return;
      }

      if (state !== 'playing') return;

      if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyQ') {
        e.preventDefault();
        inputRef.current.leftFlipper = true;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'KeyE') {
        e.preventDefault();
        inputRef.current.rightFlipper = true;
      } else if (e.code === 'Space' || e.code === 'ArrowDown') {
        e.preventDefault();
        inputRef.current.plungerHeld = true;
      } else if (e.code === 'ShiftLeft' || e.code === 'KeyZ' || e.code === 'KeyW') {
        e.preventDefault();
        inputRef.current.nudgeDir = -1;
      } else if (e.code === 'ShiftRight' || e.code === 'KeyC' || e.code === 'KeyX') {
        e.preventDefault();
        inputRef.current.nudgeDir = 1;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyQ') {
        inputRef.current.leftFlipper = false;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'KeyE') {
        inputRef.current.rightFlipper = false;
      } else if (e.code === 'Space' || e.code === 'ArrowDown') {
        inputRef.current.plungerHeld = false;
      }
    };

    const onBlur = () => resetInputs();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [isTestMode, launchSimulation, profile, resetInputs, updateBodyState]);

  // Capteur gyroscopique / accéléromètre mobile pour secouer à gauche ou à droite
  useEffect(() => {
    if (!gyroEnabled || !motionSupported || screenState !== 'playing') {
      return;
    }

    const onDeviceMotion = (event: DeviceMotionEvent) => {
      const dir = evaluateMotionNudge(motionTrackerRef.current, {
        ax: event.acceleration?.x ?? null,
        axWithGravity: event.accelerationIncludingGravity?.x ?? null,
        rotGammaDegPerSec: event.rotationRate?.gamma ?? null,
        nowMs: performance.now(),
      });

      if (dir !== 0) {
        inputRef.current.nudgeDir = dir;
        setMotionPulse(dir);
        if (motionPulseTimerRef.current !== null) {
          window.clearTimeout(motionPulseTimerRef.current);
        }
        motionPulseTimerRef.current = window.setTimeout(() => {
          setMotionPulse(0);
        }, 380);

        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(25);
        }
      }
    };

    window.addEventListener('devicemotion', onDeviceMotion);
    return () => {
      window.removeEventListener('devicemotion', onDeviceMotion);
      if (motionPulseTimerRef.current !== null) {
        window.clearTimeout(motionPulseTimerRef.current);
        motionPulseTimerRef.current = null;
      }
    };
  }, [gyroEnabled, motionSupported, screenState]);

  const handleToggleGyro = async () => {
    setGyroError(null);
    if (!motionSupported) {
      setGyroError('Capteur de mouvement non disponible sur cet appareil.');
      return;
    }
    if (gyroEnabled) {
      setGyroEnabled(false);
      return;
    }
    const ctor = DeviceMotionEvent as unknown as DeviceMotionPermissionCtor;
    if (typeof ctor.requestPermission === 'function') {
      try {
        const perm = await ctor.requestPermission();
        if (perm !== 'granted') {
          setGyroError('Autorisation du capteur refusée par le navigateur.');
          setGyroEnabled(false);
          return;
        }
      } catch {
        setGyroError('Impossible d’activer le capteur gyroscopique.');
        setGyroEnabled(false);
        return;
      }
    }
    motionTrackerRef.current = createMotionNudgeTracker();
    setGyroEnabled(true);
  };

  const bindTouchControl = (action: 'left' | 'right' | 'plunger') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
      activePointersRef.current.set(e.pointerId, action);
      syncPointersToInput();
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      activePointersRef.current.delete(e.pointerId);
      syncPointersToInput();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      activePointersRef.current.delete(e.pointerId);
      syncPointersToInput();
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      activePointersRef.current.delete(e.pointerId);
      syncPointersToInput();
    },
  });

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType !== 'touch' || screenStateRef.current !== 'playing') return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = (e.clientX - rect.left) / (rect.width || 1);
    const normY = (e.clientY - rect.top) / (rect.height || 1);
    const action: 'left' | 'right' | 'plunger' =
      normX > 0.84 && normY > 0.56 ? 'plunger' : normX < 0.5 ? 'left' : 'right';
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
    activePointersRef.current.set(e.pointerId, action);
    syncPointersToInput();
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.delete(e.pointerId);
    syncPointersToInput();
  };

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      pinballSound.setMuted(next);
      return next;
    });
  };

  const progressPct =
    bonusEligibleTable && table.bonusThreshold > 0
      ? Math.min(100, Math.round((hudScore / table.bonusThreshold) * 100))
      : 0;

  const rules = normalizedData.rules!;
  const activeSequence = rules.sequences[hudRuleStatus.seqIndex] ?? null;
  const seqChecks = activeSequence
    ? countCompletedPrefix(
        activeSequence.elementIds,
        hudRuleStatus.seqCompletedIds,
        activeSequence.ordered,
      )
    : [];

  const mbRule = rules.multiball;
  const mbChecks =
    mbRule.triggerMode === 'combo_elements'
      ? countCompletedPrefix(mbRule.elementIds, hudRuleStatus.mbCompletedIds, mbRule.ordered)
      : [];

  const jackpotTargetIds = Array.from(getActiveGoalHighlights(simRef.current).jackpotIds);

  return (
    <div className="pinball-mobile-lock pinball-mobile-safe-top pinball-mobile-safe-bottom h-[100dvh] lg:h-auto lg:min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col lg:items-center lg:justify-center px-0 py-0 lg:p-5 overflow-hidden lg:overflow-visible">
      <div className="w-full max-w-[1120px] flex-1 min-h-0 lg:flex-initial grid grid-cols-1 lg:grid-cols-[480px_1fr] gap-0 lg:gap-6 items-start">
        {/* Colonne Plateau + Commandes (bord à bord sur mobile pour maximiser la lisibilité) */}
        <div className="relative mx-auto w-full max-w-[520px] lg:max-w-[480px] h-full lg:h-auto flex flex-col gap-1 lg:gap-2.5 min-h-0">
          {/* Barre HUD Arcade Mobile (compacte) */}
          <div className="lg:hidden shrink-0 mx-1.5 mt-1 rounded-xl border border-slate-800/90 arcade-surface px-2 py-1 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-label={isTestMode ? 'Retour éditeur' : 'Retour catalogue'}
                  onClick={onExit}
                  className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 text-slate-200 hover:text-white"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Missions et règles"
                  onClick={() => setMobileMissionsOpen((prev) => !prev)}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                    mobileMissionsOpen
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-slate-700 bg-slate-800/80 text-slate-200'
                  }`}
                >
                  Missions
                </button>
              </div>

              <div className={`min-w-0 text-center ${themeMeta.dmdPanelClass} rounded-lg px-3 py-0.5`}>
                <p
                  data-testid="mobile-hud-score"
                  className={`text-lg font-bold font-mono-num ${themeMeta.dmdScoreClass} leading-tight truncate`}
                >
                  {formatScore(hudScore)}
                </p>
                <div className="flex items-center justify-center gap-2 text-[10px] font-mono-num text-slate-300">
                  <span>Bille {hudBall}/3</span>
                  <span className="text-amber-400 font-bold">
                    x{hudMultiplier}
                    {hudRuleStatus.doubleScoringSec > 0 ? ' (x2)' : ''}
                  </span>
                  {hudActiveBalls > 1 && (
                    <span className="font-bold text-amber-300">· {hudActiveBalls}B</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label={gyroEnabled ? 'Désactiver le capteur gyroscopique' : 'Activer le capteur gyroscopique'}
                  onClick={handleToggleGyro}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[10px] font-semibold transition-colors ${
                    gyroEnabled
                      ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-300'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                  title="Secouer le téléphone à gauche/droite"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>{gyroEnabled ? 'Gyro' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  aria-label={muted ? 'Activer le son' : 'Couper le son'}
                  onClick={toggleMute}
                  className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 text-slate-300"
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  aria-label={screenState === 'paused' ? 'Reprendre' : 'Mettre en pause'}
                  onClick={() => {
                    if (screenStateRef.current === 'playing') {
                      resetInputs();
                      updateBodyState('paused');
                    } else if (screenStateRef.current === 'paused') {
                      updateBodyState('playing');
                    }
                  }}
                  className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 text-slate-300"
                >
                  {screenState === 'paused' ? (
                    <Play className="w-3.5 h-3.5" />
                  ) : (
                    <Pause className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {(motionPulse !== 0 ||
              hudTilted ||
              hudBallSaver ||
              hudRuleStatus.kickbackLit ||
              hudCombo >= 2 ||
              gyroError) && (
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-[10px]">
                {motionPulse === -1 && (
                  <span className="font-bold text-sky-300">← Secousse gauche</span>
                )}
                {motionPulse === 1 && (
                  <span className="font-bold text-sky-300">Secousse droite →</span>
                )}
                {hudTilted && <span className="font-bold text-rose-400">TILT !</span>}
                {hudCombo >= 2 && (
                  <span className="font-semibold text-fuchsia-300">Combo x{hudCombo}</span>
                )}
                {hudBallSaver && (
                  <span className="font-semibold text-emerald-400">
                    Sauve-Bille {hudRuleStatus.ballSaverSec}s
                  </span>
                )}
                {hudRuleStatus.kickbackLit && (
                  <span className="font-semibold text-emerald-300">Kickback prêt</span>
                )}
                {gyroError && <span className="text-amber-300">{gyroError}</span>}
              </div>
            )}

            {bonusEligibleTable && (
              <div className="mt-1 h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    hudBonusClaimed ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}
          </div>

          <div
            className={`relative flex-1 min-h-0 lg:flex-initial flex items-center justify-center rounded-none border-y lg:rounded-xl lg:border-2 ${themeMeta.bezelClass} p-0 lg:p-2 mx-auto w-full overflow-hidden`}
          >
            <canvas
              ref={canvasRef}
              width={PLAYFIELD_WIDTH}
              height={PLAYFIELD_HEIGHT}
              data-testid="pinball-canvas"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={handleCanvasPointerDown}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              onLostPointerCapture={handleCanvasPointerUp}
              className="h-full w-auto max-h-full max-w-full lg:h-auto lg:max-h-[calc(100vh-146px)] mx-auto block rounded-none lg:rounded-lg bg-[#0B0F17] aspect-[480/780] touch-none shadow-[inset_0_0_18px_rgba(0,0,0,0.85)]"
            />

            {/* Retour visuel immédiat quand on appuie sur les côtés gauche/droite (mobile) */}
            {screenState === 'playing' && pressedLeft && (
              <div className="lg:hidden pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-amber-400/22 to-transparent" />
            )}
            {screenState === 'playing' && pressedRight && (
              <div className="lg:hidden pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-amber-400/22 to-transparent" />
            )}

            {/* Overlay Démarrage */}
            {screenState === 'title' && (
              <div className="absolute inset-1.5 lg:inset-2 rounded-lg bg-[#080B12]/90 backdrop-blur-sm flex flex-col items-center justify-center p-4 sm:p-6 text-center overflow-y-auto">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="text-[11px] sm:text-xs font-medium tracking-wider uppercase text-amber-400">
                    {isTestMode
                      ? 'Test Éditeur'
                      : table.isOfficial
                        ? 'Table Officielle'
                        : table.isAdminVerified
                          ? 'Table Vérifiée Admin'
                          : 'Table Communauté'}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${themeMeta.badgeClass}`}
                  >
                    {themeMeta.name}
                  </span>
                </div>
                <h2 className="mt-1.5 sm:mt-2 text-2xl sm:text-3xl font-bold text-white">
                  {table.name}
                </h2>
                <p className="mt-1.5 sm:mt-2 max-w-sm text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {table.description}
                </p>

                <div className="mt-3 sm:mt-5 flex flex-wrap justify-center items-center gap-2 sm:gap-3 text-xs text-slate-400">
                  <span>{table.difficulty}</span>
                  <span aria-hidden="true">·</span>
                  <span>Record : {formatScore(table.topScore ?? 0)}</span>
                  {bonusEligibleTable && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-300">
                        Palier +{BONUS_CREDITS_REWARD} crédits : {formatThresholdCompact(table.bonusThreshold)}
                      </span>
                    </>
                  )}
                </div>

                {startError && (
                  <p className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/70 px-3 py-2 text-xs text-rose-200">
                    {startError}
                  </p>
                )}

                <div className="mt-4 sm:mt-6 flex flex-col w-full max-w-xs gap-2">
                  {!isTestMode && (
                    <button
                      type="button"
                      data-start={profile && profile.credits >= 1 ? 'true' : undefined}
                      disabled={starting}
                      onClick={() => launchSimulation('ranked')}
                      className="w-full px-4 py-2.5 sm:py-3 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors disabled:opacity-50"
                    >
                      {profile
                        ? profile.credits >= 1
                          ? `Partie Classée (1 crédit · Solde ${profile.credits})`
                          : '0 crédit — Recharge en cours'
                        : 'Se connecter pour jouer en Classé'}
                    </button>
                  )}

                  <button
                    type="button"
                    data-start={isTestMode || !profile || profile.credits < 1 ? 'true' : undefined}
                    disabled={starting}
                    onClick={() => launchSimulation(isTestMode ? 'test' : 'free')}
                    className="w-full px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-800/90 text-slate-100 font-medium text-sm hover:bg-slate-700 transition-colors"
                  >
                    {isTestMode ? 'Lancer le test' : 'Mode Libre / Entraînement (0 crédit)'}
                  </button>

                  {motionSupported && (
                    <button
                      type="button"
                      onClick={handleToggleGyro}
                      className={`lg:hidden w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border text-xs font-medium transition-colors ${
                        gyroEnabled
                          ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
                          : 'border-slate-700 bg-slate-900 text-slate-300'
                      }`}
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>
                        {gyroEnabled
                          ? 'Capteur secousse Gyro : Activé'
                          : 'Activer secousse Gyro (téléphone)'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onExit}
                    className="mt-0.5 px-4 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors"
                  >
                    {isTestMode ? 'Retour à l’éditeur' : 'Retour au catalogue'}
                  </button>
                </div>

                <p className="mt-3 sm:mt-4 text-[11px] sm:text-xs text-slate-400">
                  <span className="hidden lg:inline">
                    ←/→ ou Q/D Batteurs · Espace Lanceur · Shift Secouer · P Pause
                  </span>
                  <span className="lg:hidden">
                    Touchez gauche/droite · Secouez le téléphone pour nudger
                  </span>
                </p>
              </div>
            )}

            {/* Overlay Pause */}
            {screenState === 'paused' && (
              <div className="absolute inset-1 lg:inset-1.5 rounded-lg bg-[#0B0F17]/95 flex flex-col items-center justify-center p-4 sm:p-6 text-center overflow-y-auto">
                <h3 className="text-2xl font-bold text-white">Partie en pause</h3>
                <p className="mt-1 text-sm text-slate-400">
                  Score actuel : <span className="font-mono-num text-amber-300">{formatScore(hudScore)}</span>
                </p>
                <div className="mt-5 flex flex-col w-full max-w-xs gap-2.5">
                  <button
                    type="button"
                    onClick={() => updateBodyState('playing')}
                    className="w-full px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors"
                  >
                    Reprendre
                  </button>
                  <button
                    type="button"
                    onClick={() => updateBodyState('title')}
                    className="w-full px-5 py-2.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-100 text-sm hover:bg-slate-700 transition-colors"
                  >
                    Nouvelle partie
                  </button>
                  <button
                    type="button"
                    onClick={onExit}
                    className="w-full px-5 py-2 text-xs text-slate-400 hover:text-slate-200 transition-colors"
                  >
                    {isTestMode ? 'Retour à l’éditeur' : 'Quitter vers le catalogue'}
                  </button>
                </div>
              </div>
            )}

            {/* Overlay Fin de partie */}
            {screenState === 'gameover' && (
              <div className="absolute inset-1 lg:inset-1.5 rounded-lg bg-[#0B0F17]/95 flex flex-col items-center justify-center p-4 sm:p-6 text-center overflow-y-auto">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  {activeMode === 'ranked'
                    ? 'Partie Classée terminée'
                    : activeMode === 'test'
                      ? 'Partie test terminée'
                      : 'Entraînement terminé'}
                </span>
                <h3 className="mt-2 text-2xl sm:text-3xl font-bold font-mono-num text-white">
                  {formatScore(hudScore)}
                </h3>

                {activeMode === 'test' && (
                  <div className="mt-4 w-full max-w-xs rounded-lg border border-emerald-500/40 bg-emerald-950/50 p-3.5 text-xs text-emerald-200 flex items-center gap-2 text-left">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span>
                      Test validé ! Vous pouvez retourner à l’éditeur pour publier cette table.
                    </span>
                  </div>
                )}

                {submittingScore && (
                  <p className="mt-3 text-xs text-slate-300">Validation serveur du score...</p>
                )}

                {finishError && (
                  <p className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/70 px-3 py-2 text-xs text-rose-200">
                    {finishError}
                  </p>
                )}

                {finishResult && (
                  <div className="mt-4 w-full max-w-xs space-y-2 rounded-lg border border-slate-800 bg-slate-900/90 p-4 text-left text-xs">
                    {finishResult.isNewRecord && (
                      <div className="flex items-center justify-between text-emerald-400 font-semibold">
                        <span>Nouveau record personnel !</span>
                        <Trophy className="w-4 h-4" />
                      </div>
                    )}
                    {finishResult.bonusAwarded && (
                      <div className="flex items-center justify-between text-amber-300 font-semibold">
                        <span>
                          {finishResult.bonusCredits > 0
                            ? `Palier atteint : +${finishResult.bonusCredits} crédit${finishResult.bonusCredits > 1 ? 's' : ''} offert${finishResult.bonusCredits > 1 ? 's' : ''} !`
                            : `Palier atteint : solde déjà au max (${MAX_CREDITS}).`}
                        </span>
                        <Coins className="w-4 h-4 shrink-0" />
                      </div>
                    )}
                    <div className="flex items-center justify-between text-slate-300">
                      <span>Solde de crédits</span>
                      <span className="font-mono-num font-bold text-white">{finishResult.credits}</span>
                    </div>
                  </div>
                )}

                {activeMode === 'free' && (
                  <p className="mt-3 text-xs text-slate-400">
                    Mode Libre : score non enregistré au classement et sans bonus +{BONUS_CREDITS_REWARD} crédits.
                  </p>
                )}

                <div className="mt-5 flex flex-col w-full max-w-xs gap-2.5">
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => updateBodyState('title')}
                    className="w-full px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors"
                  >
                    Rejouer
                  </button>
                  <button
                    type="button"
                    onClick={onExit}
                    className="w-full px-5 py-2.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-100 text-sm hover:bg-slate-700 transition-colors"
                  >
                    {isTestMode ? 'Retour à l’éditeur' : 'Retour au catalogue'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Commandes tactiles ergonomiques Mobile (totalement au-dessus du badge Netlify bas-droit) */}
          <div className="lg:hidden shrink-0 px-1.5 pb-1 pt-1 space-y-1.5 bg-[#0B0E14] border-t border-slate-800/70">
            {/* Rangée haute : Secouer gauche · Lanceur contextuel · Secouer droite */}
            <div className="grid grid-cols-[1fr_1.15fr_1fr] gap-1.5">
              <button
                type="button"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.nudgeDir = -1;
                  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                    navigator.vibrate(20);
                  }
                }}
                className="min-h-[36px] px-2 py-1 rounded-lg border border-slate-700/90 bg-slate-900 text-[11px] font-semibold text-slate-200 active:bg-sky-500/30 active:border-sky-400 touch-none select-none transition-colors"
              >
                ← Secouer
              </button>

              <button
                type="button"
                onContextMenu={(e) => e.preventDefault()}
                {...bindTouchControl('plunger')}
                className={`min-h-[36px] px-2 py-1 rounded-lg border text-[11px] font-extrabold tracking-wide touch-none select-none transition-all ${
                  pressedPlunger
                    ? 'border-amber-300 bg-amber-400 text-slate-950 scale-[0.98]'
                    : hudWaitingInShooter
                      ? 'border-amber-400 bg-amber-500/30 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.35)] animate-pulse'
                      : 'border-slate-800 bg-slate-900/70 text-slate-500'
                }`}
              >
                {pressedPlunger ? 'CHARGEMENT…' : hudWaitingInShooter ? 'MAINTENIR TIRER' : 'LANCEUR'}
              </button>

              <button
                type="button"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.nudgeDir = 1;
                  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                    navigator.vibrate(20);
                  }
                }}
                className="min-h-[36px] px-2 py-1 rounded-lg border border-slate-700/90 bg-slate-900 text-[11px] font-semibold text-slate-200 active:bg-sky-500/30 active:border-sky-400 touch-none select-none transition-colors"
              >
                Secouer →
              </button>
            </div>

            {/* Rangée basse : Deux larges pads pouces pour les batteurs, dégagés au-dessus du badge Netlify */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onContextMenu={(e) => e.preventDefault()}
                {...bindTouchControl('left')}
                className={`min-h-[56px] px-3 py-2 rounded-xl border-2 text-sm font-extrabold tracking-wide flex items-center justify-center touch-none select-none transition-colors ${
                  pressedLeft
                    ? 'border-amber-300 bg-amber-500 text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.45)]'
                    : 'border-slate-600/80 bg-slate-800/95 text-slate-100'
                }`}
              >
                ◀ GAUCHE
              </button>

              <button
                type="button"
                onContextMenu={(e) => e.preventDefault()}
                {...bindTouchControl('right')}
                className={`min-h-[56px] px-3 py-2 rounded-xl border-2 text-sm font-extrabold tracking-wide flex items-center justify-center touch-none select-none transition-colors ${
                  pressedRight
                    ? 'border-amber-300 bg-amber-500 text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.45)]'
                    : 'border-slate-600/80 bg-slate-800/95 text-slate-100'
                }`}
              >
                DROIT ▶
              </button>
            </div>
          </div>

          {/* Commandes clavier / souris Desktop (inchangées sur grand écran) */}
          <div className="hidden lg:block shrink-0 space-y-1.5">
            <div className="grid grid-cols-[1fr_0.82fr_1fr] gap-2">
              <button
                type="button"
                {...bindTouchControl('left')}
                className={`min-h-[42px] px-2 py-2 rounded-lg border text-xs font-bold touch-none select-none transition-colors ${
                  pressedLeft
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-slate-700 bg-slate-800/95 text-slate-100'
                }`}
              >
                <span>Batteur Gauche</span>
                <span className="text-slate-400 font-medium"> (←/Q)</span>
              </button>

              <button
                type="button"
                {...bindTouchControl('plunger')}
                className={`min-h-[42px] px-2 py-2 rounded-lg border text-xs font-bold touch-none select-none transition-colors ${
                  pressedPlunger
                    ? 'border-amber-300 bg-amber-500 text-slate-950'
                    : 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                }`}
              >
                <span>Tirer</span>
                <span className="text-amber-300/80 font-medium"> (Espace)</span>
              </button>

              <button
                type="button"
                {...bindTouchControl('right')}
                className={`min-h-[42px] px-2 py-2 rounded-lg border text-xs font-bold touch-none select-none transition-colors ${
                  pressedRight
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-slate-700 bg-slate-800/95 text-slate-100'
                }`}
              >
                <span>Batteur Droit</span>
                <span className="text-slate-400 font-medium"> (→/D)</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  inputRef.current.nudgeDir = -1;
                }}
                className="py-1.5 rounded-lg border border-slate-800 bg-slate-900/90 text-[11px] font-medium text-slate-300 hover:text-white active:bg-sky-500/20 touch-none select-none transition-colors"
              >
                ← Secouer gauche (Shift G)
              </button>
              <button
                type="button"
                onClick={() => {
                  inputRef.current.nudgeDir = 1;
                }}
                className="py-1.5 rounded-lg border border-slate-800 bg-slate-900/90 text-[11px] font-medium text-slate-300 hover:text-white active:bg-sky-500/20 touch-none select-none transition-colors"
              >
                Secouer droite → (Shift D)
              </button>
            </div>
          </div>
        </div>

        {/* Panneau HUD latéral (Desktop fixe + tiroir plein écran sur mobile via "Missions") */}
        <aside
          className={`${
            mobileMissionsOpen
              ? 'fixed inset-0 z-50 overflow-y-auto bg-[#0B0E14]/95 p-4 flex flex-col gap-4'
              : 'hidden'
          } lg:static lg:flex lg:flex-col lg:gap-4 lg:rounded-xl lg:border lg:border-slate-800/90 lg:arcade-surface lg:p-6`}
        >
          {mobileMissionsOpen && (
            <div className="lg:hidden flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-base font-bold text-white">Missions, Règles &amp; Bonus</h2>
              <button
                type="button"
                onClick={() => setMobileMissionsOpen(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold"
              >
                <X className="w-4 h-4" />
                <span>Fermer</span>
              </button>
            </div>
          )}
          <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isTestMode ? 'Retour éditeur' : 'Catalogue'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={muted ? 'Activer le son' : 'Couper le son'}
                onClick={toggleMute}
                tabIndex={-1}
                className="p-2 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:text-white transition-colors"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                aria-label="Mettre en pause"
                onClick={() => {
                  if (screenStateRef.current === 'playing') {
                    resetInputs();
                    updateBodyState('paused');
                  } else if (screenStateRef.current === 'paused') {
                    updateBodyState('playing');
                  }
                }}
                tabIndex={-1}
                className="p-2 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:text-white transition-colors"
              >
                {screenState === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                aria-label="Recommencer"
                onClick={() => updateBodyState('title')}
                tabIndex={-1}
                className="p-2 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:text-white transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Score principal + états actifs (Afficheur DMD thématisé) */}
          <div className={`${themeMeta.dmdPanelClass} rounded-xl px-4 py-3.5`}>
            <div className="flex items-center justify-between gap-2">
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${themeMeta.accentTextClass}`}>
                Afficheur Score · {themeMeta.name}
              </p>
              {hudActiveBalls > 1 && (
                <span
                  data-testid="multiball-badge"
                  className="inline-flex items-center gap-1 text-xs font-bold text-amber-300"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  MULTIBILLE · {hudActiveBalls} BILLES
                </span>
              )}
            </div>
            <p
              data-testid="hud-score"
              className={`mt-1 text-4xl font-bold font-mono-num ${themeMeta.dmdScoreClass} tracking-tight`}
            >
              {formatScore(hudScore)}
            </p>
            {(hudCombo >= 2 ||
              hudBallSaver ||
              hudRuleStatus.bumperSurgeSec > 0 ||
              hudRuleStatus.doubleScoringSec > 0 ||
              hudRuleStatus.activeUnlockedObjects.length > 0 ||
              hudRuleStatus.kickbackLit ||
              hudTilted) && (
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                {hudCombo >= 2 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-fuchsia-300">
                    <Flame className="w-3.5 h-3.5" />
                    Combo x{hudCombo}
                  </span>
                )}
                {hudRuleStatus.bumperSurgeSec > 0 && (
                  <span className="font-semibold font-mono-num text-sky-300">
                    Bumpers {hudRuleStatus.bumperSurgeFactor}x · {hudRuleStatus.bumperSurgeSec}s
                  </span>
                )}
                {hudRuleStatus.doubleScoringSec > 0 && (
                  <span className="font-semibold font-mono-num text-fuchsia-300">
                    Score x{hudRuleStatus.doubleScoringFactor} · {hudRuleStatus.doubleScoringSec}s
                  </span>
                )}
                {hudRuleStatus.activeUnlockedObjects.map((obj) => (
                  <span
                    key={obj.id}
                    className="font-semibold font-mono-num text-emerald-300"
                  >
                    {obj.label} actif · {obj.sec !== null ? `${obj.sec}s` : 'Bille'}
                  </span>
                ))}
                {hudBallSaver && (
                  <span className="font-semibold font-mono-num text-emerald-400">
                    Sauve-Bille · {hudRuleStatus.ballSaverSec}s
                  </span>
                )}
                {hudRuleStatus.kickbackLit && (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                    <Shield className="w-3.5 h-3.5" />
                    Kickback prêt
                  </span>
                )}
                {hudTilted && (
                  <span className="font-semibold text-rose-400">TILT — Batteurs bloqués</span>
                )}
              </div>
            )}
          </div>

          {/* Objectif conseillé en clair */}
          <div
            data-testid="hud-goal-hint"
            className="rounded-lg border border-sky-500/35 bg-sky-950/35 px-3.5 py-2.5 text-xs text-slate-100 leading-relaxed"
          >
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-sky-300 mb-0.5">
              Objectif conseillé
            </span>
            {hudRuleStatus.goalHint}
          </div>

          {/* Bille & Multiplicateur */}
          <div className="grid grid-cols-2 gap-4 border-t border-slate-800 pt-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">Bille</p>
              <div className="mt-1.5 flex items-center gap-2.5">
                <span className="text-xl font-bold font-mono-num text-white">
                  {hudBall} / 3
                </span>
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  {[1, 2, 3].map((idx) => (
                    <span
                      key={idx}
                      className={`w-3.5 h-3.5 rounded-full border transition-all ${
                        idx >= hudBall
                          ? 'bg-[radial-gradient(circle_at_30%_30%,#ffffff,#cbd5e1_55%,#475569_100%)] border-slate-300 shadow-[0_0_6px_rgba(241,245,249,0.35)]'
                          : 'bg-slate-950 border-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">Multiplicateur</p>
              <p className="mt-1.5 text-xl font-bold font-mono-num text-amber-400">
                x{hudMultiplier}
                {hudRuleStatus.doubleScoringSec > 0
                  ? ` (x${hudRuleStatus.doubleScoringFactor})`
                  : ''}
              </p>
            </div>
          </div>

          {/* Séquence / Mission programmée */}
          {activeSequence && (
            <div className="border-t border-slate-800 pt-4">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-sky-300">
                  <Target className="w-3.5 h-3.5" />
                  <span>{activeSequence.name}</span>
                </span>
                <span className="text-[11px] text-slate-400">
                  {activeSequence.ordered ? 'Dans l’ordre' : 'Ordre libre'}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {activeSequence.elementIds.map((elId, idx) => {
                  const done = seqChecks[idx];
                  const isNext =
                    !done &&
                    (!activeSequence.ordered || idx === hudRuleStatus.seqCompletedIds.length);
                  return (
                    <span
                      key={`${elId}-${idx}`}
                      className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                        done
                          ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300 line-through'
                          : isNext
                            ? 'border-sky-400 bg-sky-950/70 text-sky-200 font-semibold'
                            : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                    >
                      {ruleOptionsMap.get(elId) ?? elId}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Règle d'activation Multibille ou Jackpots actifs */}
          <div className="border-t border-slate-800 pt-4">
            {hudActiveBalls > 1 ? (
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-amber-300">
                    Jackpots Multibille ({hudRuleStatus.jackpotsCollected} pris)
                  </span>
                  <span className="font-mono-num text-amber-200">
                    {formatThresholdCompact(mbRule.jackpotPoints)} pts
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {jackpotTargetIds.map((elId) => (
                    <span
                      key={elId}
                      className="px-2 py-0.5 rounded border border-amber-400/60 bg-amber-950/50 text-[11px] font-semibold text-amber-200"
                    >
                      {ruleOptionsMap.get(elId) ?? elId}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Activation Multibille ({mbRule.ballCount} billes)</span>
                  </span>
                  {mbRule.triggerMode === 'combo_elements' && (
                    <span className="text-[11px] text-slate-400">
                      {mbRule.ordered ? 'Ordre exact' : 'Ordre libre'}
                    </span>
                  )}
                </div>
                {mbRule.triggerMode === 'sequence_complete' ? (
                  <p className="mt-1.5 text-xs text-slate-300">
                    Terminez la séquence{' '}
                    <span className="font-semibold text-amber-200">
                      {rules.sequences.find((s) => s.id === mbRule.sequenceId)?.name ??
                        'dédiée'}
                    </span>
                    .
                  </p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {mbRule.elementIds.map((elId, idx) => {
                      const done = mbChecks[idx];
                      const isNext =
                        !done && (!mbRule.ordered || idx === hudRuleStatus.mbCompletedIds.length);
                      return (
                        <span
                          key={`${elId}-${idx}`}
                          className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                            done
                              ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300 line-through'
                              : isNext
                                ? 'border-amber-400 bg-amber-950/70 text-amber-200 font-semibold'
                                : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {ruleOptionsMap.get(elId) ?? elId}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mode & Crédits */}
          <div className="grid grid-cols-2 gap-4 border-t border-slate-800 pt-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">Mode</p>
              <p className="mt-1 text-sm font-semibold text-slate-100">
                {activeMode === 'ranked'
                  ? 'Classé (1 crédit)'
                  : activeMode === 'test'
                    ? 'Test Éditeur'
                    : 'Libre (Entraînement)'}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">Crédits</p>
              <p className="mt-1 text-sm font-semibold font-mono-num text-amber-300">
                {profile ? `${profile.credits} crédits` : 'Invité'}
              </p>
            </div>
          </div>

          {/* Palier Bonus +2 crédits */}
          <div className="border-t border-slate-800 pt-4">
            {bonusEligibleTable ? (
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    Palier Bonus +{BONUS_CREDITS_REWARD} crédits
                  </span>
                  <span className="font-mono-num text-amber-300">
                    {formatThresholdCompact(table.bonusThreshold)} pts
                  </span>
                </div>
                <div className="mt-2 h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      hudBonusClaimed ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  {activeMode !== 'ranked'
                    ? 'Disponible uniquement en Partie Classée.'
                    : hudBonusClaimed
                      ? `Palier atteint : jusqu’à +${BONUS_CREDITS_REWARD} crédits validés en fin de partie (plafond ${MAX_CREDITS}).`
                      : `Atteignez ${formatScore(table.bonusThreshold)} pts pour gagner +${BONUS_CREDITS_REWARD} crédits (max ${MAX_CREDITS}).`}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Table communautaire non validée : pas de palier +{BONUS_CREDITS_REWARD} crédits sur cette table.
              </p>
            )}
          </div>

          {/* Record de la table */}
          <div className="border-t border-slate-800 pt-4 flex items-center justify-between text-xs">
            <span className="text-slate-400">Record actuel de la table</span>
            <span className="font-mono-num font-semibold text-slate-100">
              {table.topScore && table.topScore > 0
                ? `${formatScore(table.topScore)} (${table.topPlayerPseudo ?? 'Anonyme'})`
                : 'Aucun record'}
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
