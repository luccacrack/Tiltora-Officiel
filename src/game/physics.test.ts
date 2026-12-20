import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_SEED_TABLES,
  TABLE_THEMES,
  computeTableSignature,
  createDefaultBaseTableData,
  getWallCurveOffsetFromPoint,
  getWallSegmentApex,
  getWallSubSegments,
  getWallSvgPath,
  normalizeTableData,
  resolveTableTheme,
  validateTableData,
} from '../shared/tableTypes';
import {
  STUCK_TIMEOUT_SEC,
  createPinballSimulation,
  isElementActivated,
  stepPinballSimulation,
  triggerMultiball,
} from './physics';

const idleInput = {
  leftFlipper: false,
  rightFlipper: false,
  plungerHeld: false,
};

test('simulation survives initial seconds without input and ball stays in shooter lane', () => {
  const sim = createPinballSimulation(createDefaultBaseTableData(0));
  for (let i = 0; i < 120; i++) {
    stepPinballSimulation(sim, 1 / 60, idleInput);
  }
  assert.equal(sim.isGameOver, false);
  assert.equal(sim.ballNumber, 1);
  assert.equal(sim.balls.length, 1);
  assert.equal(sim.balls[0].inShooterLane, true);
  assert.equal(sim.score, 0);
});

test('plunger launch propels ball up and into playfield', () => {
  const sim = createPinballSimulation(createDefaultBaseTableData(0));
  for (let i = 0; i < 36; i++) {
    stepPinballSimulation(sim, 1 / 60, { ...idleInput, plungerHeld: true });
  }
  assert.ok(sim.plungerCharge > 0.5);

  stepPinballSimulation(sim, 1 / 60, idleInput);
  assert.ok(sim.balls[0].vy < -700);

  let exitedShooterLane = false;
  for (let i = 0; i < 90; i++) {
    stepPinballSimulation(sim, 1 / 60, idleInput);
    if (!sim.balls[0].inShooterLane) {
      exitedShooterLane = true;
      break;
    }
  }
  assert.equal(exitedShooterLane, true);
  assert.equal(sim.balls[0].gateClosed, true);
});

test('bumper collision awards points and increments score without runaway inflation', () => {
  const laiton = INITIAL_SEED_TABLES.find((t) => t.name === 'Laiton & Acier')!;
  const sim = createPinballSimulation(laiton.tableData);
  const bumper = laiton.tableData.bumpers[0];

  sim.balls[0].inShooterLane = false;
  sim.balls[0].gateClosed = true;
  sim.balls[0].x = bumper.x;
  sim.balls[0].y = bumper.y - bumper.radius - 2;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = 200;

  stepPinballSimulation(sim, 1 / 60, idleInput);
  assert.equal(sim.score, bumper.points);
  assert.ok(sim.score < 2_000_000);
});

test('center drain gap between resting flippers allows center drain', () => {
  const laiton = INITIAL_SEED_TABLES.find((t) => t.name === 'Laiton & Acier')!;
  const sim = createPinballSimulation(laiton.tableData);
  sim.balls[0].inShooterLane = false;
  sim.balls[0].gateClosed = true;
  sim.balls[0].x = 222;
  sim.balls[0].y = 670;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = 260;

  for (let i = 0; i < 45; i++) {
    stepPinballSimulation(sim, 1 / 60, idleInput);
  }
  // La bille doit être tombée au centre entre les batteurs
  assert.equal(sim.balls.length, 0);
});

test('left outlane drains without kickback and saves upward when kickback is lit', () => {
  const table = createDefaultBaseTableData(0);

  // Sans kickback : la bille tombe par l'outlane gauche
  const simNoKb = createPinballSimulation(table);
  simNoKb.kickbackLit = false;
  simNoKb.balls[0].inShooterLane = false;
  simNoKb.balls[0].gateClosed = true;
  simNoKb.balls[0].x = 39;
  simNoKb.balls[0].y = 630;
  simNoKb.balls[0].vx = 0;
  simNoKb.balls[0].vy = 240;

  for (let i = 0; i < 55; i++) {
    stepPinballSimulation(simNoKb, 1 / 60, idleInput);
  }
  assert.equal(simNoKb.balls.length, 0);

  // Avec kickback allumé : la bille est propulsée vers le haut et le kickback s'éteint
  const simWithKb = createPinballSimulation(table);
  simWithKb.kickbackLit = true;
  simWithKb.balls[0].inShooterLane = false;
  simWithKb.balls[0].gateClosed = true;
  simWithKb.balls[0].x = 39;
  simWithKb.balls[0].y = 650;
  simWithKb.balls[0].vx = 0;
  simWithKb.balls[0].vy = 220;

  stepPinballSimulation(simWithKb, 1 / 60, idleInput);
  assert.equal(simWithKb.kickbackLit, false);
  assert.ok(simWithKb.balls[0].vy < -500);
});

test('ordered multiball rule on Laiton & Acier requires A1 -> B2 -> B1 in exact order', () => {
  const laiton = INITIAL_SEED_TABLES.find((t) => t.name === 'Laiton & Acier')!;
  const sim = createPinballSimulation(laiton.tableData);
  const tA1 = laiton.tableData.targets.find((t) => t.label === 'A1')!;
  const tB2 = laiton.tableData.targets.find((t) => t.label === 'B2')!;
  const bB1 = laiton.tableData.bumpers.find((b) => b.label === 'B1')!;

  sim.balls[0].inShooterLane = false;
  sim.balls[0].gateClosed = true;

  // Toucher B2 avant A1 ne doit PAS avancer la règle ordonnée
  sim.balls[0].x = tB2.x - 5;
  sim.balls[0].y = tB2.y;
  sim.balls[0].vx = 240;
  sim.balls[0].vy = 0;
  stepPinballSimulation(sim, 1 / 60, idleInput);
  assert.equal(sim.multiballCompletedIds.length, 0);
  assert.equal(sim.multiballActive, false);

  // Réinitialiser la cible B2 pour le vrai tir ordonné
  const rtB2 = sim.targets.find((t) => t.id === tB2.id)!;
  rtB2.isDown = false;

  // 1) Cible A1
  sim.balls[0].x = tA1.x + 5;
  sim.balls[0].y = tA1.y;
  sim.balls[0].vx = -240;
  sim.balls[0].vy = 0;
  stepPinballSimulation(sim, 1 / 60, idleInput);
  assert.equal(sim.multiballCompletedIds.length, 1);

  // 2) Cible B2
  sim.balls[0].x = tB2.x - 5;
  sim.balls[0].y = tB2.y;
  sim.balls[0].vx = 240;
  sim.balls[0].vy = 0;
  stepPinballSimulation(sim, 1 / 60, idleInput);
  assert.equal(sim.multiballCompletedIds.length, 2);

  // 3) Bumper B1 => déclenche Multibille !
  sim.balls[0].x = bB1.x;
  sim.balls[0].y = bB1.y - bB1.radius - 2;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = 200;
  stepPinballSimulation(sim, 1 / 60, idleInput);

  assert.equal(sim.multiballActive, true);
  assert.equal(sim.balls.length, 3);
});

test('multiball draining 1 ball keeps play active and draining all 3 balls ends game', () => {
  const sim = createPinballSimulation(createDefaultBaseTableData(0));
  sim.balls[0].inShooterLane = false;
  sim.balls[0].gateClosed = true;
  sim.balls[0].x = 220;
  sim.balls[0].y = 300;

  triggerMultiball(sim, 3);
  assert.equal(sim.balls.length, 3);

  sim.balls[0].x = 224;
  sim.balls[0].y = 805;
  sim.balls[0].vy = 300;
  stepPinballSimulation(sim, 1 / 60, idleInput);

  assert.equal(sim.balls.length, 2);
  assert.equal(sim.multiballActive, true);
  assert.equal(sim.isGameOver, false);

  // Draine les 2 billes restantes puis les 2 autres billes de la partie
  for (let i = 0; i < 2; i++) {
    for (const b of sim.balls) {
      b.inShooterLane = false;
      b.x = 224;
      b.y = 805;
      b.vy = 300;
    }
    for (let s = 0; s < 65; s++) {
      stepPinballSimulation(sim, 1 / 60, idleInput);
    }
  }
  // Bille 3
  sim.balls[0].inShooterLane = false;
  sim.balls[0].x = 224;
  sim.balls[0].y = 805;
  sim.balls[0].vy = 300;
  for (let s = 0; s < 65; s++) {
    stepPinballSimulation(sim, 1 / 60, idleInput);
  }
  assert.equal(sim.isGameOver, true);
});

test('spinner awards rapid spin ticks and scoop captures then ejects ball', () => {
  const table = createDefaultBaseTableData(0);
  const sim = createPinballSimulation(table);
  const sp = table.spinners![0];
  const sc = table.scoops![0];

  sim.balls[0].inShooterLane = false;
  sim.balls[0].gateClosed = true;
  sim.balls[0].x = sp.x;
  sim.balls[0].y = sp.y;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = -650;

  for (let i = 0; i < 25; i++) {
    stepPinballSimulation(sim, 1 / 60, idleInput);
  }
  assert.ok(sim.score >= sp.pointsPerSpin * 2);

  // Test du Trou Lock (Scoop)
  sim.balls[0].x = sc.x;
  sim.balls[0].y = sc.y;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = -120;
  stepPinballSimulation(sim, 1 / 60, idleInput);
  assert.equal(sim.balls[0].capturedInScoopId, sc.id);

  // Après 0.7s, la bille est éjectée sans déclencher antiStuck
  for (let i = 0; i < 45; i++) {
    stepPinballSimulation(sim, 1 / 60, idleInput);
  }
  assert.equal(sim.balls[0].capturedInScoopId, null);
  assert.equal(sim.antiStuckTriggers, 0);
});

test('anti-stuck detector automatically ejects a motionless ball in playfield', () => {
  const table = createDefaultBaseTableData(0);
  const sim = createPinballSimulation({
    ...table,
    physics: { ...table.physics, gravity: 0 },
  });
  sim.balls[0].inShooterLane = false;
  sim.balls[0].gateClosed = true;
  sim.balls[0].x = 220;
  sim.balls[0].y = 400;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = 0;

  const stepsNeeded = Math.ceil((STUCK_TIMEOUT_SEC + 0.2) * 60);
  for (let i = 0; i < stepsNeeded; i++) {
    stepPinballSimulation(sim, 1 / 60, idleInput);
  }

  assert.ok(sim.antiStuckTriggers >= 1);
  assert.ok(Math.hypot(sim.balls[0].vx, sim.balls[0].vy) > 150);
});

test('computeTableSignature changes when rules or geometry change', () => {
  const table = createDefaultBaseTableData(0);
  const sig1 = computeTableSignature(table, 'Moyenne');
  const modifiedRules = {
    ...table,
    rules: {
      ...table.rules!,
      multiball: {
        ...table.rules!.multiball,
        ordered: !table.rules!.multiball.ordered,
      },
    },
  };
  const sig2 = computeTableSignature(modifiedRules, 'Moyenne');
  assert.notEqual(sig1, sig2);
});

test('wireform ramp glides ball smoothly along Bezier curve to configured exit without anti-stuck', () => {
  const laiton = INITIAL_SEED_TABLES.find((t) => t.name === 'Laiton & Acier')!;
  const sim = createPinballSimulation(laiton.tableData);
  const ramp = laiton.tableData.ramps![0];

  sim.balls[0].inShooterLane = false;
  sim.balls[0].gateClosed = true;
  sim.balls[0].x = ramp.x;
  sim.balls[0].y = ramp.y;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = -380;

  stepPinballSimulation(sim, 1 / 60, idleInput);
  assert.ok(sim.balls[0].rampTraversal !== null);
  assert.equal(sim.balls[0].rampTraversal?.rampId, ramp.id);

  // En milieu de trajet (~0.23s), la bille glisse encore sur le rail
  for (let i = 0; i < 14; i++) {
    stepPinballSimulation(sim, 1 / 60, idleInput);
  }
  assert.ok(sim.balls[0].rampTraversal !== null);

  // À la fin (~0.48s), elle sort à l'extrémité configurée sans anti-stuck
  for (let i = 0; i < 20; i++) {
    stepPinballSimulation(sim, 1 / 60, idleInput);
  }
  assert.equal(sim.balls[0].rampTraversal, null);
  assert.equal(sim.antiStuckTriggers, 0);
  const distToExit = Math.hypot(sim.balls[0].x - ramp.exitX, sim.balls[0].y - ramp.exitY);
  assert.ok(distToExit < 90, `Expected ball near ramp exit, got dist=${distToExit}`);
});

test('upper flipper swings with main flipper input and deflects approaching ball', () => {
  const laiton = INITIAL_SEED_TABLES.find((t) => t.name === 'Laiton & Acier')!;
  const sim = createPinballSimulation(laiton.tableData);
  const uf = sim.upperFlippers[0];
  assert.ok(uf, 'Laiton & Acier should include an upper flipper');

  const initialAngle = uf.angle;
  sim.balls[0].inShooterLane = false;
  sim.balls[0].gateClosed = true;
  sim.balls[0].x = uf.side === 'right' ? uf.x - uf.length * 0.55 : uf.x + uf.length * 0.55;
  sim.balls[0].y = uf.y - 4;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = 240;

  for (let i = 0; i < 5; i++) {
    stepPinballSimulation(sim, 1 / 60, {
      ...idleInput,
      leftFlipper: uf.side === 'left',
      rightFlipper: uf.side === 'right',
    });
  }

  assert.notEqual(uf.angle, initialAngle);
  assert.ok(sim.balls[0].vy < 0 || Math.abs(sim.balls[0].vx) > 120);
});

test('bumper_surge and double_scoring powers amplify points as configured', () => {
  const laiton = INITIAL_SEED_TABLES.find((t) => t.name === 'Laiton & Acier')!;
  const sim = createPinballSimulation(laiton.tableData);
  const bumper = laiton.tableData.bumpers[0];

  sim.bumperSurgeTimer = 10;
  sim.doubleScoringTimer = 10;
  sim.balls[0].inShooterLane = false;
  sim.balls[0].gateClosed = true;
  sim.balls[0].x = bumper.x;
  sim.balls[0].y = bumper.y - bumper.radius - 2;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = 200;

  stepPinballSimulation(sim, 1 / 60, idleInput);
  // 3x bumper surge * 2x double scoring = 6x base bumper points
  assert.equal(sim.score, bumper.points * 6);
});

test('skill shot lane awards 2.5x lane points right after exiting shooter lane', () => {
  const laiton = INITIAL_SEED_TABLES.find((t) => t.name === 'Laiton & Acier')!;
  const sim = createPinballSimulation(laiton.tableData);
  assert.ok(sim.skillShotLaneId);
  const lane = laiton.tableData.lanes.find((l) => l.id === sim.skillShotLaneId)!;

  sim.balls[0].inShooterLane = false;
  sim.balls[0].gateClosed = true;
  sim.skillShotTimer = 4.0;
  sim.balls[0].x = lane.x;
  sim.balls[0].y = lane.y;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = 180;

  stepPinballSimulation(sim, 1 / 60, idleInput);
  assert.equal(sim.score, Math.round(lane.points * 2.5));
  assert.equal(sim.skillShotLaneId, null);
});

test('square, triangle, and slingshot bumper shapes collide, bounce, and award points', () => {
  const shapes: Array<'square' | 'triangle' | 'slingshot'> = ['square', 'triangle', 'slingshot'];

  for (const shape of shapes) {
    const table = createDefaultBaseTableData(0);
    table.bumpers = [
      {
        id: `b-${shape}`,
        x: 220,
        y: 260,
        radius: 24,
        points: 250_000,
        label: shape.toUpperCase(),
        shape,
        angle: 0,
        bounceForce: 540,
      },
    ];
    table.targets = [];
    table.lanes = [];
    table.ramps = [];
    table.spinners = [];
    table.scoops = [];
    table.slingshots = [];

    const sim = createPinballSimulation(table);
    sim.balls[0].inShooterLane = false;
    sim.balls[0].gateClosed = true;
    sim.balls[0].x = 220;
    sim.balls[0].y = 260 - 28;
    sim.balls[0].vx = 0;
    sim.balls[0].vy = 240;

    let scored = false;
    for (let i = 0; i < 6; i++) {
      stepPinballSimulation(sim, 1 / 60, idleInput);
      if (sim.score >= 250_000) {
        scored = true;
        break;
      }
    }
    assert.equal(scored, true, `Expected ${shape} bumper to score`);
    assert.ok(sim.balls[0].vy < 0 || Math.hypot(sim.balls[0].vx, sim.balls[0].vy) > 300);
  }
});

test('sequence-gated ramp stays locked until C1, C2, C3 are hit, stays active for 10s, then re-locks', () => {
  const table = createDefaultBaseTableData(0);
  const t1 = table.targets[0];
  const t2 = table.targets[1];
  const t3 = table.targets[2];
  const ramp = table.ramps![0];

  ramp.activation = {
    enabled: true,
    triggerMode: 'elements',
    triggerElementIds: [t1.id, t2.id, t3.id],
    ordered: false,
    durationSeconds: 10,
  };

  const sim = createPinballSimulation(table);
  sim.balls[0].inShooterLane = false;
  sim.balls[0].gateClosed = true;

  // 1) Avant d'avoir touché les 3 cibles, la rampe est verrouillée et ne capture pas la bille
  assert.equal(isElementActivated(sim, ramp.id, ramp.activation), false);
  sim.balls[0].x = ramp.x;
  sim.balls[0].y = ramp.y;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = -300;
  stepPinballSimulation(sim, 1 / 60, idleInput);
  assert.equal(sim.balls[0].rampTraversal, null);

  // 2) Toucher C1, C2, C3 dans n'importe quel ordre (ex: C3 -> C1 -> C2)
  sim.balls[0].x = t3.x + 5;
  sim.balls[0].y = t3.y;
  sim.balls[0].vx = -260;
  sim.balls[0].vy = 0;
  stepPinballSimulation(sim, 1 / 60, idleInput);
  assert.equal(isElementActivated(sim, ramp.id, ramp.activation), false);

  sim.balls[0].x = t1.x + 5;
  sim.balls[0].y = t1.y;
  sim.balls[0].vx = -260;
  sim.balls[0].vy = 0;
  stepPinballSimulation(sim, 1 / 60, idleInput);
  assert.equal(isElementActivated(sim, ramp.id, ramp.activation), false);

  sim.balls[0].x = t2.x + 5;
  sim.balls[0].y = t2.y;
  sim.balls[0].vx = -260;
  sim.balls[0].vy = 0;
  stepPinballSimulation(sim, 1 / 60, idleInput);

  // La rampe est désormais activée pour ~10 secondes
  assert.equal(isElementActivated(sim, ramp.id, ramp.activation), true);
  assert.ok((sim.elementActivationTimers[ramp.id] ?? 0) > 9.5);

  // 3) La bille peut maintenant emprunter la rampe
  sim.balls[0].x = ramp.x;
  sim.balls[0].y = ramp.y;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = -350;
  stepPinballSimulation(sim, 1 / 60, idleInput);
  const enteredRamp = sim.balls[0].rampTraversal as { rampId: string } | null;
  assert.equal(enteredRamp?.rampId, ramp.id);

  // 4) Après 10.5s sans re-déclenchement, la rampe se verrouille à nouveau
  for (let i = 0; i < 650; i++) {
    // Maintenir la bille dans le plateau (hors drain) pour tester uniquement l'expiration du timer
    sim.balls[0].rampTraversal = null;
    sim.balls[0].x = 220;
    sim.balls[0].y = 300;
    sim.balls[0].vx = 0;
    sim.balls[0].vy = 0;
    stepPinballSimulation(sim, 1 / 60, idleInput);
  }
  assert.equal(isElementActivated(sim, ramp.id, ramp.activation), false);
});

test('custom sequence reward factors, durations, and board multiplier gains apply accurately', () => {
  const table = createDefaultBaseTableData(0);
  const t1 = table.targets[0];
  const bumper = table.bumpers[0];

  table.rules!.sequences = [
    {
      id: 'seq-custom',
      name: 'Supercharge Custom 5x',
      elementIds: [t1.id],
      ordered: true,
      rewardType: 'bumper_surge',
      bonusPoints: 500_000,
      multiplierGain: 2,
      durationSeconds: 20,
      powerFactor: 5,
    },
  ];

  const sim = createPinballSimulation(table);
  sim.balls[0].inShooterLane = false;
  sim.balls[0].gateClosed = true;

  // Déclenche la séquence en touchant t1
  sim.balls[0].x = t1.x + 5;
  sim.balls[0].y = t1.y;
  sim.balls[0].vx = -260;
  sim.balls[0].vy = 0;
  stepPinballSimulation(sim, 1 / 60, idleInput);

  assert.equal(sim.multiplier, 3); // 1 + 2
  assert.equal(sim.bumperSurgeFactor, 5);
  assert.ok(sim.bumperSurgeTimer > 19.5);

  const scoreAfterTarget = sim.score;
  // Toucher un bumper : 5x powerFactor * 3x multiplicateur plateau = 15x points de base
  sim.balls[0].x = bumper.x;
  sim.balls[0].y = bumper.y - bumper.radius - 2;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = 220;
  stepPinballSimulation(sim, 1 / 60, idleInput);

  assert.equal(sim.score - scoreAfterTarget, bumper.points * 15);
});

test('validateTableData rejects activatable elements with empty trigger lists', () => {
  const table = createDefaultBaseTableData(0);
  table.ramps![0].activation = {
    enabled: true,
    triggerMode: 'elements',
    triggerElementIds: [],
    ordered: false,
    durationSeconds: 10,
  };
  const err = validateTableData(table);
  assert.ok(err !== null && err.includes('activable'));

  table.ramps![0].activation.triggerElementIds = [table.targets[0].id];
  assert.equal(validateTableData(table), null);
});

test('TABLE_THEMES exposes all 12 themes including Volcan, Roller Dance & Pingouin and legacy themes resolve cleanly', () => {
  assert.deepEqual(
    TABLE_THEMES.map((t) => t.id),
    [
      'neon',
      'desert',
      'ocean',
      'red-horror',
      'basketball',
      'black-hole',
      'ice',
      'france',
      'ninja',
      'volcano',
      'roller-dance',
      'penguin',
    ],
  );

  assert.equal(resolveTableTheme('cobalt-classic').id, 'neon');
  assert.equal(resolveTableTheme('emerald-walnut').id, 'desert');
  assert.equal(resolveTableTheme('brass-obsidian').id, 'desert');
  assert.equal(resolveTableTheme('crimson-steel').id, 'red-horror');

  const legacyTable = createDefaultBaseTableData(0);
  const sigBefore = computeTableSignature(legacyTable, 'Moyenne');
  legacyTable.theme = {
    ...legacyTable.theme,
    id: 'brass-obsidian',
    name: 'Laiton & Obsidienne',
  };
  const normalized = normalizeTableData(legacyTable);
  assert.equal(normalized.theme.id, 'desert');
  assert.equal(computeTableSignature(normalized, 'Moyenne'), sigBefore);

  for (const seed of INITIAL_SEED_TABLES) {
    assert.equal(validateTableData(seed.tableData), null, `Seed table ${seed.name} should be valid`);
    const sim = createPinballSimulation(seed.tableData);
    stepPinballSimulation(sim, 1 / 60, idleInput);
    assert.equal(sim.isGameOver, false);
  }
});

test('curved multi-point walls sample accurately, bounce the ball along the curve, and validate bounds', () => {
  const p1 = { x: 120, y: 420 };
  const p2 = { x: 260, y: 420 };
  const curve = -80;
  const apex = getWallSegmentApex(p1, p2, curve);
  assert.ok(apex.y < 400, `Expected upward arch apex, got y=${apex.y}`);
  const backOffset = getWallCurveOffsetFromPoint(p1, p2, apex);
  assert.equal(backOffset, curve);

  const table = createDefaultBaseTableData(0);
  table.walls.push({
    id: 'curved-arch',
    x1: p1.x,
    y1: p1.y,
    x2: p2.x,
    y2: p2.y,
    points: [p1, p2],
    curves: [curve],
    closed: false,
    elasticity: 0.85,
  });
  assert.equal(validateTableData(table), null);

  const subSegs = getWallSubSegments(table.walls[table.walls.length - 1], 12);
  assert.equal(subSegs.length, 12);
  const svgPath = getWallSvgPath(table.walls[table.walls.length - 1]);
  assert.ok(svgPath.startsWith('M 120 420 Q '), `Expected quadratic Bezier SVG path, got ${svgPath}`);

  // A ball dropped onto the apex of the curved arch (y = apex.y) must bounce upward before reaching chord y = 420
  const sim = createPinballSimulation(table);
  sim.balls[0].inShooterLane = false;
  sim.balls[0].x = apex.x;
  sim.balls[0].y = apex.y - 14;
  sim.balls[0].vx = 0;
  sim.balls[0].vy = 260;

  let bouncedAboveChord = false;
  for (let i = 0; i < 20; i++) {
    stepPinballSimulation(sim, 1 / 60, idleInput);
    if (sim.balls[0].vy < -40 && sim.balls[0].y < 405) {
      bouncedAboveChord = true;
      break;
    }
  }
  assert.ok(bouncedAboveChord, 'Ball should bounce off the curved wall apex well above the straight chord');

  // Invalid single-point wall fails validation
  const badTable = createDefaultBaseTableData(0);
  badTable.walls.push({
    id: 'bad-wall',
    x1: 100,
    y1: 200,
    x2: 180,
    y2: 200,
    points: [{ x: 100, y: 200 }],
    elasticity: 0.7,
  });
  assert.ok(validateTableData(badTable) !== null);
});



