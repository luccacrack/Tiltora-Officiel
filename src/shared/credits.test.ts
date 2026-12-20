import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BONUS_CREDITS_REWARD,
  HOUR_MS,
  MAX_CREDITS,
  applyBonusCredits,
  calculateCreditRegen,
  evaluateBonusEligibility,
  getNextRegenRemainingMs,
  resolveEditedTableModeration,
} from './credits';

test('regen adds 10 credits per full hour and preserves partial minutes', () => {
  const start = 1_000_000_000;
  const elapsed = HOUR_MS + 17 * 60 * 1000; // 1h17m
  const res = calculateCreditRegen(2, start, start + elapsed);
  assert.equal(res.credits, 12);
  assert.equal(res.added, 10);
  assert.equal(res.hoursProcessed, 1);
  // 17 minutes restantes doivent être conservées
  assert.equal(res.lastCreditRegenMs, start + HOUR_MS);
  const remaining = getNextRegenRemainingMs(res.credits, res.lastCreditRegenMs, start + elapsed);
  assert.equal(remaining, 43 * 60 * 1000);
});

test('regen respects MAX_CREDITS cap even after many days away', () => {
  const start = 1_000_000_000;
  const fiveDays = 5 * 24 * HOUR_MS;
  const res = calculateCreditRegen(5, start, start + fiveDays);
  assert.equal(res.credits, MAX_CREDITS);
  assert.equal(res.added, MAX_CREDITS - 5);
  assert.equal(res.lastCreditRegenMs, start + fiveDays);
});

test('regen does not grant credits when already at or above cap', () => {
  assert.equal(MAX_CREDITS, 50);
  const start = 1_000_000_000;
  const res = calculateCreditRegen(52, start, start + 2 * HOUR_MS);
  assert.equal(res.credits, 52);
  assert.equal(res.added, 0);
  assert.equal(res.lastCreditRegenMs, start + 2 * HOUR_MS);
});

test('bonus +2 triggers only on ranked official or admin-verified tables, once per run', () => {
  assert.equal(BONUS_CREDITS_REWARD, 2);
  // Officielle + classée + palier atteint -> true
  assert.equal(
    evaluateBonusEligibility({
      mode: 'ranked',
      isOfficial: true,
      isAdminVerified: false,
      score: 25_000_000,
      bonusThreshold: 25_000_000,
      bonusClaimedThisRun: false,
    }),
    true,
  );

  // Déjà réclamé sur la même partie -> false
  assert.equal(
    evaluateBonusEligibility({
      mode: 'ranked',
      isOfficial: true,
      isAdminVerified: true,
      score: 90_000_000,
      bonusThreshold: 25_000_000,
      bonusClaimedThisRun: true,
    }),
    false,
  );

  // Mode libre -> false
  assert.equal(
    evaluateBonusEligibility({
      mode: 'free',
      isOfficial: true,
      isAdminVerified: true,
      score: 500_000_000,
      bonusThreshold: 25_000_000,
      bonusClaimedThisRun: false,
    }),
    false,
  );

  // Table communautaire non vérifiée -> false
  assert.equal(
    evaluateBonusEligibility({
      mode: 'ranked',
      isOfficial: false,
      isAdminVerified: false,
      score: 999_999_999,
      bonusThreshold: 25_000_000,
      bonusClaimedThisRun: false,
    }),
    false,
  );

  // Table communautaire vérifiée par admin -> true
  assert.equal(
    evaluateBonusEligibility({
      mode: 'ranked',
      isOfficial: false,
      isAdminVerified: true,
      score: 100_000_000,
      bonusThreshold: 100_000_000,
      bonusClaimedThisRun: false,
    }),
    true,
  );
});

test('editing a community table clears admin verification and bonus threshold', () => {
  const verifiedCommunity = resolveEditedTableModeration({
    isOfficial: false,
    isAdminVerified: true,
    bonusThreshold: 50_000_000,
  });
  assert.deepEqual(verifiedCommunity, {
    isAdminVerified: false,
    bonusThreshold: 0,
    bonusCleared: true,
  });

  const unverifiedCommunity = resolveEditedTableModeration({
    isOfficial: false,
    isAdminVerified: false,
    bonusThreshold: 0,
  });
  assert.deepEqual(unverifiedCommunity, {
    isAdminVerified: false,
    bonusThreshold: 0,
    bonusCleared: false,
  });

  const official = resolveEditedTableModeration({
    isOfficial: true,
    isAdminVerified: true,
    bonusThreshold: 100_000_000,
  });
  assert.deepEqual(official, {
    isAdminVerified: true,
    bonusThreshold: 100_000_000,
    bonusCleared: false,
  });
});

test('applyBonusCredits awards +2 and strictly enforces MAX_CREDITS (50) cap', () => {
  assert.deepEqual(applyBonusCredits(40), { credits: 42, added: 2 });
  assert.deepEqual(applyBonusCredits(48), { credits: 50, added: 2 });
  assert.deepEqual(applyBonusCredits(49), { credits: 50, added: 1 });
  assert.deepEqual(applyBonusCredits(50), { credits: 50, added: 0 });
  assert.deepEqual(applyBonusCredits(52), { credits: 50, added: 0 });
});

