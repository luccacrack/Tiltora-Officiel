import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALL_BOXES,
  BALL_SKINS,
  BOX_COST_CREDITS,
  DEFAULT_BALL_SKIN_ID,
  getBoxSkins,
  getBoxTotalWeight,
  normalizeUnlockedSkins,
  resolveEquippedBallSkin,
  rollCrateSkin,
} from './ballSkins';

test('3 themed boxes contain all 23 unlockable skins (+ classic = 24) with exact raw weights', () => {
  assert.equal(BOX_COST_CREDITS, 10);
  assert.equal(BALL_BOXES.length, 3);
  assert.equal(BALL_SKINS.length, 24);

  assert.equal(getBoxSkins('noel').length, 7);
  assert.equal(Math.round(getBoxTotalWeight('noel') * 100) / 100, 40.5);

  assert.equal(getBoxSkins('jeux').length, 8);
  assert.equal(Math.round(getBoxTotalWeight('jeux') * 100) / 100, 60.0);

  assert.equal(getBoxSkins('materiaux').length, 8);
  assert.equal(Math.round(getBoxTotalWeight('materiaux') * 100) / 100, 72.0);

  for (const box of BALL_BOXES) {
    const skins = getBoxSkins(box.id);
    const pctSum = skins.reduce((sum, s) => sum + s.dropRate, 0);
    assert.ok(Math.abs(pctSum - 100) < 1e-6, `Expected ${box.id} dropRate sum to equal 100%, got ${pctSum}`);
  }
});

test('rollCrateSkin respects exact normalized boundaries in each box', () => {
  // BOX Noël (40.5 total): christmas 10, ice 10, candy-cane 8, disco-ball 6, aurora 4, tree-star 2, rainbow-holo 0.5
  assert.equal(rollCrateSkin('noel', 0).id, 'christmas');
  assert.equal(rollCrateSkin('noel', 10.5 / 40.5).id, 'ice');
  assert.equal(rollCrateSkin('noel', 20.5 / 40.5).id, 'candy-cane');
  assert.equal(rollCrateSkin('noel', 28.5 / 40.5).id, 'disco-ball');
  assert.equal(rollCrateSkin('noel', 34.5 / 40.5).id, 'aurora');
  assert.equal(rollCrateSkin('noel', 38.5 / 40.5).id, 'tree-star');
  assert.equal(rollCrateSkin('noel', 40.1 / 40.5).id, 'rainbow-holo');
  assert.equal(rollCrateSkin('noel', 0.999999).id, 'rainbow-holo');

  // BOX Jeux (60.0 total): pixel-8bit 18.5, casino-chip 9, dice 9, roulette 5, glitch-rgb 7, arcade-cartridge 6.5, tiltora 3.5, neon-overdrive 1.5
  assert.equal(rollCrateSkin('jeux', 0).id, 'pixel-8bit');
  assert.equal(rollCrateSkin('jeux', 19 / 60).id, 'casino-chip');
  assert.equal(rollCrateSkin('jeux', 28 / 60).id, 'dice');
  assert.equal(rollCrateSkin('jeux', 37 / 60).id, 'roulette');
  assert.equal(rollCrateSkin('jeux', 42 / 60).id, 'glitch-rgb');
  assert.equal(rollCrateSkin('jeux', 49 / 60).id, 'arcade-cartridge');
  assert.equal(rollCrateSkin('jeux', 55.5 / 60).id, 'tiltora');
  assert.equal(rollCrateSkin('jeux', 59 / 60).id, 'neon-overdrive');

  // BOX Matériaux (72.0 total): wood 30, carbon 10, cork 9, clockwork 5, patina-copper 7, liquid-chrome 2, kintsugi-gold 5.5, ferrofluid 3.5
  assert.equal(rollCrateSkin('materiaux', 0).id, 'wood');
  assert.equal(rollCrateSkin('materiaux', 31 / 72).id, 'carbon');
  assert.equal(rollCrateSkin('materiaux', 41 / 72).id, 'cork');
  assert.equal(rollCrateSkin('materiaux', 50 / 72).id, 'clockwork');
  assert.equal(rollCrateSkin('materiaux', 55 / 72).id, 'patina-copper');
  assert.equal(rollCrateSkin('materiaux', 61.5 / 72).id, 'liquid-chrome');
  assert.equal(rollCrateSkin('materiaux', 63.5 / 72).id, 'kintsugi-gold');
  assert.equal(rollCrateSkin('materiaux', 70 / 72).id, 'ferrofluid');
});

test('normalizeUnlockedSkins preserves existing skins and sanitizes invalid inputs', () => {
  assert.deepEqual(normalizeUnlockedSkins(null), [DEFAULT_BALL_SKIN_ID]);
  assert.deepEqual(
    normalizeUnlockedSkins(['invalid', 'wood', 'wood', 'rainbow-holo', 'ferrofluid', 'tiltora']),
    ['classic', 'wood', 'rainbow-holo', 'ferrofluid', 'tiltora'],
  );

  assert.equal(resolveEquippedBallSkin('wood', ['classic', 'wood']), 'wood');
  assert.equal(resolveEquippedBallSkin('rainbow-holo', ['classic', 'wood']), 'classic');
  assert.equal(resolveEquippedBallSkin('unknown', ['classic', 'wood']), 'classic');
});
