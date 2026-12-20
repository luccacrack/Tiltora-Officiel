import { randomInt } from 'node:crypto';
import { and, asc, desc, eq, gte, ne, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { gameRuns, pinballTables, players, tableScores } from './schema.ts';
import {
  DEFAULT_BALL_BOX_ID,
  getBallBoxById,
  isValidBallBoxId,
  isValidBallSkinId,
  normalizeUnlockedSkins,
  resolveEquippedBallSkin,
  rollCrateSkin,
  type BallBoxId,
  type BallSkinId,
} from '../shared/ballSkins.ts';
import {
  BONUS_CREDITS_REWARD,
  GAME_COST_CREDITS,
  MAX_CREDITS,
  calculateCreditRegen,
  evaluateBonusEligibility,
  getNextRegenRemainingMs,
  resolveEditedTableModeration,
  type RunMode,
} from '../shared/credits.ts';
import {
  INITIAL_SEED_TABLES,
  type PinballTableData,
  type TableDifficulty,
  validateTableData,
} from '../shared/tableTypes.ts';

const ADMIN_EMAIL = (process.env['ADMIN_EMAIL'] || 'luccaldl20@gmail.com').toLowerCase();

export class AppServiceError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let seedPromise: Promise<void> | null = null;

async function ensureSchemaTables(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS players (
      id SERIAL PRIMARY KEY,
      uid TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL,
      pseudo TEXT NOT NULL UNIQUE,
      pseudo_needs_setup BOOLEAN NOT NULL DEFAULT TRUE,
      role TEXT NOT NULL DEFAULT 'player',
      credits INTEGER NOT NULL DEFAULT 10,
      last_credit_regen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      total_best_score BIGINT NOT NULL DEFAULT 0,
      games_played INTEGER NOT NULL DEFAULT 0,
      unlocked_ball_skins JSONB NOT NULL DEFAULT '["classic"]'::jsonb,
      equipped_ball_skin TEXT NOT NULL DEFAULT 'classic',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Migration additive sans perte de données pour les joueurs existants
  await db.execute(sql`
    ALTER TABLE players
    ADD COLUMN IF NOT EXISTS unlocked_ball_skins JSONB NOT NULL DEFAULT '["classic"]'::jsonb;
  `);
  await db.execute(sql`
    ALTER TABLE players
    ADD COLUMN IF NOT EXISTS equipped_ball_skin TEXT NOT NULL DEFAULT 'classic';
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS pinball_tables (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      creator_id INTEGER NOT NULL REFERENCES players(id),
      creator_pseudo TEXT NOT NULL,
      is_official BOOLEAN NOT NULL DEFAULT FALSE,
      is_admin_verified BOOLEAN NOT NULL DEFAULT FALSE,
      bonus_threshold BIGINT NOT NULL DEFAULT 0,
      difficulty TEXT NOT NULL DEFAULT 'Moyenne',
      table_data JSONB NOT NULL,
      play_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS game_runs (
      id SERIAL PRIMARY KEY,
      player_id INTEGER NOT NULL REFERENCES players(id),
      table_id INTEGER NOT NULL REFERENCES pinball_tables(id),
      mode TEXT NOT NULL DEFAULT 'ranked',
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      finished_at TIMESTAMPTZ,
      bonus_claimed_this_run BOOLEAN NOT NULL DEFAULT FALSE,
      final_score BIGINT NOT NULL DEFAULT 0,
      is_completed BOOLEAN NOT NULL DEFAULT FALSE
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS table_scores (
      id SERIAL PRIMARY KEY,
      player_id INTEGER NOT NULL REFERENCES players(id),
      table_id INTEGER NOT NULL REFERENCES pinball_tables(id),
      best_score BIGINT NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS table_scores_player_table_idx
    ON table_scores (player_id, table_id);
  `);
}

async function ensurePlayerBallSkinColumns(): Promise<void> {
  // Vérifie d'abord la présence des colonnes additives pour éviter un ALTER inutile
  // (et ne jamais bloquer le démarrage si le rôle SQL runtime n'est pas propriétaire de la table).
  const check = await db.execute(sql`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'players'
      AND column_name IN ('unlocked_ball_skins', 'equipped_ball_skin');
  `);
  const rows = check.rows;
  const existingCols = new Set(rows.map((r) => String(r['column_name'] ?? '')));
  const needsUnlocked = !existingCols.has('unlocked_ball_skins');
  const needsEquipped = !existingCols.has('equipped_ball_skin');
  if (!needsUnlocked && !needsEquipped) return;

  try {
    if (needsUnlocked) {
      await db.execute(sql`
        ALTER TABLE players
        ADD COLUMN IF NOT EXISTS unlocked_ball_skins JSONB NOT NULL DEFAULT '["classic"]'::jsonb;
      `);
    }
    if (needsEquipped) {
      await db.execute(sql`
        ALTER TABLE players
        ADD COLUMN IF NOT EXISTS equipped_ball_skin TEXT NOT NULL DEFAULT 'classic';
      `);
    }
  } catch (err) {
    const pgCode =
      typeof err === 'object' && err !== null && 'cause' in err
        ? (err.cause as { code?: string } | undefined)?.code
        : undefined;
    if (pgCode === '42501') {
      console.warn('Skipping runtime ALTER TABLE players (insufficient privileges). Run schema migration.');
      return;
    }
    throw err;
  }
}

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      let existing: Array<{ id: number }>;
      try {
        existing = await db.select({ id: pinballTables.id }).from(pinballTables).limit(1);
      } catch (err) {
        const pgCode =
          typeof err === 'object' && err !== null && 'cause' in err
            ? (err.cause as { code?: string } | undefined)?.code
            : undefined;
        if (pgCode !== '42P01') throw err;
        await ensureSchemaTables();
        existing = await db.select({ id: pinballTables.id }).from(pinballTables).limit(1);
      }

      // Toujours vérifier les colonnes additives sur `players` même si les tables existent déjà
      await ensurePlayerBallSkinColumns();

      if (existing.length > 0) {
        // Met à jour la géométrie des tables officielles initiales sans toucher aux scores ni aux tables custom
        for (const seed of INITIAL_SEED_TABLES) {
          if (seed.isOfficial) {
            await db
              .update(pinballTables)
              .set({
                description: seed.description,
                tableData: seed.tableData,
              })
              .where(and(eq(pinballTables.name, seed.name), eq(pinballTables.isOfficial, true)));
          }
        }
        return;
      }

      // Si l'admin a supprimé toutes les tables (y compris les officielles), ne pas réinjecter les tables de démo
      const [existingSeedAdmin] = await db
        .select({ id: players.id })
        .from(players)
        .where(eq(players.uid, 'seed-club-admin'))
        .limit(1);
      if (existingSeedAdmin) {
        return;
      }

      // Crée le créateur officiel + 2 joueurs de démonstration pour les classements initiaux
      const [adminCreator] = await db
        .insert(players)
        .values({
          uid: 'seed-club-admin',
          email: ADMIN_EMAIL,
          pseudo: 'ArchitecteClub',
          pseudoNeedsSetup: false,
          role: 'admin',
          credits: 20,
          totalBestScore: 0,
        })
        .onConflictDoNothing()
        .returning();

      const creatorRow =
        adminCreator ??
        (await db.select().from(players).where(eq(players.uid, 'seed-club-admin')).limit(1))[0];

      if (!creatorRow) return;

      const insertedTables = [];
      for (const seed of INITIAL_SEED_TABLES) {
        const [row] = await db
          .insert(pinballTables)
          .values({
            name: seed.name,
            description: seed.description,
            creatorId: creatorRow.id,
            creatorPseudo: creatorRow.pseudo,
            isOfficial: seed.isOfficial,
            isAdminVerified: seed.isAdminVerified,
            bonusThreshold: seed.bonusThreshold,
            difficulty: seed.difficulty,
            tableData: seed.tableData,
            playCount: seed.isOfficial ? 18 : 6,
          })
          .returning();
        insertedTables.push(row);
      }

      // Joueurs vitrine pour peupler les classements dès la première visite
      const demoPlayers = [
        { uid: 'seed-player-lucie', email: 'lucie@flipper.club', pseudo: 'Lucie_Arcade' },
        { uid: 'seed-player-marc', email: 'marc@flipper.club', pseudo: 'Marc_Flipper' },
      ];

      for (const dp of demoPlayers) {
        await db
          .insert(players)
          .values({
            uid: dp.uid,
            email: dp.email,
            pseudo: dp.pseudo,
            pseudoNeedsSetup: false,
            role: 'player',
            credits: 12,
          })
          .onConflictDoNothing();
      }

      const lucie = (await db.select().from(players).where(eq(players.uid, 'seed-player-lucie')).limit(1))[0];
      const marc = (await db.select().from(players).where(eq(players.uid, 'seed-player-marc')).limit(1))[0];

      if (lucie && marc && insertedTables.length >= 3) {
        const scoreSeed = [
          { playerId: lucie.id, tableId: insertedTables[0].id, bestScore: 31_450_000 },
          { playerId: marc.id, tableId: insertedTables[0].id, bestScore: 22_800_000 },
          { playerId: lucie.id, tableId: insertedTables[1].id, bestScore: 118_200_000 },
          { playerId: marc.id, tableId: insertedTables[1].id, bestScore: 134_900_000 },
          { playerId: lucie.id, tableId: insertedTables[2].id, bestScore: 1_120_000_000 },
          { playerId: marc.id, tableId: insertedTables[2].id, bestScore: 890_500_000 },
        ];

        for (const s of scoreSeed) {
          await db.insert(tableScores).values(s).onConflictDoNothing();
        }

        await db
          .update(players)
          .set({ totalBestScore: 31_450_000 + 118_200_000 + 1_120_000_000, gamesPlayed: 14 })
          .where(eq(players.id, lucie.id));
        await db
          .update(players)
          .set({ totalBestScore: 22_800_000 + 134_900_000 + 890_500_000, gamesPlayed: 11 })
          .where(eq(players.id, marc.id));
      }
    } catch (error) {
      seedPromise = null;
      console.error('Database seed failed:', error);
      throw new Error('Initialisation de la base impossible.', { cause: error });
    }
  })();
  return seedPromise;
}

function buildDefaultPseudo(email: string, uid: string): string {
  const base = (email.split('@')[0] || 'Joueur')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 12);
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4) || '01';
  const candidate = `${base || 'Joueur'}_${suffix}`;
  return candidate.slice(0, 20);
}

export async function syncPlayerAndCredits(
  uid: string,
  email: string,
  options: { emailVerified?: boolean } = {},
) {
  try {
    await ensureSeeded();
    const normalizedEmail = email.trim().toLowerCase();
    const isAdminEmail = normalizedEmail === ADMIN_EMAIL;

    const existingRows = await db.select().from(players).where(eq(players.uid, uid)).limit(1);
    let player = existingRows[0];

    // Préserve les comptes existants (cartes publiées, scores, crédits, pseudo, rôle admin)
    // lors du passage de Firebase Auth vers Supabase Google OAuth en rattachant par email vérifié.
    if (!player && normalizedEmail && options.emailVerified) {
      const legacyRows = await db
        .select()
        .from(players)
        .where(
          and(
            sql`LOWER(${players.email}) = LOWER(${normalizedEmail})`,
            sql`${players.uid} NOT LIKE 'seed-%'`,
          ),
        )
        .orderBy(desc(players.totalBestScore), asc(players.id))
        .limit(1);

      if (legacyRows[0]) {
        const [relinked] = await db
          .update(players)
          .set({
            uid,
            email: normalizedEmail,
            role: isAdminEmail ? 'admin' : legacyRows[0].role,
          })
          .where(eq(players.id, legacyRows[0].id))
          .returning();
        player = relinked;
      }
    }

    if (!player) {
      const initialPseudo = buildDefaultPseudo(normalizedEmail, uid);
      const [inserted] = await db
        .insert(players)
        .values({
          uid,
          email: normalizedEmail,
          pseudo: initialPseudo,
          pseudoNeedsSetup: true,
          role: isAdminEmail ? 'admin' : 'player',
          credits: 10,
          lastCreditRegen: new Date(),
        })
        .onConflictDoUpdate({
          target: players.uid,
          set: { email: normalizedEmail },
        })
        .returning();
      player = inserted;
    } else if (isAdminEmail && player.role !== 'admin') {
      const [promoted] = await db
        .update(players)
        .set({ role: 'admin' })
        .where(eq(players.id, player.id))
        .returning();
      player = promoted;
    }

    const nowMs = Date.now();
    const regen = calculateCreditRegen(
      player.credits,
      player.lastCreditRegen.getTime(),
      nowMs,
      MAX_CREDITS,
    );

    if (regen.added > 0 || regen.lastCreditRegenMs !== player.lastCreditRegen.getTime()) {
      const [updated] = await db
        .update(players)
        .set({
          credits: regen.credits,
          lastCreditRegen: new Date(regen.lastCreditRegenMs),
        })
        .where(eq(players.id, player.id))
        .returning();
      player = updated;
    }

    return {
      id: player.id,
      uid: player.uid,
      email: player.email,
      pseudo: player.pseudo,
      pseudoNeedsSetup: player.pseudoNeedsSetup,
      role: player.role as 'player' | 'admin',
      credits: player.credits,
      maxCredits: MAX_CREDITS,
      lastCreditRegen: player.lastCreditRegen.toISOString(),
      nextRegenRemainingMs: getNextRegenRemainingMs(
        player.credits,
        player.lastCreditRegen.getTime(),
        nowMs,
        MAX_CREDITS,
      ),
      creditsAddedOnSync: regen.added,
      totalBestScore: player.totalBestScore,
      gamesPlayed: player.gamesPlayed,
      unlockedBallSkins: normalizeUnlockedSkins(player.unlockedBallSkins),
      equippedBallSkin: resolveEquippedBallSkin(
        player.equippedBallSkin,
        normalizeUnlockedSkins(player.unlockedBallSkins),
      ),
    };
  } catch (error) {
    if (error instanceof AppServiceError) throw error;
    console.error('syncPlayerAndCredits failed:', error);
    throw new Error('Impossible de synchroniser le profil joueur.', { cause: error });
  }
}

export async function updatePlayerPseudo(uid: string, rawPseudo: string) {
  const trimmed = rawPseudo.trim();
  if (!/^[a-zA-Z0-9_-]{3,20}$/.test(trimmed)) {
    throw new AppServiceError(
      400,
      'INVALID_PSEUDO',
      'Le pseudo doit contenir entre 3 et 20 caractères (lettres, chiffres, _ ou -).',
    );
  }

  try {
    const conflict = await db
      .select({ id: players.id })
      .from(players)
      .where(and(sql`LOWER(${players.pseudo}) = LOWER(${trimmed})`, ne(players.uid, uid)))
      .limit(1);

    if (conflict.length > 0) {
      throw new AppServiceError(409, 'PSEUDO_TAKEN', 'Ce pseudo est déjà utilisé par un autre joueur.');
    }

    const [updated] = await db
      .update(players)
      .set({ pseudo: trimmed, pseudoNeedsSetup: false })
      .where(eq(players.uid, uid))
      .returning();

    if (!updated) {
      throw new AppServiceError(404, 'PLAYER_NOT_FOUND', 'Profil joueur introuvable.');
    }

    await db
      .update(pinballTables)
      .set({ creatorPseudo: trimmed })
      .where(eq(pinballTables.creatorId, updated.id));

    return updated;
  } catch (error) {
    if (error instanceof AppServiceError) throw error;
    console.error('updatePlayerPseudo failed:', error);
    throw new Error('Impossible de mettre à jour le pseudo.', { cause: error });
  }
}

export async function listAllTables() {
  try {
    await ensureSeeded();
    const tables = await db
      .select()
      .from(pinballTables)
      .orderBy(desc(pinballTables.isOfficial), desc(pinballTables.isAdminVerified), desc(pinballTables.playCount));

    const bestScores = await db
      .select({
        tableId: tableScores.tableId,
        bestScore: tableScores.bestScore,
        pseudo: players.pseudo,
      })
      .from(tableScores)
      .innerJoin(players, eq(tableScores.playerId, players.id))
      .orderBy(desc(tableScores.bestScore));

    const topMap = new Map<number, { bestScore: number; pseudo: string }>();
    for (const row of bestScores) {
      if (!topMap.has(row.tableId)) {
        topMap.set(row.tableId, { bestScore: row.bestScore, pseudo: row.pseudo });
      }
    }

    return tables.map((t) => {
      const top = topMap.get(t.id);
      return {
        ...t,
        topScore: top?.bestScore ?? 0,
        topPlayerPseudo: top?.pseudo ?? null,
        createdAt: t.createdAt.toISOString(),
      };
    });
  } catch (error) {
    console.error('listAllTables failed:', error);
    throw new Error('Impossible de charger le catalogue des tables.', { cause: error });
  }
}

export async function getTableLeaderboard(tableId: number) {
  try {
    await ensureSeeded();
    return await db
      .select({
        playerId: players.id,
        pseudo: players.pseudo,
        bestScore: tableScores.bestScore,
        updatedAt: tableScores.updatedAt,
      })
      .from(tableScores)
      .innerJoin(players, eq(tableScores.playerId, players.id))
      .where(eq(tableScores.tableId, tableId))
      .orderBy(desc(tableScores.bestScore))
      .limit(25);
  } catch (error) {
    console.error('getTableLeaderboard failed:', error);
    throw new Error('Impossible de charger le classement de la table.', { cause: error });
  }
}

export async function getGlobalLeaderboard() {
  try {
    await ensureSeeded();
    return await db
      .select({
        playerId: players.id,
        pseudo: players.pseudo,
        role: players.role,
        totalBestScore: players.totalBestScore,
        gamesPlayed: players.gamesPlayed,
      })
      .from(players)
      .where(gte(players.totalBestScore, 1))
      .orderBy(desc(players.totalBestScore))
      .limit(25);
  } catch (error) {
    console.error('getGlobalLeaderboard failed:', error);
    throw new Error('Impossible de charger le classement général.', { cause: error });
  }
}

export async function startRunForPlayer(
  uid: string,
  email: string,
  tableId: number,
  mode: RunMode,
  options: { emailVerified?: boolean } = {},
) {
  try {
    await syncPlayerAndCredits(uid, email, options);

    return await db.transaction(async (tx) => {
      const [player] = await tx.select().from(players).where(eq(players.uid, uid)).limit(1);
      if (!player) throw new AppServiceError(404, 'PLAYER_NOT_FOUND', 'Joueur introuvable.');

      const [table] = await tx
        .select()
        .from(pinballTables)
        .where(eq(pinballTables.id, tableId))
        .limit(1);
      if (!table) throw new AppServiceError(404, 'TABLE_NOT_FOUND', 'Table introuvable.');

      let remainingCredits = player.credits;

      if (mode === 'ranked') {
        const updatedPlayers = await tx
          .update(players)
          .set({
            credits: sql`${players.credits} - ${GAME_COST_CREDITS}`,
            gamesPlayed: sql`${players.gamesPlayed} + 1`,
          })
          .where(and(eq(players.id, player.id), gte(players.credits, GAME_COST_CREDITS)))
          .returning();

        if (updatedPlayers.length === 0) {
          throw new AppServiceError(
            402,
            'INSUFFICIENT_CREDITS',
            'Crédits insuffisants pour une partie classée. Jouez en Mode Libre ou attendez la recharge horaire.',
          );
        }
        remainingCredits = updatedPlayers[0].credits;
      }

      await tx
        .update(pinballTables)
        .set({ playCount: sql`${pinballTables.playCount} + 1` })
        .where(eq(pinballTables.id, table.id));

      const [run] = await tx
        .insert(gameRuns)
        .values({
          playerId: player.id,
          tableId: table.id,
          mode,
          bonusClaimedThisRun: false,
          finalScore: 0,
          isCompleted: false,
        })
        .returning();

      return {
        runId: run.id,
        mode,
        credits: remainingCredits,
        tableId: table.id,
      };
    });
  } catch (error) {
    if (error instanceof AppServiceError) throw error;
    console.error('startRunForPlayer failed:', error);
    throw new Error('Impossible de démarrer la partie.', { cause: error });
  }
}

export async function finishRunForPlayer(uid: string, runId: number, rawScore: number) {
  const cleanScore = Math.max(0, Math.floor(Number(rawScore) || 0));
  if (!Number.isFinite(cleanScore) || cleanScore < 0) {
    throw new AppServiceError(400, 'INVALID_SCORE', 'Score invalide.');
  }

  try {
    return await db.transaction(async (tx) => {
      const [player] = await tx.select().from(players).where(eq(players.uid, uid)).limit(1);
      if (!player) throw new AppServiceError(404, 'PLAYER_NOT_FOUND', 'Joueur introuvable.');

      const [run] = await tx.select().from(gameRuns).where(eq(gameRuns.id, runId)).limit(1);
      if (!run || run.playerId !== player.id) {
        throw new AppServiceError(404, 'RUN_NOT_FOUND', 'Session de partie introuvable.');
      }
      if (run.isCompleted) {
        throw new AppServiceError(409, 'RUN_ALREADY_COMPLETED', 'Cette partie est déjà enregistrée.');
      }

      const [table] = await tx
        .select()
        .from(pinballTables)
        .where(eq(pinballTables.id, run.tableId))
        .limit(1);
      if (!table) throw new AppServiceError(404, 'TABLE_NOT_FOUND', 'Table introuvable.');

      const elapsedSec = Math.max(2, (Date.now() - run.startedAt.getTime()) / 1000);
      const maxPlausibleScore = Math.max(500_000_000, elapsedSec * 250_000_000);
      if (cleanScore > maxPlausibleScore) {
        throw new AppServiceError(400, 'SCORE_REJECTED', 'Score rejeté par le contrôle de cohérence.');
      }

      const bonusEligible = evaluateBonusEligibility({
        mode: run.mode as RunMode,
        isOfficial: table.isOfficial,
        isAdminVerified: table.isAdminVerified,
        score: cleanScore,
        bonusThreshold: table.bonusThreshold,
        bonusClaimedThisRun: run.bonusClaimedThisRun,
      });

      await tx
        .update(gameRuns)
        .set({
          isCompleted: true,
          finishedAt: new Date(),
          finalScore: cleanScore,
          bonusClaimedThisRun: bonusEligible ? true : run.bonusClaimedThisRun,
        })
        .where(eq(gameRuns.id, run.id));

      let updatedCredits = player.credits;
      let bonusCreditsAdded = 0;
      if (bonusEligible) {
        const prevCredits = player.credits;
        const [creditedPlayer] = await tx
          .update(players)
          .set({
            credits: sql`LEAST(${MAX_CREDITS}, ${players.credits} + ${BONUS_CREDITS_REWARD})`,
          })
          .where(eq(players.id, player.id))
          .returning();
        updatedCredits = creditedPlayer.credits;
        bonusCreditsAdded = Math.max(0, updatedCredits - prevCredits);
      }

      let isNewRecord = false;
      let totalBestScore = player.totalBestScore;

      if (run.mode === 'ranked' && cleanScore > 0) {
        const existingScoreRows = await tx
          .select()
          .from(tableScores)
          .where(and(eq(tableScores.playerId, player.id), eq(tableScores.tableId, table.id)))
          .limit(1);

        const prevBest = existingScoreRows[0]?.bestScore ?? 0;
        if (cleanScore > prevBest) {
          isNewRecord = true;
          await tx
            .insert(tableScores)
            .values({
              playerId: player.id,
              tableId: table.id,
              bestScore: cleanScore,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: [tableScores.playerId, tableScores.tableId],
              set: {
                bestScore: cleanScore,
                updatedAt: new Date(),
              },
            });

          const [sumRow] = await tx
            .select({
              total: sql<number>`COALESCE(SUM(${tableScores.bestScore}), 0)::bigint`,
            })
            .from(tableScores)
            .where(eq(tableScores.playerId, player.id));

          totalBestScore = Number(sumRow?.total ?? cleanScore);
          await tx
            .update(players)
            .set({ totalBestScore })
            .where(eq(players.id, player.id));
        }
      }

      return {
        finalScore: cleanScore,
        mode: run.mode as RunMode,
        bonusAwarded: bonusEligible,
        bonusCredits: bonusEligible ? bonusCreditsAdded : 0,
        credits: updatedCredits,
        totalBestScore,
        isNewRecord,
      };
    });
  } catch (error) {
    if (error instanceof AppServiceError) throw error;
    console.error('finishRunForPlayer failed:', error);
    throw new Error('Impossible d’enregistrer le score final.', { cause: error });
  }
}

export async function createCommunityTableForPlayer(
  uid: string,
  email: string,
  input: {
    name: string;
    description: string;
    difficulty: TableDifficulty;
    tableData: PinballTableData;
  },
  options: { emailVerified?: boolean } = {},
) {
  const name = (input.name || '').trim();
  const description = (input.description || '').trim();

  if (name.length < 3 || name.length > 50) {
    throw new AppServiceError(400, 'INVALID_NAME', 'Le nom de la table doit faire entre 3 et 50 caractères.');
  }
  if (description.length < 10 || description.length > 300) {
    throw new AppServiceError(
      400,
      'INVALID_DESC',
      'La description doit faire entre 10 et 300 caractères.',
    );
  }
  const validationErr = validateTableData(input.tableData);
  if (validationErr) {
    throw new AppServiceError(400, 'INVALID_TABLE_DATA', validationErr);
  }

  try {
    const profile = await syncPlayerAndCredits(uid, email, options);
    const [created] = await db
      .insert(pinballTables)
      .values({
        name,
        description,
        creatorId: profile.id,
        creatorPseudo: profile.pseudo,
        isOfficial: false,
        isAdminVerified: false,
        bonusThreshold: 0,
        difficulty: input.difficulty || 'Moyenne',
        tableData: input.tableData,
        playCount: 0,
      })
      .returning();

    return {
      ...created,
      topScore: 0,
      topPlayerPseudo: null,
      createdAt: created.createdAt.toISOString(),
    };
  } catch (error) {
    if (error instanceof AppServiceError) throw error;
    console.error('createCommunityTableForPlayer failed:', error);
    throw new Error('Impossible de publier la table.', { cause: error });
  }
}

const VALID_DIFFICULTIES: readonly TableDifficulty[] = ['Facile', 'Moyenne', 'Difficile'];

export async function updateTableForPlayer(
  uid: string,
  email: string,
  tableId: number,
  input: {
    name: string;
    description: string;
    difficulty: TableDifficulty;
    tableData: PinballTableData;
  },
  options: { emailVerified?: boolean } = {},
) {
  const name = (input.name || '').trim();
  const description = (input.description || '').trim();
  const difficulty: TableDifficulty = VALID_DIFFICULTIES.includes(input.difficulty)
    ? input.difficulty
    : 'Moyenne';

  if (name.length < 3 || name.length > 50) {
    throw new AppServiceError(400, 'INVALID_NAME', 'Le nom de la table doit faire entre 3 et 50 caractères.');
  }
  if (description.length < 10 || description.length > 300) {
    throw new AppServiceError(
      400,
      'INVALID_DESC',
      'La description doit faire entre 10 et 300 caractères.',
    );
  }
  const validationErr = validateTableData(input.tableData);
  if (validationErr) {
    throw new AppServiceError(400, 'INVALID_TABLE_DATA', validationErr);
  }

  try {
    const profile = await syncPlayerAndCredits(uid, email, options);
    const [existing] = await db
      .select()
      .from(pinballTables)
      .where(eq(pinballTables.id, tableId))
      .limit(1);

    if (!existing) {
      throw new AppServiceError(404, 'TABLE_NOT_FOUND', 'Table introuvable.');
    }

    if (existing.isOfficial && profile.role !== 'admin') {
      throw new AppServiceError(
        403,
        'FORBIDDEN',
        'Seul un administrateur peut modifier une table officielle.',
      );
    }
    if (!existing.isOfficial && existing.creatorId !== profile.id && profile.role !== 'admin') {
      throw new AppServiceError(
        403,
        'FORBIDDEN',
        'Vous ne pouvez modifier que les tables que vous avez publiées.',
      );
    }

    const moderation = resolveEditedTableModeration({
      isOfficial: existing.isOfficial,
      isAdminVerified: existing.isAdminVerified,
      bonusThreshold: existing.bonusThreshold,
    });

    const [updated] = await db
      .update(pinballTables)
      .set({
        name,
        description,
        difficulty,
        tableData: input.tableData,
        isAdminVerified: moderation.isAdminVerified,
        bonusThreshold: moderation.bonusThreshold,
      })
      .where(eq(pinballTables.id, tableId))
      .returning();

    const [topScoreRow] = await db
      .select({
        bestScore: tableScores.bestScore,
        pseudo: players.pseudo,
      })
      .from(tableScores)
      .innerJoin(players, eq(tableScores.playerId, players.id))
      .where(eq(tableScores.tableId, tableId))
      .orderBy(desc(tableScores.bestScore))
      .limit(1);

    return {
      table: {
        ...updated,
        topScore: topScoreRow?.bestScore ?? 0,
        topPlayerPseudo: topScoreRow?.pseudo ?? null,
        createdAt: updated.createdAt.toISOString(),
      },
      bonusCleared: moderation.bonusCleared,
    };
  } catch (error) {
    if (error instanceof AppServiceError) throw error;
    console.error('updateTableForPlayer failed:', error);
    throw new Error('Impossible de modifier cette table.', { cause: error });
  }
}

export async function deleteTableForPlayer(
  uid: string,
  email: string,
  tableId: number,
  options: { emailVerified?: boolean } = {},
) {
  try {
    const profile = await syncPlayerAndCredits(uid, email, options);

    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(pinballTables)
        .where(eq(pinballTables.id, tableId))
        .limit(1);

      if (!existing) {
        throw new AppServiceError(404, 'TABLE_NOT_FOUND', 'Table introuvable.');
      }
      if (existing.isOfficial && profile.role !== 'admin') {
        throw new AppServiceError(
          403,
          'FORBIDDEN',
          'Seul un administrateur peut supprimer une table officielle.',
        );
      }
      if (!existing.isOfficial && existing.creatorId !== profile.id && profile.role !== 'admin') {
        throw new AppServiceError(
          403,
          'FORBIDDEN',
          'Vous ne pouvez supprimer que les tables que vous avez publiées.',
        );
      }

      const affectedScoreRows = await tx
        .select({ playerId: tableScores.playerId })
        .from(tableScores)
        .where(eq(tableScores.tableId, tableId));

      await tx.delete(gameRuns).where(eq(gameRuns.tableId, tableId));
      await tx.delete(tableScores).where(eq(tableScores.tableId, tableId));
      await tx.delete(pinballTables).where(eq(pinballTables.id, tableId));

      const uniquePlayerIds = Array.from(new Set(affectedScoreRows.map((r) => r.playerId)));
      for (const pid of uniquePlayerIds) {
        const [sumRow] = await tx
          .select({
            total: sql<number>`COALESCE(SUM(${tableScores.bestScore}), 0)::bigint`,
          })
          .from(tableScores)
          .where(eq(tableScores.playerId, pid));

        await tx
          .update(players)
          .set({ totalBestScore: Number(sumRow?.total ?? 0) })
          .where(eq(players.id, pid));
      }

      return { deletedId: tableId };
    });
  } catch (error) {
    if (error instanceof AppServiceError) throw error;
    console.error('deleteTableForPlayer failed:', error);
    throw new Error('Impossible de supprimer cette table.', { cause: error });
  }
}

export async function adminUpdateTableSettings(
  uid: string,
  tableId: number,
  updates: {
    isOfficial?: boolean;
    isAdminVerified?: boolean;
    bonusThreshold?: number;
    difficulty?: TableDifficulty;
  },
) {
  try {
    const [caller] = await db.select().from(players).where(eq(players.uid, uid)).limit(1);
    if (!caller || caller.role !== 'admin') {
      throw new AppServiceError(403, 'FORBIDDEN', 'Accès réservé à l’administrateur.');
    }

    const [existing] = await db
      .select()
      .from(pinballTables)
      .where(eq(pinballTables.id, tableId))
      .limit(1);
    if (!existing) {
      throw new AppServiceError(404, 'TABLE_NOT_FOUND', 'Table introuvable.');
    }

    const nextOfficial =
      typeof updates.isOfficial === 'boolean' ? updates.isOfficial : existing.isOfficial;
    const nextVerified =
      typeof updates.isAdminVerified === 'boolean'
        ? updates.isAdminVerified
        : existing.isAdminVerified;
    const nextThreshold =
      typeof updates.bonusThreshold === 'number' && Number.isFinite(updates.bonusThreshold)
        ? Math.max(0, Math.floor(updates.bonusThreshold))
        : existing.bonusThreshold;
    const nextDifficulty = updates.difficulty ?? existing.difficulty;

    const [updated] = await db
      .update(pinballTables)
      .set({
        isOfficial: nextOfficial,
        isAdminVerified: nextVerified,
        bonusThreshold: nextThreshold,
        difficulty: nextDifficulty,
      })
      .where(eq(pinballTables.id, tableId))
      .returning();

    return {
      ...updated,
      createdAt: updated.createdAt.toISOString(),
    };
  } catch (error) {
    if (error instanceof AppServiceError) throw error;
    console.error('adminUpdateTableSettings failed:', error);
    throw new Error('Impossible de modifier les paramètres de la table.', { cause: error });
  }
}

export async function openBallCrateForPlayer(
  uid: string,
  email: string,
  rawBoxId?: string,
  opts?: { emailVerified?: boolean },
): Promise<{
  boxId: BallBoxId;
  skinId: BallSkinId;
  alreadyOwned: boolean;
  credits: number;
  unlockedBallSkins: BallSkinId[];
  equippedBallSkin: BallSkinId;
}> {
  try {
    const boxId: BallBoxId =
      rawBoxId === undefined || rawBoxId === ''
        ? DEFAULT_BALL_BOX_ID
        : isValidBallBoxId(rawBoxId)
          ? rawBoxId
          : (() => {
              throw new AppServiceError(400, 'INVALID_BOX', 'Boîte de skins introuvable.');
            })();
    const box = getBallBoxById(boxId);

    await syncPlayerAndCredits(uid, email, opts);

    return await db.transaction(async (tx) => {
      const [debitedPlayer] = await tx
        .update(players)
        .set({
          credits: sql`${players.credits} - ${box.costCredits}`,
        })
        .where(and(eq(players.uid, uid), gte(players.credits, box.costCredits)))
        .returning();

      if (!debitedPlayer) {
        throw new AppServiceError(
          402,
          'INSUFFICIENT_CREDITS',
          `Il vous faut ${box.costCredits} crédits pour ouvrir la ${box.name}.`,
        );
      }

      // Tirage pondéré serveur (0 <= r < 1) via RNG cryptographique
      const rollFraction = randomInt(0, 1_000_000) / 1_000_000;
      const rolledSkin = rollCrateSkin(boxId, rollFraction);

      const currentUnlocked = normalizeUnlockedSkins(debitedPlayer.unlockedBallSkins);
      const alreadyOwned = currentUnlocked.includes(rolledSkin.id);
      const nextUnlocked: BallSkinId[] = alreadyOwned
        ? currentUnlocked
        : [...currentUnlocked, rolledSkin.id];

      if (!alreadyOwned) {
        await tx
          .update(players)
          .set({ unlockedBallSkins: nextUnlocked })
          .where(eq(players.id, debitedPlayer.id));
      }

      return {
        boxId,
        skinId: rolledSkin.id,
        alreadyOwned,
        credits: debitedPlayer.credits,
        unlockedBallSkins: nextUnlocked,
        equippedBallSkin: resolveEquippedBallSkin(debitedPlayer.equippedBallSkin, nextUnlocked),
      };
    });
  } catch (error) {
    if (error instanceof AppServiceError) throw error;
    console.error('openBallCrateForPlayer failed:', error);
    throw new Error('Impossible d’ouvrir la boîte pour le moment.', { cause: error });
  }
}

export async function equipBallSkinForPlayer(
  uid: string,
  email: string,
  rawSkinId: string,
  opts?: { emailVerified?: boolean },
) {
  try {
    if (!isValidBallSkinId(rawSkinId)) {
      throw new AppServiceError(400, 'INVALID_SKIN', 'Skin de bille invalide.');
    }

    await syncPlayerAndCredits(uid, email, opts);

    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.uid, uid))
      .limit(1);
    if (!player) {
      throw new AppServiceError(404, 'PLAYER_NOT_FOUND', 'Profil joueur introuvable.');
    }

    const unlocked = normalizeUnlockedSkins(player.unlockedBallSkins);
    if (!unlocked.includes(rawSkinId)) {
      throw new AppServiceError(403, 'SKIN_LOCKED', 'Vous devez d’abord débloquer ce skin.');
    }

    await db
      .update(players)
      .set({ equippedBallSkin: rawSkinId })
      .where(eq(players.id, player.id));

    return await syncPlayerAndCredits(uid, email, opts);
  } catch (error) {
    if (error instanceof AppServiceError) throw error;
    console.error('equipBallSkinForPlayer failed:', error);
    throw new Error('Impossible d’équiper ce skin de bille.', { cause: error });
  }
}
