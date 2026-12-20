import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Coins, Lock, PackageOpen, Sparkles } from 'lucide-react';
import {
  BALL_BOXES,
  BALL_SKINS,
  DEFAULT_BALL_BOX_ID,
  RARITY_META,
  formatDropRate,
  formatWeight,
  getBallBoxById,
  getBallSkinById,
  getBoxSkins,
  rollCrateSkin,
  type BallBoxId,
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

function buildRouletteStrip(boxId: BallBoxId, winnerId: BallSkinId): BallSkinDef[] {
  const boxPool = getBoxSkins(boxId);
  const strip: BallSkinDef[] = [];
  for (let i = 0; i < STRIP_LENGTH; i++) {
    if (i === WINNER_INDEX) {
      strip.push(getBallSkinById(winnerId));
    } else if (i === WINNER_INDEX - 1 || i === WINNER_INDEX + 1) {
      const others = boxPool.filter((s) => s.id !== winnerId);
      strip.push(others[Math.floor(Math.random() * others.length)]);
    } else {
      strip.push(rollCrateSkin(boxId, Math.random()));
    }
  }
  return strip;
}

export function ShopView({ profile, onRequireSignIn, onProfileUpdated }: ShopViewProps) {
  const [selectedBoxId, setSelectedBoxId] = useState<BallBoxId>(DEFAULT_BALL_BOX_ID);
  const [collectionScope, setCollectionScope] = useState<'box' | 'all'>('box');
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

  const selectedBox = useMemo(() => getBallBoxById(selectedBoxId), [selectedBoxId]);
  const selectedBoxSkins = useMemo(() => getBoxSkins(selectedBoxId), [selectedBoxId]);

  const unlockedSet = useMemo(
    () => new Set<BallSkinId>(profile?.unlockedBallSkins ?? ['classic']),
    [profile?.unlockedBallSkins],
  );
  const equippedId: BallSkinId = profile?.equippedBallSkin ?? 'classic';
  const equippedSkin = useMemo(() => getBallSkinById(equippedId), [equippedId]);
  const maxCredits = profile?.maxCredits ?? MAX_CREDITS;
  const credits = profile?.credits ?? 0;
  const canAfford = credits >= selectedBox.costCredits;

  const displayedSkins = useMemo(() => {
    if (collectionScope === 'box') {
      return selectedBoxSkins;
    }
    const starter = BALL_SKINS.find((s) => s.id === 'classic')!;
    return [starter, ...BALL_SKINS.filter((s) => s.boxId)];
  }, [collectionScope, selectedBoxSkins]);

  const stopAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => () => stopAnimation(), [stopAnimation]);

  const handleSelectBox = (boxId: BallBoxId) => {
    if (phase === 'spinning' || requesting) return;
    setSelectedBoxId(boxId);
    setError(null);
    if (phase === 'revealed') {
      setPhase('idle');
      setLastResult(null);
    }
  };

  const runRouletteAnimation = useCallback(
    (result: OpenBoxResponse) => {
      stopAnimation();
      const nextStrip = buildRouletteStrip(result.boxId, result.skinId);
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
      setError(`Il vous faut ${selectedBox.costCredits} crédits pour ouvrir la ${selectedBox.name}.`);
      return;
    }
    if (requesting || phase === 'spinning') return;

    setRequesting(true);
    try {
      const res = await authFetch('/api/shop/open-box', {
        method: 'POST',
        body: JSON.stringify({ boxId: selectedBox.id }),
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
      {/* En-tête Boutique */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Boutique — 3 Boîtes de skins</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Purement cosmétique : aucun bonus de score ni changement de physique.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#131823] px-3 py-2">
            <BallSkinPreview skinId={equippedId} size={22} />
            <span className="font-medium text-slate-200 max-w-[140px] truncate">{equippedSkin.name}</span>
          </div>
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

      {/* Sélecteur des 3 Boîtes */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4" aria-label="Choisir une boîte">
        {BALL_BOXES.map((box) => {
          const skins = getBoxSkins(box.id);
          const ownedInBox = skins.filter((s) => unlockedSet.has(s.id)).length;
          const isSelected = box.id === selectedBoxId;
          return (
            <button
              key={box.id}
              type="button"
              disabled={phase === 'spinning' || requesting}
              onClick={() => handleSelectBox(box.id)}
              className={`relative text-left rounded-2xl border p-4 sm:p-5 transition-all overflow-hidden ${
                isSelected
                  ? `${box.borderClass} bg-[#131823] ring-1 ring-white/15 shadow-lg`
                  : 'border-slate-800/90 bg-[#0D111A]/85 hover:border-slate-700'
              } disabled:opacity-75`}
            >
              <div
                className="pointer-events-none absolute inset-0 opacity-70"
                style={{ background: isSelected ? box.glowGradient : 'none' }}
              />
              <div className="relative flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-widest border rounded px-2 py-0.5 ${box.badgeClass}`}
                  >
                    Box #{box.number}
                  </span>
                  <span className="font-mono-num text-xs font-bold text-amber-300">
                    {box.costCredits} cr.
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex -space-x-3 shrink-0 items-center">
                    <BallSkinPreview skinId={box.previewSkinIds[0]} size={38} className="opacity-90" />
                    <BallSkinPreview
                      skinId={box.previewSkinIds[1]}
                      size={48}
                      className="z-10 ring-1 ring-white/25"
                    />
                    <BallSkinPreview skinId={box.previewSkinIds[2]} size={38} className="opacity-90" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-white truncate">{box.name}</h2>
                    <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">{box.subtitle}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px]">
                  <span className="text-slate-400 font-mono-num">
                    {ownedInBox} / {skins.length} débloquées
                  </span>
                  <span className="text-slate-500 font-mono-num">
                    Poids {formatWeight(box.totalWeight)} → 100 %
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/45 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Scène d'ouverture de la boîte sélectionnée */}
      <section className="rounded-2xl border border-slate-800/90 arcade-surface p-5 sm:p-7 overflow-hidden relative">
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{ background: selectedBox.glowGradient }}
        />

        <div className="relative flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-amber-400">
              Box #{selectedBox.number} · {selectedBoxSkins.length} skins · Poids total {formatWeight(selectedBox.totalWeight)}
            </p>
            <h2 className="text-xl font-bold text-white mt-0.5">{selectedBox.name}</h2>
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
                    : `Ouvrir ${selectedBox.name} (${selectedBox.costCredits} crédits)`}
            </span>
          </button>
        </div>

        {/* Phase Idle */}
        {phase === 'idle' && (
          <div className="relative rounded-xl border border-slate-800 bg-[#090D16]/85 p-6 sm:p-8 flex flex-col items-center text-center gap-5">
            <div className="relative flex items-center justify-center">
              <div
                className="absolute w-40 h-40 rounded-full blur-2xl opacity-35"
                style={{ backgroundColor: selectedBox.accentColor }}
              />
              <div className="relative flex -space-x-4 items-center">
                <BallSkinPreview skinId={selectedBox.previewSkinIds[0]} size={58} className="opacity-90 -rotate-6" />
                <BallSkinPreview
                  skinId={selectedBox.previewSkinIds[1]}
                  size={88}
                  className="z-10 ring-2 ring-amber-400/50"
                />
                <BallSkinPreview skinId={selectedBox.previewSkinIds[2]} size={58} className="opacity-90 rotate-6" />
              </div>
            </div>

            <div className="max-w-lg">
              <p className="text-sm font-semibold text-white">{selectedBox.subtitle}</p>
              <p className="text-xs text-slate-400 mt-1">
                Tirage garanti parmi les {selectedBoxSkins.length} skins de la {selectedBox.name}.
                Solde max : <span className="font-mono-num text-amber-300">{maxCredits}</span> crédits.
              </p>
            </div>
          </div>
        )}

        {/* Phase Spinning : Roulette horizontale */}
        {phase === 'spinning' && (
          <div className="relative space-y-4">
            <div
              ref={viewportRef}
              className="relative h-[156px] w-full overflow-hidden rounded-xl border border-amber-500/45 bg-[#070A12] shadow-inner"
            >
              <div className="pointer-events-none absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-[#070A12] to-transparent z-10" />
              <div className="pointer-events-none absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-[#070A12] to-transparent z-10" />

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
              Ouverture de la {selectedBox.name}... bonne chance !
            </p>
          </div>
        )}

        {/* Phase Revealed */}
        {phase === 'revealed' && revealedSkin && revealedRarity && lastResult && (
          <div
            className={`relative rounded-xl border-2 ${revealedRarity.borderClass} bg-[#090D16]/95 p-6 sm:p-8 flex flex-col items-center text-center gap-4 overflow-hidden`}
          >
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
                <BallSkinPreview skinId={revealedSkin.id} size={118} />
              </div>
            </div>

            <div className="relative space-y-1">
              <p className={`text-xs font-bold uppercase tracking-widest ${revealedRarity.textClass}`}>
                {revealedRarity.label} · {formatDropRate(revealedSkin.dropRate)}
              </p>
              <h3 className="text-2xl font-bold text-white">{revealedSkin.name}</h3>
              <p className="text-xs text-slate-400">{revealedSkin.effectLabel}</p>
              <p className="text-xs font-semibold text-slate-200 pt-1">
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
                <span>Ouvrir une autre ({selectedBox.costCredits} cr.)</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Contenu & Taux de drop exacts */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">
              {collectionScope === 'box'
                ? `Contenu de la ${selectedBox.name} & Taux de drop`
                : `Toute la collection (${BALL_SKINS.length} skins)`}
            </h2>
            <p className="text-xs text-slate-400">
              {collectionScope === 'box'
                ? `Poids total : ${formatWeight(selectedBox.totalWeight)} normalisé à 100 %`
                : 'Vos skins déjà débloqués restent conservés entre les 3 boîtes.'}
            </p>
          </div>

          <div
            role="tablist"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#131823] border border-slate-800 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={collectionScope === 'box'}
              onClick={() => setCollectionScope('box')}
              className={`px-3 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                collectionScope === 'box'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {selectedBox.shortName} ({selectedBoxSkins.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={collectionScope === 'all'}
              onClick={() => setCollectionScope('all')}
              className={`px-3 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                collectionScope === 'all'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Toutes ({BALL_SKINS.length})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayedSkins.map((skin) => {
            const rm = RARITY_META[skin.rarity];
            const owned = unlockedSet.has(skin.id);
            const equipped = equippedId === skin.id;
            const originBox = skin.boxId ? getBallBoxById(skin.boxId) : null;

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
                <div className={owned ? '' : 'opacity-70'}>
                  <BallSkinPreview skinId={skin.id} size={64} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${rm.textClass}`}>
                      {rm.label}
                    </span>
                    <span className="font-mono-num text-[11px] font-semibold text-slate-300 whitespace-nowrap">
                      {originBox
                        ? `${formatDropRate(skin.dropRate)} · p.${formatWeight(skin.weight)}`
                        : 'Défaut'}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-white mt-0.5 truncate" title={skin.name}>
                    {skin.name}
                  </h3>

                  <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5" title={skin.effectLabel}>
                    {skin.effectLabel}
                  </p>

                  <div className="mt-2 flex items-center justify-between gap-2">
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

                    {collectionScope === 'all' && originBox && (
                      <span className="text-[10px] text-slate-500 whitespace-nowrap">
                        {originBox.shortName}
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
