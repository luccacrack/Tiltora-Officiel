import type { Request, Response, NextFunction } from 'express';
import {
  SupabaseAuthConfigError,
  verifySupabaseAccessToken,
  type VerifiedSupabaseUser,
} from '../lib/supabase-server.ts';

export interface AuthRequest extends Request {
  user?: VerifiedSupabaseUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Jeton d’authentification manquant.' });
    return;
  }

  try {
    req.user = await verifySupabaseAccessToken(token);
    next();
  } catch (error) {
    if (error instanceof SupabaseAuthConfigError) {
      res.status(503).json({ error: error.message });
      return;
    }
    res.status(401).json({ error: 'Session expirée ou invalide.' });
  }
};
