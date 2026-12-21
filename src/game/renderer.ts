import { getBallSkinById, type BallSkinId } from '../shared/ballSkins';
import {
  PLAYFIELD_HEIGHT,
  PLAYFIELD_WIDTH,
  getBumperPolygonVertices,
  getRampControlPoint,
  getWallCurves,
  getWallPoints,
  getWallSegmentApex,
  getWallSegmentControlPoint,
  getWallSegmentCount,
  type ElementActivationRule,
  type PinballTableData,
} from '../shared/tableTypes';
import {
  createPinballSimulation,
  getActiveGoalHighlights,
  type PinballSimulation,
} from './physics';
import { drawStyledPinball } from './ballSkinRenderer';
import {
  drawThemedApronAndOutlanes,
  drawThemedBumper,
  drawThemedCabinetWalls,
  drawThemedFlipper,
  drawThemedLane,
  drawThemedPlayfieldBackdrop,
  drawThemedPlunger,
  drawThemedPost,
  drawThemedScoop,
  drawThemedSlingshot,
  drawThemedSpinner,
  drawThemedTarget,
  drawThemedWireformRamp,
  makeThemeDrawContext,
} from './themeModels';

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
    ctx.fillStyle = 'rgba(16, 185, 129, 0.9)';
    ctx.beginPath();
    ctx.roundRect(x - 13, y - 5.5, 26, 11, 3);
    ctx.fill();
    ctx.fillStyle = '#022C22';
    ctx.fillText('SEQ', x, y + 0.5);
    ctx.restore();
    return;
  }

  const timer = sim.elementActivationTimers[elementId] ?? 0;
  if (timer > 0) {
    const label = Number.isFinite(timer) ? `${Math.ceil(timer)}s` : 'ACTIF';
    ctx.fillStyle = 'rgba(16, 185, 129, 0.95)';
    ctx.beginPath();
    ctx.roundRect(x - 17, y - 6, 34, 12, 3);
    ctx.fill();
    ctx.fillStyle = '#022C22';
    ctx.fillText(label, x, y + 0.5);
  } else {
    const done = (sim.elementActivationProgress[elementId] ?? []).length;
    const total =
      activation.triggerMode === 'sequence' ? 1 : Math.max(1, activation.triggerElementIds.length);
    const label = activation.triggerMode === 'sequence' ? 'LOCK' : `LOCK ${done}/${total}`;
    const w = label.length * 4.8 + 10;
    ctx.fillStyle = 'rgba(9, 13, 22, 0.92)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 6, w, 12, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(label, x, y + 0.5);
  }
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
  ctx.globalAlpha = 0.5 + pulse * 0.45;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(x, y, radius + 5 + pulse * 3, 0, Math.PI * 2);
  ctx.stroke();

  const offset = radius + 15 + pulse * 3;
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(x, y + offset - 7);
  ctx.lineTo(x - 5.5, y + offset + 3);
  ctx.lineTo(x + 5.5, y + offset + 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function renderPinballFrame(
  ctx: CanvasRenderingContext2D,
  sim: PinballSimulation,
  isEditor = false,
  ballSkinId: BallSkinId = 'classic',
  isTouchMode = false,
): void {
  const { table } = sim;
  const { theme } = table;
  const ramps = table.ramps ?? [];
  const spinners = table.spinners ?? [];
  const scoops = table.scoops ?? [];
  const posts = table.posts ?? [];
  const outlanesEnabled = table.outlaneConfig?.enabled !== false;
  const highlights = isEditor ? null : getActiveGoalHighlights(sim);
  const dctx = makeThemeDrawContext(theme, sim.elapsedSeconds, isEditor);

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

  // 1. Surface 2.5D laquée + inserts rétro-éclairés Pro
  drawThemedPlayfieldBackdrop(
    ctx,
    dctx,
    sim.multiballActive,
    sim.bumperSurgeTimer,
    sim.multiplier,
  );

  if (sim.doubleScoringTimer > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.58)';
    ctx.lineWidth = 5;
    ctx.shadowColor = '#F472B6';
    ctx.shadowBlur = 12;
    ctx.strokeRect(4, 4, PLAYFIELD_WIDTH - 8, PLAYFIELD_HEIGHT - 8);
    ctx.restore();
  }

  // 2. Tablier 2.5D inférieur & Outlanes / Kickback
  drawThemedApronAndOutlanes(ctx, dctx, outlanesEnabled, sim.kickbackLit);

  // 3. Couloirs bonus
  for (let i = 0; i < table.lanes.length; i++) {
    const lane = table.lanes[i];
    const rt = sim.lanes[i];
    const isLocked =
      !isEditor &&
      Boolean(lane.activation?.enabled) &&
      (sim.elementActivationTimers[lane.id] ?? 0) <= 0;
    const isSeqActive =
      !isEditor &&
      Boolean(lane.activation?.enabled) &&
      (sim.elementActivationTimers[lane.id] ?? 0) > 0;
    const isSkillTarget = !isLocked && highlights?.skillShotLaneId === lane.id;

    drawThemedLane(
      ctx,
      dctx,
      lane,
      rt.lit,
      rt.flash,
      isLocked,
      isSeqActive,
      isSkillTarget,
    );

    drawActivationBadge(
      ctx,
      sim,
      lane.id,
      lane.activation,
      lane.x,
      lane.y + lane.height / 2 + 8,
      isEditor,
    );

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

  // 4. Trous de capture / Lock (Scoops)
  for (let i = 0; i < scoops.length; i++) {
    const sc = scoops[i];
    const rt = sim.scoops[i];
    const isLocked =
      !isEditor &&
      Boolean(sc.activation?.enabled) &&
      (sim.elementActivationTimers[sc.id] ?? 0) <= 0;
    const isSeqActive =
      !isEditor &&
      Boolean(sc.activation?.enabled) &&
      (sim.elementActivationTimers[sc.id] ?? 0) > 0;

    drawThemedScoop(ctx, dctx, sc, rt ? rt.flash : 0, isLocked, isSeqActive);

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

  // 5. Moulinets (Spinners)
  for (let i = 0; i < spinners.length; i++) {
    const sp = spinners[i];
    const rt = sim.spinners[i];
    const isLocked =
      !isEditor &&
      Boolean(sp.activation?.enabled) &&
      (sim.elementActivationTimers[sp.id] ?? 0) <= 0;
    const isSeqActive =
      !isEditor &&
      Boolean(sp.activation?.enabled) &&
      (sim.elementActivationTimers[sp.id] ?? 0) > 0;

    drawThemedSpinner(
      ctx,
      dctx,
      sp,
      rt ? rt.spinAngle : 0,
      rt ? rt.spinVel : 0,
      rt ? rt.burstSpins : 0,
      rt ? rt.flash : 0,
      isLocked,
      isSeqActive,
    );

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

  // 6. Murs du châssis & rails custom 2.5D
  const anyGateClosed = sim.balls.some((b) => b.gateClosed);
  drawThemedCabinetWalls(ctx, dctx, sim.cabinetSegments, anyGateClosed, table.walls);

  // 7. Plots 3D
  for (const op of sim.outlanePosts) {
    drawThemedPost(ctx, dctx, op.x, op.y, op.radius, true);
  }
  for (const post of posts) {
    drawThemedPost(ctx, dctx, post.x, post.y, post.radius, false);
  }

  // 8. Slingshots classiques 3D
  for (let i = 0; i < table.slingshots.length; i++) {
    drawThemedSlingshot(ctx, dctx, table.slingshots[i], sim.slingshots[i].flash);
  }

  // 9. Cibles abattables 3D
  for (let i = 0; i < table.targets.length; i++) {
    const t = table.targets[i];
    const rt = sim.targets[i];
    const isLocked =
      !isEditor &&
      Boolean(t.activation?.enabled) &&
      (sim.elementActivationTimers[t.id] ?? 0) <= 0;
    const isSeqActive =
      !isEditor &&
      Boolean(t.activation?.enabled) &&
      (sim.elementActivationTimers[t.id] ?? 0) > 0;

    drawThemedTarget(ctx, dctx, t, rt.isDown, rt.flash, isLocked, isSeqActive);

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

  // 10. Bumpers 3D (Rond, Carré, Triangle, Slingshot) par thème
  const bumperSurged = sim.bumperSurgeTimer > 0;
  for (let i = 0; i < table.bumpers.length; i++) {
    const b = table.bumpers[i];
    const rt = sim.bumpers[i];
    const isLocked =
      !isEditor &&
      Boolean(b.activation?.enabled) &&
      (sim.elementActivationTimers[b.id] ?? 0) <= 0;
    const isSeqActive =
      !isEditor &&
      Boolean(b.activation?.enabled) &&
      (sim.elementActivationTimers[b.id] ?? 0) > 0;
    const poly = getBumperPolygonVertices(b);

    drawThemedBumper(
      ctx,
      dctx,
      b,
      poly,
      rt.flash,
      bumperSurged,
      sim.bumperSurgeFactor,
      isLocked,
      isSeqActive,
    );

    drawActivationBadge(ctx, sim, b.id, b.activation, b.x, b.y - b.radius - 11, isEditor);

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

  // 11. Voyant Sauve-Bille entre les batteurs
  if (sim.ballSaverTimer > 0) {
    const blink = Math.floor(sim.elapsedSeconds * 6) % 2 === 0;
    ctx.save();
    if (blink) {
      ctx.shadowColor = '#34D399';
      ctx.shadowBlur = 14;
    }
    ctx.fillStyle = blink ? '#34D399' : 'rgba(52, 211, 153, 0.35)';
    ctx.strokeStyle = '#A7F3D0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(222, 744, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#022C22';
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SB', 222, 744.5);
    ctx.restore();
  }

  // 12. Lanceur 3D thématisé
  drawThemedPlunger(ctx, dctx, table.plunger.x, table.plunger.y, sim.plungerCharge);

  // 13. Batteurs principaux & supérieurs 3D par thème
  const tilted = sim.tiltTimer > 0;
  drawThemedFlipper(
    ctx,
    dctx,
    table.flippers.leftX,
    table.flippers.y,
    sim.leftFlipperAngle,
    table.flippers.length,
    tilted,
  );
  drawThemedFlipper(
    ctx,
    dctx,
    table.flippers.rightX,
    table.flippers.y,
    sim.rightFlipperAngle,
    table.flippers.length,
    tilted,
  );
  for (const uf of sim.upperFlippers) {
    drawThemedFlipper(ctx, dctx, uf.x, uf.y, uf.angle, uf.length, tilted, true);
  }

  // 14. Rampes filaires 3D surélevées avec pylônes
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const rt = sim.ramps[i];
    const { cx, cy } = getRampControlPoint(r);
    const isLocked =
      !isEditor &&
      Boolean(r.activation?.enabled) &&
      (sim.elementActivationTimers[r.id] ?? 0) <= 0;
    const isSeqActive =
      !isEditor &&
      Boolean(r.activation?.enabled) &&
      (sim.elementActivationTimers[r.id] ?? 0) > 0;
    const active = Boolean((rt && rt.flash > 0.1) || isSeqActive);

    ctx.save();
    if (isLocked) ctx.globalAlpha = 0.42;
    drawThemedWireformRamp(ctx, dctx, r.x, r.y, cx, cy, r.exitX, r.exitY, r.radius, r.label, active);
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

  // 15. Particules
  for (const p of sim.particles) {
    if (!p.active) continue;
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 16. Billes stylisées (cosmétique uniquement, aucune incidence sur la physique)
  const activeBallSkin = getBallSkinById(ballSkinId);
  let bumperFlashMax = 0;
  for (const bRt of sim.bumpers) {
    if (bRt.flash > bumperFlashMax) bumperFlashMax = bRt.flash;
  }
  const flippersActive =
    sim.leftFlipperAngle < -0.15 || sim.rightFlipperAngle > 0.15;

  for (const ball of sim.balls) {
    const elevated = Boolean(ball.rampTraversal);
    const drawRadius = elevated ? ball.radius * 1.18 : ball.radius;
    const shadowOffset = elevated ? 9 : 3.5;
    const speed = Math.hypot(ball.vx, ball.vy);

    ctx.save();
    if (!isEditor && !ball.capturedInScoopId && speed > 280) {
      const trailLen = Math.min(28, speed * 0.032);
      const nx = ball.vx / speed;
      const ny = ball.vy / speed;
      const tx = ball.x - nx * trailLen;
      const ty = ball.y - ny * trailLen;
      const trailGrad = ctx.createLinearGradient(ball.x, ball.y, tx, ty);
      trailGrad.addColorStop(
        0,
        sim.multiballActive
          ? 'rgba(253, 224, 71, 0.42)'
          : activeBallSkin.id === 'classic'
            ? `${theme.accentColor}58`
            : `${activeBallSkin.accentColor}66`,
      );
      if (activeBallSkin.id === 'neon-overdrive') {
        trailGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.42)');
      }
      trailGrad.addColorStop(1, 'transparent');
      ctx.strokeStyle = trailGrad;
      ctx.lineWidth = drawRadius * (activeBallSkin.id === 'neon-overdrive' && sim.comboCount >= 2 ? 1.85 : 1.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ball.x, ball.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }

    ctx.fillStyle = elevated ? 'rgba(0, 0, 0, 0.6)' : 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.arc(ball.x + shadowOffset * 0.72, ball.y + shadowOffset, drawRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const rollAngle = isEditor ? 0 : (ball.x + ball.y) / Math.max(8, ball.radius * 1.35);
    drawStyledPinball(
      ctx,
      ball.x,
      ball.y,
      drawRadius,
      rollAngle,
      activeBallSkin.id,
      sim.multiballActive,
      theme.railColor,
      isEditor
        ? undefined
        : {
            elapsedSeconds: sim.elapsedSeconds,
            speed,
            comboCount: sim.comboCount,
            bumperFlashMax,
            flippersActive,
            multiballActive: sim.multiballActive,
          },
    );
  }

  // 17. Textes flottants
  for (const c of sim.callouts) {
    if (!c.active) continue;
    const alpha = Math.min(1, (c.life / c.maxLife) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(9, 13, 22, 0.95)';
    ctx.lineWidth = 3.5;
    ctx.strokeText(c.text, c.x, c.y);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, c.x, c.y);
    ctx.restore();
  }

  // 18. Vitre supérieure du flipper (léger reflet diagonal 3D)
  ctx.save();
  const glassSheen = ctx.createLinearGradient(0, 0, PLAYFIELD_WIDTH, PLAYFIELD_HEIGHT * 0.65);
  glassSheen.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
  glassSheen.addColorStop(0.35, 'rgba(255, 255, 255, 0.012)');
  glassSheen.addColorStop(0.6, 'transparent');
  glassSheen.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
  ctx.fillStyle = glassSheen;
  ctx.fillRect(0, 0, PLAYFIELD_WIDTH, PLAYFIELD_HEIGHT);
  ctx.restore();

  if (!isEditor) {
    const waitingInShooter = sim.balls.some(
      (b) => b.inShooterLane && Math.abs(b.vy) < 25,
    );
    if (waitingInShooter) {
      ctx.save();
      ctx.fillStyle = 'rgba(254, 243, 199, 0.94)';
      ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'right';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 6;
      ctx.fillText(
        isTouchMode ? 'Maintenir TIRER ↓' : 'Espace / ↓ pour lancer',
        406,
        492,
      );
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
    const pts = getWallPoints(w);
    const curves = getWallCurves(w);
    const segCount = getWallSegmentCount(w);

    // Tracé de sélection le long du mur courbé
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < segCount; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % pts.length];
      const curve = curves[i] ?? 0;
      if (Math.abs(curve) < 0.75) {
        ctx.lineTo(p2.x, p2.y);
      } else {
        const { cx, cy } = getWallSegmentControlPoint(p1, p2, curve);
        ctx.quadraticCurveTo(cx, cy, p2.x, p2.y);
      }
    }
    if (w.closed && pts.length >= 3) {
      ctx.closePath();
    }
    ctx.stroke();

    // Poignées ambre en losange : courbure de chaque segment
    for (let i = 0; i < segCount; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % pts.length];
      const curve = curves[i] ?? 0;
      const apex = getWallSegmentApex(p1, p2, curve);
      const midX = (p1.x + p2.x) * 0.5;
      const midY = (p1.y + p2.y) * 0.5;

      if (Math.abs(curve) >= 2) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(midX, midY);
        ctx.lineTo(apex.x, apex.y);
        ctx.stroke();
      }

      ctx.setLineDash([]);
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(apex.x, apex.y - 7);
      ctx.lineTo(apex.x + 7, apex.y);
      ctx.lineTo(apex.x, apex.y + 7);
      ctx.lineTo(apex.x - 7, apex.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Poignées bleues circulaires : sommets du mur
    ctx.setLineDash([]);
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 7.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), pt.x, pt.y + 0.5);
    }
  }
  ctx.restore();
}
