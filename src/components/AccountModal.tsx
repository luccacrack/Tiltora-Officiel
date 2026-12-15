import { useEffect, useState } from 'react';
import { Clock, Coins, LogOut, UserCheck, X } from 'lucide-react';
import {
  CREDITS_PER_HOUR,
  MAX_CREDITS,
  formatCountdownMs,
  formatScore,
} from '../shared/credits';
import { authFetch, isSupabaseConfigured } from '../lib/supabase';
import type { PlayerProfile } from '../types/app';

interface AccountModalProps {
  open: boolean;
  profile: PlayerProfile | null;
  authLoading: boolean;
  authError: string | null;
  onClose: () => void;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (email: string, password: string) => Promise<{ needsEmailConfirmation: boolean }>;
  onSignOut: () => void;
  onProfileRefreshed: (profile: PlayerProfile) => void;
}

export function AccountModal({
  open,
  profile,
  authLoading,
  authError,
  onClose,
  onSignIn,
  onSignUp,
  onSignOut,
  onProfileRefreshed,
}: AccountModalProps) {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [pseudoInput, setPseudoInput] = useState(profile?.pseudo ?? '');
  const [savingPseudo, setSavingPseudo] = useState(false);
  const [pseudoMessage, setPseudoMessage] = useState<string | null>(null);
  const [pseudoError, setPseudoError] = useState<string | null>(null);
  const [countdownMs, setCountdownMs] = useState(profile?.nextRegenRemainingMs ?? 0);

  useEffect(() => {
    if (profile) {
      setPseudoInput(profile.pseudo);
      setCountdownMs(profile.nextRegenRemainingMs);
    }
  }, [profile]);

  useEffect(() => {
    if (!open || !profile || profile.credits >= MAX_CREDITS) return;
    const interval = setInterval(() => {
      setCountdownMs((prev) => Math.max(0, prev - 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [open, profile]);

  if (!open) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthNotice(null);
    if (authMode === 'login') {
      await onSignIn(emailInput, passwordInput);
    } else {
      const result = await onSignUp(emailInput, passwordInput);
      if (result.needsEmailConfirmation) {
        setAuthNotice(
          'Compte créé ! Vérifie ta boîte mail pour confirmer ton adresse, puis connecte-toi.',
        );
        setAuthMode('login');
      }
    }
  };

  const handleSavePseudo = async (e: React.FormEvent) => {
    e.preventDefault();
    setPseudoError(null);
    setPseudoMessage(null);
    setSavingPseudo(true);
    try {
      const res = await authFetch('/api/auth/pseudo', {
        method: 'PATCH',
        body: JSON.stringify({ pseudo: pseudoInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de modifier le pseudo.');
      }
      onProfileRefreshed(data.profile);
      setPseudoMessage('Pseudo mis à jour et réservé !');
    } catch (err) {
      setPseudoError(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setSavingPseudo(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#131823] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <h2 id="account-modal-title" className="text-lg font-bold text-white">
            {profile ? 'Compte Joueur & Crédits' : 'Connexion au Club (Supabase)'}
          </h2>
          <button
            type="button"
            aria-label="Fermer la fenêtre"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!profile ? (
          <div className="mt-5 space-y-4">
            <p className="text-sm text-slate-300 leading-relaxed">
              Connecte-toi avec ton compte Supabase pour obtenir ton pseudo unique, enregistrer tes
              records, publier tes tables et recevoir +{CREDITS_PER_HOUR} crédits par heure.
            </p>

            {!isSupabaseConfigured && (
              <p className="rounded-lg border border-amber-500/40 bg-amber-950/50 p-3 text-xs text-amber-200 leading-relaxed">
                Configuration requise : ajoute <strong>VITE_SUPABASE_URL</strong> et{' '}
                <strong>VITE_SUPABASE_ANON_KEY</strong> dans tes variables Netlify (ou{' '}
                <code>.env</code>).
              </p>
            )}

            <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthNotice(null);
                }}
                className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                  authMode === 'login'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Se connecter
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setAuthNotice(null);
                }}
                className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                  authMode === 'signup'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Créer un compte
              </button>
            </div>

            {authError && (
              <p className="rounded-lg border border-rose-500/40 bg-rose-950/60 p-3 text-xs text-rose-200">
                {authError}
              </p>
            )}

            {authNotice && (
              <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 p-3 text-xs text-emerald-200">
                {authNotice}
              </p>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300">
                  Adresse email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="joueur@exemple.com"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
                  Mot de passe
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="6 caractères minimum"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading || !isSupabaseConfigured}
                className="w-full py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors disabled:opacity-50"
              >
                {authLoading
                  ? 'Chargement...'
                  : authMode === 'login'
                    ? 'Connexion'
                    : 'Créer mon compte'}
              </button>
            </form>
          </div>
        ) : (
          <div className="mt-5 space-y-6">
            {/* Résumé crédits & régénération */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-300">
                  <Coins className="w-4 h-4 text-amber-400" />
                  Solde de crédits
                </span>
                <span className="font-mono-num text-lg font-bold text-amber-300">
                  {profile.credits} / {MAX_CREDITS} max horaire
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Recharge (+{CREDITS_PER_HOUR}/h)
                </span>
                <span className="font-mono-num text-slate-200">
                  {profile.credits >= MAX_CREDITS
                    ? 'Plafond atteint'
                    : `Prochain cycle dans ${formatCountdownMs(countdownMs)}`}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-400 pt-1 border-t border-slate-800">
                <span>Cumul des records</span>
                <span className="font-mono-num text-slate-200">
                  {formatScore(profile.totalBestScore)} pts
                </span>
              </div>
            </div>

            {/* Formulaire pseudo unique */}
            <form onSubmit={handleSavePseudo} className="space-y-3">
              <div>
                <label htmlFor="player-pseudo-input" className="block text-xs font-medium text-slate-300">
                  Pseudo unique (affiché dans les classements)
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="player-pseudo-input"
                    type="text"
                    value={pseudoInput}
                    onChange={(e) => setPseudoInput(e.target.value)}
                    minLength={3}
                    maxLength={20}
                    required
                    placeholder="Ex. AceFlipper_99"
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={savingPseudo}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{savingPseudo ? 'Validation...' : 'Valider'}</span>
                  </button>
                </div>
              </div>

              {pseudoError && <p className="text-xs text-rose-300">{pseudoError}</p>}
              {pseudoMessage && <p className="text-xs text-emerald-400">{pseudoMessage}</p>}
            </form>

            <div className="flex items-center justify-between border-t border-slate-800 pt-4 text-xs">
              <span className="text-slate-400 truncate max-w-[220px]">
                {profile.email} · {profile.role === 'admin' ? 'Administrateur' : 'Joueur'}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 text-slate-300 hover:text-rose-300 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Déconnexion</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
