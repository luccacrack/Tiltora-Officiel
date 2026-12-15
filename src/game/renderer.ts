import {
  PLAYFIELD_HEIGHT,
  PLAYFIELD_WIDTH,
  getBumperPolygonVertices,
  getRampControlPoint,
  type ElementActivationRule,
  type PinballTableData,
} from '../shared/tableTypes';
import {
  createPinballSimulation,
  getActiveGoalHighlights,
  type PinballSimulation,
} from './physics';

function tracePolygonPath(
  ctx: CanvasRenderingContext2D,
  vertices: Array<{ x: number; y: number }>,
  cx: number,
  cy: number,
  scaleFactor = 1,
) {
  if (vertices.length === 0) return;
  ctx.beginPath();
  for (let i = 0; i < vertices.length; i++) {
    const px = cx + (vertices[i].x - cx) * scaleFactor;
    const py = cy + (vertices[i].y - cy) * scaleFactor;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawActivationBadge(
  ctx: CanvasRenderingContext2D,
  sim: PinballSimulation,
  elementId: string,
  activation: ElementActivationRule | undefined,
  x: number,
  y: number,
  isEditor: boolean,
) {
  if (!activation?.enabled) return;
  ctx.save();
  ctx.font = '700 7px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (isEditor) {
    ctx.fillStyle = 'rgba(16, 185, 129, 0.85)';
    ctx.fillRect(x - 12, y - 5, 24, 10);
    ctx.fillStyle = '#022C22';
    ctx.fillText('SEQ', x, y + 0.5);
    ctx.restore();
    return;
  }

  const timer = sim.elementActivationTimers[elementId] ?? 0;
  if (timer > 0) {
    const label = Number.isFinite(timer) ? `${Math.ceil(timer)}s` : 'ACTIF';
    ctx.fillStyle = 'rgba(16, 185, 129, 0.92)';
    ctx.fillRect(x - 16, y - 6, 32, 11);
    ctx.fillStyle = '#022C22';
    ctx.fillText(label, x, y);
  } else {
    const done = (sim.elementActivationProgress[elementId] ?? []).length;
    const total =
      activation.triggerMode === 'sequence' ? 1 : Math.max(1, activation.triggerElementIds.length);
    const label = activation.triggerMode === 'sequence' ? 'LOCK' : `LOCK ${done}/${total}`;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.lineWidth = 1;
    const w = label.length * 4.8 + 8;
    ctx.fillRect(x - w / 2, y - 6, w, 11);
    ctx.strokeRect(x - w / 2, y - 6, w, 11);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(label, x, y);
  }
  ctx.restore();
}

function drawFlipper(
  ctx: CanvasRenderingContext2D,
  pivotX: number,
  pivotY: number,
  angle: number,
  length: number,
  accentColor: string,
  tilted: boolean,
  isUpper = false,
) {
  const tipX = pivotX + Math.cos(angle) * length;
  const tipY = pivotY + Math.sin(angle) * length;

  ctx.save();
  ctx.lineCap = 'round';

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = isUpper ? 14 : 17;
  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY + 3);
  ctx.lineTo(tipX, tipY + 3);
  ctx.stroke();

  ctx.strokeStyle = tilted ? '#64748B' : '#E2E8F0';
  ctx.lineWidth = isUpper ? 11.5 : 14;
  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();

  ctx.strokeStyle = tilted ? '#991B1B' : accentColor;
  ctx.lineWidth = isUpper ? 6.5 : 8;
  ctx.beginPath();
  ctx.moveTo(pivotX + Math.cos(angle) * 5, pivotY + Math.sin(angle) * 5);
  ctx.lineTo(tipX - Math.cos(angle) * 4, tipY - Math.sin(angle) * 4);
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(pivotX, pivotY, isUpper ? 3.8 : 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGoalPulse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  elapsed: number,
) {
  const pulse = 0.55 + 0.45 * Math.sin(elapsed * 7);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.45 + pulse * 0.45;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(x, y, radius + 5 + pulse * 3, 0, Math.PI * 2);
  ctx.stroke();

  // Petite flèche directionnelle sur le bois du plateau pointant vers la cible
  const offset = radius + 14 + pulse * 3;
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + offset - 6);
  ctx.lineTo(x - 5, y + offset + 3);
  ctx.lineTo(x + 5, y + offset + 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWireformRamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cx: number,
  cy: number,
  exitX: number,
  exitY: number,
  radius: number,
  label: string,
  active: boolean,
) {
  ctx.save();
  // Ombre du rail surélevé
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + 4);
  ctx.quadraticCurveTo(cx, cy + 4, exitX, exitY + 4);
  ctx.stroke();

  // Corps translucide du couloir de rampe
  ctx.strokeStyle = active ? 'rgba(56, 189, 248, 0.42)' : 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(cx, cy, exitX, exitY);
  ctx.stroke();

  // Double rail métallique parallèle (Wireform / Habitrail)
  ctx.strokeStyle = active ? '#E0F2FE' : 'rgba(186, 230, 253, 0.55)';
  ctx.lineWidth = 1.6;
  for (const offset of [-5, 5]) {
    ctx.beginPath();
    ctx.moveTo(x + offset, y);
    ctx.quadraticCurveTo(cx + offset, cy, exitX + offset, exitY);
    ctx.stroke();
  }

  // Entrée de la rampe
  ctx.fillStyle = active ? '#38BDF8' : 'rgba(14, 165, 233, 0.24)';
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#E0F2FE';
  ctx.font = '700 8px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y);

  // Sortie de la rampe (entonnoir d'arrivée)
  ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(exitX, exitY, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function renderPinballFrame(
  ctx: CanvasRenderingContext2D,
  sim: PinballSimulation,
  isEditor = false,
): void {
  const { table } = sim;
  const { theme } = table;
  const ramps = table.ramps ?? [];
  const spinners = table.spinners ?? [];
  const scoops = table.scoops ?? [];
  const posts = table.posts ?? [];
  const outlanesEnabled = table.outlaneConfig?.enabled !== false;
  const highlights = isEditor ? null : getActiveGoalHighlights(sim);

  ctx.save();
  ctx.clearRect(0, 0, PLAYFIELD_WIDTH, PLAYFIELD_HEIGHT);

  const shakeX =
    sim.nudgeShakeX +
    (sim.trauma > 0.01 ? Math.sin(sim.elapsedSeconds * 57) * sim.trauma * sim.trauma * 7 : 0);
  const shakeY =
    sim.nudgeShakeY +
    (sim.trauma > 0.01 ? Math.cos(sim.elapsedSeconds * 43) * sim.trauma * sim.trauma * 7 : 0);
  if (Math.abs(shakeX) > 0.05 || Math.abs(shakeY) > 0.05) {
    ctx.translate(shakeX, shakeY);
  }

  // Fond du plateau
  const bgGrad = ctx.createLinearGradient(0, 0, 0, PLAYFIELD_HEIGHT);
  bgGrad.addColorStop(0, theme.surfaceColor);
  bgGrad.addColorStop(1, theme.surfaceSecondary);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, PLAYFIELD_WIDTH, PLAYFIELD_HEIGHT);

  if (sim.doubleScoringTimer > 0) {
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.38)';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, PLAYFIELD_WIDTH - 8, PLAYFIELD_HEIGHT - 8);
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 1;
  for (let y = 160; y < 680; y += 64) {
    ctx.beginPath();
    ctx.moveTo(30, y);
    ctx.lineTo(408, y);
    ctx.stroke();
  }

  // Zones Outlanes visuelles + Kickback gauche
  if (outlanesEnabled) {
    ctx.save();
    ctx.fillStyle = 'rgba(244, 63, 94, 0.07)';
    ctx.fillRect(21, 540, 36, 155);
    ctx.fillRect(379, 540, 36, 155);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.font = '700 7px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('OUT', 39, 608);
    ctx.fillText('OUT', 397, 608);

    if (sim.kickbackLit) {
      const blink = 0.65 + 0.35 * Math.sin(sim.elapsedSeconds * 8);
      ctx.fillStyle = `rgba(52, 211, 153, ${0.28 * blink})`;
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

  // Halo central
  const centerGlow = ctx.createRadialGradient(225, 280, 12, 225, 280, 185);
  centerGlow.addColorStop(
    0,
    sim.multiballActive
      ? 'rgba(251, 191, 36, 0.22)'
      : sim.bumperSurgeTimer > 0
        ? 'rgba(56, 189, 248, 0.22)'
        : `${theme.accentColor}22`,
  );
  centerGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(20, 90, 396, 380);

  // Couloirs bonus (rollovers + Skill Shot)
  for (let i = 0; i < table.lanes.length; i++) {
    const lane = table.lanes[i];
    const rt = sim.lanes[i];
    const isLocked = !isEditor && Boolean(lane.activation?.enabled) && (sim.elementActivationTimers[lane.id] ?? 0) <= 0;
    const isSeqActive = !isEditor && Boolean(lane.activation?.enabled) && (sim.elementActivationTimers[lane.id] ?? 0) > 0;
    const isSkillTarget = !isLocked && highlights?.skillShotLaneId === lane.id;
    const skillPulse = isSkillTarget && Math.floor(sim.elapsedSeconds * 6) % 2 === 0;
    ctx.save();
    if (isLocked) ctx.globalAlpha = 0.42;
    const active = rt.lit || rt.flash > 0.1 || skillPulse || isSeqActive;
    ctx.fillStyle = isSkillTarget
      ? skillPulse
        ? 'rgba(250, 204, 21, 0.35)'
        : 'rgba(15, 23, 42, 0.7)'
      : isSeqActive
        ? 'rgba(52, 211, 153, 0.32)'
        : active
          ? `${theme.accentColor}40`
          : 'rgba(15, 23, 42, 0.65)';
    ctx.strokeStyle = isSkillTarget
      ? '#FDE047'
      : isSeqActive
        ? '#34D399'
        : active
          ? theme.accentColor
          : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = active || isSkillTarget ? 2 : 1.5;
    if (isLocked) ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.roundRect(
      lane.x - lane.width / 2,
      lane.y - lane.height / 2,
      lane.width,
      lane.height,
      6,
    );
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isSkillTarget ? '#FEF08A' : active ? '#FEF3C7' : '#94A3B8';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lane.label, lane.x, lane.y + 1);
    if (isSkillTarget) {
      ctx.font = '700 7px "JetBrains Mono", monospace';
      ctx.fillStyle = '#FDE047';
      ctx.fillText('SKILL', lane.x, lane.y - 20);
    }
    ctx.restore();

    drawActivationBadge(ctx, sim, lane.id, lane.activation, lane.x, lane.y + lane.height / 2 + 8, isEditor);

    if (highlights && !isSkillTarget && !isLocked) {
      if (highlights.jackpotIds.has(lane.id)) {
        drawGoalPulse(ctx, lane.x, lane.y, 18, '#FDE047', sim.elapsedSeconds);
      } else if (highlights.multiballNextIds.has(lane.id)) {
        drawGoalPulse(ctx, lane.x, lane.y, 18, '#FBBF24', sim.elapsedSeconds);
      } else if (highlights.sequenceNextIds.has(lane.id)) {
        drawGoalPulse(ctx, lane.x, lane.y, 18, '#38BDF8', sim.elapsedSeconds);
      }
    }
  }

  // Trous de capture / Lock (Scoops)
  for (let i = 0; i < scoops.length; i++) {
    const sc = scoops[i];
    const rt = sim.scoops[i];
    const isLocked = !isEditor && Boolean(sc.activation?.enabled) && (sim.elementActivationTimers[sc.id] ?? 0) <= 0;
    const isSeqActive = !isEditor && Boolean(sc.activation?.enabled) && (sim.elementActivationTimers[sc.id] ?? 0) > 0;
    const active = Boolean(rt && rt.flash > 0.1);
    ctx.save();
    if (isLocked) ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#090D16';
    ctx.strokeStyle = active ? '#FDE047' : isSeqActive ? '#34D399' : '#A78BFA';
    ctx.lineWidth = active || isSeqActive ? 3 : 2;
    if (isLocked) ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(sc.x, sc.y, sc.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = isSeqActive ? 'rgba(52, 211, 153, 0.5)' : 'rgba(167, 139, 250, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sc.x, sc.y, sc.radius * 0.65, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#DDD6FE';
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sc.label, sc.x, sc.y + sc.radius + 9);
    ctx.restore();

    drawActivationBadge(ctx, sim, sc.id, sc.activation, sc.x, sc.y - sc.radius - 9, isEditor);

    if (highlights && !isLocked) {
      if (highlights.jackpotIds.has(sc.id)) {
        drawGoalPulse(ctx, sc.x, sc.y, sc.radius, '#FDE047', sim.elapsedSeconds);
      } else if (highlights.multiballNextIds.has(sc.id)) {
        drawGoalPulse(ctx, sc.x, sc.y, sc.radius, '#FBBF24', sim.elapsedSeconds);
      } else if (highlights.sequenceNextIds.has(sc.id)) {
        drawGoalPulse(ctx, sc.x, sc.y, sc.radius, '#38BDF8', sim.elapsedSeconds);
      }
    }
  }

  // Moulinets (Spinners) avec véritable illusion 3D de rotation + traînée de vitesse + compteur tours
  for (let i = 0; i < spinners.length; i++) {
    const sp = spinners[i];
    const rt = sim.spinners[i];
    const isLocked = !isEditor && Boolean(sp.activation?.enabled) && (sim.elementActivationTimers[sp.id] ?? 0) <= 0;
    const isSeqActive = !isEditor && Boolean(sp.activation?.enabled) && (sim.elementActivationTimers[sp.id] ?? 0) > 0;
    const cosA = rt ? Math.cos(rt.spinAngle) : 1;
    const isSpinning = Boolean(rt && rt.spinVel > 0.5);
    ctx.save();
    if (isLocked) ctx.globalAlpha = 0.42;
    ctx.translate(sp.x, sp.y);
    ctx.rotate(sp.angle);

    // Poteaux latéraux du portique
    ctx.fillStyle = isSeqActive ? '#34D399' : '#94A3B8';
    ctx.beginPath();
    ctx.arc(-sp.width / 2, 0, 3.5, 0, Math.PI * 2);
    ctx.arc(sp.width / 2, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Fil d'axe horizontal
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-sp.width / 2, 0);
    ctx.lineTo(sp.width / 2, 0);
    ctx.stroke();

    // Halo de rotation rapide (traînée circulaire)
    if (isSpinning && rt) {
      ctx.strokeStyle = `rgba(251, 191, 36, ${Math.min(0.85, rt.spinVel / 30)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, sp.width * 0.44, 11, 0, rt.spinAngle, rt.spinAngle + Math.PI * 1.25);
      ctx.stroke();
    }

    // Palette basculante recto (or) / verso (chrome)
    const thickness = Math.max(2.2, Math.abs(cosA) * 14);
    const offset = Math.sin(rt ? rt.spinAngle : 0) * 3.5;
    ctx.fillStyle =
      rt && rt.flash > 0.1
        ? '#FEF08A'
        : isSeqActive
          ? '#34D399'
          : cosA >= 0
            ? '#F59E0B'
            : '#E2E8F0';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1;
    ctx.fillRect(-sp.width / 2 + 3, -thickness / 2 + offset, sp.width - 6, thickness);
    ctx.strokeRect(-sp.width / 2 + 3, -thickness / 2 + offset, sp.width - 6, thickness);

    ctx.fillStyle = isSeqActive ? '#6EE7B7' : '#FCD34D';
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      isSpinning && rt && rt.burstSpins > 0 ? `${sp.label} x${rt.burstSpins}` : sp.label,
      0,
      -13,
    );
    ctx.restore();

    drawActivationBadge(ctx, sim, sp.id, sp.activation, sp.x, sp.y + 16, isEditor);

    if (highlights && !isLocked) {
      if (highlights.jackpotIds.has(sp.id)) {
        drawGoalPulse(ctx, sp.x, sp.y, sp.width * 0.45, '#FDE047', sim.elapsedSeconds);
      } else if (highlights.multiballNextIds.has(sp.id)) {
        drawGoalPulse(ctx, sp.x, sp.y, sp.width * 0.45, '#FBBF24', sim.elapsedSeconds);
      } else if (highlights.sequenceNextIds.has(sp.id)) {
        drawGoalPulse(ctx, sp.x, sp.y, sp.width * 0.45, '#38BDF8', sim.elapsedSeconds);
      }
    }
  }

  // Murs du châssis & rails
  ctx.save();
  ctx.strokeStyle = theme.railColor;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const seg of sim.cabinetSegments) {
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();
  }

  const anyGateClosed = sim.balls.some((b) => b.gateClosed);
  ctx.strokeStyle = anyGateClosed ? theme.accentColor : 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash(anyGateClosed ? [] : [4, 4]);
  ctx.beginPath();
  ctx.moveTo(416, 196);
  ctx.lineTo(444, 138);
  ctx.stroke();
  ctx.restore();

  // Plots caoutchouc
  for (const op of sim.outlanePosts) {
    ctx.save();
    ctx.fillStyle = theme.accentColor;
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(op.x, op.y, op.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  for (const post of posts) {
    ctx.save();
    ctx.fillStyle = theme.bumperColor;
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(post.x, post.y, post.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Slingshots
  for (let i = 0; i < table.slingshots.length; i++) {
    const s = table.slingshots[i];
    const rt = sim.slingshots[i];
    ctx.save();
    ctx.fillStyle = rt.flash > 0.1 ? `${theme.accentColor}66` : 'rgba(30, 41, 59, 0.9)';
    ctx.strokeStyle = rt.flash > 0.1 ? '#FEF3C7' : theme.accentColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.lineTo(s.x3, s.y3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Cibles abattables
  for (let i = 0; i < table.targets.length; i++) {
    const t = table.targets[i];
    const rt = sim.targets[i];
    const isLocked = !isEditor && Boolean(t.activation?.enabled) && (sim.elementActivationTimers[t.id] ?? 0) <= 0;
    const isSeqActive = !isEditor && Boolean(t.activation?.enabled) && (sim.elementActivationTimers[t.id] ?? 0) > 0;
    ctx.save();
    if (isLocked) ctx.globalAlpha = 0.42;
    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle);
    if (rt.isDown) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.fillRect(-t.width / 2, -t.height / 2, t.width, t.height);
      ctx.strokeRect(-t.width / 2, -t.height / 2, t.width, t.height);
    } else {
      ctx.fillStyle = rt.flash > 0.1 ? '#FFFFFF' : isSeqActive ? '#34D399' : theme.targetColor;
      ctx.strokeStyle = isSeqActive ? '#A7F3D0' : '#F8FAFC';
      ctx.lineWidth = 1.5;
      if (isLocked) ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.roundRect(-t.width / 2, -t.height / 2, t.width, t.height, 4);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    if (t.label) {
      ctx.save();
      ctx.fillStyle = rt.isDown ? 'rgba(148,163,184,0.45)' : '#E2E8F0';
      ctx.font = '700 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(t.label, t.x + (t.x < 220 ? -15 : 15), t.y + 3);
      ctx.restore();
    }

    drawActivationBadge(ctx, sim, t.id, t.activation, t.x, t.y - t.height / 2 - 8, isEditor);

    if (highlights && !rt.isDown && !isLocked) {
      if (highlights.jackpotIds.has(t.id)) {
        drawGoalPulse(ctx, t.x, t.y, 18, '#FDE047', sim.elapsedSeconds);
      } else if (highlights.multiballNextIds.has(t.id)) {
        drawGoalPulse(ctx, t.x, t.y, 18, '#FBBF24', sim.elapsedSeconds);
      } else if (highlights.sequenceNextIds.has(t.id)) {
        drawGoalPulse(ctx, t.x, t.y, 18, '#38BDF8', sim.elapsedSeconds);
      }
    }
  }

  // Bumpers (Rond, Carré, Triangle, Slingshot — avec halo Supercharge configurable)
  const bumperSurged = sim.bumperSurgeTimer > 0;
  for (let i = 0; i < table.bumpers.length; i++) {
    const b = table.bumpers[i];
    const rt = sim.bumpers[i];
    const shape = b.shape ?? 'round';
    const scale = 1 + rt.flash * 0.14;
    const isLocked = !isEditor && Boolean(b.activation?.enabled) && (sim.elementActivationTimers[b.id] ?? 0) <= 0;
    const isSeqActive = !isEditor && Boolean(b.activation?.enabled) && (sim.elementActivationTimers[b.id] ?? 0) > 0;

    ctx.save();
    if (isLocked) ctx.globalAlpha = 0.42;

    if (shape === 'round') {
      ctx.translate(b.x, b.y);
      ctx.scale(scale, scale);

      if (bumperSurged || isSeqActive) {
        ctx.strokeStyle = isSeqActive ? '#34D399' : '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius + 4, 0, Math.PI * 2);
        ctx.stroke();
      } else if (isLocked) {
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, b.radius + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = rt.flash > 0.1 ? '#FEF3C7' : bumperSurged ? '#0EA5E9' : theme.bumperColor;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * 0.72, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rt.flash > 0.1 ? '#FFFFFF' : bumperSurged ? '#7DD3FC' : theme.accentColor;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();

      if (b.label) {
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(bumperSurged ? `${sim.bumperSurgeFactor}x` : b.label, 0, 0.5);
      }
    } else {
      const poly = getBumperPolygonVertices(b);
      if (bumperSurged || isSeqActive) {
        ctx.strokeStyle = isSeqActive ? '#34D399' : '#38BDF8';
        ctx.lineWidth = 2.5;
        tracePolygonPath(ctx, poly, b.x, b.y, scale * 1.16);
        ctx.stroke();
      } else if (isLocked) {
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 3]);
        tracePolygonPath(ctx, poly, b.x, b.y, scale * 1.14);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle =
        rt.flash > 0.1
          ? '#FEF3C7'
          : bumperSurged
            ? '#0EA5E9'
            : shape === 'slingshot'
              ? theme.accentColor
              : theme.bumperColor;
      ctx.strokeStyle = rt.flash > 0.1 ? '#FFFFFF' : '#F8FAFC';
      ctx.lineWidth = 2;
      tracePolygonPath(ctx, poly, b.x, b.y, scale);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      tracePolygonPath(ctx, poly, b.x, b.y, scale * 0.72);
      ctx.fill();

      ctx.fillStyle =
        rt.flash > 0.1
          ? '#FFFFFF'
          : bumperSurged
            ? '#7DD3FC'
            : shape === 'slingshot'
              ? theme.bumperColor
              : theme.accentColor;
      tracePolygonPath(ctx, poly, b.x, b.y, scale * 0.45);
      ctx.fill();

      if (b.label) {
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 8px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(bumperSurged ? `${sim.bumperSurgeFactor}x` : b.label, b.x, b.y + 0.5);
      }
    }
    ctx.restore();

    drawActivationBadge(ctx, sim, b.id, b.activation, b.x, b.y - b.radius - 10, isEditor);

    if (highlights && !isLocked) {
      if (highlights.jackpotIds.has(b.id)) {
        drawGoalPulse(ctx, b.x, b.y, b.radius, '#FDE047', sim.elapsedSeconds);
      } else if (highlights.multiballNextIds.has(b.id)) {
        drawGoalPulse(ctx, b.x, b.y, b.radius, '#FBBF24', sim.elapsedSeconds);
      } else if (highlights.sequenceNextIds.has(b.id)) {
        drawGoalPulse(ctx, b.x, b.y, b.radius, '#38BDF8', sim.elapsedSeconds);
      }
    }
  }

  // Voyant Sauve-Bille entre les deux batteurs
  if (sim.ballSaverTimer > 0) {
    const blink = Math.floor(sim.elapsedSeconds * 6) % 2 === 0;
    ctx.save();
    ctx.fillStyle = blink ? '#34D399' : 'rgba(52, 211, 153, 0.35)';
    ctx.strokeStyle = '#6EE7B7';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(222, 744, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#064E3B';
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SB', 222, 744);
    ctx.restore();
  }

  // Ressort du lanceur (plunger)
  const plungerTopY = table.plunger.y + sim.plungerCharge * 22;
  ctx.save();
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const coils = 6;
  const springBottom = 748;
  for (let c = 0; c <= coils; c++) {
    const sy = plungerTopY + ((springBottom - plungerTopY) * c) / coils;
    const sx = table.plunger.x + (c % 2 === 0 ? -9 : 9);
    if (c === 0) ctx.moveTo(table.plunger.x, plungerTopY);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();

  ctx.fillStyle = sim.plungerCharge > 0.05 ? theme.accentColor : '#CBD5E1';
  ctx.beginPath();
  ctx.roundRect(table.plunger.x - 12, plungerTopY - 4, 24, 8, 3);
  ctx.fill();
  ctx.restore();

  // Batteurs principaux + Batteurs supérieurs
  const tilted = sim.tiltTimer > 0;
  drawFlipper(
    ctx,
    table.flippers.leftX,
    table.flippers.y,
    sim.leftFlipperAngle,
    table.flippers.length,
    theme.accentColor,
    tilted,
  );
  drawFlipper(
    ctx,
    table.flippers.rightX,
    table.flippers.y,
    sim.rightFlipperAngle,
    table.flippers.length,
    theme.accentColor,
    tilted,
  );
  for (const uf of sim.upperFlippers) {
    drawFlipper(ctx, uf.x, uf.y, uf.angle, uf.length, theme.targetColor, tilted, true);
  }

  // Rampes filaires dessinées au-dessus du plateau (architecture surélevée)
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const rt = sim.ramps[i];
    const { cx, cy } = getRampControlPoint(r);
    const isLocked = !isEditor && Boolean(r.activation?.enabled) && (sim.elementActivationTimers[r.id] ?? 0) <= 0;
    const isSeqActive = !isEditor && Boolean(r.activation?.enabled) && (sim.elementActivationTimers[r.id] ?? 0) > 0;
    const active = Boolean((rt && rt.flash > 0.1) || isSeqActive);

    ctx.save();
    if (isLocked) ctx.globalAlpha = 0.42;
    drawWireformRamp(ctx, r.x, r.y, cx, cy, r.exitX, r.exitY, r.radius, r.label, active);
    ctx.restore();

    drawActivationBadge(ctx, sim, r.id, r.activation, r.x, r.y - r.radius - 10, isEditor);

    if (highlights && !isLocked) {
      if (highlights.jackpotIds.has(r.id)) {
        drawGoalPulse(ctx, r.x, r.y, r.radius, '#FDE047', sim.elapsedSeconds);
      } else if (highlights.multiballNextIds.has(r.id)) {
        drawGoalPulse(ctx, r.x, r.y, r.radius, '#FBBF24', sim.elapsedSeconds);
      } else if (highlights.sequenceNextIds.has(r.id)) {
        drawGoalPulse(ctx, r.x, r.y, r.radius, '#38BDF8', sim.elapsedSeconds);
      }
    }
  }

  // Particules pooled
  for (const p of sim.particles) {
    if (!p.active) continue;
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Billes chromées (les billes sur rampe apparaissent légèrement plus grosses et surélevées)
  for (const ball of sim.balls) {
    const elevated = Boolean(ball.rampTraversal);
    const drawRadius = elevated ? ball.radius * 1.18 : ball.radius;
    const shadowOffset = elevated ? 7 : 3;
    ctx.save();
    ctx.fillStyle = elevated ? 'rgba(0, 0, 0, 0.55)' : 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.arc(ball.x + shadowOffset * 0.7, ball.y + shadowOffset, drawRadius, 0, Math.PI * 2);
    ctx.fill();

    const ballGrad = ctx.createRadialGradient(
      ball.x - 3,
      ball.y - 3,
      1.5,
      ball.x,
      ball.y,
      drawRadius,
    );
    ballGrad.addColorStop(0, '#FFFFFF');
    ballGrad.addColorStop(0.5, sim.multiballActive ? '#FDE68A' : '#CBD5E1');
    ballGrad.addColorStop(1, sim.multiballActive ? '#D97706' : '#475569');
    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, drawRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Textes flottants de points & combos
  for (const c of sim.callouts) {
    if (!c.active) continue;
    const alpha = Math.min(1, (c.life / c.maxLife) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.lineWidth = 3;
    ctx.strokeText(c.text, c.x, c.y);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, c.x, c.y);
    ctx.restore();
  }

  if (!isEditor) {
    const waitingInShooter = sim.balls.some(
      (b) => b.inShooterLane && Math.abs(b.vy) < 25,
    );
    if (waitingInShooter) {
      ctx.save();
      ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('Espace / ↓ pour lancer', 404, 492);
      ctx.restore();
    }
  }

  ctx.restore();
}

export function renderEditorPreview(
  ctx: CanvasRenderingContext2D,
  table: PinballTableData,
  selectedId: string | null,
): void {
  const simStub = createPinballSimulation(table);
  renderPinballFrame(ctx, simStub, true);

  if (!selectedId) return;

  ctx.save();
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 3]);

  const b = table.bumpers.find((item) => item.id === selectedId);
  if (b) {
    if (b.shape && b.shape !== 'round') {
      const poly = getBumperPolygonVertices(b);
      tracePolygonPath(ctx, poly, b.x, b.y, 1.24);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const t = table.targets.find((item) => item.id === selectedId);
  if (t) {
    ctx.strokeRect(t.x - 16, t.y - 22, 32, 44);
  }
  const l = table.lanes.find((item) => item.id === selectedId);
  if (l) {
    ctx.strokeRect(l.x - l.width / 2 - 5, l.y - l.height / 2 - 5, l.width + 10, l.height + 10);
  }
  const r = (table.ramps ?? []).find((item) => item.id === selectedId);
  if (r) {
    const { cx, cy } = getRampControlPoint(r);
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius + 7, 0, Math.PI * 2);
    ctx.stroke();

    // Poignée glissable de COURBE et SORTIE de la rampe
    ctx.setLineDash([]);
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx + 7, cy);
    ctx.lineTo(cx, cy + 7);
    ctx.lineTo(cx - 7, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(r.exitX, r.exitY, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#BAE6FD';
    ctx.fillText('SORTIE', r.exitX, r.exitY + 17);
    ctx.fillStyle = '#FDE68A';
    ctx.fillText('COURBE', cx, cy - 11);
  }
  const sp = (table.spinners ?? []).find((item) => item.id === selectedId);
  if (sp) {
    ctx.strokeRect(sp.x - sp.width / 2 - 6, sp.y - 12, sp.width + 12, 24);
  }
  const sc = (table.scoops ?? []).find((item) => item.id === selectedId);
  if (sc) {
    ctx.beginPath();
    ctx.arc(sc.x, sc.y, sc.radius + 7, 0, Math.PI * 2);
    ctx.stroke();

    // Flèche de direction d'éjection du Trou Lock
    const norm = Math.hypot(sc.ejectVx, sc.ejectVy) || 1;
    const ax = sc.x + (sc.ejectVx / norm) * 44;
    const ay = sc.y + (sc.ejectVy / norm) * 44;
    ctx.setLineDash([]);
    ctx.strokeStyle = '#C4B5FD';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sc.x, sc.y);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    ctx.fillStyle = '#C4B5FD';
    ctx.beginPath();
    ctx.arc(ax, ay, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const p = (table.posts ?? []).find((item) => item.id === selectedId);
  if (p) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
  }
  const uf = (table.upperFlippers ?? []).find((item) => item.id === selectedId);
  if (uf) {
    ctx.beginPath();
    ctx.arc(uf.x, uf.y, 14, 0, Math.PI * 2);
    ctx.stroke();
  }
  const s = table.slingshots.find((item) => item.id === selectedId);
  if (s) {
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.lineTo(s.x3, s.y3);
    ctx.closePath();
    ctx.stroke();
  }
  const w = table.walls.find((item) => item.id === selectedId);
  if (w) {
    // Deux poignées glissables A et B pour orienter et redimensionner le mur librement
    ctx.setLineDash([]);
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    for (const [hx, hy, lbl] of [
      [w.x1, w.y1, 'A'],
      [w.x2, w.y2, 'B'],
    ] as const) {
      ctx.beginPath();
      ctx.arc(hx, hy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, hx, hy + 0.5);
      ctx.fillStyle = '#38BDF8';
    }
  }
  ctx.restore();
}
