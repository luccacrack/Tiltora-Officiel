import { getBallSkinById, type BallSkinId } from '../shared/ballSkins';

export interface BallSkinFxContext {
  elapsedSeconds: number;
  speed: number;
  comboCount: number;
  bumperFlashMax: number;
  flippersActive: boolean;
  multiballActive: boolean;
}

const imageCache = new Map<string, HTMLImageElement>();

function getOrLoadTexture(url: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let img = imageCache.get(url);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    imageCache.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function drawProceduralWood(ctx: CanvasRenderingContext2D, r: number) {
  const base = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
  base.addColorStop(0, '#E3B07A');
  base.addColorStop(0.55, '#B06E3A');
  base.addColorStop(1, '#582F14');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(72, 34, 12, 0.55)';
  ctx.lineWidth = Math.max(0.8, r * 0.08);
  for (let i = -3; i <= 3; i++) {
    const y = i * r * 0.27;
    ctx.beginPath();
    ctx.moveTo(-r * 1.1, y);
    ctx.bezierCurveTo(-r * 0.35, y - r * 0.18, r * 0.35, y + r * 0.18, r * 1.1, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(60, 26, 8, 0.6)';
  ctx.lineWidth = Math.max(0.7, r * 0.065);
  ctx.beginPath();
  ctx.ellipse(r * 0.25, r * 0.18, r * 0.22, r * 0.12, -0.25, 0, Math.PI * 2);
  ctx.stroke();
}

function drawProceduralCork(ctx: CanvasRenderingContext2D, r: number) {
  const base = ctx.createRadialGradient(-r * 0.22, -r * 0.28, r * 0.08, 0, 0, r);
  base.addColorStop(0, '#EAD0A8');
  base.addColorStop(0.55, '#C4955F');
  base.addColorStop(1, '#784E24');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Granules naturels de liège
  const specks = [
    [-0.45, -0.35, 0.16, '#8F5F30'],
    [0.25, -0.42, 0.14, '#A4713D'],
    [0.52, -0.05, 0.18, '#7A4D22'],
    [-0.18, 0.08, 0.2, '#9A6936'],
    [-0.55, 0.32, 0.15, '#6E421B'],
    [0.15, 0.45, 0.17, '#89592B'],
    [0.44, 0.38, 0.12, '#EAD0A8'],
    [-0.08, -0.58, 0.13, '#6F451E'],
    [-0.3, 0.56, 0.11, '#A97845'],
    [0.18, -0.15, 0.1, '#E6C698'],
  ] as const;
  for (const [sx, sy, sr, color] of specks) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(sx * r, sy * r, sr * r, sr * r * 0.68, sx + sy, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawProceduralPatinaCopper(ctx: CanvasRenderingContext2D, r: number) {
  const base = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.08, 0, 0, r);
  base.addColorStop(0, '#FDBA74');
  base.addColorStop(0.45, '#B45309');
  base.addColorStop(0.85, '#7C2D12');
  base.addColorStop(1, '#115E59');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Plaques de vert-de-gris dans les creux
  const patches = [
    [-0.4, -0.15, 0.38, 0.24, 0.4],
    [0.35, 0.28, 0.42, 0.28, -0.5],
    [0.05, -0.55, 0.32, 0.18, 0.2],
  ] as const;
  ctx.fillStyle = 'rgba(45, 212, 191, 0.58)';
  for (const [px, py, rx, ry, rot] of patches) {
    ctx.beginPath();
    ctx.ellipse(px * r, py * r, rx * r, ry * r, rot, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(13, 148, 136, 0.72)';
  ctx.lineWidth = Math.max(0.7, r * 0.08);
  ctx.beginPath();
  ctx.arc(-r * 0.1, r * 0.05, r * 0.62, 0.3, 2.2);
  ctx.stroke();
}

function drawProceduralChristmas(ctx: CanvasRenderingContext2D, r: number) {
  const base = ctx.createRadialGradient(-r * 0.28, -r * 0.32, r * 0.08, 0, 0, r);
  base.addColorStop(0, '#FF7B7B');
  base.addColorStop(0.42, '#DC2626');
  base.addColorStop(1, '#7F1D1D');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#15803D';
  ctx.fillRect(-r * 1.05, -r * 0.22, r * 2.1, r * 0.44);
  ctx.fillStyle = '#FBBF24';
  ctx.fillRect(-r * 1.05, -r * 0.28, r * 2.1, r * 0.08);
  ctx.fillRect(-r * 1.05, r * 0.2, r * 2.1, r * 0.08);

  ctx.strokeStyle = '#FEF3C7';
  ctx.lineWidth = Math.max(0.8, r * 0.075);
  const drawStar = (sx: number, sy: number, sr: number) => {
    ctx.beginPath();
    ctx.moveTo(sx - sr, sy);
    ctx.lineTo(sx + sr, sy);
    ctx.moveTo(sx, sy - sr);
    ctx.lineTo(sx, sy + sr);
    ctx.moveTo(sx - sr * 0.65, sy - sr * 0.65);
    ctx.lineTo(sx + sr * 0.65, sy + sr * 0.65);
    ctx.moveTo(sx - sr * 0.65, sy + sr * 0.65);
    ctx.lineTo(sx + sr * 0.65, sy - sr * 0.65);
    ctx.stroke();
  };
  drawStar(-r * 0.42, 0, r * 0.16);
  drawStar(r * 0.42, 0, r * 0.16);
  drawStar(0, -r * 0.56, r * 0.13);
  drawStar(0, r * 0.56, r * 0.13);
}

function drawProceduralCandyCane(ctx: CanvasRenderingContext2D, r: number) {
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Spirales rouge/blanc sucre d'orge
  ctx.fillStyle = '#DC2626';
  for (let i = -3; i <= 3; i++) {
    ctx.save();
    ctx.rotate(-0.65);
    ctx.fillRect(-r * 1.3, i * r * 0.42 - r * 0.1, r * 2.6, r * 0.2);
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(255, 190, 200, 0.55)';
  ctx.save();
  ctx.rotate(-0.65);
  ctx.fillRect(-r * 1.3, -r * 0.22, r * 2.6, r * 0.06);
  ctx.restore();
}

function drawProceduralDiscoBall(ctx: CanvasRenderingContext2D, r: number, t: number) {
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  const step = Math.max(2.6, r * 0.34);
  for (let y = -r; y < r; y += step) {
    for (let x = -r; x < r; x += step) {
      const ix = Math.round((x + r) / step);
      const iy = Math.round((y + r) / step);
      const sparkle = 0.5 + 0.5 * Math.sin(t * 9 + ix * 1.7 + iy * 2.3);
      ctx.fillStyle =
        sparkle > 0.85
          ? '#FFFFFF'
          : sparkle > 0.55
            ? '#BAE6FD'
            : (ix + iy) % 2 === 0
              ? '#CBD5E1'
              : '#64748B';
      ctx.fillRect(x + 0.25, y + 0.25, step - 0.5, step - 0.5);
    }
  }
}

function drawProceduralDice(ctx: CanvasRenderingContext2D, r: number) {
  const base = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.05, 0, 0, r);
  base.addColorStop(0, '#FFFFFF');
  base.addColorStop(0.65, '#E2E8F0');
  base.addColorStop(1, '#94A3B8');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Points gravés face 5
  const pips = [
    [-0.4, -0.4],
    [0.4, -0.4],
    [0, 0],
    [-0.4, 0.4],
    [0.4, 0.4],
  ] as const;
  for (const [px, py] of pips) {
    ctx.fillStyle = px === 0 && py === 0 ? '#DC2626' : '#0F172A';
    ctx.beginPath();
    ctx.arc(px * r, py * r, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawProceduralGlitchRgb(ctx: CanvasRenderingContext2D, r: number, t: number, speed: number) {
  ctx.fillStyle = '#090D16';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  const shift = Math.sin(t * 24) * (speed > 280 ? r * 0.18 : r * 0.07);
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = '#F43F5E';
  ctx.beginPath();
  ctx.arc(shift, -r * 0.04, r * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22D3EE';
  ctx.beginPath();
  ctx.arc(-shift, r * 0.04, r * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4ADE80';
  ctx.beginPath();
  ctx.arc(0, -shift * 0.6, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';

  // Bandes scanline glitch
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.fillRect(-r, Math.sin(t * 15) * r * 0.45, r * 2, r * 0.12);
  ctx.fillStyle = 'rgba(34, 211, 238, 0.55)';
  ctx.fillRect(-r, Math.cos(t * 19) * r * 0.5, r * 2, r * 0.08);
}

function drawProceduralArcadeCartridge(ctx: CanvasRenderingContext2D, r: number) {
  const base = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.08, 0, 0, r);
  base.addColorStop(0, '#4C1D95');
  base.addColorStop(0.55, '#1E1B4B');
  base.addColorStop(1, '#090D16');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Étiquette centrale néon
  ctx.fillStyle = '#A855F7';
  ctx.fillRect(-r * 0.62, -r * 0.55, r * 1.24, r * 0.62);
  ctx.fillStyle = '#22D3EE';
  ctx.fillRect(-r * 0.52, -r * 0.35, r * 1.04, r * 0.22);

  // Connecteurs dorés en bas
  ctx.fillStyle = '#FBBF24';
  for (let i = -3; i <= 3; i++) {
    ctx.fillRect(i * r * 0.22 - r * 0.07, r * 0.28, r * 0.14, r * 0.5);
  }
}

function drawProceduralIce(ctx: CanvasRenderingContext2D, r: number) {
  const base = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.08, 0, 0, r);
  base.addColorStop(0, '#F0F9FF');
  base.addColorStop(0.45, '#7DD3FC');
  base.addColorStop(0.8, '#0284C7');
  base.addColorStop(1, '#0C4A6E');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.beginPath();
  ctx.moveTo(-r * 0.6, -r * 0.2);
  ctx.lineTo(-r * 0.1, -r * 0.72);
  ctx.lineTo(r * 0.35, -r * 0.15);
  ctx.lineTo(-r * 0.15, r * 0.25);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
  ctx.lineWidth = Math.max(0.7, r * 0.07);
  ctx.beginPath();
  ctx.moveTo(-r * 0.55, r * 0.1);
  ctx.lineTo(r * 0.05, r * 0.02);
  ctx.lineTo(r * 0.5, r * 0.45);
  ctx.moveTo(r * 0.05, r * 0.02);
  ctx.lineTo(r * 0.38, -r * 0.55);
  ctx.stroke();
}

function drawProceduralCarbon(ctx: CanvasRenderingContext2D, r: number) {
  const base = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
  base.addColorStop(0, '#475569');
  base.addColorStop(0.5, '#1E293B');
  base.addColorStop(1, '#090D16');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  const step = Math.max(2.6, r * 0.32);
  for (let y = -r; y < r; y += step) {
    for (let x = -r; x < r; x += step) {
      const ix = Math.round((x + r) / step);
      const iy = Math.round((y + r) / step);
      ctx.fillStyle = (ix + iy) % 2 === 0 ? 'rgba(148, 163, 184, 0.24)' : 'rgba(2, 6, 23, 0.42)';
      ctx.fillRect(x, y, step * 0.92, step * 0.46);
      ctx.fillStyle = (ix + iy) % 2 === 0 ? 'rgba(15, 23, 42, 0.35)' : 'rgba(100, 116, 139, 0.22)';
      ctx.fillRect(x, y + step * 0.46, step * 0.92, step * 0.46);
    }
  }
}

function drawClassicSteel(ctx: CanvasRenderingContext2D, r: number, multiballActive: boolean) {
  const ballGrad = ctx.createRadialGradient(-r * 0.34, -r * 0.34, 1.2, 0, 0, r);
  ballGrad.addColorStop(0, '#FFFFFF');
  ballGrad.addColorStop(0.28, multiballActive ? '#FEF08A' : '#F8FAFC');
  ballGrad.addColorStop(0.68, multiballActive ? '#F59E0B' : '#94A3B8');
  ballGrad.addColorStop(1, multiballActive ? '#92400E' : '#334155');
  ctx.fillStyle = ballGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
}

export function drawStyledPinball(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  drawRadius: number,
  rotationAngle: number,
  skinId: BallSkinId,
  multiballActive: boolean,
  railColor: string,
  fx?: BallSkinFxContext,
): void {
  const skin = getBallSkinById(skinId);
  const t = fx?.elapsedSeconds ?? 0;
  const bumperPulse = fx?.bumperFlashMax ?? 0;
  const speed = fx?.speed ?? 0;
  const combo = fx?.comboCount ?? 0;
  const flippersActive = fx?.flippersActive ?? false;

  // Effets lumineux cosmétiques arrière-plan (purement visuels)
  if (skin.id === 'disco-ball') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 2.2);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.22)' : 'rgba(125, 211, 252, 0.18)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(drawRadius * 3.1, -drawRadius * 0.45);
      ctx.lineTo(drawRadius * 3.1, drawRadius * 0.45);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (skin.id === 'aurora' && bumperPulse > 0.04) {
    ctx.save();
    const auraR = drawRadius * (1.8 + bumperPulse * 1.1);
    const aura = ctx.createRadialGradient(x, y, drawRadius * 0.6, x, y, auraR);
    aura.addColorStop(0, `rgba(52, 211, 153, ${0.42 * bumperPulse})`);
    aura.addColorStop(0.55, `rgba(168, 85, 247, ${0.32 * bumperPulse})`);
    aura.addColorStop(1, 'transparent');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(x, y, auraR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (skin.id === 'ferrofluid') {
    // Pics magnétiques externes qui réagissent quand les batteurs s'activent
    const spikeLen = flippersActive ? drawRadius * 0.44 : drawRadius * 0.16;
    const spikes = 12;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotationAngle * 0.5 + (flippersActive ? Math.sin(t * 28) * 0.12 : 0));
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = flippersActive ? '#93C5FD' : '#475569';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? drawRadius + spikeLen : drawRadius * 0.92;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (skin.id === 'neon-overdrive' && combo >= 2) {
    ctx.save();
    const glowR = drawRadius * (1.7 + Math.min(0.8, combo * 0.1));
    const ng = ctx.createRadialGradient(x, y, drawRadius * 0.5, x, y, glowR);
    ng.addColorStop(0, 'rgba(232, 121, 249, 0.45)');
    ng.addColorStop(0.55, 'rgba(34, 211, 238, 0.25)');
    ng.addColorStop(1, 'transparent');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(x, y, glowR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x, y);

  ctx.beginPath();
  ctx.arc(0, 0, drawRadius, 0, Math.PI * 2);
  ctx.clip();

  if (skin.id !== 'classic') {
    ctx.save();
    ctx.rotate(rotationAngle);

    if (skin.textureUrl) {
      const img = getOrLoadTexture(skin.textureUrl);
      if (img) {
        const cropRadius = skin.textureCropRadius ?? 0.46;
        const scale = 0.5 / cropRadius;
        const size = drawRadius * 2 * scale;
        ctx.drawImage(img, -size * 0.5, -size * 0.5, size, size);
      } else {
        drawClassicSteel(ctx, drawRadius, multiballActive);
      }
    } else if (skin.id === 'wood') {
      drawProceduralWood(ctx, drawRadius);
    } else if (skin.id === 'cork') {
      drawProceduralCork(ctx, drawRadius);
    } else if (skin.id === 'patina-copper') {
      drawProceduralPatinaCopper(ctx, drawRadius);
    } else if (skin.id === 'christmas') {
      drawProceduralChristmas(ctx, drawRadius);
    } else if (skin.id === 'candy-cane') {
      drawProceduralCandyCane(ctx, drawRadius);
    } else if (skin.id === 'disco-ball') {
      drawProceduralDiscoBall(ctx, drawRadius, t);
    } else if (skin.id === 'dice') {
      drawProceduralDice(ctx, drawRadius);
    } else if (skin.id === 'glitch-rgb') {
      drawProceduralGlitchRgb(ctx, drawRadius, t, speed);
    } else if (skin.id === 'arcade-cartridge') {
      drawProceduralArcadeCartridge(ctx, drawRadius);
    } else if (skin.id === 'ice') {
      drawProceduralIce(ctx, drawRadius);
    } else if (skin.id === 'carbon') {
      drawProceduralCarbon(ctx, drawRadius);
    } else {
      drawClassicSteel(ctx, drawRadius, multiballActive);
    }

    ctx.restore();

    // Rouage secondaire en contre-rotation sur Balle engrenage horloger
    if (skin.id === 'clockwork') {
      ctx.save();
      ctx.rotate(-rotationAngle * 1.6);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = Math.max(0.7, drawRadius * 0.08);
      ctx.setLineDash([drawRadius * 0.25, drawRadius * 0.18]);
      ctx.beginPath();
      ctx.arc(0, 0, drawRadius * 0.56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ombrage sphérique 3D + reflet vitré cohérent
    const isMatte = skin.id === 'carbon' || skin.id === 'wood' || skin.id === 'cork';
    const shade = ctx.createRadialGradient(
      -drawRadius * 0.34,
      -drawRadius * 0.34,
      drawRadius * 0.08,
      0,
      0,
      drawRadius,
    );
    shade.addColorStop(0, isMatte ? 'rgba(255, 255, 255, 0.2)' : 'rgba(255, 255, 255, 0.4)');
    shade.addColorStop(0.32, 'rgba(255, 255, 255, 0.0)');
    shade.addColorStop(0.76, 'rgba(0, 0, 0, 0.14)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.48)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, drawRadius, 0, Math.PI * 2);
    ctx.fill();

    if (multiballActive) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
      ctx.beginPath();
      ctx.arc(0, 0, drawRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    drawClassicSteel(ctx, drawRadius, multiballActive);
  }

  ctx.restore();

  // Anneaux lumineux et reflets cosmétiques finaux
  ctx.save();
  ctx.strokeStyle = skin.id === 'classic' ? `${railColor}66` : `${skin.accentColor}99`;
  ctx.lineWidth = skin.id === 'tiltora' || skin.id === 'tree-star' ? 1.8 : skin.id === 'classic' ? 1 : 1.15;
  ctx.beginPath();
  ctx.arc(x, y, drawRadius - 0.55, 0, Math.PI * 2);
  ctx.stroke();

  if (skin.id === 'tiltora' || (skin.id === 'tree-star' && (multiballActive || combo >= 1))) {
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, drawRadius + 2.2 + Math.sin(t * 8) * 0.8, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (skin.id !== 'classic' && skin.id !== 'carbon' && skin.id !== 'wood' && skin.id !== 'cork') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(
      x - drawRadius * 0.34,
      y - drawRadius * 0.34,
      drawRadius * 0.23,
      drawRadius * 0.13,
      -0.65,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();
}
