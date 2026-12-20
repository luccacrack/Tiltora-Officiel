export const PLAYFIELD_WIDTH = 480;
export const PLAYFIELD_HEIGHT = 780;
export const SHOOTER_LANE_X = 436;

export type TableDifficulty = 'Difficile' | 'Moyenne' | 'Facile';

export interface TableTheme {
  id: string;
  name: string;
  surfaceColor: string;
  surfaceSecondary: string;
  accentColor: string;
  railColor: string;
  bumperColor: string;
  targetColor: string;
}

export type TableThemeId =
  | 'neon'
  | 'desert'
  | 'ocean'
  | 'red-horror'
  | 'basketball'
  | 'black-hole'
  | 'ice'
  | 'france'
  | 'ninja'
  | 'volcano'
  | 'roller-dance'
  | 'penguin';

export const TABLE_THEMES: TableTheme[] = [
  {
    id: 'neon',
    name: 'Néon',
    surfaceColor: '#0A071E',
    surfaceSecondary: '#150E36',
    accentColor: '#EC4899',
    railColor: '#22D3EE',
    bumperColor: '#06B6D4',
    targetColor: '#F472B6',
  },
  {
    id: 'desert',
    name: 'Désert',
    surfaceColor: '#24180C',
    surfaceSecondary: '#3D2814',
    accentColor: '#F59E0B',
    railColor: '#E6B972',
    bumperColor: '#2DD4BF',
    targetColor: '#FBBF24',
  },
  {
    id: 'ocean',
    name: 'Océan',
    surfaceColor: '#061822',
    surfaceSecondary: '#0C2D3E',
    accentColor: '#22D3EE',
    railColor: '#99F6E4',
    bumperColor: '#FB7185',
    targetColor: '#FDE047',
  },
  {
    id: 'red-horror',
    name: 'Red Horror',
    surfaceColor: '#11070A',
    surfaceSecondary: '#220B12',
    accentColor: '#EF4444',
    railColor: '#FCA5A5',
    bumperColor: '#DC2626',
    targetColor: '#F97316',
  },
  {
    id: 'basketball',
    name: 'Basket Ball',
    surfaceColor: '#4B270F',
    surfaceSecondary: '#7B431A',
    accentColor: '#F97316',
    railColor: '#60A5FA',
    bumperColor: '#EA580C',
    targetColor: '#3B82F6',
  },
  {
    id: 'black-hole',
    name: 'Trou Noir',
    surfaceColor: '#050311',
    surfaceSecondary: '#140B2D',
    accentColor: '#A855F7',
    railColor: '#FBBF24',
    bumperColor: '#7C3AED',
    targetColor: '#F59E0B',
  },
  {
    id: 'ice',
    name: 'Glace',
    surfaceColor: '#071B2E',
    surfaceSecondary: '#123B5D',
    accentColor: '#38BDF8',
    railColor: '#E0F2FE',
    bumperColor: '#0EA5E9',
    targetColor: '#A5F3FC',
  },
  {
    id: 'france',
    name: 'France',
    surfaceColor: '#101F40',
    surfaceSecondary: '#1E3563',
    accentColor: '#F59E0B',
    railColor: '#F8FAFC',
    bumperColor: '#DC2626',
    targetColor: '#3B82F6',
  },
  {
    id: 'ninja',
    name: 'Ninja',
    surfaceColor: '#0B0F17',
    surfaceSecondary: '#181E2B',
    accentColor: '#EF4444',
    railColor: '#CBD5E1',
    bumperColor: '#DC2626',
    targetColor: '#F97316',
  },
  {
    id: 'volcano',
    name: 'Volcan',
    surfaceColor: '#140907',
    surfaceSecondary: '#2C120B',
    accentColor: '#F97316',
    railColor: '#FBBF24',
    bumperColor: '#EA580C',
    targetColor: '#FDE047',
  },
  {
    id: 'roller-dance',
    name: 'Roller Dance',
    surfaceColor: '#2B122E',
    surfaceSecondary: '#4E2242',
    accentColor: '#F472B6',
    railColor: '#2DD4BF',
    bumperColor: '#FBBF24',
    targetColor: '#38BDF8',
  },
  {
    id: 'penguin',
    name: 'Pingouin',
    surfaceColor: '#0B243B',
    surfaceSecondary: '#154166',
    accentColor: '#F59E0B',
    railColor: '#F8FAFC',
    bumperColor: '#0284C7',
    targetColor: '#FBBF24',
  },
];

const LEGACY_THEME_ID_MAP: Record<string, TableThemeId> = {
  'cobalt-classic': 'neon',
  'emerald-walnut': 'desert',
  'brass-obsidian': 'desert',
  'crimson-steel': 'red-horror',
};

export function resolveThemeId(themeId?: string | null): TableThemeId {
  if (!themeId) return 'neon';
  if (
    themeId === 'neon' ||
    themeId === 'desert' ||
    themeId === 'ocean' ||
    themeId === 'red-horror' ||
    themeId === 'basketball' ||
    themeId === 'black-hole' ||
    themeId === 'ice' ||
    themeId === 'france' ||
    themeId === 'ninja' ||
    themeId === 'volcano' ||
    themeId === 'roller-dance' ||
    themeId === 'penguin'
  ) {
    return themeId;
  }
  return LEGACY_THEME_ID_MAP[themeId] ?? 'neon';
}

export function resolveTableTheme(theme?: Partial<TableTheme> | string | null): TableTheme {
  const rawId = typeof theme === 'string' ? theme : theme?.id;
  const id = resolveThemeId(rawId);
  return TABLE_THEMES.find((t) => t.id === id) ?? TABLE_THEMES[0];
}

export type BumperShape = 'round' | 'square' | 'triangle' | 'slingshot';

export interface ElementActivationRule {
  enabled: boolean;
  triggerMode?: 'elements' | 'sequence';
  triggerElementIds: string[];
  sequenceId?: string;
  ordered: boolean;
  durationSeconds: number;
}

export interface BumperElement {
  id: string;
  x: number;
  y: number;
  radius: number;
  points: number;
  label?: string;
  shape?: BumperShape;
  angle?: number;
  bounceForce?: number;
  activation?: ElementActivationRule;
}

export interface TargetElement {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  points: number;
  multiplierBoost: number;
  label?: string;
  activation?: ElementActivationRule;
}

export interface SlingshotElement {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  x3: number;
  y3: number;
  bounceForce: number;
  points: number;
}

export interface WallPoint {
  x: number;
  y: number;
}

export interface WallElement {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  elasticity: number;
  /** Optional ordered points for multi-point polyline or curved walls. */
  points?: WallPoint[];
  /** Optional normal curve offset (px) per segment connecting point i -> i+1 (and last -> 0 if closed). */
  curves?: number[];
  /** If true, closes the loop from the last point back to the first point. */
  closed?: boolean;
}

export interface BonusLaneElement {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  points: number;
  multiplierBoost: number;
  label: string;
  activation?: ElementActivationRule;
}

export interface RampElement {
  id: string;
  x: number;
  y: number;
  ctrlX?: number;
  ctrlY?: number;
  exitX: number;
  exitY: number;
  radius: number;
  points: number;
  label: string;
  activation?: ElementActivationRule;
}

export interface SpinnerElement {
  id: string;
  x: number;
  y: number;
  width: number;
  angle: number;
  pointsPerSpin: number;
  label: string;
  activation?: ElementActivationRule;
}

export interface ScoopElement {
  id: string;
  x: number;
  y: number;
  radius: number;
  ejectVx: number;
  ejectVy: number;
  points: number;
  label: string;
  activation?: ElementActivationRule;
}

export interface PostElement {
  id: string;
  x: number;
  y: number;
  radius: number;
  elasticity: number;
  label?: string;
}

export interface UpperFlipperElement {
  id: string;
  side: 'left' | 'right';
  x: number;
  y: number;
  length: number;
  label?: string;
}

export interface PinballPhysicsSettings {
  gravity: number;
  elasticity: number;
  flipperPower: number;
  plungerPower: number;
}

export interface OutlaneConfig {
  enabled: boolean;
  leftKickbackDefault: boolean;
}

export type SequenceRewardType =
  | 'points_multiplier'
  | 'kickback'
  | 'bumper_surge'
  | 'double_scoring'
  | 'ball_saver'
  | 'multiball';

export interface PinballSequenceRule {
  id: string;
  name: string;
  elementIds: string[];
  ordered: boolean;
  rewardType: SequenceRewardType;
  bonusPoints: number;
  multiplierGain: number;
  durationSeconds?: number;
  powerFactor?: number;
  multiballCount?: 2 | 3;
}

export interface PinballMultiballRule {
  triggerMode: 'sequence_complete' | 'combo_elements';
  sequenceId?: string;
  elementIds: string[];
  ordered: boolean;
  ballCount: 2 | 3;
  jackpotPoints: number;
  superJackpotPoints: number;
  jackpotElementIds: string[];
}

export interface PinballRulesConfig {
  ballSaverSeconds: number;
  sequences: PinballSequenceRule[];
  multiball: PinballMultiballRule;
}

export interface PinballTableData {
  theme: TableTheme;
  physics: PinballPhysicsSettings;
  outlaneConfig?: OutlaneConfig;
  bumpers: BumperElement[];
  targets: TargetElement[];
  slingshots: SlingshotElement[];
  walls: WallElement[];
  lanes: BonusLaneElement[];
  ramps?: RampElement[];
  spinners?: SpinnerElement[];
  scoops?: ScoopElement[];
  posts?: PostElement[];
  upperFlippers?: UpperFlipperElement[];
  rules?: PinballRulesConfig;
  flippers: {
    leftX: number;
    rightX: number;
    y: number;
    length: number;
  };
  plunger: {
    x: number;
    y: number;
  };
}

export interface PinballTableRecord {
  id: number;
  name: string;
  description: string;
  creatorId: number;
  creatorPseudo: string;
  isOfficial: boolean;
  isAdminVerified: boolean;
  bonusThreshold: number;
  difficulty: TableDifficulty;
  tableData: PinballTableData;
  playCount: number;
  topScore?: number;
  topPlayerPseudo?: string | null;
  createdAt: string;
}

export interface RuleTargetOption {
  id: string;
  kind: 'bumper' | 'target' | 'lane' | 'ramp' | 'spinner' | 'scoop';
  kindLabel: string;
  label: string;
  displayName: string;
}

export function getAllRuleTargetOptions(data: PinballTableData): RuleTargetOption[] {
  const options: RuleTargetOption[] = [];
  data.targets.forEach((t, idx) => {
    const label = t.label || `C${idx + 1}`;
    options.push({
      id: t.id,
      kind: 'target',
      kindLabel: 'Cible',
      label,
      displayName: `Cible ${label}`,
    });
  });
  data.lanes.forEach((l, idx) => {
    const label = l.label || `L${idx + 1}`;
    options.push({
      id: l.id,
      kind: 'lane',
      kindLabel: 'Couloir',
      label,
      displayName: `Couloir ${label}`,
    });
  });
  (data.ramps ?? []).forEach((r, idx) => {
    const label = r.label || `R${idx + 1}`;
    options.push({
      id: r.id,
      kind: 'ramp',
      kindLabel: 'Rampe',
      label,
      displayName: `Rampe ${label}`,
    });
  });
  (data.scoops ?? []).forEach((s, idx) => {
    const label = s.label || `LOCK${idx + 1}`;
    options.push({
      id: s.id,
      kind: 'scoop',
      kindLabel: 'Trou Lock',
      label,
      displayName: `Trou ${label}`,
    });
  });
  (data.spinners ?? []).forEach((sp, idx) => {
    const label = sp.label || `SP${idx + 1}`;
    options.push({
      id: sp.id,
      kind: 'spinner',
      kindLabel: 'Moulinet',
      label,
      displayName: `Moulinet ${label}`,
    });
  });
  data.bumpers.forEach((b, idx) => {
    const label = b.label || `B${idx + 1}`;
    options.push({
      id: b.id,
      kind: 'bumper',
      kindLabel: 'Bumper',
      label,
      displayName: `Bumper ${label}`,
    });
  });
  return options;
}

export function buildDefaultRulesForTable(data: PinballTableData): PinballRulesConfig {
  const targets = data.targets;
  const lanes = data.lanes;
  const ramps = data.ramps ?? [];
  const scoops = data.scoops ?? [];
  const bumpers = data.bumpers;

  const seq1Ids = [
    targets[0]?.id ?? lanes[0]?.id,
    targets[1]?.id ?? lanes[1]?.id,
    ramps[0]?.id ?? lanes[2]?.id ?? bumpers[0]?.id,
  ].filter((x): x is string => Boolean(x));

  const lockIds = [
    targets[0]?.id ?? lanes[0]?.id,
    targets[2]?.id ?? targets[1]?.id ?? lanes[1]?.id,
    scoops[0]?.id ?? ramps[0]?.id ?? bumpers[0]?.id,
  ].filter((x): x is string => Boolean(x));

  const jackpotIds = [
    ...ramps.map((r) => r.id),
    ...scoops.map((s) => s.id),
    ...targets.slice(0, 2).map((t) => t.id),
  ];

  return {
    ballSaverSeconds: 8,
    sequences: [
      {
        id: 'seq-1',
        name: 'Supercharge Bumpers 3x',
        elementIds: seq1Ids.length > 0 ? seq1Ids : bumpers.slice(0, 2).map((b) => b.id),
        ordered: false,
        rewardType: 'bumper_surge',
        bonusPoints: 1_500_000,
        multiplierGain: 1,
      },
      {
        id: 'seq-2',
        name: 'Bouclier Outlane (Kickback)',
        elementIds: lanes.length >= 2 ? [lanes[0].id, lanes[1].id] : seq1Ids,
        ordered: false,
        rewardType: 'kickback',
        bonusPoints: 2_000_000,
        multiplierGain: 1,
      },
    ],
    multiball: {
      triggerMode: 'combo_elements',
      elementIds: lockIds.length > 0 ? lockIds : bumpers.slice(0, 2).map((b) => b.id),
      ordered: true,
      ballCount: 3,
      jackpotPoints: 4_000_000,
      superJackpotPoints: 10_000_000,
      jackpotElementIds: jackpotIds,
    },
  };
}

export function getBumperPolygonVertices(
  b: Pick<BumperElement, 'x' | 'y' | 'radius' | 'shape' | 'angle'>,
): Array<{ x: number; y: number }> {
  const shape = b.shape ?? 'round';
  if (shape === 'round') return [];

  const rot = b.angle ?? 0;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const rotatePoint = (lx: number, ly: number) => ({
    x: b.x + lx * cos - ly * sin,
    y: b.y + lx * sin + ly * cos,
  });

  if (shape === 'square') {
    const s = b.radius * 0.94;
    return [rotatePoint(-s, -s), rotatePoint(s, -s), rotatePoint(s, s), rotatePoint(-s, s)];
  }

  if (shape === 'triangle') {
    const r = b.radius * 1.18;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
      pts.push(rotatePoint(Math.cos(a) * r, Math.sin(a) * r));
    }
    return pts;
  }

  // 'slingshot': triangle asymétrique style slingshot de flipper
  const scale = b.radius * 1.45;
  return [
    rotatePoint(-0.52 * scale, -1.0 * scale),
    rotatePoint(-0.52 * scale, 0.85 * scale),
    rotatePoint(0.88 * scale, 1.0 * scale),
  ];
}

export function getRampControlPoint(ramp: RampElement): { cx: number; cy: number } {
  if (typeof ramp.ctrlX === 'number' && typeof ramp.ctrlY === 'number') {
    return { cx: ramp.ctrlX, cy: ramp.ctrlY };
  }
  const midX = (ramp.x + ramp.exitX) * 0.5;
  const topY = Math.min(ramp.y, ramp.exitY) - 96;
  return {
    cx: Math.max(40, Math.min(395, midX)),
    cy: Math.max(48, Math.min(420, topY)),
  };
}

export const WALL_MAX_POINTS = 24;
export const WALL_MAX_CURVE_OFFSET = 180;

export function getWallPoints(wall: WallElement): WallPoint[] {
  if (Array.isArray(wall.points) && wall.points.length >= 2) {
    return wall.points.map((p) => ({ x: p.x, y: p.y }));
  }
  return [
    { x: wall.x1, y: wall.y1 },
    { x: wall.x2, y: wall.y2 },
  ];
}

export function getWallSegmentCount(wall: WallElement): number {
  const pts = getWallPoints(wall);
  return wall.closed && pts.length >= 3 ? pts.length : Math.max(1, pts.length - 1);
}

export function getWallCurves(wall: WallElement): number[] {
  const segCount = getWallSegmentCount(wall);
  const curves: number[] = [];
  for (let i = 0; i < segCount; i++) {
    const raw = wall.curves?.[i];
    curves.push(
      typeof raw === 'number' && Number.isFinite(raw)
        ? Math.max(-WALL_MAX_CURVE_OFFSET, Math.min(WALL_MAX_CURVE_OFFSET, raw))
        : 0,
    );
  }
  return curves;
}

export function getWallSegmentControlPoint(
  p1: WallPoint,
  p2: WallPoint,
  curveOffset: number,
): { cx: number; cy: number } {
  const midX = (p1.x + p2.x) * 0.5;
  const midY = (p1.y + p2.y) * 0.5;
  if (!Number.isFinite(curveOffset) || Math.abs(curveOffset) < 0.01) {
    return { cx: midX, cy: midY };
  }
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  return {
    cx: midX + nx * curveOffset,
    cy: midY + ny * curveOffset,
  };
}

/**
 * Returns the visual apex point of a quadratic Bezier segment at t = 0.5.
 * Dragging this handle maps 1:1 with cursor movement via getWallCurveOffsetFromPoint.
 */
export function getWallSegmentApex(
  p1: WallPoint,
  p2: WallPoint,
  curveOffset: number,
): WallPoint {
  const { cx, cy } = getWallSegmentControlPoint(p1, p2, curveOffset);
  return {
    x: 0.25 * p1.x + 0.5 * cx + 0.25 * p2.x,
    y: 0.25 * p1.y + 0.5 * cy + 0.25 * p2.y,
  };
}

export function getWallCurveOffsetFromPoint(
  p1: WallPoint,
  p2: WallPoint,
  target: WallPoint,
): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return 0;
  const midX = (p1.x + p2.x) * 0.5;
  const midY = (p1.y + p2.y) * 0.5;
  const nx = -dy / len;
  const ny = dx / len;
  const offset = 2 * ((target.x - midX) * nx + (target.y - midY) * ny);
  return Math.max(-WALL_MAX_CURVE_OFFSET, Math.min(WALL_MAX_CURVE_OFFSET, Math.round(offset)));
}

export function syncWallLegacyEndpoints(wall: WallElement): WallElement {
  const pts = getWallPoints(wall);
  const first = pts[0];
  const last = pts[pts.length - 1];
  const curves = getWallCurves({ ...wall, points: pts });
  return {
    ...wall,
    x1: Math.round(first.x),
    y1: Math.round(first.y),
    x2: Math.round(last.x),
    y2: Math.round(last.y),
    points: pts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
    curves,
  };
}

export function getWallSubSegments(
  wall: WallElement,
  stepsPerCurve = 12,
): Array<{ x1: number; y1: number; x2: number; y2: number; elasticity: number }> {
  const pts = getWallPoints(wall);
  const curves = getWallCurves(wall);
  const segCount = getWallSegmentCount(wall);
  const out: Array<{ x1: number; y1: number; x2: number; y2: number; elasticity: number }> = [];

  for (let i = 0; i < segCount; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const curve = curves[i] ?? 0;

    if (Math.abs(curve) < 0.75) {
      out.push({
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        elasticity: wall.elasticity,
      });
      continue;
    }

    const { cx, cy } = getWallSegmentControlPoint(p1, p2, curve);
    let prevX = p1.x;
    let prevY = p1.y;
    const steps = Math.max(4, stepsPerCurve);
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const omt = 1 - t;
      const nx = omt * omt * p1.x + 2 * omt * t * cx + t * t * p2.x;
      const ny = omt * omt * p1.y + 2 * omt * t * cy + t * t * p2.y;
      out.push({
        x1: prevX,
        y1: prevY,
        x2: nx,
        y2: ny,
        elasticity: wall.elasticity,
      });
      prevX = nx;
      prevY = ny;
    }
  }

  return out;
}

export function getWallSvgPath(wall: WallElement): string {
  const pts = getWallPoints(wall);
  if (pts.length < 2) return '';
  const curves = getWallCurves(wall);
  const segCount = getWallSegmentCount(wall);
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < segCount; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const curve = curves[i] ?? 0;
    if (Math.abs(curve) < 0.75) {
      d += ` L ${p2.x} ${p2.y}`;
    } else {
      const { cx, cy } = getWallSegmentControlPoint(p1, p2, curve);
      d += ` Q ${cx} ${cy} ${p2.x} ${p2.y}`;
    }
  }
  if (wall.closed && pts.length >= 3) {
    d += ' Z';
  }
  return d;
}

export function normalizeTableData(raw: PinballTableData): PinballTableData {
  const ramps = (raw.ramps ?? []).map((r) => {
    const { cx, cy } = getRampControlPoint(r);
    return { ...r, ctrlX: cx, ctrlY: cy };
  });
  const spinners = raw.spinners ?? [];
  const scoops = raw.scoops ?? [];
  const posts = raw.posts ?? [];
  const upperFlippers = raw.upperFlippers ?? [];
  const outlaneConfig = raw.outlaneConfig ?? {
    enabled: true,
    leftKickbackDefault: false,
  };
  const baseWithArrays: PinballTableData = {
    ...raw,
    theme: resolveTableTheme(raw.theme),
    ramps,
    spinners,
    scoops,
    posts,
    upperFlippers,
    outlaneConfig,
  };
  return {
    ...baseWithArrays,
    rules: raw.rules ?? buildDefaultRulesForTable(baseWithArrays),
  };
}

export function createDefaultBaseTableData(themeIndex = 0): PinballTableData {
  const theme = TABLE_THEMES[themeIndex] ?? TABLE_THEMES[0];
  const base: PinballTableData = {
    theme,
    physics: {
      gravity: 710,
      elasticity: 0.74,
      flipperPower: 22.5,
      plungerPower: 1290,
    },
    outlaneConfig: {
      enabled: true,
      leftKickbackDefault: false,
    },
    bumpers: [
      { id: 'b1', x: 164, y: 220, radius: 22, points: 220_000, label: 'B1' },
      { id: 'b2', x: 276, y: 220, radius: 22, points: 220_000, label: 'B2' },
      { id: 'b3', x: 220, y: 298, radius: 24, points: 340_000, label: 'B3' },
    ],
    targets: [
      { id: 't1', x: 72, y: 246, width: 14, height: 34, angle: 0.24, points: 600_000, multiplierBoost: 1, label: 'A1' },
      { id: 't2', x: 72, y: 312, width: 14, height: 34, angle: 0.12, points: 600_000, multiplierBoost: 1, label: 'A2' },
      { id: 't3', x: 368, y: 246, width: 14, height: 34, angle: -0.24, points: 600_000, multiplierBoost: 1, label: 'B1' },
      { id: 't4', x: 368, y: 312, width: 14, height: 34, angle: -0.12, points: 600_000, multiplierBoost: 1, label: 'B2' },
    ],
    slingshots: [
      { id: 's1', x1: 90, y1: 534, x2: 90, y2: 610, x3: 138, y3: 640, bounceForce: 560, points: 140_000 },
      { id: 's2', x1: 346, y1: 534, x2: 346, y2: 610, x3: 298, y3: 640, bounceForce: 560, points: 140_000 },
    ],
    walls: [
      { id: 'w3', x1: 192, y1: 98, x2: 192, y2: 142, elasticity: 0.75 },
      { id: 'w4', x1: 266, y1: 98, x2: 266, y2: 142, elasticity: 0.75 },
    ],
    lanes: [
      { id: 'l1', x: 155, y: 122, width: 40, height: 28, points: 750_000, multiplierBoost: 1, label: 'A' },
      { id: 'l2', x: 229, y: 108, width: 40, height: 28, points: 950_000, multiplierBoost: 1, label: 'B' },
      { id: 'l3', x: 303, y: 122, width: 40, height: 28, points: 750_000, multiplierBoost: 1, label: 'C' },
    ],
    ramps: [
      {
        id: 'r1',
        x: 104,
        y: 178,
        ctrlX: 46,
        ctrlY: 82,
        exitX: 39,
        exitY: 516,
        radius: 19,
        points: 2_000_000,
        label: 'TURBO',
      },
    ],
    spinners: [
      { id: 'sp1', x: 332, y: 205, width: 32, angle: 0.12, pointsPerSpin: 160_000, label: 'SPIN' },
    ],
    scoops: [
      { id: 'sc1', x: 192, y: 172, radius: 14, ejectVx: 95, ejectVy: 310, points: 1_800_000, label: 'LOCK' },
    ],
    posts: [
      { id: 'p1', x: 128, y: 468, radius: 7, elasticity: 0.85, label: 'P1' },
      { id: 'p2', x: 308, y: 468, radius: 7, elasticity: 0.85, label: 'P2' },
    ],
    upperFlippers: [
      { id: 'uf1', side: 'right', x: 406, y: 396, length: 42, label: 'FH' },
    ],
    flippers: {
      leftX: 143,
      rightX: 301,
      y: 696,
      length: 54,
    },
    plunger: {
      x: 438,
      y: 720,
    },
  };

  base.rules = {
    ballSaverSeconds: 8,
    sequences: [
      {
        id: 'seq-1',
        name: 'Supercharge Bumpers 3x',
        elementIds: ['t1', 'r1'],
        ordered: false,
        rewardType: 'bumper_surge',
        bonusPoints: 3_000_000,
        multiplierGain: 1,
      },
      {
        id: 'seq-2',
        name: 'Bouclier Outlane (A-B-C)',
        elementIds: ['l1', 'l2', 'l3'],
        ordered: false,
        rewardType: 'kickback',
        bonusPoints: 3_500_000,
        multiplierGain: 1,
      },
    ],
    multiball: {
      triggerMode: 'combo_elements',
      elementIds: ['t1', 't4', 'b1'],
      ordered: true,
      ballCount: 3,
      jackpotPoints: 6_000_000,
      superJackpotPoints: 15_000_000,
      jackpotElementIds: ['r1', 'sc1', 'sp1'],
    },
  };

  return base;
}

export function createEmptyTableData(themeIndex = 0): PinballTableData {
  const theme = TABLE_THEMES[themeIndex] ?? TABLE_THEMES[0];
  return {
    theme,
    physics: {
      gravity: 710,
      elasticity: 0.74,
      flipperPower: 22.5,
      plungerPower: 1290,
    },
    outlaneConfig: {
      enabled: true,
      leftKickbackDefault: false,
    },
    bumpers: [],
    targets: [],
    slingshots: [],
    walls: [],
    lanes: [],
    ramps: [],
    spinners: [],
    scoops: [],
    posts: [],
    upperFlippers: [],
    rules: {
      ballSaverSeconds: 8,
      sequences: [],
      multiball: {
        triggerMode: 'combo_elements',
        elementIds: [],
        ordered: false,
        ballCount: 3,
        jackpotPoints: 5_000_000,
        superJackpotPoints: 12_000_000,
        jackpotElementIds: [],
      },
    },
    flippers: {
      leftX: 143,
      rightX: 301,
      y: 696,
      length: 54,
    },
    plunger: {
      x: 438,
      y: 720,
    },
  };
}

export function computeTableSignature(data: PinballTableData, difficulty: TableDifficulty): string {
  return JSON.stringify({
    difficulty,
    physics: data.physics,
    outlaneConfig: data.outlaneConfig ?? { enabled: true, leftKickbackDefault: false },
    flippers: data.flippers,
    upperFlippers: data.upperFlippers ?? [],
    bumpers: data.bumpers,
    targets: data.targets,
    slingshots: data.slingshots,
    walls: data.walls,
    lanes: data.lanes,
    ramps: data.ramps ?? [],
    spinners: data.spinners ?? [],
    scoops: data.scoops ?? [],
    posts: data.posts ?? [],
    rules: data.rules ?? null,
  });
}

export interface SeedTableDefinition {
  name: string;
  description: string;
  isOfficial: boolean;
  isAdminVerified: boolean;
  bonusThreshold: number;
  difficulty: TableDifficulty;
  tableData: PinballTableData;
}

export const INITIAL_SEED_TABLES: SeedTableDefinition[] = [
  {
    name: 'Obsidian Vault',
    description:
      'Haute précision : écartement Pro, batteur haut gauche et rampe filaire COFFRE vers l’inlane. Verrouillez A1 → B2 → VAULT dans l’ordre pour le Multibille. Palier à 25M.',
    isOfficial: true,
    isAdminVerified: true,
    bonusThreshold: 25_000_000,
    difficulty: 'Difficile',
    tableData: {
      ...createDefaultBaseTableData(3),
      physics: {
        gravity: 755,
        elasticity: 0.72,
        flipperPower: 22.5,
        plungerPower: 1310,
      },
      outlaneConfig: {
        enabled: true,
        leftKickbackDefault: false,
      },
      flippers: {
        leftX: 139,
        rightX: 305,
        y: 696,
        length: 53,
      },
      upperFlippers: [
        { id: 'ov-uf1', side: 'left', x: 28, y: 396, length: 40, label: 'FH-G' },
      ],
      bumpers: [
        { id: 'ov-b1', x: 162, y: 215, radius: 22, points: 55_000, label: 'B1' },
        { id: 'ov-b2', x: 282, y: 215, radius: 22, points: 55_000, label: 'B2' },
        { id: 'ov-b3', x: 222, y: 295, radius: 24, points: 85_000, label: 'B3' },
        { id: 'ov-b4', x: 222, y: 388, radius: 18, points: 65_000, label: 'B4' },
      ],
      targets: [
        { id: 'ov-t1', x: 74, y: 235, width: 14, height: 34, angle: 0.25, points: 150_000, multiplierBoost: 1, label: 'A1' },
        { id: 'ov-t2', x: 74, y: 300, width: 14, height: 34, angle: 0.15, points: 150_000, multiplierBoost: 1, label: 'A2' },
        { id: 'ov-t3', x: 372, y: 235, width: 14, height: 34, angle: -0.25, points: 150_000, multiplierBoost: 1, label: 'B1' },
        { id: 'ov-t4', x: 372, y: 300, width: 14, height: 34, angle: -0.15, points: 150_000, multiplierBoost: 1, label: 'B2' },
      ],
      slingshots: [
        { id: 'ov-s1', x1: 90, y1: 534, x2: 90, y2: 610, x3: 136, y3: 640, bounceForce: 580, points: 45_000 },
        { id: 'ov-s2', x1: 346, y1: 534, x2: 346, y2: 610, x3: 300, y3: 640, bounceForce: 580, points: 45_000 },
      ],
      walls: [
        { id: 'ov-w3', x1: 192, y1: 98, x2: 192, y2: 142, elasticity: 0.78 },
        { id: 'ov-w4', x1: 266, y1: 98, x2: 266, y2: 142, elasticity: 0.78 },
      ],
      lanes: [
        { id: 'ov-l1', x: 155, y: 122, width: 40, height: 28, points: 220_000, multiplierBoost: 1, label: 'V1' },
        { id: 'ov-l2', x: 229, y: 108, width: 40, height: 28, points: 320_000, multiplierBoost: 1, label: 'V2' },
        { id: 'ov-l3', x: 303, y: 122, width: 40, height: 28, points: 220_000, multiplierBoost: 1, label: 'V3' },
      ],
      ramps: [
        {
          id: 'ov-r1',
          x: 105,
          y: 175,
          ctrlX: 396,
          ctrlY: 82,
          exitX: 397,
          exitY: 516,
          radius: 19,
          points: 600_000,
          label: 'COFFRE',
        },
      ],
      spinners: [
        { id: 'ov-sp1', x: 334, y: 200, width: 32, angle: 0.14, pointsPerSpin: 55_000, label: 'ORBIT' },
      ],
      scoops: [
        { id: 'ov-sc1', x: 186, y: 168, radius: 14, ejectVx: -115, ejectVy: 290, points: 650_000, label: 'VAULT' },
      ],
      posts: [
        { id: 'ov-p1', x: 128, y: 468, radius: 7, elasticity: 0.85, label: 'P1' },
        { id: 'ov-p2', x: 308, y: 468, radius: 7, elasticity: 0.85, label: 'P2' },
      ],
      rules: {
        ballSaverSeconds: 7,
        sequences: [
          {
            id: 'ov-seq1',
            name: 'Code V1-V2-V3 (Kickback)',
            elementIds: ['ov-l1', 'ov-l2', 'ov-l3'],
            ordered: false,
            rewardType: 'kickback',
            bonusPoints: 900_000,
            multiplierGain: 1,
          },
          {
            id: 'ov-seq2',
            name: 'Overcharge Orbite (Bumpers 3x)',
            elementIds: ['ov-sp1', 'ov-r1'],
            ordered: false,
            rewardType: 'bumper_surge',
            bonusPoints: 1_500_000,
            multiplierGain: 1,
          },
        ],
        multiball: {
          triggerMode: 'combo_elements',
          elementIds: ['ov-t1', 'ov-t4', 'ov-sc1'],
          ordered: true,
          ballCount: 3,
          jackpotPoints: 1_800_000,
          superJackpotPoints: 4_500_000,
          jackpotElementIds: ['ov-r1', 'ov-sc1'],
        },
      },
    },
  },
  {
    name: 'Laiton & Acier',
    description:
      'Architecture arcade à batteur haut droit : envoyez la bille sur la rampe filaire TURBO (retour direct en inlane gauche), faites vrombir SPIN et visez A1 → B2 → B1 dans l’ordre pour le Multibille. Palier à 100M.',
    isOfficial: true,
    isAdminVerified: true,
    bonusThreshold: 100_000_000,
    difficulty: 'Moyenne',
    tableData: {
      ...createDefaultBaseTableData(1),
      physics: {
        gravity: 705,
        elasticity: 0.75,
        flipperPower: 22.5,
        plungerPower: 1290,
      },
      outlaneConfig: {
        enabled: true,
        leftKickbackDefault: false,
      },
      flippers: {
        leftX: 143,
        rightX: 301,
        y: 696,
        length: 54,
      },
      upperFlippers: [
        { id: 'la-uf1', side: 'right', x: 406, y: 396, length: 42, label: 'FH-D' },
      ],
      bumpers: [
        { id: 'la-b1', x: 164, y: 218, radius: 22, points: 280_000, label: 'B1' },
        { id: 'la-b2', x: 282, y: 218, radius: 22, points: 280_000, label: 'B2' },
        { id: 'la-b3', x: 223, y: 298, radius: 24, points: 420_000, label: 'B3' },
        { id: 'la-b4', x: 150, y: 382, radius: 19, points: 320_000, label: 'B4' },
        { id: 'la-b5', x: 296, y: 382, radius: 19, points: 320_000, label: 'B5' },
      ],
      targets: [
        { id: 'la-t1', x: 74, y: 246, width: 14, height: 34, angle: 0.24, points: 850_000, multiplierBoost: 1, label: 'A1' },
        { id: 'la-t2', x: 74, y: 314, width: 14, height: 34, angle: 0.12, points: 850_000, multiplierBoost: 1, label: 'A2' },
        { id: 'la-t3', x: 370, y: 246, width: 14, height: 34, angle: -0.24, points: 850_000, multiplierBoost: 1, label: 'B1' },
        { id: 'la-t4', x: 370, y: 314, width: 14, height: 34, angle: -0.12, points: 850_000, multiplierBoost: 1, label: 'B2' },
      ],
      slingshots: [
        { id: 'la-s1', x1: 90, y1: 534, x2: 90, y2: 610, x3: 138, y3: 640, bounceForce: 560, points: 160_000 },
        { id: 'la-s2', x1: 346, y1: 534, x2: 346, y2: 610, x3: 298, y3: 640, bounceForce: 560, points: 160_000 },
      ],
      walls: [
        { id: 'la-w3', x1: 192, y1: 98, x2: 192, y2: 142, elasticity: 0.76 },
        { id: 'la-w4', x1: 266, y1: 98, x2: 266, y2: 142, elasticity: 0.76 },
      ],
      lanes: [
        { id: 'la-l1', x: 155, y: 122, width: 40, height: 28, points: 1_100_000, multiplierBoost: 1, label: 'A' },
        { id: 'la-l2', x: 229, y: 108, width: 40, height: 28, points: 1_400_000, multiplierBoost: 1, label: 'B' },
        { id: 'la-l3', x: 303, y: 122, width: 40, height: 28, points: 1_100_000, multiplierBoost: 1, label: 'C' },
      ],
      ramps: [
        {
          id: 'la-r1',
          x: 104,
          y: 176,
          ctrlX: 38,
          ctrlY: 84,
          exitX: 39,
          exitY: 516,
          radius: 19,
          points: 2_800_000,
          label: 'TURBO',
        },
      ],
      spinners: [
        { id: 'la-sp1', x: 332, y: 204, width: 32, angle: 0.12, pointsPerSpin: 250_000, label: 'SPIN' },
      ],
      scoops: [
        { id: 'la-sc1', x: 190, y: 170, radius: 14, ejectVx: 105, ejectVy: 300, points: 3_000_000, label: 'LOCK' },
      ],
      posts: [
        { id: 'la-p1', x: 128, y: 468, radius: 7, elasticity: 0.85, label: 'P1' },
        { id: 'la-p2', x: 308, y: 468, radius: 7, elasticity: 0.85, label: 'P2' },
      ],
      rules: {
        ballSaverSeconds: 8,
        sequences: [
          {
            id: 'la-seq1',
            name: 'Bouclier A-B-C (Kickback)',
            elementIds: ['la-l1', 'la-l2', 'la-l3'],
            ordered: false,
            rewardType: 'kickback',
            bonusPoints: 4_500_000,
            multiplierGain: 1,
          },
          {
            id: 'la-seq2',
            name: 'Relais Turbo (Bumpers 3x)',
            elementIds: ['la-r1', 'la-sp1'],
            ordered: false,
            rewardType: 'bumper_surge',
            bonusPoints: 7_500_000,
            multiplierGain: 1,
          },
        ],
        multiball: {
          triggerMode: 'combo_elements',
          elementIds: ['la-t1', 'la-t4', 'la-b1'],
          ordered: true,
          ballCount: 3,
          jackpotPoints: 8_000_000,
          superJackpotPoints: 20_000_000,
          jackpotElementIds: ['la-r1', 'la-sc1', 'la-sp1'],
        },
      },
    },
  },
  {
    name: 'Hypernova Jackpot',
    description:
      'Grand spectacle à doubles rampes filaires retour inlanes, batteur haut droit et Supercharge Bumpers 3x. Validez H1 + H3 + CORE pour déchaîner le Multibille à hauts scores. Palier à 1B.',
    isOfficial: true,
    isAdminVerified: true,
    bonusThreshold: 1_000_000_000,
    difficulty: 'Facile',
    tableData: {
      ...createDefaultBaseTableData(0),
      physics: {
        gravity: 665,
        elasticity: 0.78,
        flipperPower: 22.5,
        plungerPower: 1270,
      },
      outlaneConfig: {
        enabled: true,
        leftKickbackDefault: true,
      },
      flippers: {
        leftX: 147,
        rightX: 297,
        y: 696,
        length: 55,
      },
      upperFlippers: [
        { id: 'hn-uf1', side: 'right', x: 406, y: 396, length: 42, label: 'NOVA-F' },
      ],
      bumpers: [
        { id: 'hn-b1', x: 158, y: 215, radius: 24, points: 2_000_000, label: 'N1' },
        { id: 'hn-b2', x: 292, y: 215, radius: 24, points: 2_000_000, label: 'N2' },
        { id: 'hn-b3', x: 225, y: 292, radius: 26, points: 3_200_000, label: 'CORE' },
        { id: 'hn-b4', x: 158, y: 382, radius: 20, points: 2_500_000, label: 'N3' },
        { id: 'hn-b5', x: 292, y: 382, radius: 20, points: 2_500_000, label: 'N4' },
      ],
      targets: [
        { id: 'hn-t1', x: 74, y: 248, width: 15, height: 36, angle: 0.25, points: 4_500_000, multiplierBoost: 1, label: 'H1' },
        { id: 'hn-t2', x: 74, y: 316, width: 15, height: 36, angle: 0.12, points: 4_500_000, multiplierBoost: 1, label: 'H2' },
        { id: 'hn-t3', x: 372, y: 248, width: 15, height: 36, angle: -0.25, points: 4_500_000, multiplierBoost: 1, label: 'H3' },
        { id: 'hn-t4', x: 372, y: 316, width: 15, height: 36, angle: -0.12, points: 4_500_000, multiplierBoost: 1, label: 'H4' },
      ],
      slingshots: [
        { id: 'hn-s1', x1: 90, y1: 534, x2: 90, y2: 610, x3: 138, y3: 640, bounceForce: 540, points: 1_200_000 },
        { id: 'hn-s2', x1: 346, y1: 534, x2: 346, y2: 610, x3: 298, y3: 640, bounceForce: 540, points: 1_200_000 },
      ],
      walls: [
        { id: 'hn-w3', x1: 192, y1: 98, x2: 192, y2: 142, elasticity: 0.78 },
        { id: 'hn-w4', x1: 266, y1: 98, x2: 266, y2: 142, elasticity: 0.78 },
      ],
      lanes: [
        { id: 'hn-l1', x: 155, y: 122, width: 42, height: 28, points: 8_000_000, multiplierBoost: 1, label: 'X' },
        { id: 'hn-l2', x: 229, y: 108, width: 44, height: 28, points: 12_000_000, multiplierBoost: 1, label: '★' },
        { id: 'hn-l3', x: 303, y: 122, width: 42, height: 28, points: 8_000_000, multiplierBoost: 1, label: 'Z' },
      ],
      ramps: [
        {
          id: 'hn-r1',
          x: 102,
          y: 175,
          ctrlX: 38,
          ctrlY: 82,
          exitX: 39,
          exitY: 516,
          radius: 20,
          points: 14_000_000,
          label: 'NOVA',
        },
        {
          id: 'hn-r2',
          x: 344,
          y: 175,
          ctrlX: 398,
          ctrlY: 82,
          exitX: 397,
          exitY: 516,
          radius: 20,
          points: 14_000_000,
          label: 'ORBIT',
        },
      ],
      spinners: [
        { id: 'hn-sp1', x: 328, y: 206, width: 32, angle: 0.14, pointsPerSpin: 1_200_000, label: 'WARP' },
      ],
      scoops: [
        { id: 'hn-sc1', x: 196, y: 168, radius: 14, ejectVx: -115, ejectVy: 310, points: 16_000_000, label: 'CORE' },
      ],
      posts: [],
      rules: {
        ballSaverSeconds: 10,
        sequences: [
          {
            id: 'hn-seq1',
            name: 'Allumage Nova (Double Score 15s)',
            elementIds: ['hn-r1', 'hn-r2'],
            ordered: false,
            rewardType: 'double_scoring',
            bonusPoints: 35_000_000,
            multiplierGain: 1,
          },
          {
            id: 'hn-seq2',
            name: 'Hyper-Multibille',
            elementIds: ['hn-t1', 'hn-t3', 'hn-sc1'],
            ordered: false,
            rewardType: 'multiball',
            bonusPoints: 45_000_000,
            multiplierGain: 1,
          },
        ],
        multiball: {
          triggerMode: 'sequence_complete',
          sequenceId: 'hn-seq2',
          elementIds: ['hn-r1', 'hn-r2', 'hn-sc1'],
          ordered: false,
          ballCount: 3,
          jackpotPoints: 45_000_000,
          superJackpotPoints: 110_000_000,
          jackpotElementIds: ['hn-r1', 'hn-r2', 'hn-sc1'],
        },
      },
    },
  },
  {
    name: 'Atelier Mécanique',
    description:
      'Table communautaire ouverte à tous : idéale pour s’entraîner aux rampes filaires, batteur haut et séquences (non éligible au bonus +2 crédits tant que non vérifiée).',
    isOfficial: false,
    isAdminVerified: false,
    bonusThreshold: 0,
    difficulty: 'Moyenne',
    tableData: {
      ...createDefaultBaseTableData(2),
    },
  },
];

export function validateTableData(data: PinballTableData): string | null {
  if (!data || !data.theme || !data.physics) return 'Structure de table invalide.';
  const totalElements =
    data.bumpers.length +
    data.targets.length +
    data.lanes.length +
    (data.ramps?.length ?? 0) +
    (data.spinners?.length ?? 0) +
    (data.scoops?.length ?? 0);
  if (totalElements < 2) {
    return 'Ajoutez au moins 2 éléments interactifs (bumpers, cibles, couloirs, rampes, moulinets ou trous Lock).';
  }
  if (data.physics.gravity < 400 || data.physics.gravity > 980) {
    return 'La gravité doit être comprise entre 400 et 980.';
  }
  if (data.physics.elasticity < 0.4 || data.physics.elasticity > 0.95) {
    return 'L’élasticité doit être comprise entre 0.40 et 0.95.';
  }
  if (data.rules) {
    for (const seq of data.rules.sequences) {
      if (seq.elementIds.length === 0) {
        return `La séquence « ${seq.name} » doit contenir au moins 1 élément du plateau.`;
      }
    }
    if (
      data.rules.multiball.triggerMode === 'combo_elements' &&
      data.rules.multiball.elementIds.length === 0
    ) {
      return 'La règle Multibille doit contenir au moins 1 élément déclencheur (ou être liée à une séquence).';
    }
  }

  const checkActivation = (label: string, activation?: ElementActivationRule): string | null => {
    if (!activation?.enabled) return null;
    if (activation.triggerMode === 'sequence') {
      const seqExists = (data.rules?.sequences ?? []).some((s) => s.id === activation.sequenceId);
      if (!seqExists) {
        return `L’élément « ${label} » nécessite une séquence valide pour s’activer.`;
      }
      return null;
    }
    if (!activation.triggerElementIds || activation.triggerElementIds.length === 0) {
      return `L’élément « ${label} » est activable par séquence : choisissez au moins 1 élément déclencheur ou décochez l’option.`;
    }
    return null;
  };

  for (const b of data.bumpers) {
    const err = checkActivation(b.label || 'Bumper', b.activation);
    if (err) return err;
  }
  for (const t of data.targets) {
    const err = checkActivation(t.label || 'Cible', t.activation);
    if (err) return err;
  }
  for (const l of data.lanes) {
    const err = checkActivation(l.label || 'Couloir', l.activation);
    if (err) return err;
  }
  for (const r of data.ramps ?? []) {
    const err = checkActivation(r.label || 'Rampe', r.activation);
    if (err) return err;
  }
  for (const sp of data.spinners ?? []) {
    const err = checkActivation(sp.label || 'Moulinet', sp.activation);
    if (err) return err;
  }
  for (const sc of data.scoops ?? []) {
    const err = checkActivation(sc.label || 'Trou Lock', sc.activation);
    if (err) return err;
  }

  for (const w of data.walls ?? []) {
    if (w.points) {
      if (!Array.isArray(w.points) || w.points.length < 2 || w.points.length > WALL_MAX_POINTS) {
        return `Un mur doit contenir entre 2 et ${WALL_MAX_POINTS} points.`;
      }
      for (const p of w.points) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
          return 'Un point de mur contient des coordonnées invalides.';
        }
      }
    }
    if (w.curves) {
      for (const c of w.curves) {
        if (!Number.isFinite(c) || Math.abs(c) > 220) {
          return 'La courbure d’un mur doit être comprise entre -220 et 220.';
        }
      }
    }
  }

  return null;
}
