import { getBallSkinById, type BallSkinId } from '../shared/ballSkins';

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

  // Petit nœud de bois
  ctx.strokeStyle = 'rgba(60, 26, 8, 0.6)';
  ctx.lineWidth = Math.max(0.7, r * 0.065);
  ctx.beginPath();
  ctx.ellipse(r * 0.25, r * 0.18, r * 0.22, r * 0.12, -0.25, 0, Math.PI * 2);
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

  // Ruban vert sapin + liseré or
  ctx.fillStyle = '#15803D';
  ctx.fillRect(-r * 1.05, -r * 0.22, r * 2.1, r * 0.44);
  ctx.fillStyle = '#FBBF24';
  ctx.fillRect(-r * 1.05, -r * 0.28, r * 2.1, r * 0.08);
  ctx.fillRect(-r * 1.05, r * 0.2, r * 2.1, r * 0.08);

  // Flocons / étoiles dorées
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

  // Facettes cristallines translucides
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

  // Maillage fibre de carbone sergé mat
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
): void {
  const skin = getBallSkinById(skinId);

  ctx.save();
  ctx.translate(x, y);

  // Clip sphérique
  ctx.beginPath();
  ctx.arc(0, 0, drawRadius, 0, Math.PI * 2);
  ctx.clip();

  // Rotation liée au déplacement de la bille pour les skins texturés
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
    } else if (skin.id === 'christmas') {
      drawProceduralChristmas(ctx, drawRadius);
    } else if (skin.id === 'ice') {
      drawProceduralIce(ctx, drawRadius);
    } else if (skin.id === 'carbon') {
      drawProceduralCarbon(ctx, drawRadius);
    } else {
      drawClassicSteel(ctx, drawRadius, multiballActive);
    }

    ctx.restore();

    // Ombrage sphérique 3D + reflet vitré cohérent avec l'éclairage de la table
    const isMatte = skin.id === 'carbon' || skin.id === 'wood';
    const shade = ctx.createRadialGradient(
      -drawRadius * 0.34,
      -drawRadius * 0.34,
      drawRadius * 0.08,
      0,
      0,
      drawRadius,
    );
    shade.addColorStop(0, isMatte ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.42)');
    shade.addColorStop(0.32, 'rgba(255, 255, 255, 0.0)');
    shade.addColorStop(0.75, 'rgba(0, 0, 0, 0.14)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.48)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, drawRadius, 0, Math.PI * 2);
    ctx.fill();

    // Léger halo doré en multiball (sans avantage de gameplay)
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

  // Contour spéculaire / liseré du thème
  ctx.save();
  ctx.strokeStyle = skin.id === 'classic' ? `${railColor}66` : `${skin.accentColor}88`;
  ctx.lineWidth = skin.id === 'classic' ? 1 : 1.15;
  ctx.beginPath();
  ctx.arc(x, y, drawRadius - 0.55, 0, Math.PI * 2);
  ctx.stroke();

  if (skin.id !== 'classic' && skin.id !== 'carbon' && skin.id !== 'wood') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(
      x - drawRadius * 0.34,
      y - drawRadius * 0.34,
      drawRadius * 0.24,
      drawRadius * 0.14,
      -0.65,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();
}
