import { resolveThemeId, type TableThemeId } from '../shared/tableTypes';

export interface ThemeVisualMeta {
  id: TableThemeId;
  name: string;
  tagline: string;
  badgeClass: string;
  bezelClass: string;
  dmdPanelClass: string;
  dmdScoreClass: string;
  accentTextClass: string;
  borderGlowClass: string;
  previewGradient: string;
}

export const THEME_VISUAL_META: Record<TableThemeId, ThemeVisualMeta> = {
  neon: {
    id: 'neon',
    name: 'Néon',
    tagline: 'Synthwave · Cyan & Magenta',
    badgeClass: 'border-fuchsia-500/50 bg-fuchsia-950/60 text-fuchsia-200',
    bezelClass: 'cabinet-bezel-neon border-cyan-400/45',
    dmdPanelClass: 'dmd-panel-neon',
    dmdScoreClass: 'text-cyan-300 dmd-score-glow-neon',
    accentTextClass: 'text-fuchsia-300',
    borderGlowClass: 'border-fuchsia-500/45',
    previewGradient: 'from-[#160B38] via-[#0B0722] to-[#260D3B]',
  },
  desert: {
    id: 'desert',
    name: 'Désert',
    tagline: 'Sable & Or · Turquoise',
    badgeClass: 'border-amber-500/50 bg-amber-950/60 text-amber-200',
    bezelClass: 'cabinet-bezel-desert border-amber-400/45',
    dmdPanelClass: 'dmd-panel-desert',
    dmdScoreClass: 'text-amber-300 dmd-score-glow-desert',
    accentTextClass: 'text-amber-300',
    borderGlowClass: 'border-amber-500/45',
    previewGradient: 'from-[#3B2511] via-[#221509] to-[#4A2E14]',
  },
  ocean: {
    id: 'ocean',
    name: 'Océan',
    tagline: 'Abysses · Aqua & Corail',
    badgeClass: 'border-cyan-400/50 bg-cyan-950/60 text-cyan-200',
    bezelClass: 'cabinet-bezel-ocean border-teal-400/45',
    dmdPanelClass: 'dmd-panel-ocean',
    dmdScoreClass: 'text-teal-200 dmd-score-glow-ocean',
    accentTextClass: 'text-cyan-300',
    borderGlowClass: 'border-cyan-400/45',
    previewGradient: 'from-[#0D3547] via-[#061A25] to-[#0E3F52]',
  },
  'red-horror': {
    id: 'red-horror',
    name: 'Red Horror',
    tagline: 'Obsidienne · Sang & Braise',
    badgeClass: 'border-rose-500/55 bg-rose-950/70 text-rose-200',
    bezelClass: 'cabinet-bezel-red-horror border-red-500/45',
    dmdPanelClass: 'dmd-panel-red-horror',
    dmdScoreClass: 'text-red-400 dmd-score-glow-red-horror',
    accentTextClass: 'text-red-400',
    borderGlowClass: 'border-red-500/45',
    previewGradient: 'from-[#2B0910] via-[#120609] to-[#360A12]',
  },
  basketball: {
    id: 'basketball',
    name: 'Basket Ball',
    tagline: 'Parquet · Orange & Bleu Arène',
    badgeClass: 'border-orange-500/55 bg-orange-950/70 text-orange-200',
    bezelClass: 'cabinet-bezel-basketball border-orange-400/50',
    dmdPanelClass: 'dmd-panel-basketball',
    dmdScoreClass: 'text-orange-300 dmd-score-glow-basketball',
    accentTextClass: 'text-orange-300',
    borderGlowClass: 'border-orange-400/50',
    previewGradient: 'from-[#6D3B17] via-[#3F200C] to-[#1D3557]',
  },
  'black-hole': {
    id: 'black-hole',
    name: 'Trou Noir',
    tagline: 'Singularité · Violet & Or Cosmique',
    badgeClass: 'border-purple-500/55 bg-purple-950/70 text-purple-200',
    bezelClass: 'cabinet-bezel-black-hole border-purple-400/50',
    dmdPanelClass: 'dmd-panel-black-hole',
    dmdScoreClass: 'text-purple-300 dmd-score-glow-black-hole',
    accentTextClass: 'text-purple-300',
    borderGlowClass: 'border-purple-400/50',
    previewGradient: 'from-[#1B0D3B] via-[#070414] to-[#3B2314]',
  },
  ice: {
    id: 'ice',
    name: 'Glace',
    tagline: 'Glacier · Givré & Aurore Boréale',
    badgeClass: 'border-sky-400/55 bg-sky-950/70 text-sky-200',
    bezelClass: 'cabinet-bezel-ice border-sky-300/55',
    dmdPanelClass: 'dmd-panel-ice',
    dmdScoreClass: 'text-sky-200 dmd-score-glow-ice',
    accentTextClass: 'text-sky-300',
    borderGlowClass: 'border-sky-300/50',
    previewGradient: 'from-[#0E3A5E] via-[#071B2E] to-[#164E63]',
  },
  france: {
    id: 'france',
    name: 'France',
    tagline: 'Paris · Tricolore & Laiton Doré',
    badgeClass: 'border-amber-400/55 bg-blue-950/70 text-amber-200',
    bezelClass: 'cabinet-bezel-france border-amber-300/50',
    dmdPanelClass: 'dmd-panel-france',
    dmdScoreClass: 'text-amber-300 dmd-score-glow-france',
    accentTextClass: 'text-amber-300',
    borderGlowClass: 'border-amber-400/50',
    previewGradient: 'from-[#1D356B] via-[#101F40] to-[#6B1D27]',
  },
  ninja: {
    id: 'ninja',
    name: 'Ninja',
    tagline: 'Shinobi · Acier Nuit & Écarlate',
    badgeClass: 'border-red-500/55 bg-slate-900/85 text-red-200',
    bezelClass: 'cabinet-bezel-ninja border-red-500/45',
    dmdPanelClass: 'dmd-panel-ninja',
    dmdScoreClass: 'text-red-400 dmd-score-glow-ninja',
    accentTextClass: 'text-red-400',
    borderGlowClass: 'border-red-500/45',
    previewGradient: 'from-[#1F2937] via-[#0B0F17] to-[#3B1014]',
  },
  volcano: {
    id: 'volcano',
    name: 'Volcan',
    tagline: 'Magma · Basalte & Lave Fusion',
    badgeClass: 'border-orange-500/55 bg-orange-950/75 text-orange-200',
    bezelClass: 'cabinet-bezel-volcano border-orange-500/50',
    dmdPanelClass: 'dmd-panel-volcano',
    dmdScoreClass: 'text-orange-400 dmd-score-glow-volcano',
    accentTextClass: 'text-orange-400',
    borderGlowClass: 'border-orange-500/50',
    previewGradient: 'from-[#3B150B] via-[#140907] to-[#5E200D]',
  },
  'roller-dance': {
    id: 'roller-dance',
    name: 'Roller Dance',
    tagline: 'Disco 80s · Turquoise & Néon Rose',
    badgeClass: 'border-pink-400/55 bg-fuchsia-950/70 text-pink-200',
    bezelClass: 'cabinet-bezel-roller-dance border-pink-400/50',
    dmdPanelClass: 'dmd-panel-roller-dance',
    dmdScoreClass: 'text-amber-300 dmd-score-glow-roller-dance',
    accentTextClass: 'text-pink-300',
    borderGlowClass: 'border-pink-400/50',
    previewGradient: 'from-[#4E2242] via-[#2B122E] to-[#14535E]',
  },
  penguin: {
    id: 'penguin',
    name: 'Pingouin',
    tagline: 'Banquise · Neige & Écharpe Or',
    badgeClass: 'border-amber-400/55 bg-sky-950/70 text-amber-200',
    bezelClass: 'cabinet-bezel-penguin border-sky-300/55',
    dmdPanelClass: 'dmd-panel-penguin',
    dmdScoreClass: 'text-sky-200 dmd-score-glow-penguin',
    accentTextClass: 'text-amber-300',
    borderGlowClass: 'border-amber-400/50',
    previewGradient: 'from-[#164A73] via-[#0B243B] to-[#3A2D18]',
  },
};

export const THEME_BACKDROP_URLS: Record<TableThemeId, string> = {
  neon: '/src/assets/images/playfield_neon_art_1797761195074.jpg',
  desert: '/src/assets/images/playfield_desert_art_1797761195920.jpg',
  ocean: '/src/assets/images/playfield_ocean_art_1797761195905.jpg',
  'red-horror': '/src/assets/images/playfield_horror_art_1797761196037.jpg',
  basketball: '/src/assets/images/playfield_basketball_art_1797761196932.jpg',
  'black-hole': '/src/assets/images/playfield_blackhole_art_1797761195720.jpg',
  ice: '/src/assets/images/playfield_ice_art_1797761805405.jpg',
  france: '/src/assets/images/playfield_france_art_1797761808030.jpg',
  ninja: '/src/assets/images/playfield_ninja_art_1797761805968.jpg',
  volcano: '/src/assets/images/playfield_volcano_art_1797761807027.jpg',
  'roller-dance': '/src/assets/images/playfield_rollerdance_art_1797761805969.jpg',
  penguin: '/src/assets/images/playfield_penguin_art_1797761808576.jpg',
};

export function getThemeBackdropUrl(themeId?: string | null): string {
  return THEME_BACKDROP_URLS[resolveThemeId(themeId)];
}

export function getThemeVisualMeta(themeId?: string | null): ThemeVisualMeta {
  return THEME_VISUAL_META[resolveThemeId(themeId)];
}
