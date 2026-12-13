import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
} from 'lucide-react';
import {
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
import { authFetch } from '../lib/Supabase';
import type { PlayerProfile, RunFinishResponse } from '../types/app';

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

interface HudRuleStatus {
  seqIndex: number;
  seqCompletedIds: string[];
  mbCompletedIds: string[];
  jackpotsCollected: number;
  kickbackLit: boolean;
  ballSaverSec: number;
  bumperSurgeSec: number;
  doubleScoringSec: number;
  goalHint: string;
}

function buildRuleStatusFromSim(sim: PinballSimulation): HudRuleStatus {
  return {
    seqIndex: sim.sequenceIndex,
    seqCompletedIds: [...sim.sequenceCompletedIds],
    mbCompletedIds: [...sim.multiballCompletedIds],
    jackpotsCollected: sim.jackpotsCollected,
    kickbackLit: sim.kickbackLit,
    ballSaverSec: Math.ceil(sim.ballSaverTimer),
    bumperSurgeSec: Math.ceil(sim.bumperSurgeTimer),
    doubleScoringSec: Math.ceil(sim.doubleScoringTimer),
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
    buildRuleStatusFromSim(simRef.current),
  );
  const [hudBallSaver, setHudBallSaver] = useState(false);
  const [hudTilted, setHudTilted] = useState(false);
  const [hudBonusClaimed, setHudBonusClaimed] = useState(false);

  const [muted, setMuted] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [submittingScore, setSubmittingScore] = useState(false);
  const [finishResult, setFinishResult] = useState<RunFinishResponse | null>(null);
  const [finishError, setFinishError] = useState<string | null>(null);

  const onTestCompletedRef = useRef(onTestCompleted);
  onTestCompletedRef.current = onTestCompleted;

  const bonusEligibleTable = !isTestMode && canTableGrantBonus(table);

  const updateBodyState = useCallback((next: ScreenState) => {
    screenStateRef.current = next;
    setScreenState(next);
    document.body.dataset['state'] = next;
  }, []);

  const resetInputs = useCallback(() => {
    inputRef.current.leftFlipper = false;
    inputRef.current.rightFlipper = false;
    inputRef.current.plungerHeld = false;
    inputRef.current.nudgeDir = 0;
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
      setHudRuleStatus(buildRuleStatusFromSim(nextSim));
      setHudBallSaver(false);
      setHudTilted(false);
      setHudBonusClaimed(false);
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
    let prevGoalHint = '';
    let prevTilted = false;
    let prevBonusReached = false;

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
        const tiltedOn = sim.tiltTimer > 0;
        const nextHint = getPlayfieldGoalHint(sim);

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
          nextHint !== prevGoalHint ||
          tiltedOn !== prevTilted ||
          sim.bonusNotified !== prevBonusReached;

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
          prevGoalHint = nextHint;
          prevTilted = tiltedOn;
          prevBonusReached = sim.bonusNotified;

          setHudScore(sim.score);
          setHudBall(sim.ballNumber);
          setHudActiveBalls(sim.balls.length);
          setHudMultiplier(sim.multiplier);
          setHudCombo(sim.comboCount);
          setHudRuleStatus(buildRuleStatusFromSim(sim));
          setHudBallSaver(saverSec > 0);
          setHudTilted(tiltedOn);
          setHudBonusClaimed(sim.bonusNotified);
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
          renderPinballFrame(ctx, sim);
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
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col items-center justify-center p-3 lg:p-5">
      <div className="w-full max-w-[1120px] grid grid-cols-1 lg:grid-cols-[480px_1fr] gap-6 items-start">
        {/* Colonne Plateau + Commandes */}
        <div className="relative mx-auto w-full max-w-[480px] flex flex-col gap-2.5">
          <div className="relative rounded-xl border-2 border-slate-700/80 bg-[#111622] p-1.5 shadow-2xl mx-auto">
            <canvas
              ref={canvasRef}
              width={PLAYFIELD_WIDTH}
              height={PLAYFIELD_HEIGHT}
              data-testid="pinball-canvas"
              className="max-h-[calc(100vh-146px)] w-auto max-w-full mx-auto block rounded-lg bg-[#0E131D] aspect-[480/780]"
            />

            {/* Overlay Démarrage */}
            {screenState === 'title' && (
              <div className="absolute inset-1.5 rounded-lg bg-[#0B0F17]/95 flex flex-col items-center justify-center p-6 text-center">
                <span className="text-xs font-medium tracking-wider uppercase text-amber-400">
                  {isTestMode
                    ? 'Test Éditeur'
                    : table.isOfficial
                      ? 'Table Officielle'
                      : table.isAdminVerified
                        ? 'Table Vérifiée Admin'
                        : 'Table Communauté'}
                </span>
                <h2 className="mt-2 text-3xl font-bold text-white">{table.name}</h2>
                <p className="mt-2 max-w-sm text-sm text-slate-300 leading-relaxed">
                  {table.description}
                </p>

                <div className="mt-5 flex flex-wrap justify-center items-center gap-3 text-xs text-slate-400">
                  <span>{table.difficulty}</span>
                  <span aria-hidden="true">·</span>
                  <span>Record : {formatScore(table.topScore ?? 0)}</span>
                  {bonusEligibleTable && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-300">
                        Palier +3 crédits : {formatThresholdCompact(table.bonusThreshold)}
                      </span>
                    </>
                  )}
                </div>

                {startError && (
                  <p className="mt-4 rounded-lg border border-rose-500/40 bg-rose-950/70 px-3 py-2 text-xs text-rose-200">
                    {startError}
                  </p>
                )}

                <div className="mt-6 flex flex-col w-full max-w-xs gap-2.5">
                  {!isTestMode && (
                    <button
                      type="button"
                      data-start={profile && profile.credits >= 1 ? 'true' : undefined}
                      disabled={starting}
                      onClick={() => launchSimulation('ranked')}
                      className="w-full px-5 py-3 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors disabled:opacity-50"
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
                    className="w-full px-5 py-2.5 rounded-lg border border-slate-700 bg-slate-800/90 text-slate-100 font-medium text-sm hover:bg-slate-700 transition-colors"
                  >
                    {isTestMode ? 'Lancer le test' : 'Mode Libre / Entraînement (0 crédit)'}
                  </button>

                  <button
                    type="button"
                    onClick={onExit}
                    className="mt-1 px-4 py-2 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors"
                  >
                    {isTestMode ? 'Retour à l’éditeur' : 'Retour au catalogue'}
                  </button>
                </div>

                <p className="mt-5 text-xs text-slate-400">
                  ←/→ ou Q/D Batteurs · Espace Lanceur · Shift Secouer · P Pause
                </p>
              </div>
            )}

            {/* Overlay Pause */}
            {screenState === 'paused' && (
              <div className="absolute inset-1.5 rounded-lg bg-[#0B0F17]/95 flex flex-col items-center justify-center p-6 text-center">
                <h3 className="text-2xl font-bold text-white">Partie en pause</h3>
                <p className="mt-1 text-sm text-slate-400">
                  Score actuel : <span className="font-mono-num text-amber-300">{formatScore(hudScore)}</span>
                </p>
                <div className="mt-6 flex flex-col w-full max-w-xs gap-2.5">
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
              <div className="absolute inset-1.5 rounded-lg bg-[#0B0F17]/95 flex flex-col items-center justify-center p-6 text-center">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  {activeMode === 'ranked'
                    ? 'Partie Classée terminée'
                    : activeMode === 'test'
                      ? 'Partie test terminée'
                      : 'Entraînement terminé'}
                </span>
                <h3 className="mt-2 text-3xl font-bold font-mono-num text-white">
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
                        <span>Palier atteint : +3 crédits offerts !</span>
                        <Coins className="w-4 h-4" />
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
                    Mode Libre : score non enregistré au classement et sans bonus +3 crédits.
                  </p>
                )}

                <div className="mt-6 flex flex-col w-full max-w-xs gap-2.5">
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

          {/* Commandes tactiles / souris sous le plateau */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onMouseDown={() => {
                inputRef.current.leftFlipper = true;
              }}
              onMouseUp={() => {
                inputRef.current.leftFlipper = false;
              }}
              onMouseLeave={() => {
                inputRef.current.leftFlipper = false;
              }}
              onTouchStart={(e) => {
                e.preventDefault();
                inputRef.current.leftFlipper = true;
              }}
              onTouchEnd={(e) => {
                e.preventDefault();
                inputRef.current.leftFlipper = false;
              }}
              className="py-2.5 rounded-lg border border-slate-700 bg-slate-800/90 text-xs font-semibold text-slate-100 active:bg-amber-500 active:text-slate-950 select-none transition-colors"
            >
              Batteur Gauche (←/Q)
            </button>

            <button
              type="button"
              onMouseDown={() => {
                inputRef.current.plungerHeld = true;
              }}
              onMouseUp={() => {
                inputRef.current.plungerHeld = false;
              }}
              onMouseLeave={() => {
                inputRef.current.plungerHeld = false;
              }}
              onTouchStart={(e) => {
                e.preventDefault();
                inputRef.current.plungerHeld = true;
              }}
              onTouchEnd={(e) => {
                e.preventDefault();
                inputRef.current.plungerHeld = false;
              }}
              className="py-2.5 rounded-lg border border-amber-500/50 bg-amber-500/15 text-xs font-semibold text-amber-200 active:bg-amber-500 active:text-slate-950 select-none transition-colors"
            >
              Tirer Bille (Espace)
            </button>

            <button
              type="button"
              onMouseDown={() => {
                inputRef.current.rightFlipper = true;
              }}
              onMouseUp={() => {
                inputRef.current.rightFlipper = false;
              }}
              onMouseLeave={() => {
                inputRef.current.rightFlipper = false;
              }}
              onTouchStart={(e) => {
                e.preventDefault();
                inputRef.current.rightFlipper = true;
              }}
              onTouchEnd={(e) => {
                e.preventDefault();
                inputRef.current.rightFlipper = false;
              }}
              className="py-2.5 rounded-lg border border-slate-700 bg-slate-800/90 text-xs font-semibold text-slate-100 active:bg-amber-500 active:text-slate-950 select-none transition-colors"
            >
              Batteur Droit (→/D)
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                inputRef.current.nudgeDir = -1;
              }}
              className="py-1.5 rounded-lg border border-slate-800 bg-slate-900/90 text-[11px] font-medium text-slate-300 hover:text-white transition-colors"
            >
              Secouer gauche (Shift G)
            </button>
            <button
              type="button"
              onClick={() => {
                inputRef.current.nudgeDir = 1;
              }}
              className="py-1.5 rounded-lg border border-slate-800 bg-slate-900/90 text-[11px] font-medium text-slate-300 hover:text-white transition-colors"
            >
              Secouer droite (Shift D)
            </button>
          </div>
        </div>

        {/* Panneau HUD latéral */}
        <aside className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-[#131823] p-6">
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

          {/* Score principal + états actifs */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Score de la partie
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
              className="mt-1 text-4xl font-bold font-mono-num text-white tracking-tight"
            >
              {formatScore(hudScore)}
            </p>
            {(hudCombo >= 2 ||
              hudBallSaver ||
              hudRuleStatus.bumperSurgeSec > 0 ||
              hudRuleStatus.doubleScoringSec > 0 ||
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
                    Bumpers 3x · {hudRuleStatus.bumperSurgeSec}s
                  </span>
                )}
                {hudRuleStatus.doubleScoringSec > 0 && (
                  <span className="font-semibold font-mono-num text-fuchsia-300">
                    Score x2 · {hudRuleStatus.doubleScoringSec}s
                  </span>
                )}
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
              <div className="mt-1.5 flex items-center gap-2">
                <span className="text-xl font-bold font-mono-num text-white">
                  {hudBall} / 3
                </span>
                <div className="flex items-center gap-1" aria-hidden="true">
                  {[1, 2, 3].map((idx) => (
                    <span
                      key={idx}
                      className={`w-2.5 h-2.5 rounded-full border ${
                        idx >= hudBall
                          ? 'bg-slate-200 border-slate-100'
                          : 'bg-transparent border-slate-700'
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
                {hudRuleStatus.doubleScoringSec > 0 ? ' (x2)' : ''}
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

          {/* Palier Bonus +3 crédits */}
          <div className="border-t border-slate-800 pt-4">
            {bonusEligibleTable ? (
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    Palier Bonus +3 crédits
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
                      ? 'Palier atteint : +3 crédits validés en fin de partie (1x/partie).'
                      : `Atteignez ${formatScore(table.bonusThreshold)} pts pour gagner +3 crédits.`}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Table communautaire non validée : pas de palier +3 crédits sur cette table.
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
