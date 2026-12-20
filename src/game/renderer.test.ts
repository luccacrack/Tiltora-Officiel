import test from 'node:test';
import assert from 'node:assert/strict';
import { BALL_SKINS } from '../shared/ballSkins';
import {
  TABLE_THEMES,
  createDefaultBaseTableData,
} from '../shared/tableTypes';
import { createPinballSimulation } from './physics';
import { renderEditorPreview, renderPinballFrame } from './renderer';

function createSpyCanvasContext() {
  const ops: Array<{ op: string; args: unknown[] }> = [];
  const assertFinite = (nums: unknown[]) => {
    for (const v of nums) {
      if (typeof v === 'number') {
        assert.ok(Number.isFinite(v), `Expected finite coordinate, got ${v}`);
      }
    }
  };
  const gradStub = { addColorStop: () => {} };
  const handler: ProxyHandler<Record<string, unknown>> = {
    get(_target, prop: string) {
      if (prop === 'ops') return ops;
      if (
        prop === 'createLinearGradient' ||
        prop === 'createRadialGradient'
      ) {
        return (...args: unknown[]) => {
          assertFinite(args);
          ops.push({ op: prop, args });
          return gradStub;
        };
      }
      if (prop === 'measureText') {
        return () => ({ width: 24 });
      }
      return (...args: unknown[]) => {
        assertFinite(args);
        ops.push({ op: prop, args });
      };
    },
    set() {
      return true;
    },
  };
  return new Proxy({}, handler) as unknown as CanvasRenderingContext2D & {
    ops: Array<{ op: string; args: unknown[] }>;
  };
}

test('renderPinballFrame and renderEditorPreview render every placeable element across all 12 themes with finite coordinates', () => {
  assert.equal(TABLE_THEMES.length, 12);

  for (let themeIdx = 0; themeIdx < TABLE_THEMES.length; themeIdx++) {
    const table = createDefaultBaseTableData(themeIdx);
    // Inclure tous les styles de bumpers (round, square, triangle, slingshot) et un mur courbé fermé
    table.bumpers.push(
      { id: `sq-${themeIdx}`, x: 140, y: 360, radius: 22, points: 250_000, label: 'SQ', shape: 'square', angle: 0.3 },
      { id: `tr-${themeIdx}`, x: 300, y: 360, radius: 22, points: 250_000, label: 'TR', shape: 'triangle', angle: -0.2 },
      { id: `sl-${themeIdx}`, x: 100, y: 560, radius: 24, points: 200_000, label: 'SL', shape: 'slingshot', angle: 0.1 },
    );
    const curvedWallId = `cw-${themeIdx}`;
    table.walls.push({
      id: curvedWallId,
      x1: 180,
      y1: 300,
      x2: 240,
      y2: 300,
      points: [
        { x: 180, y: 300 },
        { x: 240, y: 300 },
        { x: 240, y: 350 },
        { x: 180, y: 350 },
      ],
      curves: [-24, 24, 24, -24],
      closed: true,
      elasticity: 0.8,
    });

    const sim = createPinballSimulation(table);
    sim.balls[0].inShooterLane = false;
    sim.balls[0].x = 220;
    sim.balls[0].y = 400;
    sim.balls[0].vx = 350;
    sim.balls[0].vy = -220;
    sim.bumpers[0].flash = 0.8;
    sim.targets[1].isDown = true;
    sim.kickbackLit = true;
    sim.ballSaverTimer = 5;
    sim.bumperSurgeTimer = 6;
    sim.doubleScoringTimer = 6;

    const ctx = createSpyCanvasContext();
    renderPinballFrame(ctx, sim, false);
    assert.ok(ctx.ops.length > 150, `Expected rich 3D draw calls for theme ${table.theme.id}`);

    const editorCtx = createSpyCanvasContext();
    renderEditorPreview(editorCtx, table, themeIdx % 2 === 0 ? table.ramps![0].id : curvedWallId);
    assert.ok(editorCtx.ops.length > 150, `Expected editor preview draw calls for theme ${table.theme.id}`);
  }
});

test('renderPinballFrame renders all 24 cosmetic ball skins with finite coordinates', () => {
  const table = createDefaultBaseTableData(0);
  const sim = createPinballSimulation(table);
  sim.balls[0].inShooterLane = false;
  sim.balls[0].x = 220;
  sim.balls[0].y = 420;
  sim.balls[0].vx = 380;
  sim.balls[0].vy = -210;
  sim.bumpers[0].flash = 0.85;
  sim.comboCount = 3;
  sim.leftFlipperAngle = -0.35;

  for (const skin of BALL_SKINS) {
    const ctx = createSpyCanvasContext();
    renderPinballFrame(ctx, sim, false, skin.id);
    assert.ok(ctx.ops.length > 150, `Expected draw calls for ball skin ${skin.id}`);
  }
});
