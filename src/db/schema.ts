import {
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { PinballTableData, TableDifficulty } from '../shared/tableTypes.ts';

export const players = pgTable('players', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  pseudo: text('pseudo').notNull().unique(),
  pseudoNeedsSetup: boolean('pseudo_needs_setup').notNull().default(true),
  role: text('role').notNull().default('player'), // 'player' | 'admin'
  credits: integer('credits').notNull().default(10),
  lastCreditRegen: timestamp('last_credit_regen', { withTimezone: true }).notNull().defaultNow(),
  totalBestScore: bigint('total_best_score', { mode: 'number' }).notNull().default(0),
  gamesPlayed: integer('games_played').notNull().default(0),
  unlockedBallSkins: jsonb('unlocked_ball_skins').$type<string[]>().notNull().default(['classic']),
  equippedBallSkin: text('equipped_ball_skin').notNull().default('classic'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const pinballTables = pgTable('pinball_tables', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  creatorId: integer('creator_id')
    .references(() => players.id)
    .notNull(),
  creatorPseudo: text('creator_pseudo').notNull(),
  isOfficial: boolean('is_official').notNull().default(false),
  isAdminVerified: boolean('is_admin_verified').notNull().default(false),
  bonusThreshold: bigint('bonus_threshold', { mode: 'number' }).notNull().default(0),
  difficulty: text('difficulty').$type<TableDifficulty>().notNull().default('Moyenne'),
  tableData: jsonb('table_data').$type<PinballTableData>().notNull(),
  playCount: integer('play_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const gameRuns = pgTable('game_runs', {
  id: serial('id').primaryKey(),
  playerId: integer('player_id')
    .references(() => players.id)
    .notNull(),
  tableId: integer('table_id')
    .references(() => pinballTables.id)
    .notNull(),
  mode: text('mode').notNull().default('ranked'), // 'ranked' | 'free'
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  bonusClaimedThisRun: boolean('bonus_claimed_this_run').notNull().default(false),
  finalScore: bigint('final_score', { mode: 'number' }).notNull().default(0),
  isCompleted: boolean('is_completed').notNull().default(false),
});

export const tableScores = pgTable(
  'table_scores',
  {
    id: serial('id').primaryKey(),
    playerId: integer('player_id')
      .references(() => players.id)
      .notNull(),
    tableId: integer('table_id')
      .references(() => pinballTables.id)
      .notNull(),
    bestScore: bigint('best_score', { mode: 'number' }).notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('table_scores_player_table_idx').on(table.playerId, table.tableId)],
);
