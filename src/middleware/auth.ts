import type { Request, Response, NextFunction } from 'express';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env['SUPABASE_URL'] || process.env['VITE_SUPABASE_URL'] || '',
  process.env['SUPABASE_SERVICE_ROLE_KEY'] || '',
  { auth: { persistSession: false, autoRefreshToken: false } },
);

export interface AuthRequest extends Request {
  user?: { uid: string; email: string };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const token = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : '';
  if (!token) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user?.email) {
    res.status(401).json({ error: 'Session expirée ou invalide.' });
    return;
  }
  req.user = { uid: data.user.id, email: data.user.email };
  next();
};
