import {
  PLAYFIELD_HEIGHT,
  PLAYFIELD_WIDTH,
  getAllRuleTargetOptions,
  getBumperPolygonVertices,
  getRampControlPoint,
  normalizeTableData,
  type ElementActivationRule,
  type PinballRulesConfig,
  type PinballTableData,
} from '../shared/tableTypes';

export const BALL_RADIUS = 10;
export const MAX_BALLS = 3;
export const MAX_MULTIPLIER = 6;
export const MAX_PARTICLES = 140;
export const STUCK_TIMEOUT_SEC = 2.2;
export const COMBO_WINDOW_SEC = 4.2;

export type SimSoundEvent =
  | 'flipper'
  | 'plunger'
  | 'bumper'
  | 'target'
  | 'slingshot'
  | 'lane'
  | 'ramp'
  | 'spinner'
  | 'scoop'
  | 'kickback'
  | 'bankClear'
  | 'multiball'
  | 'jackpot'
  | 'combo'
  | 'nudge'
  | 'tilt'
  | 'ballSave'
  | 'drain';

export interface SimInputState {
  leftFlipper: boolean;
  rightFlipper: boolean;
  plungerHeld: boolean;
  nudgeDir?: -1 | 0 | 1;
}

export interface RampTraversalState {
  rampId: string;
  t: number;
  duration: number;
}

export interface PinballBall {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  inShooterLane: boolean;
  gateClosed: boolean;
  stuckTimer: number;
  cradled: boolean;
  capturedInScoopId: string | null;
  captureTimer: number;
  rampTraversal: RampTraversalState | null;
}

export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface FloatingCallout {
  active: boolean;
  x: number;
  y: number;
  text: string;
  life: number;
  maxLife: number;
  color: string;
}

export interface SimRuntimeBumper {
  id: string;
  flash: number;
}

export interface SimRuntimeTarget {
  id: string;
  isDown: boolean;
  flash: number;
}

export interface SimRuntimeSlingshot {
  id: string;
  flash: number;
}

export interface SimRuntimeLane {
  id: string;
  lit: boolean;
  cooldown: number;
  flash: number;
}

export interface SimRuntimeRamp {
  id: string;
  cooldown: number;
  flash: number;
}

export interface SimRuntimeSpinner {
  id: string;
  spinAngle: number;
  spinVel: number;
  spinAccum: number;
  burstSpins: number;
  cooldown: number;
  flash: number;
}

export interface SimRuntimeScoop {
  id: string;
  cooldown: number;
  flash: number;
}

export interface SimRuntimeUpperFlipper {
  id: string;
  side: 'left' | 'right';
  x: number;
  y: number;
  length: number;
  angle: number;
  omega: number;
}

export interface PinballSimulation {
  table: PinballTableData;
  rules: PinballRulesConfig;
  balls: PinballBall[];
  nextBallId: number;
  ballNumber: number;
  maxBalls: number;
  score: number;
  multiplier: number;
  comboCount: number;
  comboTimer: number;
  sequenceIndex: number;
  sequenceCompletedIds: string[];
  multiballCompletedIds: string[];
  multiballActive: boolean;
  multiballCooldown: number;
  jackpotsCollected: number;
  jackpotCooldown: number;
  kickbackLit: boolean;
  ballSaverTimer: number;
  bumperSurgeTimer: number;
  bumperSurgeFactor: number;
  doubleScoringTimer: number;
  doubleScoringFactor: number;
  elementActivationTimers: Record<string, number>;
  elementActivationProgress: Record<string, string[]>;
  lockedCalloutCooldown: number;
  skillShotLaneId: string | null;
  skillShotTimer: number;
  nudgeCooldown: number;
  nudgeHeat: number;
  tiltTimer: number;
  antiStuckTriggers: number;
  plungerCharge: number;
  prevPlungerHeld: boolean;
  leftFlipperAngle: number;
  leftFlipperOmega: number;
  prevLeftFlipper: boolean;
  rightFlipperAngle: number;
  rightFlipperOmega: number;
  prevRightFlipper: boolean;
  upperFlippers: SimRuntimeUpperFlipper[];
  bumpers: SimRuntimeBumper[];
  targets: SimRuntimeTarget[];
  slingshots: SimRuntimeSlingshot[];
  lanes: SimRuntimeLane[];
  ramps: SimRuntimeRamp[];
  spinners: SimRuntimeSpinner[];
  scoops: SimRuntimeScoop[];
  bankResetTimer: number;
  drainDelayTimer: number;
  hitstopTimer: number;
  trauma: number;
  nudgeShakeX: number;
  nudgeShakeY: number;
  elapsedSeconds: number;
  isGameOver: boolean;
  bonusNotified: boolean;
  particles: ParticleSlot[];
  particleCursor: number;
  callouts: FloatingCallout[];
  calloutCursor: number;
  cabinetSegments: Array<{ x1: number; y1: number; x2: number; y2: number; elasticity: number }>;
  outlanePosts: Array<{ x: number; y: number; radius: number; elasticity: number }>;
  pendingSounds: SimSoundEvent[];
}

const LEFT_REST_ANGLE = 0.46;
const LEFT_ACTIVE_ANGLE = -0.56;
const RIGHT_REST_ANGLE = Math.PI - 0.46;
const RIGHT_ACTIVE_ANGLE = Math.PI + 0.56;

const UPPER_LEFT_REST_ANGLE = 0.52;
const UPPER_LEFT_ACTIVE_ANGLE = -0.52;
const UPPER_RIGHT_REST_ANGLE = Math.PI - 0.52;
const UPPER_RIGHT_ACTIVE_ANGLE = Math.PI + 0.52;

function getEffectiveScoreFactor(sim: PinballSimulation): number {
  return sim.multiplier * (sim.doubleScoringTimer > 0 ? sim.doubleScoringFactor : 1);
}

export function isElementActivated(
  sim: PinballSimulation,
  elementId: string,
  activation?: ElementActivationRule,
): boolean {
  if (!activation?.enabled) return true;
  return (sim.elementActivationTimers[elementId] ?? 0) > 0;
}

interface ActivatableElementRef {
  id: string;
  label: string;
  x: number;
  y: number;
  activation: ElementActivationRule;
}

function getAllActivatableElements(table: PinballTableData): ActivatableElementRef[] {
  const list: ActivatableElementRef[] = [];
  for (const b of table.bumpers) {
    if (b.activation?.enabled) {
      list.push({ id: b.id, label: b.label || 'Bumper', x: b.x, y: b.y, activation: b.activation });
    }
  }
  for (const t of table.targets) {
    if (t.activation?.enabled) {
      list.push({ id: t.id, label: t.label || 'Cible', x: t.x, y: t.y, activation: t.activation });
    }
  }
  for (const l of table.lanes) {
    if (l.activation?.enabled) {
      list.push({ id: l.id, label: l.label || 'Couloir', x: l.x, y: l.y, activation: l.activation });
    }
  }
  for (const r of table.ramps ?? []) {
    if (r.activation?.enabled) {
      list.push({ id: r.id, label: r.label || 'Rampe', x: r.x, y: r.y, activation: r.activation });
    }
  }
  for (const sp of table.spinners ?? []) {
    if (sp.activation?.enabled) {
      list.push({ id: sp.id, label: sp.label || 'Moulinet', x: sp.x, y: sp.y, activation: sp.activation });
    }
  }
  for (const sc of table.scoops ?? []) {
    if (sc.activation?.enabled) {
      list.push({ id: sc.id, label: sc.label || 'Trou Lock', x: sc.x, y: sc.y, activation: sc.activation });
    }
  }
  return list;
}

function buildCabinetSegments(table: PinballTableData) {
  const segs: Array<{ x1: number; y1: number; x2: number; y2: number; elasticity: number }> = [];

  // Demi-cercle supérieur (centre 240, 220, rayon 220)
  const cx = 240;
  const cy = 220;
  const r = 220;
  const steps = 30;
  for (let i = 0; i < steps; i++) {
    const a1 = Math.PI + (i / steps) * Math.PI;
    const a2 = Math.PI + ((i + 1) / steps) * Math.PI;
    segs.push({
      x1: cx + Math.cos(a1) * r,
      y1: cy + Math.sin(a1) * r,
      x2: cx + Math.cos(a2) * r,
      y2: cy + Math.sin(a2) * r,
      elasticity: 0.72,
    });
  }

  const outlanesEnabled = table.outlaneConfig?.enabled !== false;

  const leftInlaneEndX = table.flippers.leftX + Math.sin(LEFT_REST_ANGLE) * 7;
  const leftInlaneEndY = table.flippers.y - Math.cos(LEFT_REST_ANGLE) * 7;
  const rightInlaneEndX = table.flippers.rightX - Math.sin(LEFT_REST_ANGLE) * 7;
  const rightInlaneEndY = table.flippers.y - Math.cos(LEFT_REST_ANGLE) * 7;

  if (outlanesEnabled) {
    // Mur extérieur gauche + couloir outlane gauche vers drain
    segs.push({ x1: 20, y1: 220, x2: 20, y2: 696, elasticity: 0.62 });
    segs.push({ x1: 20, y1: 696, x2: 126, y2: 766, elasticity: 0.35 });
    // Séparateur Inlane/Outlane gauche (tangent au dessus du batteur gauche)
    segs.push({ x1: 58, y1: 536, x2: 58, y2: 650, elasticity: 0.6 });
    segs.push({
      x1: 58,
      y1: 650,
      x2: leftInlaneEndX,
      y2: leftInlaneEndY,
      elasticity: 0.42,
    });

    // Mur droit extérieur (couloir de lancement) & séparateur
    segs.push({ x1: 460, y1: 220, x2: 460, y2: 750, elasticity: 0.6 });
    segs.push({ x1: 416, y1: 750, x2: 460, y2: 750, elasticity: 0.3 });
    segs.push({ x1: 416, y1: 196, x2: 416, y2: 750, elasticity: 0.62 });

    // Couloir outlane droit vers drain
    segs.push({ x1: 416, y1: 696, x2: 318, y2: 766, elasticity: 0.35 });
    // Séparateur Inlane/Outlane droit (tangent au dessus du batteur droit)
    segs.push({ x1: 378, y1: 536, x2: 378, y2: 650, elasticity: 0.6 });
    segs.push({
      x1: 378,
      y1: 650,
      x2: rightInlaneEndX,
      y2: rightInlaneEndY,
      elasticity: 0.42,
    });
  } else {
    // Mode fun sans outlane (entonnoir continu tangent aux batteurs)
    segs.push({ x1: 20, y1: 220, x2: 20, y2: 642, elasticity: 0.65 });
    segs.push({
      x1: 20,
      y1: 642,
      x2: leftInlaneEndX,
      y2: leftInlaneEndY,
      elasticity: 0.45,
    });
    segs.push({ x1: 460, y1: 220, x2: 460, y2: 750, elasticity: 0.6 });
    segs.push({ x1: 416, y1: 750, x2: 460, y2: 750, elasticity: 0.3 });
    segs.push({ x1: 416, y1: 196, x2: 416, y2: 750, elasticity: 0.65 });
    segs.push({
      x1: 416,
      y1: 642,
      x2: rightInlaneEndX,
      y2: rightInlaneEndY,
      elasticity: 0.45,
    });
  }

  for (const w of table.walls) {
    segs.push({
      x1: w.x1,
      y1: w.y1,
      x2: w.x2,
      y2: w.y2,
      elasticity: w.elasticity,
    });
  }

  return segs;
}

function createBallInShooter(sim: Pick<PinballSimulation, 'table'>, id: number): PinballBall {
  return {
    id,
    x: sim.table.plunger.x,
    y: sim.table.plunger.y - BALL_RADIUS - 2,
    vx: 0,
    vy: 0,
    radius: BALL_RADIUS,
    inShooterLane: true,
    gateClosed: false,
    stuckTimer: 0,
    cradled: false,
    capturedInScoopId: null,
    captureTimer: 0,
    rampTraversal: null,
  };
}

function pickSkillShotLaneId(table: PinballTableData): string | null {
  if (table.lanes.length === 0) return null;
  return table.lanes[Math.min(1, table.lanes.length - 1)].id;
}

export function createPinballSimulation(rawTable: PinballTableData): PinballSimulation {
  const table = normalizeTableData(rawTable);
  const rules = table.rules!;

  const particles: ParticleSlot[] = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    particles.push({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.4,
      color: '#F59E0B',
      size: 3,
    });
  }

  const callouts: FloatingCallout[] = [];
  for (let i = 0; i < 18; i++) {
    callouts.push({
      active: false,
      x: 0,
      y: 0,
      text: '',
      life: 0,
      maxLife: 0.75,
      color: '#FDE68A',
    });
  }

  const outlanesEnabled = table.outlaneConfig?.enabled !== false;
  const outlanePosts = outlanesEnabled
    ? [
        { x: 58, y: 536, radius: 6, elasticity: 0.82 },
        { x: 378, y: 536, radius: 6, elasticity: 0.82 },
      ]
    : [];

  return {
    table,
    rules,
    balls: [
      {
        id: 1,
        x: table.plunger.x,
        y: table.plunger.y - BALL_RADIUS - 2,
        vx: 0,
        vy: 0,
        radius: BALL_RADIUS,
        inShooterLane: true,
        gateClosed: false,
        stuckTimer: 0,
        cradled: false,
        capturedInScoopId: null,
        captureTimer: 0,
        rampTraversal: null,
      },
    ],
    nextBallId: 2,
    ballNumber: 1,
    maxBalls: MAX_BALLS,
    score: 0,
    multiplier: 1,
    comboCount: 0,
    comboTimer: 0,
    sequenceIndex: 0,
    sequenceCompletedIds: [],
    multiballCompletedIds: [],
    multiballActive: false,
    multiballCooldown: 0,
    jackpotsCollected: 0,
    jackpotCooldown: 0,
    kickbackLit: table.outlaneConfig?.leftKickbackDefault ?? false,
    ballSaverTimer: 0,
    bumperSurgeTimer: 0,
    bumperSurgeFactor: 3,
    doubleScoringTimer: 0,
    doubleScoringFactor: 2,
    elementActivationTimers: {},
    elementActivationProgress: {},
    lockedCalloutCooldown: 0,
    skillShotLaneId: pickSkillShotLaneId(table),
    skillShotTimer: 0,
    nudgeCooldown: 0,
    nudgeHeat: 0,
    tiltTimer: 0,
    antiStuckTriggers: 0,
    plungerCharge: 0,
    prevPlungerHeld: false,
    leftFlipperAngle: LEFT_REST_ANGLE,
    leftFlipperOmega: 0,
    prevLeftFlipper: false,
    rightFlipperAngle: RIGHT_REST_ANGLE,
    rightFlipperOmega: 0,
    prevRightFlipper: false,
    upperFlippers: (table.upperFlippers ?? []).map((uf) => ({
      id: uf.id,
      side: uf.side,
      x: uf.x,
      y: uf.y,
      length: uf.length,
      angle: uf.side === 'left' ? UPPER_LEFT_REST_ANGLE : UPPER_RIGHT_REST_ANGLE,
      omega: 0,
    })),
    bumpers: table.bumpers.map((b) => ({ id: b.id, flash: 0 })),
    targets: table.targets.map((t) => ({ id: t.id, isDown: false, flash: 0 })),
    slingshots: table.slingshots.map((s) => ({ id: s.id, flash: 0 })),
    lanes: table.lanes.map((l) => ({ id: l.id, lit: false, cooldown: 0, flash: 0 })),
    ramps: (table.ramps ?? []).map((r) => ({ id: r.id, cooldown: 0, flash: 0 })),
    spinners: (table.spinners ?? []).map((sp) => ({
      id: sp.id,
      spinAngle: 0,
      spinVel: 0,
      spinAccum: 0,
      burstSpins: 0,
      cooldown: 0,
      flash: 0,
    })),
    scoops: (table.scoops ?? []).map((sc) => ({ id: sc.id, cooldown: 0, flash: 0 })),
    bankResetTimer: 0,
    drainDelayTimer: 0,
    hitstopTimer: 0,
    trauma: 0,
    nudgeShakeX: 0,
    nudgeShakeY: 0,
    elapsedSeconds: 0,
    isGameOver: false,
    bonusNotified: false,
    particles,
    particleCursor: 0,
    callouts,
    calloutCursor: 0,
    cabinetSegments: buildCabinetSegments(table),
    outlanePosts,
    pendingSounds: [],
  };
}

export interface ActiveGoalHighlights {
  sequenceNextIds: Set<string>;
  multiballNextIds: Set<string>;
  jackpotIds: Set<string>;
  skillShotLaneId: string | null;
}

function getRemainingUnorderedIds(required: string[], completed: string[]): string[] {
  const counts = new Map<string, number>();
  for (const id of completed) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const remaining: string[] = [];
  for (const id of required) {
    const used = counts.get(id) ?? 0;
    if (used > 0) {
      counts.set(id, used - 1);
    } else {
      remaining.push(id);
    }
  }
  return remaining;
}

export function getActiveGoalHighlights(sim: PinballSimulation): ActiveGoalHighlights {
  const sequenceNextIds = new Set<string>();
  const multiballNextIds = new Set<string>();
  const jackpotIds = new Set<string>();

  const seq = sim.rules.sequences[sim.sequenceIndex];
  if (seq && seq.elementIds.length > 0) {
    if (seq.ordered) {
      const nextId = seq.elementIds[sim.sequenceCompletedIds.length];
      if (nextId) sequenceNextIds.add(nextId);
    } else {
      for (const id of getRemainingUnorderedIds(seq.elementIds, sim.sequenceCompletedIds)) {
        sequenceNextIds.add(id);
      }
    }
  }

  if (sim.multiballActive) {
    const configured = sim.rules.multiball.jackpotElementIds;
    if (configured.length > 0) {
      for (const id of configured) jackpotIds.add(id);
    } else {
      for (const r of sim.table.ramps ?? []) jackpotIds.add(r.id);
      for (const sc of sim.table.scoops ?? []) jackpotIds.add(sc.id);
      for (const t of sim.table.targets) jackpotIds.add(t.id);
    }
  } else if (
    sim.rules.multiball.triggerMode === 'combo_elements' &&
    sim.rules.multiball.elementIds.length > 0
  ) {
    if (sim.rules.multiball.ordered) {
      const nextId = sim.rules.multiball.elementIds[sim.multiballCompletedIds.length];
      if (nextId) multiballNextIds.add(nextId);
    } else {
      for (const id of getRemainingUnorderedIds(
        sim.rules.multiball.elementIds,
        sim.multiballCompletedIds,
      )) {
        multiballNextIds.add(id);
      }
    }
  }

  const waitingOrSkillWindow =
    sim.skillShotLaneId &&
    (sim.balls.some((b) => b.inShooterLane) || sim.skillShotTimer > 0)
      ? sim.skillShotLaneId
      : null;

  return {
    sequenceNextIds,
    multiballNextIds,
    jackpotIds,
    skillShotLaneId: waitingOrSkillWindow,
  };
}

export function getPlayfieldGoalHint(sim: PinballSimulation): string {
  const nameById = new Map(getAllRuleTargetOptions(sim.table).map((o) => [o.id, o.displayName]));
  const waitingInShooter = sim.balls.some((b) => b.inShooterLane);
  if (waitingInShooter) {
    const laneName = sim.skillShotLaneId ? nameById.get(sim.skillShotLaneId) : null;
    return laneName
      ? `Maintenez Espace et relâchez pour viser ${laneName} (Skill Shot +2,5x).`
      : 'Maintenez Espace puis relâchez pour lancer la bille.';
  }

  if (sim.multiballActive) {
    const highlights = getActiveGoalHighlights(sim);
    const names = Array.from(highlights.jackpotIds)
      .slice(0, 3)
      .map((id) => nameById.get(id) ?? id);
    return names.length > 0
      ? `Multibille actif : tirez sur ${names.join(' / ')} pour encaisser un Jackpot.`
      : 'Multibille actif : gardez les billes en jeu !';
  }

  const mb = sim.rules.multiball;
  if (mb.triggerMode === 'combo_elements' && mb.elementIds.length > 0) {
    const nextId = mb.ordered
      ? mb.elementIds[sim.multiballCompletedIds.length]
      : getRemainingUnorderedIds(mb.elementIds, sim.multiballCompletedIds)[0];
    if (nextId) {
      const targetName = nameById.get(nextId) ?? nextId;
      return `Verrou Multibille (${sim.multiballCompletedIds.length}/${mb.elementIds.length}) : visez ${targetName} (halo doré).`;
    }
  }

  const seq = sim.rules.sequences[sim.sequenceIndex];
  if (seq && seq.elementIds.length > 0) {
    const nextId = seq.ordered
      ? seq.elementIds[sim.sequenceCompletedIds.length]
      : getRemainingUnorderedIds(seq.elementIds, sim.sequenceCompletedIds)[0];
    if (nextId) {
      return `Mission « ${seq.name} » : visez ${nameById.get(nextId) ?? nextId} (halo bleu).`;
    }
  }

  return 'Enchaînez les rampes, cibles et moulinets pour faire grimper le multiplicateur.';
}

function spawnParticles(
  sim: PinballSimulation,
  x: number,
  y: number,
  count: number,
  color: string,
  speed = 210,
) {
  for (let i = 0; i < count; i++) {
    const slot = sim.particles[sim.particleCursor];
    sim.particleCursor = (sim.particleCursor + 1) % MAX_PARTICLES;
    const angle = (i / count) * Math.PI * 2 + ((sim.elapsedSeconds * 13 + i) % 0.7);
    const mag = speed * (0.45 + ((i * 37) % 10) / 16);
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = Math.cos(angle) * mag;
    slot.vy = Math.sin(angle) * mag;
    slot.maxLife = 0.28 + ((i * 19) % 10) / 35;
    slot.life = slot.maxLife;
    slot.color = color;
    slot.size = 2.5 + (i % 3);
  }
}

function spawnCallout(sim: PinballSimulation, x: number, y: number, text: string, color: string) {
  const slot = sim.callouts[sim.calloutCursor];
  sim.calloutCursor = (sim.calloutCursor + 1) % sim.callouts.length;
  slot.active = true;
  slot.x = Math.max(64, Math.min(PLAYFIELD_WIDTH - 92, x));
  slot.y = Math.max(58, y);
  slot.text = text;
  slot.maxLife = 0.78;
  slot.life = 0.78;
  slot.color = color;
}

export function triggerMultiball(
  sim: PinballSimulation,
  ballCount = sim.rules.multiball.ballCount,
): void {
  const targetCount = Math.max(2, Math.min(3, ballCount));
  const toAdd = Math.max(0, targetCount - sim.balls.length);
  for (let i = 0; i < toAdd; i++) {
    const id = sim.nextBallId++;
    sim.balls.push({
      id,
      x: 215 + (i - 0.5) * 30,
      y: 168 + i * 16,
      vx: (i % 2 === 0 ? -1 : 1) * (150 + i * 45),
      vy: -110 - i * 35,
      radius: BALL_RADIUS,
      inShooterLane: false,
      gateClosed: true,
      stuckTimer: 0,
      cradled: false,
      capturedInScoopId: null,
      captureTimer: 0,
      rampTraversal: null,
    });
    spawnParticles(sim, 215, 168, 16, '#FBBF24', 250);
  }
  sim.multiballActive = sim.balls.length > 1;
  sim.jackpotsCollected = 0;
  sim.ballSaverTimer = Math.max(sim.ballSaverTimer, 6.0);
  sim.trauma = Math.min(0.55, sim.trauma + 0.3);
  sim.pendingSounds.push('multiball');
  spawnCallout(sim, 224, 195, `MULTIBILLE ! ${targetCount} BILLES !`, '#FDE047');
}

function registerComboHit(sim: PinballSimulation, x: number, y: number): number {
  sim.comboCount = sim.comboTimer > 0 ? sim.comboCount + 1 : 1;
  sim.comboTimer = COMBO_WINDOW_SEC;
  if (sim.comboCount >= 2) {
    const comboBonus = 120_000 * sim.comboCount * getEffectiveScoreFactor(sim);
    sim.score += comboBonus;
    sim.pendingSounds.push('combo');
    spawnCallout(sim, x, y - 24, `COMBO x${sim.comboCount} !`, '#F472B6');
  }
  return sim.comboCount;
}

function canProgressUnordered(required: string[], completed: string[], hitId: string): boolean {
  const requiredCount = required.filter((id) => id === hitId).length;
  if (requiredCount === 0) return false;
  const doneCount = completed.filter((id) => id === hitId).length;
  return doneCount < requiredCount;
}

export function registerElementHit(
  sim: PinballSimulation,
  elementId: string,
  hitX: number,
  hitY: number,
): void {
  const scoreFactor = getEffectiveScoreFactor(sim);

  // 1. Progression de la Séquence active & activation des Pouvoirs
  const completedSequenceIds: string[] = [];
  const seq = sim.rules.sequences[sim.sequenceIndex];
  if (seq && seq.elementIds.length > 0) {
    let advanced = false;
    if (seq.ordered) {
      const nextExpected = seq.elementIds[sim.sequenceCompletedIds.length];
      if (nextExpected === elementId) {
        sim.sequenceCompletedIds.push(elementId);
        advanced = true;
      }
    } else if (canProgressUnordered(seq.elementIds, sim.sequenceCompletedIds, elementId)) {
      sim.sequenceCompletedIds.push(elementId);
      advanced = true;
    }

    if (advanced) {
      if (sim.sequenceCompletedIds.length >= seq.elementIds.length) {
        completedSequenceIds.push(seq.id);
        const rewardPts = seq.bonusPoints * scoreFactor;
        sim.score += rewardPts;
        if (seq.multiplierGain > 0) {
          sim.multiplier = Math.min(MAX_MULTIPLIER, sim.multiplier + seq.multiplierGain);
        }

        const customDuration = Math.max(
          1,
          seq.durationSeconds ?? (seq.rewardType === 'ball_saver' ? 10 : 15),
        );
        const customPowerFactor = Math.max(
          2,
          seq.powerFactor ?? (seq.rewardType === 'bumper_surge' ? 3 : 2),
        );

        if (seq.rewardType === 'kickback') {
          sim.kickbackLit = true;
          sim.pendingSounds.push('ballSave');
          spawnCallout(sim, hitX, hitY - 20, 'KICKBACK ALLUMÉ !', '#34D399');
        } else if (seq.rewardType === 'bumper_surge') {
          sim.bumperSurgeTimer = Math.max(sim.bumperSurgeTimer, customDuration);
          sim.bumperSurgeFactor = customPowerFactor;
          sim.pendingSounds.push('bankClear');
          spawnParticles(sim, 222, 260, 20, '#38BDF8', 260);
          spawnCallout(
            sim,
            hitX,
            hitY - 22,
            `SUPERCHARGE BUMPERS ${customPowerFactor}x (${customDuration}s) !`,
            '#38BDF8',
          );
        } else if (seq.rewardType === 'double_scoring') {
          sim.doubleScoringTimer = Math.max(sim.doubleScoringTimer, customDuration);
          sim.doubleScoringFactor = customPowerFactor;
          sim.pendingSounds.push('bankClear');
          spawnCallout(
            sim,
            hitX,
            hitY - 22,
            `FRÉNÉSIE SCORE x${customPowerFactor} (${customDuration}s) !`,
            '#F472B6',
          );
        } else if (seq.rewardType === 'ball_saver') {
          sim.ballSaverTimer = Math.max(sim.ballSaverTimer, customDuration);
          sim.pendingSounds.push('ballSave');
          spawnCallout(
            sim,
            hitX,
            hitY - 22,
            `SAUVE-BILLE PROLONGÉ (+${customDuration}s) !`,
            '#34D399',
          );
        } else {
          sim.pendingSounds.push('bankClear');
          spawnCallout(
            sim,
            hitX,
            hitY - 20,
            `${seq.name.toUpperCase()} +${rewardPts.toLocaleString('fr-FR')}`,
            '#34D399',
          );
        }

        const shouldTriggerMultiball =
          seq.rewardType === 'multiball' ||
          (sim.rules.multiball.triggerMode === 'sequence_complete' &&
            sim.rules.multiball.sequenceId === seq.id);

        sim.sequenceCompletedIds = [];
        if (sim.rules.sequences.length > 1) {
          sim.sequenceIndex = (sim.sequenceIndex + 1) % sim.rules.sequences.length;
        }

        if (shouldTriggerMultiball && !sim.multiballActive && sim.multiballCooldown <= 0) {
          triggerMultiball(sim, seq.multiballCount ?? sim.rules.multiball.ballCount);
        }
      } else {
        spawnCallout(
          sim,
          hitX,
          hitY - 22,
          `MISSION ${sim.sequenceCompletedIds.length}/${seq.elementIds.length}`,
          '#38BDF8',
        );
      }
    }
  }

  // 1b. Activation temporaire ou définitive (sur la bille) des objets verrouillés par séquence
  for (const item of getAllActivatableElements(sim.table)) {
    const act = item.activation;
    if ((sim.elementActivationTimers[item.id] ?? 0) > 0) continue;

    let unlockedNow = false;
    if (act.triggerMode === 'sequence') {
      if (act.sequenceId && completedSequenceIds.includes(act.sequenceId)) {
        unlockedNow = true;
      }
    } else if (act.triggerElementIds.length > 0) {
      const prog = [...(sim.elementActivationProgress[item.id] ?? [])];
      let advancedAct = false;
      if (act.ordered) {
        if (act.triggerElementIds[prog.length] === elementId) {
          prog.push(elementId);
          advancedAct = true;
        }
      } else if (canProgressUnordered(act.triggerElementIds, prog, elementId)) {
        prog.push(elementId);
        advancedAct = true;
      }
      if (advancedAct) {
        sim.elementActivationProgress[item.id] = prog;
        if (prog.length >= act.triggerElementIds.length) {
          unlockedNow = true;
        } else {
          spawnCallout(
            sim,
            hitX,
            hitY - 36,
            `${item.label} ${prog.length}/${act.triggerElementIds.length}`,
            '#34D399',
          );
        }
      }
    }

    if (unlockedNow) {
      const dur = act.durationSeconds > 0 ? act.durationSeconds : Number.POSITIVE_INFINITY;
      sim.elementActivationTimers[item.id] = dur;
      sim.elementActivationProgress[item.id] = [];
      sim.pendingSounds.push('bankClear');
      spawnParticles(sim, item.x, item.y, 14, '#34D399', 220);
      const durLabel = Number.isFinite(dur) ? `${dur}s` : 'BILLE';
      spawnCallout(sim, item.x, item.y - 20, `${item.label} ACTIVÉ (${durLabel}) !`, '#34D399');
    }
  }

  // 2. Condition directe d'activation du Multibille
  const mb = sim.rules.multiball;
  if (
    !sim.multiballActive &&
    sim.multiballCooldown <= 0 &&
    mb.triggerMode === 'combo_elements' &&
    mb.elementIds.length > 0
  ) {
    let mbAdvanced = false;
    if (mb.ordered) {
      const nextExpected = mb.elementIds[sim.multiballCompletedIds.length];
      if (nextExpected === elementId) {
        sim.multiballCompletedIds.push(elementId);
        mbAdvanced = true;
      }
    } else if (canProgressUnordered(mb.elementIds, sim.multiballCompletedIds, elementId)) {
      sim.multiballCompletedIds.push(elementId);
      mbAdvanced = true;
    }

    if (mbAdvanced) {
      if (sim.multiballCompletedIds.length >= mb.elementIds.length) {
        sim.multiballCompletedIds = [];
        triggerMultiball(sim, mb.ballCount);
      } else {
        spawnCallout(
          sim,
          hitX,
          hitY - 32,
          `VERROU ${sim.multiballCompletedIds.length}/${mb.elementIds.length}`,
          '#FBBF24',
        );
      }
    }
  }

  // 3. Jackpots ciblés pendant le Multibille
  if (sim.multiballActive && sim.jackpotCooldown <= 0) {
    const highlights = getActiveGoalHighlights(sim);
    if (highlights.jackpotIds.has(elementId)) {
      sim.jackpotCooldown = 0.45;
      sim.jackpotsCollected += 1;
      const isSuper = sim.jackpotsCollected % 3 === 0;
      const baseJackpot = isSuper ? mb.superJackpotPoints : mb.jackpotPoints;
      const pts = baseJackpot * scoreFactor;
      sim.score += pts;
      sim.pendingSounds.push('jackpot');
      spawnParticles(sim, hitX, hitY, 18, '#FDE047', 260);
      spawnCallout(
        sim,
        hitX,
        hitY - 26,
        `${isSuper ? 'SUPER JACKPOT' : 'JACKPOT'} +${pts.toLocaleString('fr-FR')}`,
        '#FDE047',
      );
    }
  }
}

function resetBallToPlunger(sim: PinballSimulation) {
  sim.balls = [createBallInShooter(sim, sim.nextBallId++)];
  sim.multiballActive = false;
  sim.multiplier = 1;
  sim.comboCount = 0;
  sim.comboTimer = 0;
  sim.plungerCharge = 0;
  sim.tiltTimer = 0;
  sim.nudgeHeat = 0;
  sim.ballSaverTimer = 0;
  sim.bumperSurgeTimer = 0;
  sim.bumperSurgeFactor = 3;
  sim.doubleScoringTimer = 0;
  sim.doubleScoringFactor = 2;
  sim.elementActivationTimers = {};
  sim.elementActivationProgress = {};
  sim.lockedCalloutCooldown = 0;
  sim.skillShotLaneId = pickSkillShotLaneId(sim.table);
  sim.skillShotTimer = 0;
  for (const l of sim.lanes) {
    l.lit = false;
    l.cooldown = 0;
  }
}

function rotateLanes(sim: PinballSimulation, dir: -1 | 1) {
  if (sim.lanes.length < 2) return;
  const states = sim.lanes.map((l) => l.lit);
  for (let i = 0; i < sim.lanes.length; i++) {
    const src = (i - dir + sim.lanes.length) % sim.lanes.length;
    sim.lanes[i].lit = states[src];
  }
}

function collideBallWithSegment(
  ball: PinballBall,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  restitution: number,
  extraImpulse = 0,
): { hit: boolean; nx: number; ny: number; cx: number; cy: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return { hit: false, nx: 0, ny: 0, cx: 0, cy: 0 };

  let t = ((ball.x - x1) * dx + (ball.y - y1) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;

  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  const distX = ball.x - cx;
  const distY = ball.y - cy;
  const distSq = distX * distX + distY * distY;
  const r = ball.radius;

  if (distSq >= r * r || distSq < 1e-9) {
    return { hit: false, nx: 0, ny: 0, cx, cy };
  }

  const dist = Math.sqrt(distSq);
  const nx = distX / dist;
  const ny = distY / dist;

  const overlap = r - dist;
  ball.x += nx * overlap;
  ball.y += ny * overlap;

  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    const bounce = -(1 + restitution) * vn;
    ball.vx += nx * (bounce + extraImpulse);
    ball.vy += ny * (bounce + extraImpulse);
    return { hit: true, nx, ny, cx, cy };
  }

  return { hit: false, nx, ny, cx, cy };
}

function pointInPolygon(px: number, py: number, vertices: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const xi = vertices[i].x;
    const yi = vertices[i].y;
    const xj = vertices[j].x;
    const yj = vertices[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function collideBallWithPolygonBumper(
  ball: PinballBall,
  vertices: Array<{ x: number; y: number }>,
): { hit: boolean; nx: number; ny: number; cx: number; cy: number } {
  if (vertices.length < 3) return { hit: false, nx: 0, ny: 0, cx: 0, cy: 0 };

  let minDistSq = Infinity;
  let bestCx = ball.x;
  let bestCy = ball.y;
  let bestDx = 1;
  let bestDy = 0;

  let centX = 0;
  let centY = 0;
  for (const v of vertices) {
    centX += v.x;
    centY += v.y;
  }
  centX /= vertices.length;
  centY /= vertices.length;

  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy || 1;
    let t = ((ball.x - a.x) * dx + (ball.y - a.y) * dy) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;

    const cx = a.x + t * dx;
    const cy = a.y + t * dy;
    const distSq = (ball.x - cx) * (ball.x - cx) + (ball.y - cy) * (ball.y - cy);
    if (distSq < minDistSq) {
      minDistSq = distSq;
      bestCx = cx;
      bestCy = cy;
      bestDx = dx;
      bestDy = dy;
    }
  }

  const inside = pointInPolygon(ball.x, ball.y, vertices);
  const r = ball.radius;
  if (!inside && minDistSq >= r * r) {
    return { hit: false, nx: 0, ny: 0, cx: bestCx, cy: bestCy };
  }

  let nx = 0;
  let ny = 0;
  if (inside || minDistSq < 1e-8) {
    const edgeLen = Math.hypot(bestDx, bestDy) || 1;
    nx = -bestDy / edgeLen;
    ny = bestDx / edgeLen;
    if (nx * (bestCx - centX) + ny * (bestCy - centY) < 0) {
      nx = -nx;
      ny = -ny;
    }
  } else {
    const d = Math.sqrt(minDistSq);
    nx = (ball.x - bestCx) / d;
    ny = (ball.y - bestCy) / d;
  }

  ball.x = bestCx + nx * (r + 0.6);
  ball.y = bestCy + ny * (r + 0.6);
  return { hit: true, nx, ny, cx: bestCx, cy: bestCy };
}

function collideBallWithPost(
  ball: PinballBall,
  px: number,
  py: number,
  postRadius: number,
  elasticity: number,
): boolean {
  const dx = ball.x - px;
  const dy = ball.y - py;
  const minD = ball.radius + postRadius;
  const dSq = dx * dx + dy * dy;
  if (dSq >= minD * minD || dSq < 1e-8) return false;
  const d = Math.sqrt(dSq);
  const nx = dx / d;
  const ny = dy / d;
  ball.x = px + nx * (minD + 0.3);
  ball.y = py + ny * (minD + 0.3);
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    const j = -(1 + elasticity) * vn;
    ball.vx += nx * j;
    ball.vy += ny * j;
    return true;
  }
  return false;
}

function collideBallWithFlipper(
  ball: PinballBall,
  pivotX: number,
  pivotY: number,
  angle: number,
  omega: number,
  length: number,
  isHeldUp: boolean,
): boolean {
  const tipX = pivotX + Math.cos(angle) * length;
  const tipY = pivotY + Math.sin(angle) * length;

  const dx = tipX - pivotX;
  const dy = tipY - pivotY;
  const lenSq = dx * dx + dy * dy;
  let t = ((ball.x - pivotX) * dx + (ball.y - pivotY) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;

  const cx = pivotX + t * dx;
  const cy = pivotY + t * dy;
  const distX = ball.x - cx;
  const distY = ball.y - cy;
  const distSq = distX * distX + distY * distY;
  const minDist = ball.radius + 7;

  if (distSq >= minDist * minDist || distSq < 1e-9) return false;

  const dist = Math.sqrt(distSq);
  const nx = distX / dist;
  const ny = distY / dist;

  ball.x += nx * (minDist - dist);
  ball.y += ny * (minDist - dist);

  const rx = cx - pivotX;
  const ry = cy - pivotY;
  const fvx = -omega * ry;
  const fvy = omega * rx;

  const rvx = ball.vx - fvx;
  const rvy = ball.vy - fvy;
  const rvn = rvx * nx + rvy * ny;

  if (rvn < 0) {
    const isSwinging = Math.abs(omega) > 1.2;
    const restitution = isSwinging ? 0.88 : isHeldUp ? 0.25 : 0.38;
    const j = -(1 + restitution) * rvn;
    ball.vx += nx * j;
    ball.vy += ny * j;

    if (isSwinging) {
      const leverBoost = 0.36 + t * 0.34;
      ball.vx += fvx * leverBoost;
      ball.vy += fvy * leverBoost;
    } else if (isHeldUp && Math.abs(rvn) < 95) {
      ball.cradled = true;
    }
    return true;
  }
  return false;
}

function collideBallWithBall(a: PinballBall, b: PinballBall): void {
  if (
    a.inShooterLane ||
    b.inShooterLane ||
    a.capturedInScoopId ||
    b.capturedInScoopId ||
    a.rampTraversal ||
    b.rampTraversal
  ) {
    return;
  }
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minD = a.radius + b.radius;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minD * minD || distSq < 1e-7) return;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = (minD - dist) * 0.5;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;

  const dvx = a.vx - b.vx;
  const dvy = a.vy - b.vy;
  const vn = dvx * nx + dvy * ny;
  if (vn > 0) {
    const impulse = vn * 0.92;
    a.vx -= nx * impulse;
    a.vy -= ny * impulse;
    b.vx += nx * impulse;
    b.vy += ny * impulse;
  }
}

export function stepPinballSimulation(
  sim: PinballSimulation,
  rawDt: number,
  input: SimInputState,
): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  sim.pendingSounds.length = 0;

  if (sim.isGameOver) return;

  sim.elapsedSeconds += dt;
  sim.trauma = Math.max(0, sim.trauma - dt * 1.9);
  sim.nudgeShakeX *= Math.max(0, 1 - dt * 14);
  sim.nudgeShakeY *= Math.max(0, 1 - dt * 14);
  sim.nudgeCooldown = Math.max(0, sim.nudgeCooldown - dt);
  sim.nudgeHeat = Math.max(0, sim.nudgeHeat - dt * 0.65);
  sim.tiltTimer = Math.max(0, sim.tiltTimer - dt);
  sim.multiballCooldown = Math.max(0, sim.multiballCooldown - dt);
  sim.jackpotCooldown = Math.max(0, sim.jackpotCooldown - dt);
  sim.bumperSurgeTimer = Math.max(0, sim.bumperSurgeTimer - dt);
  sim.doubleScoringTimer = Math.max(0, sim.doubleScoringTimer - dt);
  sim.lockedCalloutCooldown = Math.max(0, sim.lockedCalloutCooldown - dt);

  for (const [elId, timer] of Object.entries(sim.elementActivationTimers)) {
    if (Number.isFinite(timer) && timer > 0) {
      const next = Math.max(0, timer - dt);
      if (next <= 0) {
        delete sim.elementActivationTimers[elId];
      } else {
        sim.elementActivationTimers[elId] = next;
      }
    }
  }

  if (sim.skillShotTimer > 0) {
    sim.skillShotTimer = Math.max(0, sim.skillShotTimer - dt);
    if (sim.skillShotTimer === 0) sim.skillShotLaneId = null;
  }

  if (sim.comboTimer > 0) {
    sim.comboTimer = Math.max(0, sim.comboTimer - dt);
    if (sim.comboTimer === 0) sim.comboCount = 0;
  }

  if (sim.ballSaverTimer > 0) {
    sim.ballSaverTimer = Math.max(0, sim.ballSaverTimer - dt);
  }

  for (const p of sim.particles) {
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) p.active = false;
    else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 240 * dt;
    }
  }

  for (const c of sim.callouts) {
    if (!c.active) continue;
    c.life -= dt;
    if (c.life <= 0) c.active = false;
    else c.y -= 34 * dt;
  }

  for (const b of sim.bumpers) b.flash = Math.max(0, b.flash - dt * 5);
  for (const t of sim.targets) t.flash = Math.max(0, t.flash - dt * 4);
  for (const s of sim.slingshots) s.flash = Math.max(0, s.flash - dt * 5);
  for (const l of sim.lanes) {
    l.flash = Math.max(0, l.flash - dt * 3);
    l.cooldown = Math.max(0, l.cooldown - dt);
  }
  for (const r of sim.ramps) {
    r.flash = Math.max(0, r.flash - dt * 3);
    r.cooldown = Math.max(0, r.cooldown - dt);
  }
  for (const sc of sim.scoops) {
    sc.flash = Math.max(0, sc.flash - dt * 3);
    sc.cooldown = Math.max(0, sc.cooldown - dt);
  }

  // Rotation & scoring des moulinets (spinners) avec élan réaliste (3-4 secondes sur gros tir)
  const spinnerConfigs = sim.table.spinners ?? [];
  for (let i = 0; i < sim.spinners.length; i++) {
    const sp = sim.spinners[i];
    const cfg = spinnerConfigs[i];
    sp.flash = Math.max(0, sp.flash - dt * 2.5);
    sp.cooldown = Math.max(0, sp.cooldown - dt);
    if (sp.spinVel > 0.25 && cfg) {
      const deltaAngle = sp.spinVel * dt;
      sp.spinAngle += deltaAngle;
      sp.spinAccum += deltaAngle;
      while (sp.spinAccum >= Math.PI) {
        sp.spinAccum -= Math.PI;
        sp.burstSpins += 1;
        sim.score += cfg.pointsPerSpin * getEffectiveScoreFactor(sim);
        sim.pendingSounds.push('spinner');
      }
      sp.spinVel = Math.max(0, sp.spinVel - dt * 7.8);
    } else {
      sp.spinVel = 0;
      sp.burstSpins = 0;
    }
  }

  if (sim.bankResetTimer > 0) {
    sim.bankResetTimer -= dt;
    if (sim.bankResetTimer <= 0) {
      for (const t of sim.targets) t.isDown = false;
    }
  }

  if (sim.hitstopTimer > 0) {
    sim.hitstopTimer = Math.max(0, sim.hitstopTimer - dt);
    return;
  }

  if (sim.drainDelayTimer > 0) {
    sim.drainDelayTimer -= dt;
    if (sim.drainDelayTimer <= 0) {
      if (sim.ballNumber >= sim.maxBalls) {
        sim.isGameOver = true;
      } else {
        sim.ballNumber += 1;
        resetBallToPlunger(sim);
      }
    }
    return;
  }

  // Nudge léger (secousse plateau) avec anti-spam TILT
  if (input.nudgeDir && sim.nudgeCooldown <= 0 && sim.tiltTimer <= 0) {
    sim.nudgeCooldown = 0.35;
    sim.nudgeHeat += 1.0;
    if (sim.nudgeHeat >= 2.8) {
      sim.tiltTimer = 1.8;
      sim.trauma = 0.45;
      sim.pendingSounds.push('tilt');
      spawnCallout(sim, 224, 340, 'TILT ! Batteurs bloqués 1.8s', '#F87171');
    } else {
      sim.nudgeShakeX = input.nudgeDir * 7;
      sim.nudgeShakeY = -4;
      sim.pendingSounds.push('nudge');
      for (const ball of sim.balls) {
        if (!ball.inShooterLane && !ball.capturedInScoopId && !ball.rampTraversal) {
          ball.vx += input.nudgeDir * 95;
          ball.vy -= 48;
          ball.stuckTimer = 0;
        }
      }
    }
  }

  const effectiveLeft = sim.tiltTimer > 0 ? false : input.leftFlipper;
  const effectiveRight = sim.tiltTimer > 0 ? false : input.rightFlipper;

  if (effectiveLeft && !sim.prevLeftFlipper) {
    sim.pendingSounds.push('flipper');
    rotateLanes(sim, -1);
  }
  if (effectiveRight && !sim.prevRightFlipper) {
    sim.pendingSounds.push('flipper');
    rotateLanes(sim, 1);
  }
  sim.prevLeftFlipper = effectiveLeft;
  sim.prevRightFlipper = effectiveRight;

  // Lanceur (plunger)
  const shooterBall = sim.balls.find(
    (b) =>
      b.inShooterLane &&
      b.y >= sim.table.plunger.y - BALL_RADIUS - 28 &&
      b.vy > -120,
  );

  if (input.plungerHeld && shooterBall) {
    sim.plungerCharge = Math.min(1, sim.plungerCharge + dt * 1.45);
    const restY = sim.table.plunger.y - BALL_RADIUS - 2 + sim.plungerCharge * 22;
    if (shooterBall.y >= restY - 3) {
      shooterBall.y = restY;
      shooterBall.vy = 0;
    }
  } else if (!input.plungerHeld && sim.prevPlungerHeld && shooterBall) {
    const effectiveCharge = Math.max(0.58, sim.plungerCharge);
    shooterBall.vy = -(790 + effectiveCharge * sim.table.physics.plungerPower * 0.56);
    shooterBall.vx = -14;
    sim.plungerCharge = 0;
    sim.pendingSounds.push('plunger');
    spawnParticles(sim, shooterBall.x, shooterBall.y + 8, 9, sim.table.theme.accentColor, 135);
  } else if (!shooterBall) {
    sim.plungerCharge = Math.max(0, sim.plungerCharge - dt * 4);
  }
  sim.prevPlungerHeld = input.plungerHeld;

  const substeps = 8;
  const subDt = dt / substeps;
  const upSpeed = sim.table.physics.flipperPower * 1.1;
  const downSpeed = sim.table.physics.flipperPower * 0.78;
  const ramps = sim.table.ramps ?? [];
  const scoops = sim.table.scoops ?? [];
  const posts = sim.table.posts ?? [];
  const outlanesEnabled = sim.table.outlaneConfig?.enabled !== false;

  for (let step = 0; step < substeps; step++) {
    const leftTarget = effectiveLeft ? LEFT_ACTIVE_ANGLE : LEFT_REST_ANGLE;
    const prevLeftAngle = sim.leftFlipperAngle;
    const leftDiff = leftTarget - sim.leftFlipperAngle;
    const leftMaxStep = (leftDiff < 0 ? upSpeed : downSpeed) * subDt;
    if (Math.abs(leftDiff) <= leftMaxStep) sim.leftFlipperAngle = leftTarget;
    else sim.leftFlipperAngle += Math.sign(leftDiff) * leftMaxStep;
    sim.leftFlipperOmega = (sim.leftFlipperAngle - prevLeftAngle) / Math.max(subDt, 1e-5);

    const rightTarget = effectiveRight ? RIGHT_ACTIVE_ANGLE : RIGHT_REST_ANGLE;
    const prevRightAngle = sim.rightFlipperAngle;
    const rightDiff = rightTarget - sim.rightFlipperAngle;
    const rightMaxStep = (rightDiff > 0 ? upSpeed : downSpeed) * subDt;
    if (Math.abs(rightDiff) <= rightMaxStep) sim.rightFlipperAngle = rightTarget;
    else sim.rightFlipperAngle += Math.sign(rightDiff) * rightMaxStep;
    sim.rightFlipperOmega = (sim.rightFlipperAngle - prevRightAngle) / Math.max(subDt, 1e-5);

    for (const uf of sim.upperFlippers) {
      const held = uf.side === 'left' ? effectiveLeft : effectiveRight;
      const target =
        uf.side === 'left'
          ? held
            ? UPPER_LEFT_ACTIVE_ANGLE
            : UPPER_LEFT_REST_ANGLE
          : held
            ? UPPER_RIGHT_ACTIVE_ANGLE
            : UPPER_RIGHT_REST_ANGLE;
      const prevA = uf.angle;
      const diff = target - uf.angle;
      const maxS = ((uf.side === 'left' ? diff < 0 : diff > 0) ? upSpeed : downSpeed) * subDt;
      if (Math.abs(diff) <= maxS) uf.angle = target;
      else uf.angle += Math.sign(diff) * maxS;
      uf.omega = (uf.angle - prevA) / Math.max(subDt, 1e-5);
    }

    for (const ball of sim.balls) {
      ball.cradled = false;

      // Glissement visible de la bille le long de la rampe filaire (Habitrail / Bezier)
      if (ball.rampTraversal) {
        const trav = ball.rampTraversal;
        const ramp = ramps.find((item) => item.id === trav.rampId);
        if (!ramp) {
          ball.rampTraversal = null;
        } else {
          trav.t += subDt / trav.duration;
          const u = Math.min(1, trav.t);
          // Courbe d'accélération légère en descente sur la rampe
          const s = u < 0.35 ? u * 0.85 : 0.2975 + ((u - 0.35) / 0.65) * 0.7025;
          const { cx, cy } = getRampControlPoint(ramp);
          const omt = 1 - s;
          ball.x = omt * omt * ramp.x + 2 * omt * s * cx + s * s * ramp.exitX;
          ball.y = omt * omt * ramp.y + 2 * omt * s * cy + s * s * ramp.exitY;
          ball.stuckTimer = 0;

          if (trav.t >= 1) {
            ball.rampTraversal = null;
            ball.x = ramp.exitX;
            ball.y = ramp.exitY;
            // Tangente de sortie de la courbe quadratique en s=1
            const tx = 2 * (ramp.exitX - cx);
            const ty = 2 * (ramp.exitY - cy);
            const len = Math.hypot(tx, ty) || 1;
            const exitSpeed = 230;
            ball.vx = (tx / len) * exitSpeed * 0.6;
            ball.vy = Math.max(165, (ty / len) * exitSpeed);
            spawnParticles(sim, ramp.exitX, ramp.exitY, 8, '#38BDF8', 140);
          }
          continue;
        }
      }

      // Gestion capture temporaire dans un trou Lock / Scoop
      if (ball.capturedInScoopId) {
        ball.captureTimer -= subDt;
        if (ball.captureTimer <= 0) {
          const scIdx = scoops.findIndex((item) => item.id === ball.capturedInScoopId);
          const sc = scIdx >= 0 ? scoops[scIdx] : null;
          const scRt = scIdx >= 0 ? sim.scoops[scIdx] : null;
          if (scRt) scRt.cooldown = 0.85;
          ball.capturedInScoopId = null;
          ball.captureTimer = 0;
          ball.vx = sc ? sc.ejectVx : -80;
          ball.vy = sc ? sc.ejectVy : 320;
          ball.stuckTimer = 0;
          sim.pendingSounds.push('plunger');
          spawnParticles(sim, ball.x, ball.y, 12, '#A78BFA', 210);
        }
        continue;
      }

      ball.vy += sim.table.physics.gravity * subDt;
      ball.vx *= 1 - 0.035 * subDt;
      ball.vy *= 1 - 0.035 * subDt;

      const maxSpeed = 1500;
      const speedSq = ball.vx * ball.vx + ball.vy * ball.vy;
      if (speedSq > maxSpeed * maxSpeed) {
        const s = maxSpeed / Math.sqrt(speedSq);
        ball.vx *= s;
        ball.vy *= s;
      }

      ball.x += ball.vx * subDt;
      ball.y += ball.vy * subDt;

      // Sortie couloir de lancement + Sauve-Bille & fenêtre Skill Shot
      if (ball.inShooterLane && ball.x < 402) {
        ball.inShooterLane = false;
        ball.gateClosed = true;
        if (sim.ballSaverTimer <= 0 && sim.balls.length === 1 && sim.rules.ballSaverSeconds > 0) {
          sim.ballSaverTimer = sim.rules.ballSaverSeconds;
        }
        if (sim.skillShotLaneId) {
          sim.skillShotTimer = 4.5;
        }
      }

      // Porte anti-retour ajustée sur l'arche
      if (ball.gateClosed) {
        collideBallWithSegment(ball, 416, 196, 444, 138, 0.72);
      }

      if (ball.inShooterLane) {
        const restY = sim.table.plunger.y - BALL_RADIUS - 2 + sim.plungerCharge * 22;
        if (ball.y > restY) {
          ball.y = restY;
          if (ball.vy > 0) ball.vy = -ball.vy * 0.2;
        }
      }

      // Kickback gauche dans l'outlane gauche
      if (
        outlanesEnabled &&
        sim.kickbackLit &&
        !ball.inShooterLane &&
        ball.x > 20 &&
        ball.x < 58 &&
        ball.y >= 646 &&
        ball.y <= 692 &&
        ball.vy > 0
      ) {
        sim.kickbackLit = false;
        ball.vy = -880;
        ball.vx = 105;
        ball.stuckTimer = 0;
        sim.pendingSounds.push('kickback');
        spawnParticles(sim, ball.x, ball.y, 14, '#34D399', 240);
        spawnCallout(sim, 72, 620, 'KICKBACK !', '#34D399');
      }

      for (const seg of sim.cabinetSegments) {
        collideBallWithSegment(
          ball,
          seg.x1,
          seg.y1,
          seg.x2,
          seg.y2,
          seg.elasticity * (sim.table.physics.elasticity / 0.74),
        );
      }

      // Plots des séparateurs d'outlanes + plots personnalisés
      for (const op of sim.outlanePosts) {
        collideBallWithPost(ball, op.x, op.y, op.radius, op.elasticity);
      }
      for (const post of posts) {
        collideBallWithPost(ball, post.x, post.y, post.radius, post.elasticity);
      }

      // Batteurs principaux + Batteurs supérieurs
      collideBallWithFlipper(
        ball,
        sim.table.flippers.leftX,
        sim.table.flippers.y,
        sim.leftFlipperAngle,
        sim.leftFlipperOmega,
        sim.table.flippers.length,
        effectiveLeft,
      );
      collideBallWithFlipper(
        ball,
        sim.table.flippers.rightX,
        sim.table.flippers.y,
        sim.rightFlipperAngle,
        sim.rightFlipperOmega,
        sim.table.flippers.length,
        effectiveRight,
      );
      for (const uf of sim.upperFlippers) {
        const held = uf.side === 'left' ? effectiveLeft : effectiveRight;
        collideBallWithFlipper(ball, uf.x, uf.y, uf.angle, uf.omega, uf.length, held);
      }

      // Bumpers (Rond, Carré, Triangle, Slingshot — avec bonus configurable si Supercharge active)
      const bumperBoost = sim.bumperSurgeTimer > 0 ? sim.bumperSurgeFactor : 1;
      for (let i = 0; i < sim.table.bumpers.length; i++) {
        const b = sim.table.bumpers[i];
        const rt = sim.bumpers[i];
        const shape = b.shape ?? 'round';
        let hit = false;
        let nx = 0;
        let ny = 0;
        let hitX = b.x;
        let hitY = b.y;

        if (shape === 'round') {
          const dx = ball.x - b.x;
          const dy = ball.y - b.y;
          const minD = b.radius + ball.radius;
          const dSq = dx * dx + dy * dy;
          if (dSq < minD * minD && dSq > 1e-7) {
            const d = Math.sqrt(dSq);
            nx = dx / d;
            ny = dy / d;
            ball.x = b.x + nx * (minD + 0.6);
            ball.y = b.y + ny * (minD + 0.6);
            hitX = b.x + nx * b.radius;
            hitY = b.y + ny * b.radius;
            hit = true;
          }
        } else {
          const poly = getBumperPolygonVertices(b);
          const polyHit = collideBallWithPolygonBumper(ball, poly);
          if (polyHit.hit) {
            hit = true;
            nx = polyHit.nx;
            ny = polyHit.ny;
            hitX = polyHit.cx;
            hitY = polyHit.cy;
          }
        }

        if (hit) {
          const activated = isElementActivated(sim, b.id, b.activation);
          if (!activated) {
            const vn = ball.vx * nx + ball.vy * ny;
            if (vn < 0) {
              const j = -1.55 * vn;
              ball.vx += nx * j;
              ball.vy += ny * j;
            }
            if (sim.lockedCalloutCooldown <= 0) {
              sim.lockedCalloutCooldown = 0.7;
              spawnCallout(sim, b.x, b.y - b.radius, `${b.label || 'BUMPER'} VERROUILLÉ`, '#94A3B8');
            }
            continue;
          }

          const baseForce =
            b.bounceForce && b.bounceForce > 0
              ? b.bounceForce
              : shape === 'slingshot'
                ? 560
                : 460;
          const kickSpeed = Math.max(
            baseForce,
            Math.min(760, Math.hypot(ball.vx, ball.vy) * 1.05 + 200),
          );
          if (shape === 'round') {
            ball.vx = nx * kickSpeed;
            ball.vy = ny * kickSpeed;
          } else {
            const tx = -ny;
            const ty = nx;
            const vt = ball.vx * tx + ball.vy * ty;
            ball.vx = nx * kickSpeed + tx * vt * 0.35;
            ball.vy = ny * kickSpeed + ty * vt * 0.35;
          }

          if (rt.flash < 0.7) {
            const pts = b.points * bumperBoost * getEffectiveScoreFactor(sim);
            sim.score += pts;
            rt.flash = 1;
            sim.trauma = Math.min(0.4, sim.trauma + 0.12);
            sim.hitstopTimer = 0.015;
            sim.pendingSounds.push(shape === 'slingshot' ? 'slingshot' : 'bumper');
            spawnParticles(
              sim,
              hitX,
              hitY,
              10,
              bumperBoost > 1 ? '#38BDF8' : sim.table.theme.bumperColor,
              220,
            );
            spawnCallout(
              sim,
              b.x,
              b.y - b.radius,
              `${bumperBoost > 1 ? `${bumperBoost}x ` : ''}+${pts.toLocaleString('fr-FR')}`,
              bumperBoost > 1 ? '#38BDF8' : '#FDE68A',
            );
            registerElementHit(sim, b.id, b.x, b.y - b.radius);
          }
        }
      }

      // Slingshots
      for (let i = 0; i < sim.table.slingshots.length; i++) {
        const s = sim.table.slingshots[i];
        const rt = sim.slingshots[i];
        const edges = [
          [s.x1, s.y1, s.x2, s.y2, false],
          [s.x2, s.y2, s.x3, s.y3, false],
          [s.x1, s.y1, s.x3, s.y3, true],
        ] as const;
        for (const [ax, ay, bx, by, activeFace] of edges) {
          const res = collideBallWithSegment(
            ball,
            ax,
            ay,
            bx,
            by,
            0.76,
            activeFace ? s.bounceForce * 0.56 : 0,
          );
          if (res.hit && activeFace && rt.flash < 0.7) {
            const pts = s.points * getEffectiveScoreFactor(sim);
            sim.score += pts;
            rt.flash = 1;
            sim.trauma = Math.min(0.32, sim.trauma + 0.1);
            sim.pendingSounds.push('slingshot');
            spawnParticles(sim, res.cx, res.cy, 8, sim.table.theme.accentColor, 195);
            spawnCallout(sim, res.cx, res.cy - 12, `+${pts.toLocaleString('fr-FR')}`, '#FDBA74');
          }
        }
      }

      // Cibles abattables
      for (let i = 0; i < sim.table.targets.length; i++) {
        const t = sim.table.targets[i];
        const rt = sim.targets[i];
        if (rt.isDown) continue;

        const halfH = t.height / 2;
        const cos = Math.cos(t.angle + Math.PI / 2);
        const sin = Math.sin(t.angle + Math.PI / 2);
        const x1 = t.x - cos * halfH;
        const y1 = t.y - sin * halfH;
        const x2 = t.x + cos * halfH;
        const y2 = t.y + sin * halfH;

        const activated = isElementActivated(sim, t.id, t.activation);
        const res = collideBallWithSegment(
          ball,
          x1,
          y1,
          x2,
          y2,
          activated ? 0.86 : 0.55,
          activated ? 85 : 0,
        );
        if (res.hit) {
          if (!activated) {
            if (sim.lockedCalloutCooldown <= 0) {
              sim.lockedCalloutCooldown = 0.7;
              spawnCallout(sim, t.x, t.y - 14, `${t.label || 'CIBLE'} VERROUILLÉE`, '#94A3B8');
            }
            continue;
          }
          rt.isDown = true;
          rt.flash = 1;
          const pts = t.points * getEffectiveScoreFactor(sim);
          sim.score += pts;
          sim.pendingSounds.push('target');
          registerComboHit(sim, t.x, t.y);
          spawnParticles(sim, t.x, t.y, 10, sim.table.theme.targetColor, 190);
          spawnCallout(
            sim,
            t.x,
            t.y - 14,
            `${t.label ? `${t.label} ` : ''}+${pts.toLocaleString('fr-FR')}`,
            '#7DD3FC',
          );
          registerElementHit(sim, t.id, t.x, t.y - 18);

          if (sim.targets.length > 0 && sim.targets.every((item) => item.isDown)) {
            sim.multiplier = Math.min(MAX_MULTIPLIER, sim.multiplier + 1);
            const bankBonus = 800_000 * getEffectiveScoreFactor(sim);
            sim.score += bankBonus;
            sim.bankResetTimer = 0.85;
            sim.pendingSounds.push('bankClear');
            spawnCallout(sim, 224, 320, `SÉRIE CIBLES x${sim.multiplier} !`, '#34D399');
          }
        }
      }

      // Couloirs supérieurs (rollover lanes + Skill Shot)
      for (let i = 0; i < sim.table.lanes.length; i++) {
        const lane = sim.table.lanes[i];
        const rt = sim.lanes[i];
        if (rt.cooldown > 0) continue;
        if (!isElementActivated(sim, lane.id, lane.activation)) continue;
        if (Math.abs(ball.x - lane.x) <= lane.width / 2 && Math.abs(ball.y - lane.y) <= lane.height / 2) {
          rt.cooldown = 0.85;
          rt.lit = true;
          rt.flash = 1;
          const isSkillShot = sim.skillShotTimer > 0 && sim.skillShotLaneId === lane.id;
          const basePts = lane.points * (isSkillShot ? 2.5 : 1);
          const pts = Math.round(basePts * getEffectiveScoreFactor(sim));
          sim.score += pts;
          if (isSkillShot) {
            sim.skillShotTimer = 0;
            sim.skillShotLaneId = null;
            sim.multiplier = Math.min(MAX_MULTIPLIER, sim.multiplier + 1);
            sim.pendingSounds.push('bankClear');
            spawnParticles(sim, lane.x, lane.y, 16, '#FDE047', 220);
            spawnCallout(sim, lane.x, lane.y + 22, `SKILL SHOT ! +${pts.toLocaleString('fr-FR')}`, '#FDE047');
          } else {
            sim.pendingSounds.push('lane');
            spawnParticles(sim, lane.x, lane.y, 9, '#34D399', 155);
            spawnCallout(sim, lane.x, lane.y + 18, `${lane.label} · +${pts.toLocaleString('fr-FR')}`, '#6EE7B7');
          }
          registerComboHit(sim, lane.x, lane.y);
          registerElementHit(sim, lane.id, lane.x, lane.y + 24);

          if (sim.lanes.length > 0 && sim.lanes.every((item) => item.lit)) {
            sim.multiplier = Math.min(MAX_MULTIPLIER, sim.multiplier + 1);
            for (const item of sim.lanes) item.lit = false;
            sim.score += 1_000_000 * getEffectiveScoreFactor(sim);
            sim.pendingSounds.push('bankClear');
            spawnCallout(sim, 224, 155, `COULOIRS COMPLETS x${sim.multiplier} !`, '#34D399');
          }
        }
      }

      // Rampes rapides : glissement fluide le long du rail (habitrail)
      for (let i = 0; i < ramps.length; i++) {
        const ramp = ramps[i];
        const rt = sim.ramps[i];
        if (!rt || rt.cooldown > 0) continue;
        const d = Math.hypot(ball.x - ramp.x, ball.y - ramp.y);
        if (d <= ramp.radius + ball.radius * 0.5 && ball.vy < 180) {
          if (!isElementActivated(sim, ramp.id, ramp.activation)) {
            if (sim.lockedCalloutCooldown <= 0) {
              sim.lockedCalloutCooldown = 0.85;
              spawnCallout(sim, ramp.x, ramp.y - 14, `${ramp.label} VERROUILLÉE`, '#94A3B8');
            }
            continue;
          }
          rt.cooldown = 1.1;
          rt.flash = 1;
          ball.x = ramp.x;
          ball.y = ramp.y;
          ball.vx = 0;
          ball.vy = 0;
          ball.rampTraversal = { rampId: ramp.id, t: 0, duration: 0.46 };
          const pts = ramp.points * getEffectiveScoreFactor(sim);
          sim.score += pts;
          sim.pendingSounds.push('ramp');
          registerComboHit(sim, ramp.x, ramp.y);
          spawnParticles(sim, ramp.x, ramp.y, 14, '#38BDF8', 220);
          spawnCallout(sim, ramp.x, ramp.y - 14, `${ramp.label} +${pts.toLocaleString('fr-FR')}`, '#38BDF8');
          registerElementHit(sim, ramp.id, ramp.x, ramp.y - 22);
        }
      }

      // Moulinets (Spinners)
      for (let i = 0; i < spinnerConfigs.length; i++) {
        const sp = spinnerConfigs[i];
        const rt = sim.spinners[i];
        if (!rt || rt.cooldown > 0) continue;
        if (!isElementActivated(sim, sp.id, sp.activation)) continue;
        const d = Math.hypot(ball.x - sp.x, ball.y - sp.y);
        const speed = Math.hypot(ball.vx, ball.vy);
        if (d <= sp.width / 2 + ball.radius * 0.4 && speed > 90) {
          rt.cooldown = 0.22;
          rt.flash = 1;
          rt.spinVel = Math.min(54, Math.max(14, speed / 17));
          registerComboHit(sim, sp.x, sp.y);
          spawnParticles(sim, sp.x, sp.y, 8, '#FBBF24', 160);
          spawnCallout(sim, sp.x, sp.y - 16, `${sp.label} !`, '#FCD34D');
          registerElementHit(sim, sp.id, sp.x, sp.y - 18);
        }
      }

      // Trous de capture / Lock (Scoops)
      for (let i = 0; i < scoops.length; i++) {
        const sc = scoops[i];
        const rt = sim.scoops[i];
        if (!rt || rt.cooldown > 0) continue;
        const d = Math.hypot(ball.x - sc.x, ball.y - sc.y);
        if (d <= sc.radius + 2) {
          if (!isElementActivated(sim, sc.id, sc.activation)) {
            if (sim.lockedCalloutCooldown <= 0) {
              sim.lockedCalloutCooldown = 0.85;
              spawnCallout(sim, sc.x, sc.y - 16, `${sc.label} VERROUILLÉ`, '#94A3B8');
            }
            continue;
          }
          rt.flash = 1;
          ball.x = sc.x;
          ball.y = sc.y;
          ball.vx = 0;
          ball.vy = 0;
          ball.capturedInScoopId = sc.id;
          ball.captureTimer = 0.55;
          const pts = sc.points * getEffectiveScoreFactor(sim);
          sim.score += pts;
          sim.pendingSounds.push('scoop');
          registerComboHit(sim, sc.x, sc.y);
          spawnParticles(sim, sc.x, sc.y, 12, '#A78BFA', 185);
          spawnCallout(sim, sc.x, sc.y - 16, `${sc.label} +${pts.toLocaleString('fr-FR')}`, '#C4B5FD');
          registerElementHit(sim, sc.id, sc.x, sc.y - 24);
        }
      }
    }

    // Collisions bille à bille pendant le Multibille
    for (let i = 0; i < sim.balls.length; i++) {
      for (let j = i + 1; j < sim.balls.length; j++) {
        collideBallWithBall(sim.balls[i], sim.balls[j]);
      }
    }
  }

  // Anti-blocage automatique & gestion de perte de bille par bille
  const survivingBalls: PinballBall[] = [];
  for (const ball of sim.balls) {
    if (!ball.rampTraversal && (ball.x < 12 || ball.x > PLAYFIELD_WIDTH - 12 || ball.y < 12)) {
      ball.x = 224;
      ball.y = 165;
      ball.vx = 90;
      ball.vy = 140;
      ball.inShooterLane = false;
      ball.gateClosed = true;
      ball.stuckTimer = 0;
    }

    const speed = Math.hypot(ball.vx, ball.vy);
    const stuckCandidate =
      !ball.capturedInScoopId &&
      !ball.rampTraversal &&
      ((!ball.inShooterLane && speed < 32 && !ball.cradled) ||
        (ball.inShooterLane && ball.y < sim.table.plunger.y - 60 && speed < 32));

    if (stuckCandidate) {
      ball.stuckTimer += dt;
      if (ball.stuckTimer >= STUCK_TIMEOUT_SEC) {
        ball.stuckTimer = 0;
        sim.antiStuckTriggers += 1;
        if (ball.inShooterLane) {
          ball.x = 395;
          ball.y = 155;
          ball.vx = -220;
          ball.vy = 40;
          ball.inShooterLane = false;
          ball.gateClosed = true;
        } else {
          ball.vy = -460;
          ball.vx = (ball.x < 224 ? 1 : -1) * 195;
        }
        spawnParticles(sim, ball.x, ball.y, 10, '#38BDF8', 170);
        spawnCallout(sim, ball.x, ball.y - 16, 'Dégagement auto', '#7DD3FC');
      }
    } else {
      ball.stuckTimer = 0;
    }

    if (ball.y > PLAYFIELD_HEIGHT + BALL_RADIUS + 8 && !ball.inShooterLane && !ball.rampTraversal) {
      if (sim.ballSaverTimer > 0 && sim.balls.length === 1) {
        ball.x = 224;
        ball.y = 170;
        ball.vx = (sim.elapsedSeconds % 2 > 1 ? 1 : -1) * 140;
        ball.vy = 110;
        ball.stuckTimer = 0;
        sim.ballSaverTimer = Math.min(sim.ballSaverTimer, 4.0);
        sim.pendingSounds.push('ballSave');
        spawnParticles(sim, 224, 170, 14, '#34D399', 220);
        spawnCallout(sim, 224, 210, 'SAUVE-BILLE !', '#34D399');
        survivingBalls.push(ball);
      } else {
        sim.pendingSounds.push('drain');
      }
    } else {
      survivingBalls.push(ball);
    }
  }

  const wasMultiball = sim.multiballActive;
  sim.balls = survivingBalls;
  sim.multiballActive = sim.balls.length > 1;

  if (wasMultiball && !sim.multiballActive) {
    sim.multiballCooldown = 3.0;
    sim.jackpotsCollected = 0;
    sim.multiballCompletedIds = [];
  }

  if (sim.balls.length === 0) {
    sim.drainDelayTimer = 0.85;
  }
}
