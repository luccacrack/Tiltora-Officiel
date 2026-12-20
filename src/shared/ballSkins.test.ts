import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALL_SKINS,
  BOX_1_SKINS,
  BOX_COST_CREDITS,
  DEFAULT_BALL_SKIN_ID,
  normalizeUnlockedSkins,
  resolveEquippedBallSkin,
  rollCrateSkin,
} from './ballSkins';

test('Box #1 has 10 cosmetic skins costing 10 credits with drop rates summing to 100%', () => {
  assert.equal(BOX_COST_CREDITS, 10);
  assert.equal(BOX_1_SKINS.length, 10);
  assert.equal(BALL_SKINS.length, 11);

  const totalRate = BOX_1_SKINS.reduce((sum, s) => sum + s.dropRate, 0);
  assert.equal(Math.round(totalRate * 1000) / 1000, 100);

  const expectedRates: Record<string, number> = {
    wood: 30,
    'pixel-8bit': 18.5,
    christmas: 10,
    ice: 10,
    carbon: 10,
    'casino-chip': 9,
    clockwork: 5,
    roulette: 5,
    'liquid-chrome': 2,
    'rainbow-holo': 0.5,
  };
  for (const skin of BOX_1_SKINS) {
    assert.equal(skin.dropRate, expectedRates[skin.id], `Unexpected drop rate for ${skin.id}`);
  }
});

test('rollCrateSkin covers exact weighted boundaries including 0.5% rainbow-holo', () => {
  assert.equal(rollCrateSkin(0).id, 'wood');
  assert.equal(rollCrateSkin(0.2999).id, 'wood');
  assert.equal(rollCrateSkin(0.30).id, 'pixel-8bit');
  assert.equal(rollCrateSkin(0.4849).id, 'pixel-8bit');
  assert.equal(rollCrateSkin(0.485).id, 'christmas');
  assert.equal(rollCrateSkin(0.585).id, 'ice');
  assert.equal(rollCrateSkin(0.685).id, 'carbon');
  assert.equal(rollCrateSkin(0.785).id, 'casino-chip');
  assert.equal(rollCrateSkin(0.875).id, 'clockwork');
  assert.equal(rollCrateSkin(0.925).id, 'roulette');
  assert.equal(rollCrateSkin(0.975).id, 'liquid-chrome');
  assert.equal(rollCrateSkin(0.9949).id, 'liquid-chrome');
  assert.equal(rollCrateSkin(0.995).id, 'rainbow-holo');
  assert.equal(rollCrateSkin(0.999999).id, 'rainbow-holo');
});

test('normalizeUnlockedSkins and resolveEquippedBallSkin sanitize invalid inputs', () => {
  assert.deepEqual(normalizeUnlockedSkins(null), [DEFAULT_BALL_SKIN_ID]);
  assert.deepEqual(normalizeUnlockedSkins(['invalid', 'wood', 'wood', 'rainbow-holo']), [
    'classic',
    'wood',
    'rainbow-holo',
  ]);

  assert.equal(resolveEquippedBallSkin('wood', ['classic', 'wood']), 'wood');
  assert.equal(resolveEquippedBallSkin('rainbow-holo', ['classic', 'wood']), 'classic');
  assert.equal(resolveEquippedBallSkin('unknown', ['classic', 'wood']), 'classic');
});
