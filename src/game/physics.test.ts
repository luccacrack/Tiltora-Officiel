import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_SEED_TABLES,
  computeTableSignature,
  createDefaultBaseTableData,
} from '../shared/tableTypes';
import {
  STUCK_TIMEOUT_SEC,
  createPinballSimulation,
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

