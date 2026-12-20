export type BallSkinId =
  | 'classic'
  | 'wood'
  | 'pixel-8bit'
  | 'christmas'
  | 'ice'
  | 'carbon'
  | 'casino-chip'
  | 'clockwork'
  | 'roulette'
  | 'liquid-chrome'
  | 'rainbow-holo';

export type BallRarity =
  | 'standard'
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic';

export interface BallSkinDef {
  id: BallSkinId;
  name: string;
  rarity: BallRarity;
  /** Exact drop rate percentage (0–100) in Crate #1; 0 for the default starter ball. */
  dropRate: number;
  inBox1: boolean;
  /** Optional Nano Banana generated texture URL (1:1 square). */
  textureUrl?: string;
  /** Radius fraction of the square texture (0–0.5) used for edge-to-edge circular clipping. */
  textureCropRadius?: number;
  /** Accent glow color for UI cards, particles, and trail tint. */
  accentColor: string;
  /** Subtle secondary color for CSS/SVG fallbacks. */
  secondaryColor: string;
}

export const DEFAULT_BALL_SKIN_ID: BallSkinId = 'classic';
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
    textClass: 'text-cyan-300',
    borderClass: 'border-cyan-500/60',
    bgClass: 'bg-cyan-950/35',
    glowHex: '#22D3EE',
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
    textClass: 'text-rose-300',
    borderClass: 'border-rose-500/65',
    bgClass: 'bg-rose-950/40',
    glowHex: '#F43F5E',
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

export const BALL_SKINS: BallSkinDef[] = [
  {
    id: 'classic',
    name: 'Balle acier classique',
    rarity: 'standard',
    dropRate: 0,
    inBox1: false,
    accentColor: '#CBD5E1',
    secondaryColor: '#334155',
  },
  {
    id: 'wood',
    name: 'Balle en bois',
    rarity: 'common',
    dropRate: 30,
    inBox1: true,
    accentColor: '#C2814B',
    secondaryColor: '#5C3317',
  },
  {
    id: 'pixel-8bit',
    name: 'Balle pixel art 8-bit',
    rarity: 'uncommon',
    dropRate: 18.5,
    inBox1: true,
    textureUrl: '/src/assets/images/ball_skin_pixel_8bit_1797765801306.jpg',
    textureCropRadius: 0.345,
    accentColor: '#22D3EE',
    secondaryColor: '#EC4899',
  },
  {
    id: 'christmas',
    name: 'Balle Noël',
    rarity: 'rare',
    dropRate: 10,
    inBox1: true,
    accentColor: '#EF4444',
    secondaryColor: '#15803D',
  },
  {
    id: 'ice',
    name: 'Balle de glace',
    rarity: 'rare',
    dropRate: 10,
    inBox1: true,
    accentColor: '#7DD3FC',
    secondaryColor: '#0369A1',
  },
  {
    id: 'carbon',
    name: 'Balle carbone mat',
    rarity: 'rare',
    dropRate: 10,
    inBox1: true,
    accentColor: '#64748B',
    secondaryColor: '#0F172A',
  },
  {
    id: 'casino-chip',
    name: 'Balle jeton de casino',
    rarity: 'rare',
    dropRate: 9,
    inBox1: true,
    textureUrl: '/src/assets/images/ball_skin_casino_chip_1797765801975.jpg',
    textureCropRadius: 0.42,
    accentColor: '#E11D48',
    secondaryColor: '#FDE68A',
  },
  {
    id: 'clockwork',
    name: 'Balle engrenage horloger',
    rarity: 'epic',
    dropRate: 5,
    inBox1: true,
    textureUrl: '/src/assets/images/ball_skin_clockwork_1797765802083.jpg',
    textureCropRadius: 0.475,
    accentColor: '#F59E0B',
    secondaryColor: '#78350F',
  },
  {
    id: 'roulette',
    name: 'Balle roulette (cases rouges et noires)',
    rarity: 'epic',
    dropRate: 5,
    inBox1: true,
    textureUrl: '/src/assets/images/ball_skin_roulette_1797765799747.jpg',
    textureCropRadius: 0.445,
    accentColor: '#DC2626',
    secondaryColor: '#111827',
  },
  {
    id: 'liquid-chrome',
    name: 'Balle chrome liquide',
    rarity: 'legendary',
    dropRate: 2,
    inBox1: true,
    textureUrl: '/src/assets/images/ball_skin_liquid_chrome_1797765798551.jpg',
    textureCropRadius: 0.48,
    accentColor: '#E2E8F0',
    secondaryColor: '#1E293B',
  },
  {
    id: 'rainbow-holo',
    name: 'Balle hologramme arc-en-ciel',
    rarity: 'mythic',
    dropRate: 0.5,
    inBox1: true,
    textureUrl: '/src/assets/images/ball_skin_rainbow_holo_1797765800783.jpg',
    textureCropRadius: 0.475,
    accentColor: '#E879F9',
    secondaryColor: '#38BDF8',
  },
];

export const BOX_1_SKINS: BallSkinDef[] = BALL_SKINS.filter((s) => s.inBox1);

const SKIN_MAP = new Map<string, BallSkinDef>(BALL_SKINS.map((s) => [s.id, s]));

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
 * Weighted draw across Box #1 skins using exact dropRate percentages (total = 100.0%).
 */
export function rollCrateSkin(randomValue: number = Math.random()): BallSkinDef {
  const clamped = Math.max(0, Math.min(0.999999999, Number.isFinite(randomValue) ? randomValue : 0));
  const roll = clamped * 100;
  let cumulative = 0;
  for (const skin of BOX_1_SKINS) {
    cumulative += skin.dropRate;
    if (roll < cumulative) {
      return skin;
    }
  }
  return BOX_1_SKINS[BOX_1_SKINS.length - 1];
}

export function formatDropRate(rate: number): string {
  return `${Number.isInteger(rate) ? rate : rate.toFixed(1).replace('.', ',')}%`;
}
