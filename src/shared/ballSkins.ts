export type BallBoxId = 'noel' | 'jeux' | 'materiaux';

export type BallSkinId =
  | 'classic'
  // BOX Noël (total weight 40.5)
  | 'christmas'
  | 'ice'
  | 'candy-cane'
  | 'disco-ball'
  | 'aurora'
  | 'tree-star'
  | 'rainbow-holo'
  // BOX Jeux (total weight 60.0)
  | 'pixel-8bit'
  | 'casino-chip'
  | 'dice'
  | 'roulette'
  | 'glitch-rgb'
  | 'arcade-cartridge'
  | 'tiltora'
  | 'neon-overdrive'
  // BOX Matériaux (total weight 72.0)
  | 'wood'
  | 'carbon'
  | 'cork'
  | 'clockwork'
  | 'patina-copper'
  | 'liquid-chrome'
  | 'kintsugi-gold'
  | 'ferrofluid';

export type BallRarity =
  | 'standard'
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic';

export interface BallBoxDef {
  id: BallBoxId;
  number: number;
  name: string;
  shortName: string;
  subtitle: string;
  costCredits: number;
  totalWeight: number;
  accentColor: string;
  borderClass: string;
  badgeClass: string;
  glowGradient: string;
  previewSkinIds: [BallSkinId, BallSkinId, BallSkinId];
}

export interface BallSkinDef {
  id: BallSkinId;
  name: string;
  rarity: BallRarity;
  /** Crate membership (undefined for the default starter steel ball). */
  boxId?: BallBoxId;
  /** Raw drop weight inside its box (normalized by box.totalWeight to 100%). */
  weight: number;
  /** Pre-computed display percent helper inside its box (0–100). */
  dropRate: number;
  /** Short visual/cosmetic effect description (zero physics/score advantage). */
  effectLabel: string;
  /** True for skins that already existed before the 3-box split. */
  isExisting?: boolean;
  /** Optional Nano Banana generated texture URL (1:1 square). */
  textureUrl?: string;
  /** Radius fraction of the square texture (0–0.5) used for edge-to-edge circular clipping. */
  textureCropRadius?: number;
  /** Accent glow color for UI cards, particles, and trail tint. */
  accentColor: string;
  /** Secondary color for UI accents and trails. */
  secondaryColor: string;
}

export const DEFAULT_BALL_SKIN_ID: BallSkinId = 'classic';
export const DEFAULT_BALL_BOX_ID: BallBoxId = 'noel';
export const BOX_COST_CREDITS = 10;

export const RARITY_META: Record<
  BallRarity,
  {
    label: string;
    textClass: string;
    borderClass: string;
    bgClass: string;
    glowHex: string;
  }
> = {
  standard: {
    label: 'Standard',
    textClass: 'text-slate-300',
    borderClass: 'border-slate-700',
    bgClass: 'bg-slate-800/70',
    glowHex: '#94A3B8',
  },
  common: {
    label: 'Commune',
    textClass: 'text-amber-200',
    borderClass: 'border-amber-700/60',
    bgClass: 'bg-amber-950/35',
    glowHex: '#D97706',
  },
  uncommon: {
    label: 'Peu commune',
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-500/60',
    bgClass: 'bg-emerald-950/35',
    glowHex: '#34D399',
  },
  rare: {
    label: 'Rare',
    textClass: 'text-sky-300',
    borderClass: 'border-sky-400/60',
    bgClass: 'bg-sky-950/40',
    glowHex: '#38BDF8',
  },
  epic: {
    label: 'Épique',
    textClass: 'text-purple-300',
    borderClass: 'border-purple-500/65',
    bgClass: 'bg-purple-950/40',
    glowHex: '#A855F7',
  },
  legendary: {
    label: 'Légendaire',
    textClass: 'text-amber-300',
    borderClass: 'border-amber-400/80',
    bgClass: 'bg-amber-950/45',
    glowHex: '#FBBF24',
  },
  mythic: {
    label: 'Mythique',
    textClass: 'text-fuchsia-200',
    borderClass: 'border-fuchsia-400/90',
    bgClass: 'bg-fuchsia-950/50',
    glowHex: '#E879F9',
  },
};

export const BALL_BOXES: BallBoxDef[] = [
  {
    id: 'noel',
    number: 1,
    name: 'BOX Noël',
    shortName: 'Noël',
    subtitle: 'Boules festives, givre, aurore boréale & prisme exclusif',
    costCredits: BOX_COST_CREDITS,
    totalWeight: 40.5,
    accentColor: '#38BDF8',
    borderClass: 'border-sky-500/60',
    badgeClass: 'text-sky-300 border-sky-500/40 bg-sky-950/50',
    glowGradient: 'radial-gradient(circle at 50% 35%, rgba(56,189,248,0.22), rgba(232,121,249,0.08) 45%, transparent 72%)',
    previewSkinIds: ['aurora', 'rainbow-holo', 'tree-star'],
  },
  {
    id: 'jeux',
    number: 2,
    name: 'BOX Jeux',
    shortName: 'Jeux',
    subtitle: 'Arcade rétro, casino, glitch RGB, Tiltora & néon overdrive',
    costCredits: BOX_COST_CREDITS,
    totalWeight: 60.0,
    accentColor: '#F43F5E',
    borderClass: 'border-rose-500/60',
    badgeClass: 'text-rose-300 border-rose-500/40 bg-rose-950/50',
    glowGradient: 'radial-gradient(circle at 50% 35%, rgba(244,63,94,0.24), rgba(34,211,238,0.10) 48%, transparent 72%)',
    previewSkinIds: ['tiltora', 'neon-overdrive', 'casino-chip'],
  },
  {
    id: 'materiaux',
    number: 3,
    name: 'BOX Matériaux',
    shortName: 'Matériaux',
    subtitle: 'Bois, carbone, cuivre patiné, kintsugi or & ferrofluide',
    costCredits: BOX_COST_CREDITS,
    totalWeight: 72.0,
    accentColor: '#F59E0B',
    borderClass: 'border-amber-500/60',
    badgeClass: 'text-amber-300 border-amber-500/40 bg-amber-950/50',
    glowGradient: 'radial-gradient(circle at 50% 35%, rgba(245,158,11,0.22), rgba(148,163,184,0.10) 48%, transparent 72%)',
    previewSkinIds: ['kintsugi-gold', 'ferrofluid', 'liquid-chrome'],
  },
];

const BOX_WEIGHT_MAP: Record<BallBoxId, number> = {
  noel: 40.5,
  jeux: 60.0,
  materiaux: 72.0,
};

function pct(boxId: BallBoxId, weight: number): number {
  return (weight / BOX_WEIGHT_MAP[boxId]) * 100;
}

export const BALL_SKINS: BallSkinDef[] = [
  {
    id: 'classic',
    name: 'Balle acier classique',
    rarity: 'standard',
    weight: 0,
    dropRate: 0,
    effectLabel: 'Acier chromé d’origine',
    isExisting: true,
    accentColor: '#CBD5E1',
    secondaryColor: '#334155',
  },

  // ── 1. BOX Noël (poids total : 40,5) ──────────────────────────────────────
  {
    id: 'christmas',
    name: 'Balle Noël',
    rarity: 'common',
    boxId: 'noel',
    weight: 10,
    dropRate: pct('noel', 10),
    effectLabel: 'Boule rouge/or, reflets de sapin',
    isExisting: true,
    accentColor: '#EF4444',
    secondaryColor: '#15803D',
  },
  {
    id: 'ice',
    name: 'Balle de glace',
    rarity: 'common',
    boxId: 'noel',
    weight: 10,
    dropRate: pct('noel', 10),
    effectLabel: 'Micro-givre, traînée froide',
    isExisting: true,
    accentColor: '#7DD3FC',
    secondaryColor: '#0369A1',
  },
  {
    id: 'candy-cane',
    name: 'Balle sucre d’orge',
    rarity: 'uncommon',
    boxId: 'noel',
    weight: 8,
    dropRate: pct('noel', 8),
    effectLabel: 'Spirale rouge/blanc, tintement cristallin',
    accentColor: '#FB7185',
    secondaryColor: '#F8FAFC',
  },
  {
    id: 'disco-ball',
    name: 'Balle boule à facettes disco',
    rarity: 'rare',
    boxId: 'noel',
    weight: 6,
    dropRate: pct('noel', 6),
    effectLabel: 'Miroirs rotatifs qui balaient le plateau',
    accentColor: '#E2E8F0',
    secondaryColor: '#60A5FA',
  },
  {
    id: 'aurora',
    name: 'Balle aurore boréale',
    rarity: 'epic',
    boxId: 'noel',
    weight: 4,
    dropRate: pct('noel', 4),
    effectLabel: 'Halo vert/violet réactif aux bumpers',
    textureUrl: '/src/assets/images/ball_skin_aurora_1797784655345.jpg',
    textureCropRadius: 0.4,
    accentColor: '#34D399',
    secondaryColor: '#A855F7',
  },
  {
    id: 'tree-star',
    name: 'Balle étoile de sapin',
    rarity: 'legendary',
    boxId: 'noel',
    weight: 2,
    dropRate: pct('noel', 2),
    effectLabel: 'Cœur doré scintillant sur jackpot',
    textureUrl: '/src/assets/images/ball_skin_tree_star_1797784656974.jpg',
    textureCropRadius: 0.39,
    accentColor: '#FBBF24',
    secondaryColor: '#FEF3C7',
  },
  {
    id: 'rainbow-holo',
    name: 'Balle hologramme arc-en-ciel',
    rarity: 'mythic',
    boxId: 'noel',
    weight: 0.5,
    dropRate: pct('noel', 0.5),
    effectLabel: 'Prisme exclusif à la box',
    isExisting: true,
    textureUrl: '/src/assets/images/ball_skin_rainbow_holo_1797765800783.jpg',
    textureCropRadius: 0.475,
    accentColor: '#E879F9',
    secondaryColor: '#38BDF8',
  },

  // ── 2. BOX Jeux (poids total : 60,0) ──────────────────────────────────────
  {
    id: 'pixel-8bit',
    name: 'Balle pixel art 8-bit',
    rarity: 'common',
    boxId: 'jeux',
    weight: 18.5,
    dropRate: pct('jeux', 18.5),
    effectLabel: 'Contour cranté, style chiptune',
    isExisting: true,
    textureUrl: '/src/assets/images/ball_skin_pixel_8bit_1797765801306.jpg',
    textureCropRadius: 0.345,
    accentColor: '#22D3EE',
    secondaryColor: '#EC4899',
  },
  {
    id: 'casino-chip',
    name: 'Balle jeton de casino',
    rarity: 'uncommon',
    boxId: 'jeux',
    weight: 9,
    dropRate: pct('jeux', 9),
    effectLabel: 'Bordures crantées, reflets de jeton',
    isExisting: true,
    textureUrl: '/src/assets/images/ball_skin_casino_chip_1797765801975.jpg',
    textureCropRadius: 0.42,
    accentColor: '#E11D48',
    secondaryColor: '#FDE68A',
  },
  {
    id: 'dice',
    name: 'Balle dé à jouer',
    rarity: 'uncommon',
    boxId: 'jeux',
    weight: 9,
    dropRate: pct('jeux', 9),
    effectLabel: 'Points gravés qui tournent avec la physique',
    accentColor: '#F8FAFC',
    secondaryColor: '#0F172A',
  },
  {
    id: 'roulette',
    name: 'Balle roulette (cases rouges et noires)',
    rarity: 'rare',
    boxId: 'jeux',
    weight: 5,
    dropRate: pct('jeux', 5),
    effectLabel: 'Disque rotatif façon cylindre',
    isExisting: true,
    textureUrl: '/src/assets/images/ball_skin_roulette_1797765799747.jpg',
    textureCropRadius: 0.445,
    accentColor: '#DC2626',
    secondaryColor: '#111827',
  },
  {
    id: 'glitch-rgb',
    name: 'Balle glitch RGB',
    rarity: 'rare',
    boxId: 'jeux',
    weight: 7,
    dropRate: pct('jeux', 7),
    effectLabel: 'Décalage chromatique sur les impacts',
    accentColor: '#22D3EE',
    secondaryColor: '#F43F5E',
  },
  {
    id: 'arcade-cartridge',
    name: 'Balle cartouche arcade',
    rarity: 'epic',
    boxId: 'jeux',
    weight: 6.5,
    dropRate: pct('jeux', 6.5),
    effectLabel: 'Connecteurs dorés + lueur néon',
    accentColor: '#A855F7',
    secondaryColor: '#FBBF24',
  },
  {
    id: 'tiltora',
    name: 'Balle Tiltora signature',
    rarity: 'legendary',
    boxId: 'jeux',
    weight: 3.5,
    dropRate: pct('jeux', 3.5),
    effectLabel: 'Dégradé rouge/or + anneau lumineux',
    textureUrl: '/src/assets/images/ball_skin_tiltora_1797784655397.jpg',
    textureCropRadius: 0.38,
    accentColor: '#F59E0B',
    secondaryColor: '#DC2626',
  },
  {
    id: 'neon-overdrive',
    name: 'Balle néon overdrive',
    rarity: 'mythic',
    boxId: 'jeux',
    weight: 1.5,
    dropRate: pct('jeux', 1.5),
    effectLabel: 'Sillage laser magenta/cyan sur combo',
    textureUrl: '/src/assets/images/ball_skin_neon_overdrive_1797784657603.jpg',
    textureCropRadius: 0.41,
    accentColor: '#E879F9',
    secondaryColor: '#22D3EE',
  },

  // ── 3. BOX Matériaux (poids total : 72,0) ─────────────────────────────────
  {
    id: 'wood',
    name: 'Balle en bois',
    rarity: 'common',
    boxId: 'materiaux',
    weight: 30,
    dropRate: pct('materiaux', 30),
    effectLabel: 'Grain chaud, finition boisée',
    isExisting: true,
    accentColor: '#C2814B',
    secondaryColor: '#5C3317',
  },
  {
    id: 'carbon',
    name: 'Balle carbone mat',
    rarity: 'uncommon',
    boxId: 'materiaux',
    weight: 10,
    dropRate: pct('materiaux', 10),
    effectLabel: 'Trame tissée, finition sobre',
    isExisting: true,
    accentColor: '#64748B',
    secondaryColor: '#0F172A',
  },
  {
    id: 'cork',
    name: 'Balle liège / bouchon',
    rarity: 'uncommon',
    boxId: 'materiaux',
    weight: 9,
    dropRate: pct('materiaux', 9),
    effectLabel: 'Texture granuleuse naturelle',
    accentColor: '#D6A66D',
    secondaryColor: '#7C5329',
  },
  {
    id: 'clockwork',
    name: 'Balle engrenage horloger',
    rarity: 'rare',
    boxId: 'materiaux',
    weight: 5,
    dropRate: pct('materiaux', 5),
    effectLabel: 'Rouages visibles en rotation inverse',
    isExisting: true,
    textureUrl: '/src/assets/images/ball_skin_clockwork_1797765802083.jpg',
    textureCropRadius: 0.475,
    accentColor: '#F59E0B',
    secondaryColor: '#78350F',
  },
  {
    id: 'patina-copper',
    name: 'Balle cuivre patiné',
    rarity: 'rare',
    boxId: 'materiaux',
    weight: 7,
    dropRate: pct('materiaux', 7),
    effectLabel: 'Vert-de-gris oxydé dans les creux',
    accentColor: '#2DD4BF',
    secondaryColor: '#B45309',
  },
  {
    id: 'liquid-chrome',
    name: 'Balle chrome liquide',
    rarity: 'epic',
    boxId: 'materiaux',
    weight: 2,
    dropRate: pct('materiaux', 2),
    effectLabel: 'Effet mercure miroir très lisse',
    isExisting: true,
    textureUrl: '/src/assets/images/ball_skin_liquid_chrome_1797765798551.jpg',
    textureCropRadius: 0.48,
    accentColor: '#E2E8F0',
    secondaryColor: '#1E293B',
  },
  {
    id: 'kintsugi-gold',
    name: 'Balle kintsugi or',
    rarity: 'legendary',
    boxId: 'materiaux',
    weight: 5.5,
    dropRate: pct('materiaux', 5.5),
    effectLabel: 'Céramique sombre réparée à l’or',
    textureUrl: '/src/assets/images/ball_skin_kintsugi_gold_1797784657444.jpg',
    textureCropRadius: 0.37,
    accentColor: '#FBBF24',
    secondaryColor: '#1C1917',
  },
  {
    id: 'ferrofluid',
    name: 'Balle ferrofluide',
    rarity: 'mythic',
    boxId: 'materiaux',
    weight: 3.5,
    dropRate: pct('materiaux', 3.5),
    effectLabel: 'Pics magnétiques réactifs aux batteurs',
    textureUrl: '/src/assets/images/ball_skin_ferrofluid_1797784657762.jpg',
    textureCropRadius: 0.4,
    accentColor: '#93C5FD',
    secondaryColor: '#0F172A',
  },
];

const SKIN_MAP = new Map<string, BallSkinDef>(BALL_SKINS.map((s) => [s.id, s]));
const BOX_MAP = new Map<string, BallBoxDef>(BALL_BOXES.map((b) => [b.id, b]));

export function isValidBallBoxId(id: unknown): id is BallBoxId {
  return typeof id === 'string' && BOX_MAP.has(id);
}

export function getBallBoxById(id?: string | null): BallBoxDef {
  if (id && BOX_MAP.has(id)) return BOX_MAP.get(id)!;
  return BOX_MAP.get(DEFAULT_BALL_BOX_ID)!;
}

export function getBoxSkins(boxId: BallBoxId): BallSkinDef[] {
  return BALL_SKINS.filter((s) => s.boxId === boxId);
}

export function getBoxTotalWeight(boxId: BallBoxId): number {
  return getBoxSkins(boxId).reduce((sum, s) => sum + s.weight, 0);
}

export function isValidBallSkinId(id: unknown): id is BallSkinId {
  return typeof id === 'string' && SKIN_MAP.has(id);
}

export function getBallSkinById(id?: string | null): BallSkinDef {
  if (id && SKIN_MAP.has(id)) return SKIN_MAP.get(id)!;
  return SKIN_MAP.get(DEFAULT_BALL_SKIN_ID)!;
}

export function normalizeUnlockedSkins(raw: unknown): BallSkinId[] {
  const result = new Set<BallSkinId>([DEFAULT_BALL_SKIN_ID]);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (isValidBallSkinId(item)) result.add(item);
    }
  }
  return Array.from(result);
}

export function resolveEquippedBallSkin(
  rawEquipped: unknown,
  unlocked: BallSkinId[],
): BallSkinId {
  if (isValidBallSkinId(rawEquipped) && unlocked.includes(rawEquipped)) {
    return rawEquipped;
  }
  return DEFAULT_BALL_SKIN_ID;
}

/**
 * Weighted draw inside a chosen box using raw weights normalized to 100%.
 */
export function rollCrateSkin(
  boxId: BallBoxId = DEFAULT_BALL_BOX_ID,
  randomValue: number = Math.random(),
): BallSkinDef {
  const pool = getBoxSkins(boxId);
  const totalWeight = pool.reduce((sum, s) => sum + s.weight, 0);
  const clamped = Math.max(0, Math.min(0.999999999, Number.isFinite(randomValue) ? randomValue : 0));
  const target = clamped * totalWeight;
  let cumulative = 0;
  for (const skin of pool) {
    cumulative += skin.weight;
    if (target < cumulative) {
      return skin;
    }
  }
  return pool[pool.length - 1];
}

export function formatDropRate(rate: number): string {
  return `${rate.toFixed(1).replace('.', ',')} %`;
}

export function formatWeight(weight: number): string {
  return Number.isInteger(weight) ? String(weight) : weight.toFixed(1).replace('.', ',');
}
