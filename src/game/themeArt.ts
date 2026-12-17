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
};

export function getThemeVisualMeta(themeId?: string | null): ThemeVisualMeta {
  return THEME_VISUAL_META[resolveThemeId(themeId)];
}
