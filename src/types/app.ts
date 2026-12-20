import type { BallBoxId, BallSkinId } from '../shared/ballSkins';
import type { RunMode } from '../shared/credits';
import type { PinballTableRecord } from '../shared/tableTypes';

export type AppView = 'catalog' | 'play' | 'leaderboards' | 'editor' | 'shop' | 'admin';

export interface PlayerProfile {
  id: number;
  uid: string;
  email: string;
  pseudo: string;
  pseudoNeedsSetup: boolean;
  role: 'player' | 'admin';
  credits: number;
  maxCredits: number;
  lastCreditRegen: string;
  nextRegenRemainingMs: number;
  creditsAddedOnSync: number;
  totalBestScore: number;
  gamesPlayed: number;
  unlockedBallSkins: BallSkinId[];
  equippedBallSkin: BallSkinId;
}

export interface TableLeaderboardEntry {
  playerId: number;
  pseudo: string;
  bestScore: number;
  updatedAt: string;
}

export interface GlobalLeaderboardEntry {
  playerId: number;
  pseudo: string;
  role: string;
  totalBestScore: number;
  gamesPlayed: number;
}

export interface PlaySessionContext {
  table: PinballTableRecord;
  mode: RunMode | 'test';
  runId: number | null;
}

export interface RunFinishResponse {
  finalScore: number;
  mode: RunMode;
  bonusAwarded: boolean;
  bonusCredits: number;
  credits: number;
  totalBestScore: number;
  isNewRecord: boolean;
}

export interface OpenBoxResponse {
  boxId: BallBoxId;
  skinId: BallSkinId;
  alreadyOwned: boolean;
  credits: number;
  unlockedBallSkins: BallSkinId[];
  equippedBallSkin: BallSkinId;
}
