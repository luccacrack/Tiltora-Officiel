import {
  PLAYFIELD_HEIGHT,
  PLAYFIELD_WIDTH,
  getWallCurves,
  getWallPoints,
  getWallSegmentControlPoint,
  getWallSegmentCount,
  resolveThemeId,
  type PinballTableData,
  type TableTheme,
  type TableThemeId,
  type WallElement,
} from '../shared/tableTypes';
import { getThemeBackdropUrl } from './themeArt';

const themeBackdropImageCache = new Map<TableThemeId, HTMLImageElement | null>();
const themeBackdropListeners = new Map<TableThemeId, Set<() => void>>();

function notifyThemeBackdropLoaded(themeId: TableThemeId): void {
  const listeners = themeBackdropListeners.get(themeId);
  if (!listeners) return;
  for (const cb of listeners) cb();
}

export function onThemeBackdropLoaded(themeId: TableThemeId, cb: () => void): () => void {
  let set = themeBackdropListeners.get(themeId);
  if (!set) {
    set = new Set();
    themeBackdropListeners.set(themeId, set);
  }
  set.add(cb);
  return () => {
    set?.delete(cb);
  };
}

function getThemeBackdropImage(themeId: TableThemeId): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  if (themeBackdropImageCache.has(themeId)) {
    const cached = themeBackdropImageCache.get(themeId) ?? null;
    return cached && cached.complete && cached.naturalWidth > 0 ? cached : null;
  }
  const url = getThemeBackdropUrl(themeId);
  if (!url) {
    themeBackdropImageCache.set(themeId, null);
    return null;
  }
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    notifyThemeBackdropLoaded(themeId);
  };
  img.onerror = () => {
    themeBackdropImageCache.set(themeId, null);
  };
  img.src = url;
  themeBackdropImageCache.set(themeId, img);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function traceWallPath(
  ctx: CanvasRenderingContext2D,
  wall: WallElement,
  offsetX = 0,
  offsetY = 0,
): void {
  const pts = getWallPoints(wall);
  if (pts.length < 2) return;
  const curves = getWallCurves(wall);
  const segCount = getWallSegmentCount(wall);
  ctx.beginPath();
  ctx.moveTo(pts[0].x + offsetX, pts[0].y + offsetY);
  for (let i = 0; i < segCount; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const curve = curves[i] ?? 0;
    if (Math.abs(curve) < 0.75) {
      ctx.lineTo(p2.x + offsetX, p2.y + offsetY);
    } else {
      const { cx, cy } = getWallSegmentControlPoint(p1, p2, curve);
      ctx.quadraticCurveTo(cx + offsetX, cy + offsetY, p2.x + offsetX, p2.y + offsetY);
    }
  }
  if (wall.closed && pts.length >= 3) {
    ctx.closePath();
  }
}

export interface ThemeDrawContext {
  themeId: TableThemeId;
  theme: TableTheme;
  elapsed: number;
  isEditor: boolean;
}

interface Pt {
  x: number;
  y: number;
}

/**
 * Trace un polygone aux sommets adoucis (arrondis) pour obtenir des bords
 * caoutchouc / métal crédibles en 2.5D sur les bumpers carrés, triangles et slingshots.
 */
function traceRoundedPolygon(
  ctx: CanvasRenderingContext2D,
  vertices: Pt[],
  cx: number,
  cy: number,
  scale = 1,
  cornerRadius = 5,
  offsetX = 0,
  offsetY = 0,
) {
  const n = vertices.length;
  if (n < 3) return;
  const pts = vertices.map((v) => ({
    x: cx + (v.x - cx) * scale + offsetX,
    y: cy + (v.y - cy) * scale + offsetY,
  }));

  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y) || 1;
    const len2 = Math.hypot(v2x, v2y) || 1;
    const r = Math.min(cornerRadius, len1 * 0.32, len2 * 0.32);

    const p1x = curr.x + (v1x / len1) * r;
    const p1y = curr.y + (v1y / len1) * r;
    const p2x = curr.x + (v2x / len2) * r;
    const p2y = curr.y + (v2y / len2) * r;

    if (i === 0) ctx.moveTo(p1x, p1y);
    else ctx.lineTo(p1x, p1y);
    ctx.quadraticCurveTo(curr.x, curr.y, p2x, p2y);
  }
  ctx.closePath();
}

function getThemeSkirtColor(themeId: TableThemeId): string {
  switch (themeId) {
    case 'desert':
      return '#5E3B18';
    case 'ocean':
      return '#0B4659';
    case 'red-horror':
      return '#45090E';
    case 'basketball':
      return '#1E3A8A';
    case 'black-hole':
      return '#2E1065';
    case 'ice':
      return '#0C4A6E';
    case 'france':
      return '#1E3A8A';
    case 'ninja':
      return '#1E293B';
    case 'volcano':
      return '#5C1E0C';
    case 'roller-dance':
      return '#115E59';
    case 'penguin':
      return '#0E4C75';
    default:
      return '#281452';
  }
}

function getThemeCoreDarkColor(themeId: TableThemeId): string {
  switch (themeId) {
    case 'desert':
      return '#1C1108';
    case 'ocean':
      return '#05151F';
    case 'red-horror':
      return '#140508';
    case 'basketball':
      return '#141B2D';
    case 'black-hole':
      return '#070312';
    case 'ice':
      return '#061A2B';
    case 'france':
      return '#0C1730';
    case 'ninja':
      return '#0A0E16';
    case 'volcano':
      return '#1A0805';
    case 'roller-dance':
      return '#1B0B24';
    case 'penguin':
      return '#081A2C';
    default:
      return '#0B0720';
  }
}

function getThemeRubberColor(themeId: TableThemeId): [string, string] {
  switch (themeId) {
    case 'desert':
      return ['#FEF3C7', '#D97706'];
    case 'ocean':
      return ['#ECFEFF', '#67E8F9'];
    case 'red-horror':
      return ['#FECACA', '#991B1B'];
    case 'basketball':
      return ['#F8FAFC', '#3B82F6'];
    case 'black-hole':
      return ['#F3E8FF', '#9333EA'];
    case 'ice':
      return ['#F0F9FF', '#7DD3FC'];
    case 'france':
      return ['#FFFBEB', '#D97706'];
    case 'ninja':
      return ['#F1F5F9', '#991B1B'];
    case 'volcano':
      return ['#FED7AA', '#EA580C'];
    case 'roller-dance':
      return ['#F0FDFA', '#2DD4BF'];
    case 'penguin':
      return ['#FFFFFF', '#38BDF8'];
    default:
      return ['#F8FAFC', '#94A3B8'];
  }
}

function drawMachinedBolt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  themeId: TableThemeId,
) {
  const g = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, 0.3, x, y, radius);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(
    0.55,
    themeId === 'desert' ||
      themeId === 'black-hole' ||
      themeId === 'france' ||
      themeId === 'penguin'
      ? '#FBBF24'
      : themeId === 'red-horror' || themeId === 'ninja'
        ? '#F87171'
        : themeId === 'basketball' || themeId === 'volcano'
          ? '#FB923C'
          : themeId === 'ice'
            ? '#BAE6FD'
            : themeId === 'roller-dance'
              ? '#F472B6'
              : '#CBD5E1',
  );
  g.addColorStop(1, '#1E293B');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Dessine en grand au centre du plateau (sérigraphie 2.5D plate rétro-éclairée)
 * le symbole emblématique de chaque thème pour qu'il soit immédiatement reconnaissable.
 */
function drawThemeCenterSymbol(
  ctx: CanvasRenderingContext2D,
  themeId: TableThemeId,
  theme: TableTheme,
  elapsed: number,
): void {
  const cx = 222;
  const cy = 366;
  ctx.save();

  if (themeId === 'neon') {
    // Soleil Synthwave rayé + Horizon gratte-ciels néon
    const sunGrad = ctx.createLinearGradient(cx, cy - 72, cx, cy + 40);
    sunGrad.addColorStop(0, 'rgba(253, 224, 71, 0.42)');
    sunGrad.addColorStop(0.5, 'rgba(236, 72, 153, 0.42)');
    sunGrad.addColorStop(1, 'rgba(168, 85, 247, 0.32)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(cx, cy - 12, 64, 0, Math.PI * 2);
    ctx.fill();

    // Rayures horizontales synthwave sur le bas du soleil
    ctx.fillStyle = theme.surfaceSecondary;
    for (const [sy, sh] of [
      [cy - 2, 4],
      [cy + 10, 5.5],
      [cy + 23, 7],
      [cy + 37, 8],
    ] as const) {
      ctx.fillRect(cx - 66, sy, 132, sh);
    }

    // Silhouette skyline cyber
    ctx.fillStyle = 'rgba(10, 7, 30, 0.85)';
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
    ctx.lineWidth = 1.6;
    const towers: Array<[number, number, number]> = [
      [cx - 68, 22, 42],
      [cx - 42, 24, 62],
      [cx - 14, 28, 84],
      [cx + 18, 24, 58],
      [cx + 46, 22, 40],
    ];
    for (const [tx, tw, th] of towers) {
      ctx.fillRect(tx, cy + 48 - th, tw, th);
      ctx.strokeRect(tx, cy + 48 - th, tw, th);
    }
  } else if (themeId === 'desert') {
    // Grande Pyramide d'Égypte & Disque Solaire Ailé
    const sunGrad = ctx.createRadialGradient(cx, cy - 36, 6, cx, cy - 36, 56);
    sunGrad.addColorStop(0, 'rgba(253, 224, 71, 0.5)');
    sunGrad.addColorStop(1, 'rgba(245, 158, 11, 0.08)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(cx, cy - 36, 56, 0, Math.PI * 2);
    ctx.fill();

    // Face éclairée + face ombrée de la pyramide
    ctx.fillStyle = 'rgba(245, 158, 11, 0.34)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 68);
    ctx.lineTo(cx - 86, cy + 48);
    ctx.lineTo(cx + 10, cy + 48);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(146, 64, 14, 0.45)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 68);
    ctx.lineTo(cx + 10, cy + 48);
    ctx.lineTo(cx + 86, cy + 48);
    ctx.closePath();
    ctx.fill();

    // Lignes d'assises en pierre & sommet turquoise
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.58)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 68);
    ctx.lineTo(cx - 86, cy + 48);
    ctx.lineTo(cx + 86, cy + 48);
    ctx.closePath();
    ctx.stroke();

    for (let step = 1; step <= 4; step++) {
      const y = cy - 68 + step * 23;
      const hw = step * 17;
      ctx.beginPath();
      ctx.moveTo(cx - hw, y);
      ctx.lineTo(cx + hw, y);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(45, 212, 191, 0.62)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 68);
    ctx.lineTo(cx - 17, cy - 45);
    ctx.lineTo(cx + 17, cy - 45);
    ctx.closePath();
    ctx.fill();
  } else if (themeId === 'ocean') {
    // Trident Royal de Poséidon + Cercle des Abysses
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.48)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 68, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(153, 246, 228, 0.36)';
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.72)';
    ctx.lineWidth = 2.6;
    // Hampe centrale
    ctx.beginPath();
    ctx.moveTo(cx, cy - 72);
    ctx.lineTo(cx, cy + 62);
    ctx.stroke();
    // Pointe centrale
    ctx.beginPath();
    ctx.moveTo(cx, cy - 82);
    ctx.lineTo(cx - 10, cy - 62);
    ctx.lineTo(cx + 10, cy - 62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Dents latérales courbées
    ctx.beginPath();
    ctx.moveTo(cx - 38, cy - 64);
    ctx.quadraticCurveTo(cx - 42, cy - 16, cx, cy - 18);
    ctx.quadraticCurveTo(cx + 42, cy - 16, cx + 38, cy - 64);
    ctx.stroke();
    // Pointes gauche/droite
    for (const dir of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(cx + dir * 38, cy - 74);
      ctx.lineTo(cx + dir * 46, cy - 56);
      ctx.lineTo(cx + dir * 30, cy - 56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (themeId === 'red-horror') {
    // Crâne Gothique & Dagues Croisées
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.42)';
    ctx.lineWidth = 3;
    for (const dir of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(cx - dir * 56, cy - 52);
      ctx.lineTo(cx + dir * 56, cy + 52);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(153, 27, 27, 0.5)';
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy - 14, 38, Math.PI * 0.88, Math.PI * 2.12);
    ctx.lineTo(cx + 22, cy + 36);
    ctx.lineTo(cx - 22, cy + 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Orbites et nez sombres
    ctx.fillStyle = 'rgba(12, 3, 5, 0.9)';
    ctx.beginPath();
    ctx.ellipse(cx - 14, cy - 12, 10, 8, 0.18, 0, Math.PI * 2);
    ctx.ellipse(cx + 14, cy - 12, 10, 8, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 2);
    ctx.lineTo(cx - 6, cy + 12);
    ctx.lineTo(cx + 6, cy + 12);
    ctx.closePath();
    ctx.fill();
    for (const dx of [-10, 0, 10]) {
      ctx.fillRect(cx + dx - 2, cy + 22, 4, 12);
    }
  } else if (themeId === 'basketball') {
    // Panier de Basket (Panneau + Arceau + Filet) + Ballon de Basket
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.62)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(cx - 62, cy - 86, 124, 72, 6);
    ctx.fill();
    ctx.stroke();
    // Carré intérieur du panneau
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.72)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 22, cy - 52, 44, 30);

    // Filet blanc en losanges
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.56)';
    ctx.lineWidth = 1.5;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 8, cy - 18);
      ctx.lineTo(cx + i * 5, cy + 16);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy - 6);
    ctx.lineTo(cx + 22, cy - 6);
    ctx.moveTo(cx - 17, cy + 6);
    ctx.lineTo(cx + 17, cy + 6);
    ctx.stroke();

    // Arceau orange vif
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.85)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 18, 28, 8, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Gros Ballon de Basket juste sous le panier
    const ballY = cy + 44;
    ctx.fillStyle = 'rgba(234, 88, 12, 0.55)';
    ctx.strokeStyle = 'rgba(254, 215, 170, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, ballY, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.62)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 34, ballY);
    ctx.lineTo(cx + 34, ballY);
    ctx.moveTo(cx, ballY - 34);
    ctx.lineTo(cx, ballY + 34);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - 26, ballY, 20, -1.05, 1.05);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 26, ballY, 20, Math.PI - 1.05, Math.PI + 1.05);
    ctx.stroke();
  } else if (themeId === 'black-hole') {
    // Disque d'accrétion cosmique + horizon des événements noir absolu
    const bhGlow = ctx.createRadialGradient(cx, cy - 6, 18, cx, cy - 6, 115);
    bhGlow.addColorStop(0, 'rgba(2, 1, 8, 0.96)');
    bhGlow.addColorStop(0.32, 'rgba(251, 191, 36, 0.42)');
    bhGlow.addColorStop(0.62, 'rgba(168, 85, 247, 0.28)');
    bhGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = bhGlow;
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 115, 0, Math.PI * 2);
    ctx.fill();

    // Anneaux d'accrétion inclinés
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.56)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 6, 98, 34, -0.26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.48)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 6, 116, 46, -0.26, 0, Math.PI * 2);
    ctx.stroke();

    // Cœur noir & anneau de photons
    ctx.fillStyle = '#020107';
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (themeId === 'ice') {
    // Grand Cristal / Flocon de Neige Symétrique à 6 Branches
    const iceGlow = ctx.createRadialGradient(cx, cy - 8, 8, cx, cy - 8, 90);
    iceGlow.addColorStop(0, 'rgba(186, 230, 253, 0.28)');
    iceGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = iceGlow;
    ctx.beginPath();
    ctx.arc(cx, cy - 8, 90, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.62)';
    ctx.lineWidth = 2.8;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const ex = cx + Math.cos(a) * 76;
      const ey = cy - 8 + Math.sin(a) * 76;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 8);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      for (const dist of [38, 58]) {
        const bx = cx + Math.cos(a) * dist;
        const by = cy - 8 + Math.sin(a) * dist;
        const arm = dist === 38 ? 20 : 14;
        ctx.beginPath();
        ctx.moveTo(bx + Math.cos(a + 0.72) * arm, by + Math.sin(a + 0.72) * arm);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + Math.cos(a - 0.72) * arm, by + Math.sin(a - 0.72) * arm);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const px = cx + Math.cos(a) * 18;
      const py = cy - 8 + Math.sin(a) * 18;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (themeId === 'france') {
    // Grande Tour Eiffel Dorée & Halo Tricolore
    const eiffelGrad = ctx.createLinearGradient(cx, cy - 95, cx, cy + 72);
    eiffelGrad.addColorStop(0, 'rgba(254, 240, 138, 0.68)');
    eiffelGrad.addColorStop(0.55, 'rgba(245, 158, 11, 0.48)');
    eiffelGrad.addColorStop(1, 'rgba(180, 83, 9, 0.42)');
    ctx.fillStyle = eiffelGrad;
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
    ctx.lineWidth = 2;

    // Structure principale de la Tour Eiffel
    ctx.beginPath();
    ctx.moveTo(cx, cy - 96);
    ctx.lineTo(cx + 4, cy - 72);
    ctx.quadraticCurveTo(cx + 12, cy - 18, cx + 52, cy + 68);
    ctx.lineTo(cx + 28, cy + 68);
    ctx.quadraticCurveTo(cx + 22, cy + 32, cx, cy + 30);
    ctx.quadraticCurveTo(cx - 22, cy + 32, cx - 28, cy + 68);
    ctx.lineTo(cx - 52, cy + 68);
    ctx.quadraticCurveTo(cx - 12, cy - 18, cx - 4, cy - 72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 1er et 2e étages + croisillons
    ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
    ctx.fillRect(cx - 26, cy + 12, 52, 6);
    ctx.fillRect(cx - 14, cy - 26, 28, 5);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.58)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy + 12);
    ctx.lineTo(cx + 10, cy - 22);
    ctx.moveTo(cx + 18, cy + 12);
    ctx.lineTo(cx - 10, cy - 22);
    ctx.stroke();

    // Phare doré au sommet de la Tour Eiffel
    const beaconAlpha = 0.45 + 0.25 * Math.sin(elapsed * 3);
    ctx.fillStyle = `rgba(254, 240, 138, ${beaconAlpha})`;
    ctx.beginPath();
    ctx.arc(cx, cy - 98, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (themeId === 'ninja') {
    // Katanas croisés + Grand Shuriken Acier & Écarlate
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.56)';
    ctx.lineWidth = 4.2;
    for (const dir of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(cx - dir * 72, cy - 68);
      ctx.lineTo(cx + dir * 72, cy + 68);
      ctx.stroke();
      // Garde (tsuba)
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + dir * 42 - 9, cy + 42 + 9);
      ctx.lineTo(cx + dir * 42 + 9, cy + 42 - 9);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.56)';
      ctx.lineWidth = 4.2;
    }

    // Grand Shuriken à 4 lames
    ctx.fillStyle = 'rgba(220, 38, 38, 0.42)';
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 - Math.PI / 8;
      const r = i % 2 === 0 ? 64 : 22;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = theme.surfaceColor;
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (themeId === 'volcano') {
    // Volcan en Éruption + Cratère Magma + Coulée de Lave
    const eruptGlow = ctx.createRadialGradient(cx, cy - 48, 6, cx, cy - 48, 62);
    eruptGlow.addColorStop(0, 'rgba(254, 240, 138, 0.65)');
    eruptGlow.addColorStop(0.5, 'rgba(249, 115, 22, 0.35)');
    eruptGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = eruptGlow;
    ctx.beginPath();
    ctx.arc(cx, cy - 48, 62, 0, Math.PI * 2);
    ctx.fill();

    // Cône volcanique basaltique
    ctx.fillStyle = 'rgba(28, 12, 8, 0.78)';
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.68)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy - 40);
    ctx.lineTo(cx + 26, cy - 40);
    ctx.quadraticCurveTo(cx + 48, cy + 12, cx + 92, cy + 64);
    ctx.lineTo(cx - 92, cy + 64);
    ctx.quadraticCurveTo(cx - 48, cy + 12, cx - 26, cy - 40);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bouche du cratère & coulée de lave sinueuse
    ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 40, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(249, 115, 22, 0.78)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 36);
    ctx.quadraticCurveTo(cx - 14, cy - 6, cx + 6, cy + 24);
    ctx.quadraticCurveTo(cx + 18, cy + 44, cx - 4, cy + 62);
    ctx.stroke();

    // Étincelles d'éruption au-dessus du cratère
    ctx.fillStyle = 'rgba(254, 240, 138, 0.72)';
    for (const [sx, sy, sr] of [
      [cx - 16, cy - 62, 3],
      [cx + 4, cy - 78, 3.6],
      [cx + 22, cy - 58, 2.8],
      [cx - 6, cy - 92, 2.4],
    ] as const) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (themeId === 'roller-dance') {
    // Boule à facettes disco + Grand Patin à Roulette (Roller Quad) Rétro
    ctx.fillStyle = 'rgba(248, 250, 252, 0.35)';
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy - 74, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Bottine du roller
    ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.76)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 38, cy - 38);
    ctx.lineTo(cx - 2, cy - 38);
    ctx.lineTo(cx + 4, cy - 2);
    ctx.quadraticCurveTo(cx + 48, cy - 2, cx + 52, cy + 20);
    ctx.lineTo(cx - 42, cy + 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lacets & bande rétro
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = 1.8;
    for (const ly of [-26, -16, -6]) {
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy + ly);
      ctx.lineTo(cx + 4, cy + ly);
      ctx.stroke();
    }

    // Platine & frein avant (toe-stop)
    ctx.fillStyle = 'rgba(203, 213, 225, 0.7)';
    ctx.fillRect(cx - 44, cy + 20, 96, 8);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.beginPath();
    ctx.arc(cx + 50, cy + 32, 6, 0, Math.PI * 2);
    ctx.fill();

    // 4 roues turquoise & rose fluo
    for (const [wx, wcol] of [
      [cx - 30, 'rgba(45, 212, 191, 0.82)'],
      [cx - 8, 'rgba(244, 114, 182, 0.82)'],
      [cx + 14, 'rgba(45, 212, 191, 0.82)'],
      [cx + 36, 'rgba(244, 114, 182, 0.82)'],
    ] as const) {
      ctx.fillStyle = wcol;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(wx, cy + 38, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(wx, cy + 38, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (themeId === 'penguin') {
    // Grand Pingouin d'Arcade avec Bonnet d'Hiver & Écharpe Or
    // Corps & bras
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, 42, 50, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tête
    ctx.beginPath();
    ctx.arc(cx, cy - 36, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Ventre blanc
    ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 16, 28, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    // Bonnet or & pompon
    ctx.fillStyle = 'rgba(245, 158, 11, 0.8)';
    ctx.beginPath();
    ctx.arc(cx, cy - 48, 25, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
    ctx.beginPath();
    ctx.arc(cx, cy - 76, 7, 0, Math.PI * 2);
    ctx.fill();
    // Écharpe dorée
    ctx.fillStyle = 'rgba(245, 158, 11, 0.84)';
    ctx.beginPath();
    ctx.roundRect(cx - 28, cy - 16, 56, 12, 5);
    ctx.fill();
    ctx.fillRect(cx + 12, cy - 6, 11, 24);
    // Yeux & bec orange
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx - 10, cy - 38, 4.5, 0, Math.PI * 2);
    ctx.arc(cx + 10, cy - 38, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 28);
    ctx.lineTo(cx + 8, cy - 28);
    ctx.lineTo(cx, cy - 18);
    ctx.closePath();
    ctx.fill();
    // Pieds orange
    ctx.beginPath();
    ctx.ellipse(cx - 18, cy + 60, 12, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 18, cy + 60, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawThemedPlayfieldBackdrop(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  multiballActive: boolean,
  bumperSurgeTimer: number,
  multiplier = 1,
): void {
  const { themeId, theme, elapsed } = dctx;

  // 1. Surface laquée 2.5D propre & riche (ou illustration Nano Banana sur mesure si disponible)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, PLAYFIELD_HEIGHT);
  bgGrad.addColorStop(0, theme.surfaceColor);
  bgGrad.addColorStop(0.48, theme.surfaceSecondary);
  bgGrad.addColorStop(1, theme.surfaceColor);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, PLAYFIELD_WIDTH, PLAYFIELD_HEIGHT);

  const backdropImg = getThemeBackdropImage(themeId);
  if (backdropImg) {
    const imgRatio = backdropImg.naturalWidth / Math.max(1, backdropImg.naturalHeight);
    const canvasRatio = PLAYFIELD_WIDTH / PLAYFIELD_HEIGHT;
    let sx = 0;
    let sy = 0;
    let sw = backdropImg.naturalWidth;
    let sh = backdropImg.naturalHeight;
    if (imgRatio > canvasRatio) {
      sw = backdropImg.naturalHeight * canvasRatio;
      sx = (backdropImg.naturalWidth - sw) * 0.5;
    } else {
      sh = backdropImg.naturalWidth / canvasRatio;
      sy = (backdropImg.naturalHeight - sh) * 0.5;
    }
    ctx.drawImage(backdropImg, sx, sy, sw, sh, 0, 0, PLAYFIELD_WIDTH, PLAYFIELD_HEIGHT);

    // Voile de contraste calibré pour garder la bille chromée, les murs et les inserts ultra lisibles
    const scrimGrad = ctx.createRadialGradient(222, 360, 40, 222, 380, 420);
    scrimGrad.addColorStop(0, 'rgba(5, 8, 16, 0.18)');
    scrimGrad.addColorStop(0.68, 'rgba(5, 8, 16, 0.30)');
    scrimGrad.addColorStop(1, 'rgba(3, 5, 10, 0.54)');
    ctx.fillStyle = scrimGrad;
    ctx.fillRect(0, 0, PLAYFIELD_WIDTH, PLAYFIELD_HEIGHT);
  } else {
    // Projecteur zénithal subtil sur le plateau verni
    const spotGrad = ctx.createRadialGradient(222, 330, 30, 222, 350, 340);
    spotGrad.addColorStop(0, `${theme.accentColor}1C`);
    spotGrad.addColorStop(0.55, `${theme.railColor}0C`);
    spotGrad.addColorStop(1, 'rgba(3, 5, 10, 0.45)');
    ctx.fillStyle = spotGrad;
    ctx.fillRect(0, 0, PLAYFIELD_WIDTH, PLAYFIELD_HEIGHT);
  }

  // 2. Sérigraphie plate propre sur le plateau (affichée si aucune illustration Nano Banana chargée)
  ctx.save();
  if (!backdropImg) {
  if (themeId === 'neon') {
    // Grille synthwave épurée et nette + arcs de piste néon plats sur le plateau
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.1)';
    ctx.lineWidth = 1;
    for (let y = 140; y <= 680; y += 36) {
      ctx.beginPath();
      ctx.moveTo(24, y);
      ctx.lineTo(412, y);
      ctx.stroke();
    }
    for (let x = 44; x <= 400; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, 140);
      ctx.lineTo(x, 680);
      ctx.stroke();
    }
    // Bandes de piste néon vers le haut
    ctx.strokeStyle = 'rgba(236, 72, 153, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(222, 560, 128, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.26)';
    ctx.beginPath();
    ctx.arc(222, 560, 114, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (themeId === 'desert') {
    // Motifs géométriques dorés gravés à plat dans le bois/grès verni
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(32, 152, 372, 520);
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.14)';
    ctx.strokeRect(38, 158, 360, 508);

    // Rosace solaire centrée à plat sous les inserts
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.2)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(222, 558, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(222, 558, 90, 0, Math.PI * 2);
    ctx.stroke();
    for (let r = 0; r < 16; r++) {
      const a = (r * Math.PI * 2) / 16;
      ctx.beginPath();
      ctx.moveTo(222 + Math.cos(a) * 72, 558 + Math.sin(a) * 72);
      ctx.lineTo(222 + Math.cos(a) * 90, 558 + Math.sin(a) * 90);
      ctx.stroke();
    }
  } else if (themeId === 'ocean') {
    // Cercles de sonar fins et ondes aquatiques subtiles gravées à plat
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.15)';
    ctx.lineWidth = 1.2;
    for (const r of [42, 74, 108, 144]) {
      ctx.beginPath();
      ctx.arc(222, 558, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(153, 246, 228, 0.08)';
    ctx.beginPath();
    ctx.moveTo(222, 410);
    ctx.lineTo(222, 680);
    ctx.moveTo(74, 558);
    ctx.lineTo(370, 558);
    ctx.stroke();
  } else if (themeId === 'basketball') {
    // Parquet verni plat + lignes de terrain de basket (cercle central & raquette)
    for (let x = 24, idx = 0; x <= 400; x += 28, idx++) {
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(255, 220, 175, 0.045)' : 'rgba(40, 18, 5, 0.07)';
      ctx.fillRect(x, 40, 28, 700);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.17)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(32, 152, 372, 520);

    // Raquette peinte au-dessus des batteurs
    ctx.fillStyle = 'rgba(234, 88, 12, 0.18)';
    ctx.fillRect(166, 514, 112, 146);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.strokeRect(166, 514, 112, 146);
    ctx.beginPath();
    ctx.arc(222, 514, 56, Math.PI, 0);
    ctx.stroke();
    // Arc à 3 points
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.26)';
    ctx.beginPath();
    ctx.arc(222, 588, 116, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  } else if (themeId === 'black-hole') {
    // Champ stellaire discret + grille spatio-temporelle subtile
    for (let i = 0; i < 28; i++) {
      const sx = 36 + ((i * 73) % 370);
      const sy = 64 + ((i * 137) % 630);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(251, 191, 36, 0.35)' : 'rgba(216, 180, 254, 0.32)';
      ctx.beginPath();
      ctx.arc(sx, sy, i % 4 === 0 ? 1.5 : 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.1)';
    ctx.lineWidth = 1;
    for (let y = 160; y <= 660; y += 44) {
      ctx.beginPath();
      ctx.moveTo(32, y);
      ctx.lineTo(404, y);
      ctx.stroke();
    }
  } else if (themeId === 'ice') {
    // Cadre givré & éclats polaires autour des inserts
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(32, 152, 372, 520);
    ctx.beginPath();
    ctx.arc(222, 558, 86, 0, Math.PI * 2);
    ctx.stroke();
  } else if (themeId === 'france') {
    // Cadre parisien doré & arche tricolore bleu-blanc-rouge à plat
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(32, 152, 372, 520);
    ctx.strokeRect(38, 158, 360, 508);

    const tricolore: Array<[number, string]> = [
      [118, 'rgba(59, 130, 246, 0.26)'],
      [108, 'rgba(248, 250, 252, 0.26)'],
      [98, 'rgba(220, 38, 38, 0.26)'],
    ];
    ctx.lineWidth = 5;
    for (const [rad, col] of tricolore) {
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.arc(222, 558, rad, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  } else if (themeId === 'ninja') {
    // Cadre shoji sobre
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.12)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(32, 152, 372, 520);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.18)';
    ctx.beginPath();
    ctx.arc(222, 558, 72, 0, Math.PI * 2);
    ctx.stroke();
  } else if (themeId === 'volcano') {
    // Veines de magma radiales dans le basalte
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(222, 558, 66, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.2;
      ctx.beginPath();
      ctx.moveTo(222 + Math.cos(a) * 44, 558 + Math.sin(a) * 44);
      ctx.lineTo(222 + Math.cos(a + 0.12) * 86, 558 + Math.sin(a + 0.12) * 86);
      ctx.lineTo(222 + Math.cos(a - 0.08) * 124, 558 + Math.sin(a - 0.08) * 124);
      ctx.stroke();
    }
  } else if (themeId === 'roller-dance') {
    // Piste roller disco rétro à lattes + ruban arc-en-ciel 80s
    for (let x = 24, idx = 0; x <= 400; x += 30, idx++) {
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(251, 191, 36, 0.04)' : 'rgba(15, 8, 22, 0.08)';
      ctx.fillRect(x, 40, 30, 700);
    }

    const discoBands: Array<[number, string]> = [
      [124, 'rgba(244, 114, 182, 0.28)'],
      [114, 'rgba(251, 191, 36, 0.26)'],
      [104, 'rgba(45, 212, 191, 0.28)'],
    ];
    ctx.lineWidth = 5;
    for (const [rad, col] of discoBands) {
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.arc(222, 558, rad, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
  } else if (themeId === 'penguin') {
    // Patinoire polaire banquise + fanions d'hiver
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.2)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(30, 148, 376, 528, 36);
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const fx = 96 + i * 44;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(245, 158, 11, 0.22)' : 'rgba(248, 250, 252, 0.2)';
      ctx.beginPath();
      ctx.moveTo(fx, 154);
      ctx.lineTo(fx + 22, 154);
      ctx.lineTo(fx + 11, 170);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // Red Horror : Filière gothique sobre + sceau écarlate gravé à plat
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.14)';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(32, 152, 372, 520);

    ctx.strokeStyle = 'rgba(239, 68, 68, 0.22)';
    ctx.beginPath();
    ctx.arc(222, 558, 76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(222, 558, 66, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i <= 5; i++) {
      const idx = (i * 2) % 5;
      const a = -Math.PI / 2 + (idx * Math.PI * 2) / 5;
      const px = 222 + Math.cos(a) * 65;
      const py = 558 + Math.sin(a) * 65;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Symbole central grand format propre à chaque thème (Tour Eiffel, Volcan, Roller, Panier, Pingouin...)
  drawThemeCenterSymbol(ctx, themeId, theme, elapsed);
  }

  // 3. Inserts rétro-éclairés Pro incrustés au centre du plateau (Multiplicateurs 2X..6X + Chevrons)
  const multValues = [2, 3, 4, 5, 6];
  for (let idx = 0; idx < multValues.length; idx++) {
    const val = multValues[idx];
    const angle = -Math.PI * 0.78 + (idx / 4) * (Math.PI * 0.56);
    const ix = 222 + Math.cos(angle) * 58;
    const iy = 562 + Math.sin(angle) * 58;
    const lit = multiplier >= val;

    ctx.fillStyle = lit ? theme.accentColor : 'rgba(6, 9, 16, 0.72)';
    ctx.strokeStyle = lit ? '#FFFFFF' : `${theme.railColor}66`;
    ctx.lineWidth = lit ? 1.5 : 1.1;
    if (lit) {
      ctx.shadowColor = theme.accentColor;
      ctx.shadowBlur = 10;
    }
    ctx.beginPath();
    ctx.arc(ix, iy, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = lit ? '#090D16' : 'rgba(226, 232, 240, 0.45)';
    ctx.font = '700 7.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${val}X`, ix, iy + 0.5);
  }

  // Flèches de tir centrales incrustées
  for (let c = 0; c < 3; c++) {
    const cy = 472 - c * 24;
    const pulse = multiballActive && Math.floor(elapsed * 5 + c) % 2 === 0;
    ctx.fillStyle = pulse ? '#FDE047' : `${theme.accentColor}26`;
    ctx.strokeStyle = pulse ? '#FEF08A' : `${theme.accentColor}66`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(222, cy - 8);
    ctx.lineTo(234, cy + 5);
    ctx.lineTo(222, cy + 2);
    ctx.lineTo(210, cy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // 4. Cadre intérieur 2.5D du caisson (ombre portée interne douce sur les bords)
  ctx.save();
  const leftEdge = ctx.createLinearGradient(0, 0, 22, 0);
  leftEdge.addColorStop(0, 'rgba(0,0,0,0.68)');
  leftEdge.addColorStop(1, 'transparent');
  ctx.fillStyle = leftEdge;
  ctx.fillRect(0, 0, 22, PLAYFIELD_HEIGHT);

  const rightEdge = ctx.createLinearGradient(PLAYFIELD_WIDTH, 0, PLAYFIELD_WIDTH - 22, 0);
  rightEdge.addColorStop(0, 'rgba(0,0,0,0.68)');
  rightEdge.addColorStop(1, 'transparent');
  ctx.fillStyle = rightEdge;
  ctx.fillRect(PLAYFIELD_WIDTH - 22, 0, 22, PLAYFIELD_HEIGHT);

  const topEdge = ctx.createLinearGradient(0, 0, 0, 26);
  topEdge.addColorStop(0, 'rgba(0,0,0,0.72)');
  topEdge.addColorStop(1, 'transparent');
  ctx.fillStyle = topEdge;
  ctx.fillRect(0, 0, PLAYFIELD_WIDTH, 26);
  ctx.restore();

  // 5. Halo d'état de jeu (Multibille / Surtension)
  if (multiballActive || bumperSurgeTimer > 0) {
    const pulseGlow = ctx.createRadialGradient(225, 290, 16, 225, 290, 210);
    pulseGlow.addColorStop(
      0,
      multiballActive ? 'rgba(251, 191, 36, 0.22)' : 'rgba(56, 189, 248, 0.2)',
    );
    pulseGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = pulseGlow;
    ctx.fillRect(20, 80, 396, 400);
  }

  // 6. Couloir de lancement encastré 2.5D
  ctx.save();
  ctx.fillStyle = 'rgba(4, 7, 13, 0.72)';
  ctx.fillRect(417, 198, 44, 564);
  ctx.strokeStyle = `${theme.railColor}33`;
  ctx.lineWidth = 1;
  for (let tickY = 250; tickY <= 700; tickY += 36) {
    const isMajor = (tickY - 250) % 72 === 0;
    ctx.beginPath();
    ctx.moveTo(422, tickY);
    ctx.lineTo(isMajor ? 434 : 428, tickY);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawThemedApronAndOutlanes(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  outlanesEnabled: boolean,
  kickbackLit: boolean,
): void {
  const { themeId, theme, elapsed } = dctx;
  ctx.save();

  // Ombre portée du tablier 2.5D
  ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
  ctx.beginPath();
  ctx.moveTo(20, 694);
  ctx.lineTo(130, 766);
  ctx.lineTo(20, 766);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(416, 694);
  ctx.lineTo(314, 766);
  ctx.lineTo(416, 766);
  ctx.closePath();
  ctx.fill();

  // Plaque métallique laquée 2.5D
  const apronGradL = ctx.createLinearGradient(20, 698, 126, 766);
  apronGradL.addColorStop(0, getThemeSkirtColor(themeId));
  apronGradL.addColorStop(1, getThemeCoreDarkColor(themeId));
  ctx.fillStyle = apronGradL;
  ctx.strokeStyle = theme.railColor;
  ctx.lineWidth = 1.8;

  ctx.beginPath();
  ctx.moveTo(20, 698);
  ctx.lineTo(126, 766);
  ctx.lineTo(20, 766);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(416, 698);
  ctx.lineTo(318, 766);
  ctx.lineTo(416, 766);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Liseré accent & rivets sur le tablier
  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(26, 712);
  ctx.lineTo(108, 761);
  ctx.moveTo(410, 712);
  ctx.lineTo(336, 761);
  ctx.stroke();

  drawMachinedBolt(ctx, 30, 756, 2.4, themeId);
  drawMachinedBolt(ctx, 406, 756, 2.4, themeId);
  ctx.restore();

  if (outlanesEnabled) {
    ctx.save();
    ctx.fillStyle = `${theme.accentColor}14`;
    ctx.fillRect(21, 540, 36, 155);
    ctx.fillRect(379, 540, 36, 155);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.36)';
    ctx.font = '700 7px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('OUT', 39, 608);
    ctx.fillText('OUT', 397, 608);

    if (kickbackLit) {
      const blink = 0.65 + 0.35 * Math.sin(elapsed * 8);
      ctx.fillStyle = `rgba(52, 211, 153, ${0.32 * blink})`;
      ctx.fillRect(22, 646, 35, 36);
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(26, 672);
      ctx.lineTo(39, 654);
      ctx.lineTo(52, 672);
      ctx.stroke();
      ctx.fillStyle = '#6EE7B7';
      ctx.font = '700 7px "JetBrains Mono", monospace';
      ctx.fillText('KICK', 39, 684);
    }
    ctx.restore();
  }
}

export function drawThemedCabinetWalls(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  segments: Array<{ x1: number; y1: number; x2: number; y2: number }>,
  anyGateClosed: boolean,
  customWalls: PinballTableData['walls'],
): void {
  const { themeId, theme } = dctx;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Passe 1 : Ombre portée douce 2.5D
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.58)';
  ctx.lineWidth = 9.5;
  for (const seg of segments) {
    ctx.beginPath();
    ctx.moveTo(seg.x1 + 1.5, seg.y1 + 4.5);
    ctx.lineTo(seg.x2 + 1.5, seg.y2 + 4.5);
    ctx.stroke();
  }
  for (const w of customWalls) {
    traceWallPath(ctx, w, 1.5, 4.5);
    ctx.stroke();
  }

  // Passe 2 : Flanc d'épaisseur 2.5D
  ctx.strokeStyle = getThemeSkirtColor(themeId);
  ctx.lineWidth = 7.4;
  for (const seg of segments) {
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1 + 2.2);
    ctx.lineTo(seg.x2, seg.y2 + 2.2);
    ctx.stroke();
  }
  for (const w of customWalls) {
    traceWallPath(ctx, w, 0, 2.2);
    ctx.stroke();
  }

  // Passe 3 : Rail supérieur poli
  ctx.strokeStyle = themeId === 'red-horror' ? '#B91C1C' : theme.railColor;
  ctx.lineWidth = 4.6;
  for (const seg of segments) {
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();
  }
  for (const w of customWalls) {
    traceWallPath(ctx, w, 0, 0);
    ctx.stroke();
  }

  // Passe 4 : Reflet spéculaire net
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.lineWidth = 1.3;
  for (const seg of segments) {
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1 - 1.1);
    ctx.lineTo(seg.x2, seg.y2 - 1.1);
    ctx.stroke();
  }
  for (const w of customWalls) {
    traceWallPath(ctx, w, 0, -1.1);
    ctx.stroke();
  }

  // Plots de fixation 2.5D sur chaque point des murs personnalisés
  for (const w of customWalls) {
    for (const pt of getWallPoints(w)) {
      drawMachinedBolt(ctx, pt.x, pt.y, 3.2, themeId);
    }
  }

  // Porte à sens unique du lanceur
  ctx.strokeStyle = anyGateClosed ? theme.accentColor : 'rgba(226, 232, 240, 0.45)';
  ctx.lineWidth = 2.6;
  ctx.setLineDash(anyGateClosed ? [] : [4, 4]);
  ctx.beginPath();
  ctx.moveTo(416, 196);
  ctx.lineTo(444, 138);
  ctx.stroke();
  ctx.restore();
}

export function drawThemedPost(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  x: number,
  y: number,
  radius: number,
  isOutlanePost: boolean,
): void {
  const { themeId, theme } = dctx;
  const [rubLight, rubDark] = getThemeRubberColor(themeId);
  ctx.save();

  // Ombre 2.5D
  ctx.fillStyle = 'rgba(0, 0, 0, 0.54)';
  ctx.beginPath();
  ctx.ellipse(x + 1.5, y + 4.2, radius + 0.8, radius * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fût cylindrique 2.5D
  ctx.fillStyle = getThemeSkirtColor(themeId);
  ctx.beginPath();
  ctx.arc(x, y + 2.4, radius, 0, Math.PI * 2);
  ctx.fill();

  // Bague caoutchouc + dôme supérieur
  const collarGrad = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
  collarGrad.addColorStop(0, rubLight);
  collarGrad.addColorStop(1, rubDark);
  ctx.fillStyle = collarGrad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isOutlanePost ? theme.accentColor : theme.bumperColor;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.68, 0, Math.PI * 2);
  ctx.fill();

  drawMachinedBolt(ctx, x, y, radius * 0.36, themeId);
  ctx.restore();
}

export function drawThemedLane(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  lane: PinballTableData['lanes'][number],
  lit: boolean,
  flash: number,
  isLocked: boolean,
  isSeqActive: boolean,
  isSkillTarget: boolean,
): void {
  const { themeId, theme, elapsed } = dctx;
  const skillPulse = isSkillTarget && Math.floor(elapsed * 6) % 2 === 0;
  const active = lit || flash > 0.1 || skillPulse || isSeqActive;

  ctx.save();
  if (isLocked) ctx.globalAlpha = 0.42;

  // Mini séparateurs 2.5D chromés à gauche et droite du couloir
  for (const sideX of [lane.x - lane.width / 2 - 4, lane.x + lane.width / 2 + 4]) {
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sideX + 1, lane.y - lane.height * 0.42 + 2.5);
    ctx.lineTo(sideX + 1, lane.y + lane.height * 0.42 + 2.5);
    ctx.stroke();

    ctx.strokeStyle = theme.railColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(sideX, lane.y - lane.height * 0.42);
    ctx.lineTo(sideX, lane.y + lane.height * 0.42);
    ctx.stroke();
  }

  // Insert acrylique rétro-éclairé incrusté dans le bois
  if (active || isSkillTarget) {
    ctx.shadowColor = isSkillTarget ? '#FDE047' : isSeqActive ? '#34D399' : theme.accentColor;
    ctx.shadowBlur = 12;
  }

  const insertGrad = ctx.createRadialGradient(lane.x, lane.y - 2, 1, lane.x, lane.y, lane.width * 0.65);
  if (isSkillTarget) {
    insertGrad.addColorStop(0, skillPulse ? '#FEF08A' : '#78350F');
    insertGrad.addColorStop(1, '#451A03');
  } else if (isSeqActive) {
    insertGrad.addColorStop(0, '#6EE7B7');
    insertGrad.addColorStop(1, '#065F46');
  } else if (active) {
    insertGrad.addColorStop(0, '#FFFFFF');
    insertGrad.addColorStop(0.45, theme.accentColor);
    insertGrad.addColorStop(1, getThemeSkirtColor(themeId));
  } else {
    insertGrad.addColorStop(0, getThemeSkirtColor(themeId));
    insertGrad.addColorStop(1, getThemeCoreDarkColor(themeId));
  }

  ctx.fillStyle = insertGrad;
  ctx.strokeStyle = isSkillTarget
    ? '#FDE047'
    : isSeqActive
      ? '#34D399'
      : active
        ? '#FFFFFF'
        : `${theme.railColor}80`;
  ctx.lineWidth = active || isSkillTarget ? 1.8 : 1.4;
  if (isLocked) ctx.setLineDash([3, 3]);

  ctx.beginPath();
  ctx.roundRect(
    lane.x - lane.width / 2 + 2,
    lane.y - lane.height / 2 + 1,
    lane.width - 4,
    lane.height - 2,
    7,
  );
  ctx.fill();
  ctx.stroke();

  // Reflet verre de l'insert
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.beginPath();
  ctx.roundRect(
    lane.x - lane.width / 2 + 5,
    lane.y - lane.height / 2 + 3,
    lane.width - 10,
    lane.height * 0.35,
    4,
  );
  ctx.fill();

  ctx.fillStyle = active && !isSkillTarget ? '#090D16' : isSkillTarget ? '#FEF08A' : '#E2E8F0';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lane.label, lane.x, lane.y + 1);

  if (isSkillTarget) {
    ctx.font = '700 7px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FDE047';
    ctx.fillText('SKILL', lane.x, lane.y - 20);
  }
  ctx.restore();
}

export function drawThemedScoop(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  sc: NonNullable<PinballTableData['scoops']>[number],
  flash: number,
  isLocked: boolean,
  isSeqActive: boolean,
): void {
  const { themeId, theme } = dctx;
  const active = flash > 0.1;
  ctx.save();
  if (isLocked) ctx.globalAlpha = 0.45;

  // Collerette métallique encastrée 2.5D autour du trou
  const rimGrad = ctx.createLinearGradient(
    sc.x - sc.radius - 4,
    sc.y - sc.radius - 4,
    sc.x + sc.radius + 4,
    sc.y + sc.radius + 4,
  );
  rimGrad.addColorStop(0, '#F8FAFC');
  rimGrad.addColorStop(0.5, theme.railColor);
  rimGrad.addColorStop(1, getThemeSkirtColor(themeId));

  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(sc.x, sc.y, sc.radius + 4, 0, Math.PI * 2);
  ctx.fill();

  // Puits conique 2.5D creusé
  const pitGrad = ctx.createRadialGradient(sc.x + 2, sc.y + 3, 1, sc.x, sc.y, sc.radius);
  pitGrad.addColorStop(0, '#010205');
  pitGrad.addColorStop(0.72, getThemeCoreDarkColor(themeId));
  pitGrad.addColorStop(1, getThemeSkirtColor(themeId));

  ctx.fillStyle = pitGrad;
  ctx.strokeStyle = active ? '#FDE047' : isSeqActive ? '#34D399' : theme.accentColor;
  ctx.lineWidth = active || isSeqActive ? 2.6 : 1.8;
  if (isLocked) ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(sc.x, sc.y, sc.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Anneau LED intérieur du trou Lock
  ctx.setLineDash([]);
  ctx.strokeStyle = isSeqActive ? '#6EE7B7' : `${theme.accentColor}AA`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(sc.x, sc.y, sc.radius * 0.56, 0, Math.PI * 2);
  ctx.stroke();

  // Flèche d'éjection incrustée
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 8px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sc.label, sc.x, sc.y + sc.radius + 10);
  ctx.restore();
}

export function drawThemedSpinner(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  sp: NonNullable<PinballTableData['spinners']>[number],
  spinAngle: number,
  spinVel: number,
  burstSpins: number,
  flash: number,
  isLocked: boolean,
  isSeqActive: boolean,
): void {
  const { themeId, theme } = dctx;
  const cosA = Math.cos(spinAngle);
  const isSpinning = spinVel > 0.5;

  ctx.save();
  if (isLocked) ctx.globalAlpha = 0.42;
  ctx.translate(sp.x, sp.y);
  ctx.rotate(sp.angle);

  // Ombre des poteaux
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.beginPath();
  ctx.arc(-sp.width / 2 + 1, 3, 4.2, 0, Math.PI * 2);
  ctx.arc(sp.width / 2 + 1, 3, 4.2, 0, Math.PI * 2);
  ctx.fill();

  drawMachinedBolt(ctx, -sp.width / 2, 0, 4.2, themeId);
  drawMachinedBolt(ctx, sp.width / 2, 0, 4.2, themeId);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-sp.width / 2, 0);
  ctx.lineTo(sp.width / 2, 0);
  ctx.stroke();

  if (isSpinning) {
    ctx.strokeStyle = theme.accentColor;
    ctx.globalAlpha = Math.min(0.85, spinVel / 24);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, sp.width * 0.46, 12, 0, spinAngle, spinAngle + Math.PI * 1.3);
    ctx.stroke();
    ctx.globalAlpha = isLocked ? 0.42 : 1;
  }

  // Pale acrylique/métal 2.5D en rotation
  const thickness = Math.max(2.8, Math.abs(cosA) * 14);
  const offset = Math.sin(spinAngle) * 3.5;
  const bladeGrad = ctx.createLinearGradient(0, -thickness / 2 + offset, 0, thickness / 2 + offset);
  if (flash > 0.1) {
    bladeGrad.addColorStop(0, '#FFFFFF');
    bladeGrad.addColorStop(1, '#FEF08A');
  } else if (isSeqActive) {
    bladeGrad.addColorStop(0, '#A7F3D0');
    bladeGrad.addColorStop(1, '#059669');
  } else if (cosA >= 0) {
    bladeGrad.addColorStop(0, '#FFFFFF');
    bladeGrad.addColorStop(0.45, theme.accentColor);
    bladeGrad.addColorStop(1, getThemeSkirtColor(themeId));
  } else {
    bladeGrad.addColorStop(0, '#F8FAFC');
    bladeGrad.addColorStop(0.5, theme.railColor);
    bladeGrad.addColorStop(1, '#334155');
  }

  ctx.fillStyle = bladeGrad;
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(-sp.width / 2 + 3, -thickness / 2 + offset, sp.width - 6, thickness, 2.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isSeqActive ? '#6EE7B7' : '#F8FAFC';
  ctx.font = '700 8px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    isSpinning && burstSpins > 0 ? `${sp.label} x${burstSpins}` : sp.label,
    0,
    -13,
  );
  ctx.restore();
}

export function drawThemedTarget(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  t: PinballTableData['targets'][number],
  isDown: boolean,
  flash: number,
  isLocked: boolean,
  isSeqActive: boolean,
): void {
  const { themeId, theme } = dctx;
  ctx.save();
  if (isLocked) ctx.globalAlpha = 0.42;
  ctx.translate(t.x, t.y);
  ctx.rotate(t.angle);

  if (isDown) {
    ctx.fillStyle = 'rgba(4, 7, 13, 0.85)';
    ctx.strokeStyle = `${theme.railColor}48`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-t.width / 2, -t.height / 2, t.width, t.height, 3);
    ctx.fill();
    ctx.stroke();
  } else {
    // Ombre portée 2.5D
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath();
    ctx.roundRect(-t.width / 2 + 2.5, -t.height / 2 + 4.5, t.width, t.height, 4);
    ctx.fill();

    // Base verticale extrudée 2.5D
    ctx.fillStyle = getThemeSkirtColor(themeId);
    ctx.beginPath();
    ctx.roundRect(-t.width / 2 + 0.5, -t.height / 2 + 2.5, t.width, t.height, 4);
    ctx.fill();

    // Face supérieure brillante biseautée
    const faceGrad = ctx.createLinearGradient(-t.width / 2, -t.height / 2, t.width / 2, t.height / 2);
    if (flash > 0.1) {
      faceGrad.addColorStop(0, '#FFFFFF');
      faceGrad.addColorStop(1, '#FEF08A');
    } else if (isSeqActive) {
      faceGrad.addColorStop(0, '#A7F3D0');
      faceGrad.addColorStop(1, '#10B981');
    } else {
      faceGrad.addColorStop(0, '#FFFFFF');
      faceGrad.addColorStop(0.28, theme.targetColor);
      faceGrad.addColorStop(1, theme.accentColor);
    }

    ctx.fillStyle = faceGrad;
    ctx.strokeStyle = isSeqActive ? '#A7F3D0' : '#F8FAFC';
    ctx.lineWidth = 1.5;
    if (isLocked) ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.roundRect(-t.width / 2, -t.height / 2, t.width, t.height, 4);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    // Liseré interne lumineux cohérent avec les bumpers
    ctx.fillStyle = getThemeCoreDarkColor(themeId);
    ctx.beginPath();
    ctx.roundRect(-t.width * 0.24, -t.height * 0.32, t.width * 0.48, t.height * 0.64, 2);
    ctx.fill();

    ctx.fillStyle = flash > 0.1 ? '#FFFFFF' : theme.railColor;
    ctx.beginPath();
    ctx.roundRect(-t.width * 0.12, -t.height * 0.22, t.width * 0.24, t.height * 0.44, 1);
    ctx.fill();
  }
  ctx.restore();

  if (t.label) {
    ctx.save();
    ctx.fillStyle = isDown ? 'rgba(148,163,184,0.45)' : '#E2E8F0';
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(t.label, t.x + (t.x < 220 ? -16 : 16), t.y + 3);
    ctx.restore();
  }
}

/**
 * Dessine un Slingshot 2.5D complet (3 plots chromés + bande élastique caoutchouc + plateau acrylique rétro-éclairé).
 */
function drawProSlingshotAssembly(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  vertices: [Pt, Pt, Pt],
  cx: number,
  cy: number,
  flash: number,
  label?: string,
  extraOffsetY = 0,
) {
  const { themeId, theme } = dctx;
  const [rubLight, rubDark] = getThemeRubberColor(themeId);
  const scale = 1 + flash * 0.08;

  // 1. Ombre portée 2.5D
  ctx.fillStyle = 'rgba(0, 0, 0, 0.54)';
  traceRoundedPolygon(ctx, vertices, cx, cy, scale, 7, 2, 5 + extraOffsetY);
  ctx.fill();

  // 2. Flanc vertical extrudé 2.5D
  ctx.fillStyle = getThemeSkirtColor(themeId);
  traceRoundedPolygon(ctx, vertices, cx, cy, scale, 7, 0, 2.5 + extraOffsetY);
  ctx.fill();

  // 3. Bande caoutchouc périphérique tendue autour des 3 plots
  const rubGrad = ctx.createLinearGradient(cx - 25, cy - 25, cx + 25, cy + 25);
  rubGrad.addColorStop(0, flash > 0.1 ? '#FFFFFF' : rubLight);
  rubGrad.addColorStop(1, flash > 0.1 ? '#FDE047' : rubDark);
  ctx.fillStyle = rubGrad;
  traceRoundedPolygon(ctx, vertices, cx, cy, scale, 7, 0, extraOffsetY);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 4. Corps acrylique supérieur coloré biseauté
  const plateGrad = ctx.createLinearGradient(cx - 20, cy - 20, cx + 20, cy + 20);
  if (flash > 0.1) {
    plateGrad.addColorStop(0, '#FFFFFF');
    plateGrad.addColorStop(1, '#FEF08A');
  } else {
    plateGrad.addColorStop(0, theme.accentColor);
    plateGrad.addColorStop(0.55, theme.bumperColor);
    plateGrad.addColorStop(1, getThemeSkirtColor(themeId));
  }
  ctx.fillStyle = plateGrad;
  traceRoundedPolygon(ctx, vertices, cx, cy, scale * 0.84, 5, 0, extraOffsetY);
  ctx.fill();

  // 5. Puits interne rétro-éclairé + liseré brillant
  ctx.fillStyle = getThemeCoreDarkColor(themeId);
  traceRoundedPolygon(ctx, vertices, cx, cy, scale * 0.62, 4, 0, extraOffsetY);
  ctx.fill();

  ctx.fillStyle = flash > 0.1 ? '#FFFFFF' : `${theme.accentColor}CC`;
  traceRoundedPolygon(ctx, vertices, cx, cy, scale * 0.4, 3, 0, extraOffsetY);
  ctx.fill();

  // 6. Plots chromés vissés aux 3 sommets
  for (const v of vertices) {
    const vx = cx + (v.x - cx) * scale * 0.78;
    const vy = cy + (v.y - cy) * scale * 0.78 + extraOffsetY;
    drawMachinedBolt(ctx, vx, vy, 2.7, themeId);
  }

  if (label) {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 2.4;
    ctx.strokeText(label, cx, cy + extraOffsetY + 0.5);
    ctx.fillText(label, cx, cy + extraOffsetY + 0.5);
  }
}

export function drawThemedSlingshot(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  s: PinballTableData['slingshots'][number],
  flash: number,
): void {
  const cx = (s.x1 + s.x2 + s.x3) / 3;
  const cy = (s.y1 + s.y2 + s.y3) / 3;
  ctx.save();
  drawProSlingshotAssembly(
    ctx,
    dctx,
    [
      { x: s.x1, y: s.y1 },
      { x: s.x2, y: s.y2 },
      { x: s.x3, y: s.y3 },
    ],
    cx,
    cy,
    flash,
  );
  ctx.restore();
}

export function drawThemedBumper(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  b: PinballTableData['bumpers'][number],
  poly: Pt[],
  flash: number,
  bumperSurged: boolean,
  bumperSurgeFactor: number,
  isLocked: boolean,
  isSeqActive: boolean,
): void {
  const { themeId, theme } = dctx;
  const shape = b.shape ?? 'round';
  const scale = 1 + flash * 0.14;
  const liftY = -2.5 - flash * 3.5;
  const [rubLight, rubDark] = getThemeRubberColor(themeId);
  const labelText = bumperSurged ? `${bumperSurgeFactor}x` : b.label;

  ctx.save();
  if (isLocked) ctx.globalAlpha = 0.42;

  if (shape === 'round') {
    ctx.translate(b.x, b.y);
    ctx.scale(scale, scale);

    if (flash > 0.05) {
      ctx.strokeStyle = `${theme.accentColor}`;
      ctx.globalAlpha = flash * 0.85;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, liftY, b.radius + (1 - flash) * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = isLocked ? 0.42 : 1;
    }

    // Ombre portée au sol
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath();
    ctx.ellipse(2, 5.5, b.radius + 1.5, b.radius * 0.94, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fût 2.5D vertical
    ctx.fillStyle = getThemeSkirtColor(themeId);
    ctx.beginPath();
    ctx.arc(0, 2.5, b.radius, 0, Math.PI * 2);
    ctx.fill();

    if (bumperSurged || isSeqActive) {
      ctx.strokeStyle = isSeqActive ? '#34D399' : '#38BDF8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, liftY, b.radius + 4.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (isLocked) {
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, liftY, b.radius + 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.translate(0, liftY);

    // Bague extérieure caoutchouc/métal biseautée (identique aux batteurs et carrés/triangles)
    const rimGrad = ctx.createRadialGradient(-b.radius * 0.28, -b.radius * 0.28, 2, 0, 0, b.radius);
    rimGrad.addColorStop(0, '#FFFFFF');
    rimGrad.addColorStop(0.58, flash > 0.1 ? '#FEF08A' : rubLight);
    rimGrad.addColorStop(1, rubDark);
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Gorge sombre interne
    ctx.fillStyle = getThemeCoreDarkColor(themeId);
    ctx.beginPath();
    ctx.arc(0, 0, b.radius * 0.76, 0, Math.PI * 2);
    ctx.fill();

    // Dôme acrylique rétro-éclairé
    const capGrad = ctx.createRadialGradient(-b.radius * 0.2, -b.radius * 0.22, 1, 0, 0, b.radius * 0.62);
    capGrad.addColorStop(0, '#FFFFFF');
    capGrad.addColorStop(
      0.38,
      flash > 0.1 ? '#FEF08A' : bumperSurged ? '#38BDF8' : theme.accentColor,
    );
    capGrad.addColorStop(0.82, bumperSurged ? '#0284C7' : theme.bumperColor);
    capGrad.addColorStop(1, getThemeSkirtColor(themeId));
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.arc(0, 0, b.radius * 0.62, 0, Math.PI * 2);
    ctx.fill();

    // Motif discret propre au thème sur le dôme
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    if (themeId === 'neon') {
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * 0.38, 0, Math.PI * 2);
      ctx.stroke();
    } else if (themeId === 'desert') {
      for (let a = 0; a < 6; a++) {
        const ang = (a * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * b.radius * 0.36, Math.sin(ang) * b.radius * 0.36);
        ctx.lineTo(Math.cos(ang) * b.radius * 0.58, Math.sin(ang) * b.radius * 0.58);
        ctx.stroke();
      }
    } else if (themeId === 'ocean') {
      ctx.beginPath();
      ctx.arc(-b.radius * 0.12, -b.radius * 0.14, b.radius * 0.22, 0.2, Math.PI * 1.1);
      ctx.stroke();
    } else if (themeId === 'basketball') {
      // Rainures caractéristiques du ballon de basket sur le capot
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-b.radius * 0.56, 0);
      ctx.lineTo(b.radius * 0.56, 0);
      ctx.moveTo(0, -b.radius * 0.56);
      ctx.lineTo(0, b.radius * 0.56);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-b.radius * 0.46, 0, b.radius * 0.34, -1.05, 1.05);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.radius * 0.46, 0, b.radius * 0.34, Math.PI - 1.05, Math.PI + 1.05);
      ctx.stroke();
    } else if (themeId === 'black-hole') {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.beginPath();
      ctx.ellipse(0, 0, b.radius * 0.48, b.radius * 0.22, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    } else if (themeId === 'ice') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(-Math.cos(a) * b.radius * 0.46, -Math.sin(a) * b.radius * 0.46);
        ctx.lineTo(Math.cos(a) * b.radius * 0.46, Math.sin(a) * b.radius * 0.46);
        ctx.stroke();
      }
    } else if (themeId === 'france') {
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * 0.36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.65)';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * 0.2, 0, Math.PI * 2);
      ctx.stroke();
    } else if (themeId === 'ninja') {
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.65)';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? b.radius * 0.48 : b.radius * 0.16;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    } else if (themeId === 'volcano') {
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.68)';
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * b.radius * 0.45, Math.sin(a) * b.radius * 0.45);
        ctx.stroke();
      }
    } else if (themeId === 'roller-dance') {
      // Facettes boule à facettes disco
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * 0.34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-b.radius * 0.48, 0);
      ctx.lineTo(b.radius * 0.48, 0);
      ctx.moveTo(0, -b.radius * 0.48);
      ctx.lineTo(0, b.radius * 0.48);
      ctx.stroke();
    } else if (themeId === 'penguin') {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * 0.38, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-b.radius * 0.24, 0);
      ctx.lineTo(b.radius * 0.24, 0);
      ctx.moveTo(0, -b.radius * 0.24);
      ctx.lineTo(0, b.radius * 0.24);
      ctx.stroke();
    }

    // Reflet de verre supérieur
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.ellipse(-b.radius * 0.14, -b.radius * 0.28, b.radius * 0.34, b.radius * 0.16, -0.35, 0, Math.PI * 2);
    ctx.fill();

    if (labelText) {
      ctx.fillStyle = '#090D16';
      ctx.font = '700 8.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, 0, 0.5);
    }
  } else if (shape === 'slingshot' && poly.length >= 3) {
    if (bumperSurged || isSeqActive) {
      ctx.strokeStyle = isSeqActive ? '#34D399' : '#38BDF8';
      ctx.lineWidth = 2.4;
      traceRoundedPolygon(ctx, poly, b.x, b.y, scale * 1.15, 7, 0, liftY);
      ctx.stroke();
    }
    drawProSlingshotAssembly(
      ctx,
      dctx,
      [poly[0], poly[1], poly[2]],
      b.x,
      b.y,
      flash,
      labelText,
      liftY,
    );
  } else {
    // Carré & Triangle : MÊME niveau de finition 2.5D premium (bords arrondis, bague caoutchouc, gorge sombre, dôme brillant, rivets)
    const cornerR = shape === 'square' ? 6.5 : 7;

    if (flash > 0.05) {
      ctx.strokeStyle = theme.accentColor;
      ctx.globalAlpha = flash * 0.8;
      ctx.lineWidth = 2.4;
      traceRoundedPolygon(ctx, poly, b.x, b.y, scale + (1 - flash) * 0.32, cornerR, 0, liftY);
      ctx.stroke();
      ctx.globalAlpha = isLocked ? 0.42 : 1;
    }

    if (bumperSurged || isSeqActive) {
      ctx.strokeStyle = isSeqActive ? '#34D399' : '#38BDF8';
      ctx.lineWidth = 2.4;
      traceRoundedPolygon(ctx, poly, b.x, b.y, scale * 1.15, cornerR, 0, liftY);
      ctx.stroke();
    } else if (isLocked) {
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      traceRoundedPolygon(ctx, poly, b.x, b.y, scale * 1.14, cornerR, 0, liftY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 1. Ombre portée au sol
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    traceRoundedPolygon(ctx, poly, b.x, b.y, scale * 1.03, cornerR, 2, 5.5);
    ctx.fill();

    // 2. Flanc vertical extrudé 2.5D
    ctx.fillStyle = getThemeSkirtColor(themeId);
    traceRoundedPolygon(ctx, poly, b.x, b.y, scale, cornerR, 0, 2.5);
    ctx.fill();

    // 3. Bague extérieure caoutchouc/métal biseautée
    const outerGrad = ctx.createLinearGradient(
      b.x - b.radius,
      b.y - b.radius,
      b.x + b.radius,
      b.y + b.radius,
    );
    outerGrad.addColorStop(0, '#FFFFFF');
    outerGrad.addColorStop(0.55, flash > 0.1 ? '#FEF08A' : rubLight);
    outerGrad.addColorStop(1, rubDark);
    ctx.fillStyle = outerGrad;
    traceRoundedPolygon(ctx, poly, b.x, b.y, scale, cornerR, 0, liftY);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // 4. Gorge sombre interne
    ctx.fillStyle = getThemeCoreDarkColor(themeId);
    traceRoundedPolygon(ctx, poly, b.x, b.y, scale * 0.78, cornerR * 0.75, 0, liftY);
    ctx.fill();

    // 5. Plaque supérieure acrylique brillante & rétro-éclairée
    const coreGrad = ctx.createRadialGradient(
      b.x - b.radius * 0.2,
      b.y + liftY - b.radius * 0.2,
      1,
      b.x,
      b.y + liftY,
      b.radius * 0.72,
    );
    coreGrad.addColorStop(0, '#FFFFFF');
    coreGrad.addColorStop(
      0.42,
      flash > 0.1 ? '#FEF08A' : bumperSurged ? '#38BDF8' : theme.accentColor,
    );
    coreGrad.addColorStop(0.85, bumperSurged ? '#0284C7' : theme.bumperColor);
    coreGrad.addColorStop(1, getThemeSkirtColor(themeId));
    ctx.fillStyle = coreGrad;
    traceRoundedPolygon(ctx, poly, b.x, b.y, scale * 0.65, cornerR * 0.6, 0, liftY);
    ctx.fill();

    // 6. Rivets chromés aux sommets du châssis
    for (const v of poly) {
      const rx = b.x + (v.x - b.x) * scale * 0.72;
      const ry = b.y + (v.y - b.y) * scale * 0.72 + liftY;
      drawMachinedBolt(ctx, rx, ry, 2.1, themeId);
    }

    if (labelText) {
      ctx.fillStyle = '#090D16';
      ctx.font = '700 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, b.x, b.y + liftY + 0.5);
    }
  }
  ctx.restore();
}

export function drawThemedFlipper(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  pivotX: number,
  pivotY: number,
  angle: number,
  length: number,
  tilted: boolean,
  isUpper = false,
): void {
  const { themeId, theme } = dctx;
  const [rubLight, rubDark] = getThemeRubberColor(themeId);
  const tipX = pivotX + Math.cos(angle) * length;
  const tipY = pivotY + Math.sin(angle) * length;
  const rPivot = isUpper ? 7 : 8.8;
  const rTip = isUpper ? 4.4 : 5.4;
  const perpAngle = angle + Math.PI / 2;
  const pxCos = Math.cos(perpAngle);
  const pxSin = Math.sin(perpAngle);

  const traceBatBody = (offsetY = 0, shrink = 0) => {
    const rp = Math.max(2, rPivot - shrink);
    const rt = Math.max(1.5, rTip - shrink);
    ctx.beginPath();
    ctx.arc(pivotX, pivotY + offsetY, rp, angle + Math.PI / 2, angle - Math.PI / 2, false);
    ctx.lineTo(tipX + pxCos * rt, tipY + pxSin * rt + offsetY);
    ctx.arc(tipX, tipY + offsetY, rt, angle - Math.PI / 2, angle + Math.PI / 2, false);
    ctx.closePath();
  };

  ctx.save();
  // 1. Ombre portée douce 2.5D
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  traceBatBody(5, -0.5);
  ctx.fill();

  // 2. Flanc vertical extrudé 2.5D
  ctx.fillStyle = getThemeSkirtColor(themeId);
  traceBatBody(2.5, 0);
  ctx.fill();

  // 3. Bague caoutchouc biseautée (cohérente avec les bumpers et slingshots)
  const sleeveGrad = ctx.createLinearGradient(pivotX, pivotY - rPivot, tipX, tipY + rTip);
  sleeveGrad.addColorStop(0, tilted ? '#64748B' : rubLight);
  sleeveGrad.addColorStop(1, tilted ? '#334155' : rubDark);
  ctx.fillStyle = sleeveGrad;
  traceBatBody(0, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // 4. Gorge sombre interne
  ctx.fillStyle = getThemeCoreDarkColor(themeId);
  traceBatBody(0, isUpper ? 2 : 2.6);
  ctx.fill();

  // 5. Plaque supérieure acrylique brillante du thème
  const inlayGrad = ctx.createLinearGradient(pivotX, pivotY - 6, tipX, tipY + 6);
  inlayGrad.addColorStop(0, tilted ? '#7F1D1D' : '#FFFFFF');
  inlayGrad.addColorStop(0.28, tilted ? '#7F1D1D' : isUpper ? theme.targetColor : theme.accentColor);
  inlayGrad.addColorStop(1, tilted ? '#450A0A' : theme.bumperColor);
  ctx.fillStyle = inlayGrad;
  traceBatBody(0, isUpper ? 2.8 : 3.5);
  ctx.fill();

  // 6. Reflet spéculaire supérieur
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(pivotX + Math.cos(angle) * 5, pivotY + Math.sin(angle) * 5 - 1.2);
  ctx.lineTo(tipX - Math.cos(angle) * 4, tipY - Math.sin(angle) * 4 - 1.2);
  ctx.stroke();

  // 7. Vis pivot chromée
  drawMachinedBolt(ctx, pivotX, pivotY, isUpper ? 3.5 : 4.2, themeId);
  ctx.restore();
}

export function drawThemedWireformRamp(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  x: number,
  y: number,
  cx: number,
  cy: number,
  exitX: number,
  exitY: number,
  radius: number,
  label: string,
  active: boolean,
): void {
  const { themeId, theme } = dctx;
  const railMain = active ? '#FFFFFF' : theme.railColor;
  const tubeTint = active ? `${theme.accentColor}48` : `${theme.railColor}1E`;

  ctx.save();
  // 1. Ombre portée douce sous la rampe surélevée
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.lineWidth = 15;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + 8);
  ctx.quadraticCurveTo(cx + 2, cy + 9, exitX, exitY + 8);
  ctx.stroke();

  // 2. Pylônes de maintien 2.5D compacts aux points clés
  for (const t of [0.22, 0.52, 0.82]) {
    const omt = 1 - t;
    const px = omt * omt * x + 2 * omt * t * cx + t * t * exitX;
    const py = omt * omt * y + 2 * omt * t * cy + t * t * exitY;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, py + 7.5);
    ctx.stroke();
    drawMachinedBolt(ctx, px, py + 7.5, 2.4, themeId);
  }

  // 3. Piste translucide
  ctx.strokeStyle = tubeTint;
  ctx.lineWidth = 11.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(cx, cy, exitX, exitY);
  ctx.stroke();

  // 4. Traverses métalliques
  ctx.strokeStyle = active ? '#FFFFFF' : 'rgba(203, 213, 225, 0.45)';
  ctx.lineWidth = 1.5;
  for (const t of [0.16, 0.34, 0.52, 0.7, 0.86]) {
    const omt = 1 - t;
    const px = omt * omt * x + 2 * omt * t * cx + t * t * exitX;
    const py = omt * omt * y + 2 * omt * t * cy + t * t * exitY;
    const tx = 2 * omt * (cx - x) + 2 * t * (exitX - cx);
    const ty = 2 * omt * (cy - y) + 2 * t * (exitY - cy);
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;
    ctx.beginPath();
    ctx.moveTo(px - nx * 5.8, py - ny * 5.8);
    ctx.lineTo(px + nx * 5.8, py + ny * 5.8);
    ctx.stroke();
  }

  // 5. Double rail filaire chromé
  if (active) {
    ctx.shadowColor = theme.accentColor;
    ctx.shadowBlur = 8;
  }
  ctx.strokeStyle = railMain;
  ctx.lineWidth = 2;
  for (const offset of [-5.2, 5.2]) {
    ctx.beginPath();
    ctx.moveTo(x + offset, y);
    ctx.quadraticCurveTo(cx + offset, cy, exitX + offset, exitY);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // 6. Arche d'entrée 2.5D biseautée
  const entryGrad = ctx.createRadialGradient(x - 3, y - 3, 2, x, y, radius);
  entryGrad.addColorStop(0, active ? '#FFFFFF' : theme.accentColor);
  entryGrad.addColorStop(0.65, active ? theme.accentColor : getThemeSkirtColor(themeId));
  entryGrad.addColorStop(1, getThemeCoreDarkColor(themeId));
  ctx.fillStyle = entryGrad;
  ctx.strokeStyle = active ? '#FFFFFF' : theme.railColor;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 8px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 0.5);

  // Entonnoir de sortie
  ctx.fillStyle = tubeTint;
  ctx.strokeStyle = theme.railColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(exitX, exitY, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawThemedPlunger(
  ctx: CanvasRenderingContext2D,
  dctx: ThemeDrawContext,
  plungerX: number,
  plungerY: number,
  charge: number,
): void {
  const { themeId, theme } = dctx;
  const plungerTopY = plungerY + charge * 22;

  ctx.save();
  ctx.strokeStyle =
    themeId === 'desert' ||
    themeId === 'black-hole' ||
    themeId === 'france' ||
    themeId === 'penguin'
      ? '#D97706'
      : themeId === 'red-horror' || themeId === 'ninja'
        ? '#991B1B'
        : themeId === 'basketball' || themeId === 'volcano'
          ? '#F97316'
          : themeId === 'ice'
            ? '#7DD3FC'
            : themeId === 'roller-dance'
              ? '#F472B6'
              : '#94A3B8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const coils = 6;
  const springBottom = 748;
  for (let c = 0; c <= coils; c++) {
    const sy = plungerTopY + ((springBottom - plungerTopY) * c) / coils;
    const sx = plungerX + (c % 2 === 0 ? -9 : 9);
    if (c === 0) ctx.moveTo(plungerX, plungerTopY);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();

  const plungerGrad = ctx.createLinearGradient(plungerX - 12, 0, plungerX + 12, 0);
  plungerGrad.addColorStop(0, '#334155');
  plungerGrad.addColorStop(0.5, charge > 0.05 ? theme.accentColor : '#F8FAFC');
  plungerGrad.addColorStop(1, '#1E293B');
  ctx.fillStyle = plungerGrad;
  ctx.strokeStyle = theme.railColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(plungerX - 12, plungerTopY - 4, 24, 8, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function makeThemeDrawContext(
  theme: TableTheme,
  elapsed: number,
  isEditor: boolean,
): ThemeDrawContext {
  return {
    themeId: resolveThemeId(theme.id),
    theme,
    elapsed,
    isEditor,
  };
}
