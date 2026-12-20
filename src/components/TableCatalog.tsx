import { useMemo, useState } from 'react';
import { Pencil, Play, Plus, ShieldCheck, Trash2, Trophy } from 'lucide-react';
import {
  canTableGrantBonus,
  formatScore,
  formatThresholdCompact,
} from '../shared/credits';
import {
  PLAYFIELD_HEIGHT,
  PLAYFIELD_WIDTH,
  getBumperPolygonVertices,
  getRampControlPoint,
  getWallSvgPath,
  resolveTableTheme,
  type PinballTableRecord,
} from '../shared/tableTypes';
import { getThemeBackdropUrl, getThemeVisualMeta } from '../game/themeArt';
import type { PlayerProfile } from '../types/app';

interface TableCatalogProps {
  tables: PinballTableRecord[];
  profile: PlayerProfile | null;
  loading: boolean;
  error: string | null;
  notice?: string | null;
  onPlayTable: (table: PinballTableRecord) => void;
  onViewLeaderboard: (tableId: number) => void;
  onOpenEditor: () => void;
  onEditTable: (table: PinballTableRecord) => void;
  onDeleteTable: (tableId: number) => Promise<void>;
}

type CatalogFilter = 'all' | 'official' | 'verified' | 'community';

function MiniPlayfieldPreview({ table }: { table: PinballTableRecord }) {
  const data = table.tableData;
  const resolvedTheme = resolveTableTheme(data.theme);
  const themeMeta = getThemeVisualMeta(resolvedTheme.id);
  const backdropUrl = getThemeBackdropUrl(resolvedTheme.id);
  return (
    <svg
      viewBox={`0 0 ${PLAYFIELD_WIDTH} ${PLAYFIELD_HEIGHT}`}
      className={`w-16 h-26 sm:w-24 sm:h-36 shrink-0 rounded-lg border ${themeMeta.borderGlowClass} shadow-inner`}
      style={{
        background: `linear-gradient(180deg, ${resolvedTheme.surfaceColor} 0%, ${resolvedTheme.surfaceSecondary} 55%, ${resolvedTheme.surfaceColor} 100%)`,
      }}
      aria-hidden="true"
    >
      {backdropUrl && (
        <>
          <image
            href={backdropUrl}
            x="0"
            y="0"
            width={PLAYFIELD_WIDTH}
            height={PLAYFIELD_HEIGHT}
            preserveAspectRatio="xMidYMid slice"
          />
          <rect
            x="0"
            y="0"
            width={PLAYFIELD_WIDTH}
            height={PLAYFIELD_HEIGHT}
            fill="rgba(4, 7, 15, 0.28)"
          />
        </>
      )}
      <path
        d="M 20 640 L 20 220 A 220 220 0 0 1 460 220 L 460 750 M 416 200 L 416 640"
        fill="none"
        stroke={resolvedTheme.railColor}
        strokeWidth="6"
        opacity="0.72"
      />
      {data.lanes.map((l) => (
        <rect
          key={l.id}
          x={l.x - l.width / 2}
          y={l.y - l.height / 2}
          width={l.width}
          height={l.height}
          rx="6"
          fill={resolvedTheme.accentColor}
          opacity="0.58"
        />
      ))}
      {data.slingshots.map((s) => (
        <polygon
          key={s.id}
          points={`${s.x1},${s.y1} ${s.x2},${s.y2} ${s.x3},${s.y3}`}
          fill={resolvedTheme.accentColor}
          opacity="0.32"
          stroke={resolvedTheme.accentColor}
          strokeWidth="5"
          strokeLinejoin="round"
        />
      ))}
      {data.targets.map((t) => (
        <rect
          key={t.id}
          x={t.x - t.width / 2}
          y={t.y - t.height / 2}
          width={t.width}
          height={t.height}
          rx="4"
          fill={resolvedTheme.targetColor}
        />
      ))}
      {(data.walls ?? []).map((w) => (
        <path
          key={w.id}
          d={getWallSvgPath(w)}
          fill="none"
          stroke={resolvedTheme.railColor}
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {(data.ramps ?? []).map((r) => {
        const ctrl = getRampControlPoint(r);
        return (
          <g key={r.id}>
            <path
              d={`M ${r.x} ${r.y} Q ${ctrl.cx} ${ctrl.cy} ${r.exitX} ${r.exitY}`}
              fill="none"
              stroke={resolvedTheme.railColor}
              strokeWidth="7"
              opacity="0.82"
            />
            <circle cx={r.x} cy={r.y} r={r.radius * 0.85} fill={resolvedTheme.accentColor} opacity="0.9" />
          </g>
        );
      })}
      {data.outlaneConfig?.enabled !== false && (
        <path
          d={`M 58 536 L 58 636 L ${data.flippers.leftX - 4} ${data.flippers.y - 2} M 378 536 L 378 636 L ${data.flippers.rightX + 4} ${data.flippers.y - 2}`}
          fill="none"
          stroke={resolvedTheme.railColor}
          strokeWidth="5"
          opacity="0.62"
        />
      )}
      {(data.scoops ?? []).map((sc) => (
        <circle
          key={sc.id}
          cx={sc.x}
          cy={sc.y}
          r={sc.radius}
          fill="#090D16"
          stroke={resolvedTheme.accentColor}
          strokeWidth="4"
        />
      ))}
      {(data.spinners ?? []).map((sp) => (
        <line
          key={sp.id}
          x1={sp.x - sp.width / 2}
          y1={sp.y}
          x2={sp.x + sp.width / 2}
          y2={sp.y}
          stroke={resolvedTheme.targetColor}
          strokeWidth="6"
          strokeLinecap="round"
        />
      ))}
      {(data.posts ?? []).map((p) => (
        <circle
          key={p.id}
          cx={p.x}
          cy={p.y}
          r={p.radius}
          fill={resolvedTheme.bumperColor}
          stroke="#F8FAFC"
          strokeWidth="2"
        />
      ))}
      {data.bumpers.map((b) => {
        const poly = getBumperPolygonVertices(b);
        if (poly.length >= 3) {
          return (
            <polygon
              key={b.id}
              points={poly.map((p) => `${p.x},${p.y}`).join(' ')}
              fill={resolvedTheme.bumperColor}
              stroke="#F8FAFC"
              strokeWidth="4"
              strokeLinejoin="round"
            />
          );
        }
        return (
          <circle
            key={b.id}
            cx={b.x}
            cy={b.y}
            r={b.radius}
            fill={resolvedTheme.bumperColor}
            stroke="#F8FAFC"
            strokeWidth="4"
          />
        );
      })}
      {(data.upperFlippers ?? []).map((uf) => (
        <line
          key={uf.id}
          x1={uf.x}
          y1={uf.y}
          x2={uf.side === 'left' ? uf.x + uf.length * 0.88 : uf.x - uf.length * 0.88}
          y2={uf.y + uf.length * 0.44}
          stroke={resolvedTheme.accentColor}
          strokeWidth="12"
          strokeLinecap="round"
        />
      ))}
      <line
        x1={data.flippers.leftX}
        y1={data.flippers.y}
        x2={data.flippers.leftX + data.flippers.length * 0.9}
        y2={data.flippers.y + 22}
        stroke={resolvedTheme.accentColor}
        strokeWidth="14"
        strokeLinecap="round"
      />
      <line
        x1={data.flippers.rightX}
        y1={data.flippers.y}
        x2={data.flippers.rightX - data.flippers.length * 0.9}
        y2={data.flippers.y + 22}
        stroke={resolvedTheme.accentColor}
        strokeWidth="14"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function TableCatalog({
  tables,
  profile,
  loading,
  error,
  notice,
  onPlayTable,
  onViewLeaderboard,
  onOpenEditor,
  onEditTable,
  onDeleteTable,
}: TableCatalogProps) {
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const [onlyMine, setOnlyMine] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const myTablesCount = useMemo(
    () => (profile ? tables.filter((t) => t.creatorId === profile.id).length : 0),
    [profile, tables],
  );

  const filteredTables = useMemo(() => {
    const base = onlyMine && profile ? tables.filter((t) => t.creatorId === profile.id) : tables;
    switch (filter) {
      case 'official':
        return base.filter((t) => t.isOfficial);
      case 'verified':
        return base.filter((t) => !t.isOfficial && t.isAdminVerified);
      case 'community':
        return base.filter((t) => !t.isOfficial);
      default:
        return base;
    }
  }, [filter, onlyMine, profile, tables]);

  const handleConfirmDelete = async (tableId: number) => {
    setActionError(null);
    setDeletingId(tableId);
    try {
      await onDeleteTable(tableId);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Suppression impossible.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-950/35 px-4 py-3 text-xs text-amber-200">
          {notice}
        </div>
      )}

      {actionError && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs text-rose-200">
          {actionError}
        </div>
      )}

      {/* En-tête épuré du catalogue & filtres */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">Catalogue des tables</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                1 crédit en Classé (+10 crédits/h, +2 bonus au palier · max 20) · Mode Libre gratuit à 0 crédit
              </p>
            </div>
            {profile && myTablesCount > 0 && (
              <button
                type="button"
                onClick={() => setOnlyMine((prev) => !prev)}
                className={`px-3 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  onlyMine
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:text-white'
                }`}
              >
                Mes tables ({myTablesCount})
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="Filtrer les tables"
              className="inline-flex max-w-full overflow-x-auto items-center gap-0.5 sm:gap-1 p-1 rounded-lg bg-[#131823] border border-slate-800"
            >
              {(
                [
                  ['all', 'Toutes'],
                  ['official', 'Officielles'],
                  ['verified', 'Vérifiées Admin'],
                  ['community', 'Communauté'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={filter === key}
                  onClick={() => setFilter(key)}
                  className={`px-2 sm:px-3.5 py-1.5 rounded-md text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filter === key
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenEditor}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800/90 text-slate-100 font-medium text-xs hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Créer une table</span>
            </button>
          </div>
        </div>

        {loading && (
          <div className="rounded-xl border border-slate-800 bg-[#131823] p-10 text-center text-sm text-slate-400">
            Chargement du catalogue...
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-6 text-sm text-rose-200">
            {error}
          </div>
        )}

        {!loading && !error && filteredTables.length === 0 && (
          <div className="rounded-xl border border-slate-800 bg-[#131823] p-10 text-center text-sm text-slate-400">
            Aucune table ne correspond à ce filtre pour le moment.
          </div>
        )}

        {!loading && !error && filteredTables.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredTables.map((table) => {
              const eligible = canTableGrantBonus(table);
              const statusLabel = table.isOfficial
                ? 'OFFICIEL'
                : table.isAdminVerified
                  ? 'VÉRIFIÉ ADMIN'
                  : 'COMMUNAUTÉ';
              const themeMeta = getThemeVisualMeta(table.tableData.theme?.id);

              return (
                <article
                  key={table.id}
                  className="flex gap-3.5 sm:gap-5 rounded-xl border border-slate-800/90 arcade-surface p-4 sm:p-6 hover:border-amber-500/40 transition-colors"
                >
                  <MiniPlayfieldPreview table={table} />

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-[11px] font-semibold tracking-wider uppercase whitespace-nowrap ${
                              table.isOfficial
                                ? 'text-amber-400'
                                : table.isAdminVerified
                                  ? 'text-emerald-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            {statusLabel}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${themeMeta.badgeClass}`}
                          >
                            {themeMeta.name}
                          </span>
                        </div>
                        <span className="text-xs text-slate-400 whitespace-nowrap">
                          {table.difficulty}
                        </span>
                      </div>

                      <h3 className="mt-1 text-lg font-bold text-white truncate">
                        {table.name}
                      </h3>

                      <p className="mt-1.5 text-xs text-slate-300 leading-relaxed line-clamp-2">
                        {table.description}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span>Par {table.creatorPseudo}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{table.playCount} parties</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          Record : {table.topScore ? formatScore(table.topScore) : '—'}
                        </span>
                      </div>

                      {eligible && (
                        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Bonus +2 crédits dès {formatThresholdCompact(table.bonusThreshold)} pts
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onPlayTable(table)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Jouer</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onViewLeaderboard(table.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 text-xs font-medium hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Trophy className="w-3.5 h-3.5" />
                          <span>Classement</span>
                        </button>
                      </div>

                      {profile &&
                        (profile.role === 'admin' ||
                          (!table.isOfficial && table.creatorId === profile.id)) && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditTable(table)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-500/40 bg-sky-950/40 text-sky-200 text-xs font-medium hover:bg-sky-900/50 transition-colors whitespace-nowrap shrink-0"
                              title="Modifier cette table publiée"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Modifier</span>
                            </button>

                            {(!table.isOfficial || profile.role === 'admin') &&
                              (confirmDeleteId === table.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={deletingId === table.id}
                                    onClick={() => handleConfirmDelete(table.id)}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-50 whitespace-nowrap shrink-0"
                                  >
                                    {deletingId === table.id ? '...' : 'Confirmer'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-300 text-xs hover:text-white whitespace-nowrap shrink-0"
                                  >
                                    Annuler
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(table.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/40 bg-rose-950/35 text-rose-200 text-xs font-medium hover:bg-rose-900/50 transition-colors whitespace-nowrap shrink-0"
                                  title="Supprimer cette table"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Supprimer</span>
                                </button>
                              ))}
                          </div>
                        )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
