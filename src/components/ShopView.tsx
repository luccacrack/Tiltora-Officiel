import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Coins, Lock, PackageOpen, Sparkles } from 'lucide-react';
import {
  BALL_SKINS,
  BOX_1_SKINS,
  BOX_COST_CREDITS,
  RARITY_META,
  formatDropRate,
  getBallSkinById,
  rollCrateSkin,
  type BallSkinDef,
  type BallSkinId,
} from '../shared/ballSkins';
import { MAX_CREDITS } from '../shared/credits';
import { pinballSound } from '../game/sound';
import { authFetch } from '../lib/supabase';
import type { OpenBoxResponse, PlayerProfile } from '../types/app';
import { BallSkinPreview } from './BallSkinPreview';

interface ShopViewProps {
  profile: PlayerProfile | null;
  onRequireSignIn: () => void;
  onProfileUpdated: (next: PlayerProfile) => void;
}

type OpeningPhase = 'idle' | 'spinning' | 'revealed';

const TILE_WIDTH = 112;
const TILE_GAP = 10;
const TILE_STEP = TILE_WIDTH + TILE_GAP;
const STRIP_LENGTH = 48;
const WINNER_INDEX = 38;
const SPIN_DURATION_MS = 4200;

const BURST_PARTICLES = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2;
  const dist = 68 + (i % 3) * 28;
  return {
    id: i,
    tx: Math.round(Math.cos(angle) * dist),
    ty: Math.round(Math.sin(angle) * dist),
    size: 5 + (i % 3) * 3,
    delay: (i % 4) * 35,
  };
});

function buildRouletteStrip(winnerId: BallSkinId): BallSkinDef[] {
  const strip: BallSkinDef[] = [];
  for (let i = 0; i < STRIP_LENGTH; i++) {
    if (i === WINNER_INDEX) {
      strip.push(getBallSkinById(winnerId));
    } else if (i === WINNER_INDEX - 1 || i === WINNER_INDEX + 1) {
      // Léger suspense à côté du tirage gagnant
      const pool = BOX_1_SKINS.filter((s) => s.id !== winnerId);
      strip.push(pool[Math.floor(Math.random() * pool.length)]);
    } else {
      strip.push(rollCrateSkin(Math.random()));
    }
  }
  return strip;
}

export function ShopView({ profile, onRequireSignIn, onProfileUpdated }: ShopViewProps) {
  const [phase, setPhase] = useState<OpeningPhase>('idle');
  const [requesting, setRequesting] = useState(false);
  const [equippingId, setEquippingId] = useState<BallSkinId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [strip, setStrip] = useState<BallSkinDef[]>([]);
  const [lastResult, setLastResult] = useState<OpenBoxResponse | null>(null);
  const [activeTileIdx, setActiveTileIdx] = useState<number>(0);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTickIdxRef = useRef<number>(-1);

  const unlockedSet = useMemo(
    () => new Set<BallSkinId>(profile?.unlockedBallSkins ?? ['classic']),
    [profile?.unlockedBallSkins],
  );
  const equippedId: BallSkinId = profile?.equippedBallSkin ?? 'classic';
  const maxCredits = profile?.maxCredits ?? MAX_CREDITS;
  const credits = profile?.credits ?? 0;
  const canAfford = credits >= BOX_COST_CREDITS;

  const sortedDisplaySkins = useMemo(() => {
    const starter = BALL_SKINS.find((s) => s.id === 'classic')!;
    const crateSorted = [...BOX_1_SKINS].sort((a, b) => b.dropRate - a.dropRate);
    return [starter, ...crateSorted];
  }, []);

  const stopAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => () => stopAnimation(), [stopAnimation]);

  const runRouletteAnimation = useCallback(
    (result: OpenBoxResponse) => {
      stopAnimation();
      const nextStrip = buildRouletteStrip(result.skinId);
      setStrip(nextStrip);
      setLastResult(result);
      setPhase('spinning');
      lastTickIdxRef.current = -1;

      const startTime = performance.now();
      const jitterPx = (Math.random() - 0.5) * (TILE_WIDTH * 0.44);

      const frame = (now: number) => {
        const viewport = viewportRef.current;
        const track = trackRef.current;
        if (!viewport || !track) {
          rafRef.current = requestAnimationFrame(frame);
          return;
        }

        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / SPIN_DURATION_MS);
        // Courbe ease-out quintique pour un ralentissement arcade tendu jusqu'au dernier pixel
        const eased = 1 - Math.pow(1 - t, 4.4);

        const viewportHalf = viewport.clientWidth / 2;
        const targetCenter = WINNER_INDEX * TILE_STEP + TILE_WIDTH / 2 + jitterPx;
        const startOffset = viewportHalf - TILE_WIDTH * 2;
        const endOffset = viewportHalf - targetCenter;
        const currentX = startOffset + (endOffset - startOffset) * eased;

        track.style.transform = `translate3d(${currentX}px, 0, 0)`;

        const centerWorldX = viewportHalf - currentX;
        const idx = Math.max(0, Math.min(STRIP_LENGTH - 1, Math.floor(centerWorldX / TILE_STEP)));
        if (idx !== lastTickIdxRef.current) {
          lastTickIdxRef.current = idx;
          setActiveTileIdx(idx);
          pinballSound.playCrateTick(t);
        }

        if (t < 1) {
          rafRef.current = requestAnimationFrame(frame);
        } else {
          rafRef.current = null;
          const winnerSkin = getBallSkinById(result.skinId);
          pinballSound.playCrateReveal(winnerSkin.rarity);
          setPhase('revealed');
        }
      };

      rafRef.current = requestAnimationFrame(frame);
    },
    [stopAnimation],
  );

  const handleOpenBox = async () => {
    setError(null);
    if (!profile) {
      onRequireSignIn();
      return;
    }
    if (!canAfford) {
      setError(`Il vous faut ${BOX_COST_CREDITS} crédits pour ouvrir cette boîte.`);
      return;
    }
    if (requesting || phase === 'spinning') return;

    setRequesting(true);
    try {
      const res = await authFetch('/api/shop/open-box', {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Ouverture impossible.');
      }
      const result = data as OpenBoxResponse;
      onProfileUpdated({
        ...profile,
        credits: result.credits,
        unlockedBallSkins: result.unlockedBallSkins,
        equippedBallSkin: result.equippedBallSkin,
      });
      runRouletteAnimation(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setRequesting(false);
    }
  };

  const handleEquip = async (skinId: BallSkinId) => {
    if (!profile) {
      onRequireSignIn();
      return;
    }
    if (!unlockedSet.has(skinId) || equippedId === skinId || equippingId) return;

    setError(null);
    setEquippingId(skinId);
    try {
      const res = await authFetch('/api/shop/equip-skin', {
        method: 'POST',
        body: JSON.stringify({ skinId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Équipement impossible.');
      }
      if (data.profile) {
        onProfileUpdated(data.profile as PlayerProfile);
      } else {
        onProfileUpdated({ ...profile, equippedBallSkin: skinId });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setEquippingId(null);
    }
  };

  const revealedSkin = lastResult ? getBallSkinById(lastResult.skinId) : null;
  const revealedRarity = revealedSkin ? RARITY_META[revealedSkin.rarity] : null;
  const unlockedCount = unlockedSet.size;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Boutique — Skins de bille</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Purement cosmétique : aucun bonus de score ni changement de physique.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#131823] px-3.5 py-2">
            <Coins className="w-4 h-4 text-amber-400" />
            <span className="font-mono-num font-bold text-white">
              {profile ? `${credits} / ${maxCredits}` : `— / ${maxCredits}`}
            </span>
            <span className="text-slate-400">crédits</span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#131823] px-3.5 py-2">
            <Sparkles className="w-4 h-4 text-sky-400" />
            <span className="font-mono-num font-bold text-white">
              {unlockedCount} / {BALL_SKINS.length}
            </span>
            <span className="text-slate-400">débloquées</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/45 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Boîte #1 & Scène d'animation */}
      <section className="rounded-2xl border border-slate-800/90 arcade-surface p-5 sm:p-7 overflow-hidden relative">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-amber-400">
              Boîte #1 · Collection Fondatrice
            </p>
            <h2 className="text-xl font-bold text-white mt-0.5">
              Coffre 10 billes exclusives
            </h2>
          </div>

          <button
            type="button"
            disabled={requesting || phase === 'spinning' || (Boolean(profile) && !canAfford)}
            onClick={handleOpenBox}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 shadow-[0_0_24px_rgba(245,158,11,0.28)]"
          >
            <PackageOpen className="w-4 h-4" />
            <span>
              {!profile
                ? 'Se connecter pour ouvrir'
                : requesting
                  ? 'Préparation...'
                  : phase === 'spinning'
                    ? 'Tirage en cours...'
                    : `Ouvrir la boîte (${BOX_COST_CREDITS} crédits)`}
            </span>
          </button>
        </div>

        {/* Phase Idle : Présentation du coffre et aperçu des skins */}
        {phase === 'idle' && (
          <div className="rounded-xl border border-slate-800 bg-[#090D16]/85 p-6 sm:p-8 flex flex-col items-center text-center gap-5">
            <div className="relative flex items-center justify-center">
              <div className="absolute w-36 h-36 rounded-full bg-amber-500/15 blur-2xl" />
              <div className="relative flex -space-x-4 items-center">
                <BallSkinPreview skinId="liquid-chrome" size={56} className="opacity-85 -rotate-6" />
                <BallSkinPreview
                  skinId="rainbow-holo"
                  size={84}
                  className="z-10 ring-2 ring-amber-400/50"
                />
                <BallSkinPreview skinId="clockwork" size={56} className="opacity-85 rotate-6" />
              </div>
            </div>

            <div className="max-w-lg">
              <p className="text-sm font-semibold text-white">
                Chaque boîte contient 1 skin aléatoire parmi les 10 modèles ci-dessous.
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Solde maximum porté à <span className="font-mono-num text-amber-300">{maxCredits}</span> crédits.
                Les skins sont purement visuels et utilisables sur toutes les tables.
              </p>
            </div>
          </div>
        )}

        {/* Phase Spinning : Roulette horizontale */}
        {phase === 'spinning' && (
          <div className="space-y-4">
            <div
              ref={viewportRef}
              className="relative h-[156px] w-full overflow-hidden rounded-xl border border-amber-500/45 bg-[#070A12] shadow-inner"
            >
              {/* Fondus latéraux */}
              <div className="pointer-events-none absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-[#070A12] to-transparent z-10" />
              <div className="pointer-events-none absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-[#070A12] to-transparent z-10" />

              {/* Aiguille centrale */}
              <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-[3px] bg-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.95)] z-20" />
              <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[8px] border-r-[8px] border-t-[10px] border-l-transparent border-r-transparent border-t-amber-400 z-20" />
              <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[8px] border-r-[8px] border-b-[10px] border-l-transparent border-r-transparent border-b-amber-400 z-20" />

              <div
                ref={trackRef}
                className="flex items-center h-full will-change-transform"
                style={{ gap: `${TILE_GAP}px` }}
              >
                {strip.map((item, idx) => {
                  const rm = RARITY_META[item.rarity];
                  const isActive = idx === activeTileIdx;
                  return (
                    <div
                      key={`${item.id}-${idx}`}
                      style={{ width: `${TILE_WIDTH}px` }}
                      className={`shrink-0 h-[128px] rounded-xl border ${rm.borderClass} ${rm.bgClass} flex flex-col items-center justify-center gap-2 p-2 transition-transform duration-100 ${
                        isActive ? 'scale-[1.04]' : 'opacity-85'
                      }`}
                    >
                      <BallSkinPreview skinId={item.id} size={62} />
                      <span className={`text-[10px] font-bold uppercase tracking-wider ${rm.textClass}`}>
                        {rm.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="text-center text-xs text-amber-300 font-medium tracking-wide">
              Ouverture en cours... bonne chance !
            </p>
          </div>
        )}

        {/* Phase Revealed : Carte de révélation avec éclat de rareté */}
        {phase === 'revealed' && revealedSkin && revealedRarity && lastResult && (
          <div
            className={`relative rounded-xl border-2 ${revealedRarity.borderClass} bg-[#090D16]/95 p-6 sm:p-8 flex flex-col items-center text-center gap-4 overflow-hidden`}
          >
            {/* Halo radial + particules de célébration */}
            <div
              className="pointer-events-none absolute inset-0 opacity-25"
              style={{
                background: `radial-gradient(circle at 50% 42%, ${revealedRarity.glowHex}, transparent 62%)`,
              }}
            />

            <div className="relative flex items-center justify-center my-1">
              {BURST_PARTICLES.map((p) => (
                <span
                  key={`${lastResult.skinId}-${p.id}`}
                  className="pointer-events-none absolute rounded-full"
                  style={{
                    width: p.size,
                    height: p.size,
                    backgroundColor: revealedRarity.glowHex,
                    boxShadow: `0 0 10px ${revealedRarity.glowHex}`,
                    animation: `crateBurst 750ms ease-out ${p.delay}ms forwards`,
                    ['--tx' as string]: `${p.tx}px`,
                    ['--ty' as string]: `${p.ty}px`,
                  }}
                />
              ))}
              <div
                className="relative"
                style={{ animation: 'cratePop 420ms cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
              >
                <BallSkinPreview skinId={revealedSkin.id} size={116} />
              </div>
            </div>

            <div className="relative space-y-1">
              <p className={`text-xs font-bold uppercase tracking-widest ${revealedRarity.textClass}`}>
                {revealedRarity.label} · {formatDropRate(revealedSkin.dropRate)}
              </p>
              <h3 className="text-2xl font-bold text-white">{revealedSkin.name}</h3>
              <p className="text-xs font-medium text-slate-300">
                {lastResult.alreadyOwned
                  ? 'Déjà possédée dans votre collection'
                  : 'Nouveau skin débloqué !'}
              </p>
            </div>

            <div className="relative flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                disabled={equippedId === revealedSkin.id || equippingId === revealedSkin.id}
                onClick={() => handleEquip(revealedSkin.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                  equippedId === revealedSkin.id
                    ? 'border border-emerald-500/50 bg-emerald-950/50 text-emerald-300'
                    : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {equippedId === revealedSkin.id
                    ? 'Équipée'
                    : equippingId === revealedSkin.id
                      ? 'Équipement...'
                      : 'Équiper maintenant'}
                </span>
              </button>

              <button
                type="button"
                disabled={!canAfford || requesting}
                onClick={handleOpenBox}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 disabled:opacity-50 transition-colors"
              >
                <PackageOpen className="w-3.5 h-3.5" />
                <span>Ouvrir une autre ({BOX_COST_CREDITS} cr.)</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Grille Collection & Taux de drop exacts */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-white">Collection &amp; Taux de drop (Boîte #1)</h2>
          <p className="text-xs text-slate-400">Somme des probabilités : 100%</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedDisplaySkins.map((skin) => {
            const rm = RARITY_META[skin.rarity];
            const owned = unlockedSet.has(skin.id);
            const equipped = equippedId === skin.id;

            return (
              <article
                key={skin.id}
                className={`rounded-xl border p-4 flex items-center gap-4 transition-colors ${
                  equipped
                    ? 'border-emerald-400/75 bg-emerald-950/20'
                    : owned
                      ? `${rm.borderClass} arcade-surface`
                      : 'border-slate-800/80 bg-[#0D111A]/80'
                }`}
              >
                <div className={owned ? '' : 'opacity-65'}>
                  <BallSkinPreview skinId={skin.id} size={64} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${rm.textClass}`}>
                      {rm.label}
                    </span>
                    <span className="font-mono-num text-[11px] font-semibold text-slate-300">
                      {skin.inBox1 ? formatDropRate(skin.dropRate) : 'Défaut'}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-white mt-0.5 truncate" title={skin.name}>
                    {skin.name}
                  </h3>

                  <div className="mt-2.5">
                    {equipped ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                        <Check className="w-3.5 h-3.5" />
                        <span>Équipée</span>
                      </span>
                    ) : owned ? (
                      <button
                        type="button"
                        disabled={equippingId === skin.id}
                        onClick={() => handleEquip(skin.id)}
                        className="px-3 py-1 rounded-md border border-slate-700 bg-slate-800 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition-colors disabled:opacity-50"
                      >
                        {equippingId === skin.id ? '...' : 'Équiper'}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <Lock className="w-3 h-3" />
                        <span>Verrouillée</span>
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <style>{`
        @keyframes cratePop {
          0% { transform: scale(0.35) rotate(-18deg); opacity: 0; }
          70% { transform: scale(1.08) rotate(3deg); opacity: 1; }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes crateBurst {
          0% { transform: translate(0, 0) scale(1); opacity: 1; }
          100% { transform: translate(var(--tx), var(--ty)) scale(0.2); opacity: 0; }
        }
      `}</style>
    </div>
  );
}
