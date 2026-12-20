export const MAX_CREDITS = 20;
export const CREDITS_PER_HOUR = 10;
export const HOUR_MS = 60 * 60 * 1000;
export const GAME_COST_CREDITS = 1;
export const BONUS_CREDITS_REWARD = 2;

export type RunMode = 'ranked' | 'free';

export interface CreditRegenResult {
  credits: number;
  lastCreditRegenMs: number;
  added: number;
  hoursProcessed: number;
}

/**
 * Calcule la régénération horaire (+10 crédits/heure, plafond MAX_CREDITS).
 * Conserve le reste des minutes/secondes si le joueur n'a pas encore atteint le plafond.
 */
export function calculateCreditRegen(
  currentCredits: number,
  lastCreditRegenMs: number,
  nowMs: number,
  maxCredits: number = MAX_CREDITS,
): CreditRegenResult {
  const safeCredits = Math.max(0, Math.floor(currentCredits));
  if (nowMs <= lastCreditRegenMs) {
    return {
      credits: safeCredits,
      lastCreditRegenMs,
      added: 0,
      hoursProcessed: 0,
    };
  }

  const elapsedMs = nowMs - lastCreditRegenMs;
  const hours = Math.floor(elapsedMs / HOUR_MS);

  if (hours <= 0) {
    return {
      credits: safeCredits,
      lastCreditRegenMs,
      added: 0,
      hoursProcessed: 0,
    };
  }

  // Si déjà au plafond (ou au-dessus via un ancien solde), on cale l'horodatage à maintenant
  // afin d'éviter le stockage d'heures latentes au-delà du plafond.
  if (safeCredits >= maxCredits) {
    return {
      credits: safeCredits,
      lastCreditRegenMs: nowMs,
      added: 0,
      hoursProcessed: hours,
    };
  }

  const rawNext = safeCredits + hours * CREDITS_PER_HOUR;
  const nextCredits = Math.min(maxCredits, rawNext);
  const added = nextCredits - safeCredits;

  // Si on atteint le plafond durant cette régénération, on recale l'horloge sur nowMs
  // pour éviter de recharger instantanément des minutes dormantes accumulées sur plusieurs jours.
  // Sinon, on avance exactement de `hours * HOUR_MS` pour préserver le temps partiel.
  const nextRegenMs =
    nextCredits >= maxCredits
      ? nowMs
      : lastCreditRegenMs + hours * HOUR_MS;

  return {
    credits: nextCredits,
    lastCreditRegenMs: nextRegenMs,
    added,
    hoursProcessed: hours,
  };
}

export function getNextRegenRemainingMs(
  currentCredits: number,
  lastCreditRegenMs: number,
  nowMs: number,
  maxCredits: number = MAX_CREDITS,
): number {
  if (currentCredits >= maxCredits) return 0;
  const elapsed = Math.max(0, nowMs - lastCreditRegenMs);
  const remainder = elapsed % HOUR_MS;
  return remainder === 0 && elapsed > 0 ? 0 : HOUR_MS - remainder;
}

export interface BonusEvaluationInput {
  mode: RunMode;
  isOfficial: boolean;
  isAdminVerified: boolean;
  score: number;
  bonusThreshold: number;
  bonusClaimedThisRun: boolean;
}

export interface BonusCreditsResult {
  credits: number;
  added: number;
}

/**
 * Applique la récompense bonus (+2 crédits) en respectant strictement le plafond MAX_CREDITS (20).
 */
export function applyBonusCredits(
  currentCredits: number,
  reward: number = BONUS_CREDITS_REWARD,
  maxCredits: number = MAX_CREDITS,
): BonusCreditsResult {
  const safeCurrent = Math.max(0, Math.floor(currentCredits));
  const safeReward = Math.max(0, Math.floor(reward));
  const nextCredits = Math.min(maxCredits, safeCurrent + safeReward);
  return {
    credits: nextCredits,
    added: Math.max(0, nextCredits - safeCurrent),
  };
}

/**
 * Règle stricte d'attribution du bonus +2 crédits :
 * - Uniquement en partie officielle/classée (1 crédit dépensé)
 * - Uniquement sur une table officielle OU validée par l'admin
 * - Score >= palier de la table (bonusThreshold > 0)
 * - Une seule fois par partie (bonusClaimedThisRun === false)
 */
export function evaluateBonusEligibility(input: BonusEvaluationInput): boolean {
  if (input.mode !== 'ranked') return false;
  if (!input.isOfficial && !input.isAdminVerified) return false;
  if (input.bonusClaimedThisRun) return false;
  if (input.bonusThreshold <= 0) return false;
  return input.score >= input.bonusThreshold;
}

export function canTableGrantBonus(table: {
  isOfficial: boolean;
  isAdminVerified: boolean;
  bonusThreshold: number;
}): boolean {
  return (table.isOfficial || table.isAdminVerified) && table.bonusThreshold > 0;
}

export interface EditedTableModerationResult {
  isAdminVerified: boolean;
  bonusThreshold: number;
  bonusCleared: boolean;
}

/**
 * Lorsqu'une table communautaire est modifiée par son créateur (ou via l'éditeur),
 * toute validation Admin et tout palier bonus +2 crédits accordés précédemment sont réinitialisés.
 */
export function resolveEditedTableModeration(existing: {
  isOfficial: boolean;
  isAdminVerified: boolean;
  bonusThreshold: number;
}): EditedTableModerationResult {
  if (!existing.isOfficial) {
    return {
      isAdminVerified: false,
      bonusThreshold: 0,
      bonusCleared: existing.isAdminVerified || existing.bonusThreshold > 0,
    };
  }
  return {
    isAdminVerified: existing.isAdminVerified,
    bonusThreshold: existing.bonusThreshold,
    bonusCleared: false,
  };
}

export function formatScore(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString('fr-FR');
}

export function formatThresholdCompact(value: number): string {
  if (value >= 1_000_000_000) {
    const b = value / 1_000_000_000;
    return `${Number.isInteger(b) ? b : b.toFixed(1)}B`;
  }
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (value >= 1_000) {
    const k = value / 1_000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return String(value);
}

export function formatCountdownMs(ms: number): string {
  if (ms <= 0) return 'Prêt';
  const totalSec = Math.ceil(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
