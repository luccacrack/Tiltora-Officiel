import express from 'express';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  AppServiceError,
  adminUpdateTableSettings,
  createCommunityTableForPlayer,
  deleteTableForPlayer,
  equipBallSkinForPlayer,
  finishRunForPlayer,
  getGlobalLeaderboard,
  getTableLeaderboard,
  listAllTables,
  openBallCrateForPlayer,
  startRunForPlayer,
  syncPlayerAndCredits,
  updatePlayerPseudo,
  updateTableForPlayer,
} from '../db/service.ts';
import type { RunMode } from '../shared/credits.ts';

export function normalizeNetlifyApiUrl(rawUrl: string): string {
  const queryIndex = rawUrl.indexOf('?');
  const rawPath = queryIndex >= 0 ? rawUrl.slice(0, queryIndex) : rawUrl;
  const query = queryIndex >= 0 ? rawUrl.slice(queryIndex) : '';

  let normalizedPath = rawPath || '/';
  const fnPrefix = '/.netlify/functions/api';

  if (normalizedPath === fnPrefix || normalizedPath.startsWith(`${fnPrefix}/`)) {
    const rest = normalizedPath.slice(fnPrefix.length);
    normalizedPath = rest ? `/api${rest}` : '/api';
  } else if (normalizedPath === '/') {
    normalizedPath = '/api';
  } else if (normalizedPath !== '/api' && !normalizedPath.startsWith('/api/')) {
    normalizedPath = `/api${normalizedPath.startsWith('/') ? '' : '/'}${normalizedPath}`;
  }

  return `${normalizedPath}${query}`;
}

function sendError(res: express.Response, error: unknown) {
  if (error instanceof AppServiceError) {
    res.status(error.status).json({ error: error.message, code: error.code });
    return;
  }
  const message = error instanceof Error ? error.message : 'Erreur serveur inattendue.';
  res.status(500).json({ error: message });
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/tables', async (_req, res) => {
    try {
      const tables = await listAllTables();
      res.json({ tables });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get('/api/tables/:id/leaderboard', async (req, res) => {
    try {
      const tableId = Number(req.params['id']);
      if (!Number.isInteger(tableId) || tableId <= 0) {
        res.status(400).json({ error: 'Identifiant de table invalide.' });
        return;
      }
      const entries = await getTableLeaderboard(tableId);
      res.json({ entries });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get('/api/leaderboard/global', async (_req, res) => {
    try {
      const entries = await getGlobalLeaderboard();
      res.json({ entries });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const emailVerified = Boolean(req.user!.emailVerified);
      const profile = await syncPlayerAndCredits(uid, email, { emailVerified });
      res.json({ profile });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.patch('/api/auth/pseudo', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const emailVerified = Boolean(req.user!.emailVerified);
      await syncPlayerAndCredits(uid, email, { emailVerified });
      const updated = await updatePlayerPseudo(uid, String(req.body?.pseudo ?? ''));
      const profile = await syncPlayerAndCredits(uid, email, { emailVerified });
      res.json({ profile, updatedPseudo: updated.pseudo });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/api/runs/start', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const emailVerified = Boolean(req.user!.emailVerified);
      const tableId = Number(req.body?.tableId);
      const mode: RunMode = req.body?.mode === 'free' ? 'free' : 'ranked';
      if (!Number.isInteger(tableId) || tableId <= 0) {
        res.status(400).json({ error: 'Identifiant de table invalide.' });
        return;
      }
      const result = await startRunForPlayer(uid, email, tableId, mode, { emailVerified });
      res.json(result);
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/api/runs/:runId/finish', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const runId = Number(req.params['runId']);
      if (!Number.isInteger(runId) || runId <= 0) {
        res.status(400).json({ error: 'Identifiant de partie invalide.' });
        return;
      }
      const result = await finishRunForPlayer(uid, runId, Number(req.body?.score ?? 0));
      res.json(result);
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/api/tables', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const emailVerified = Boolean(req.user!.emailVerified);
      const table = await createCommunityTableForPlayer(uid, email, req.body ?? {}, {
        emailVerified,
      });
      res.status(201).json({ table });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.put('/api/tables/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const emailVerified = Boolean(req.user!.emailVerified);
      const tableId = Number(req.params['id']);
      if (!Number.isInteger(tableId) || tableId <= 0) {
        res.status(400).json({ error: 'Identifiant de table invalide.' });
        return;
      }
      const result = await updateTableForPlayer(uid, email, tableId, req.body ?? {}, {
        emailVerified,
      });
      res.json(result);
    } catch (error) {
      sendError(res, error);
    }
  });

  app.delete('/api/tables/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const emailVerified = Boolean(req.user!.emailVerified);
      const tableId = Number(req.params['id']);
      if (!Number.isInteger(tableId) || tableId <= 0) {
        res.status(400).json({ error: 'Identifiant de table invalide.' });
        return;
      }
      const result = await deleteTableForPlayer(uid, email, tableId, { emailVerified });
      res.json(result);
    } catch (error) {
      sendError(res, error);
    }
  });

  app.patch('/api/admin/tables/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const tableId = Number(req.params['id']);
      if (!Number.isInteger(tableId) || tableId <= 0) {
        res.status(400).json({ error: 'Identifiant de table invalide.' });
        return;
      }
      const updated = await adminUpdateTableSettings(uid, tableId, req.body ?? {});
      res.json({ table: updated });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/api/shop/open-box', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const emailVerified = Boolean(req.user!.emailVerified);
      const rawBoxId =
        typeof req.body?.boxId === 'string' ? req.body.boxId.trim() : undefined;
      const result = await openBallCrateForPlayer(uid, email, rawBoxId, { emailVerified });
      res.json(result);
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/api/shop/equip-skin', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const emailVerified = Boolean(req.user!.emailVerified);
      const skinId = String(req.body?.skinId ?? '');
      const profile = await equipBallSkinForPlayer(uid, email, skinId, { emailVerified });
      res.json({ profile });
    } catch (error) {
      sendError(res, error);
    }
  });

  return app;
}
