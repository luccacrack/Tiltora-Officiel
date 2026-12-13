import { useState } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import { formatThresholdCompact } from '../shared/credits';
import type { PinballTableRecord, TableDifficulty } from '../shared/tableTypes';
import { authFetch } from '../lib/firebase';

interface AdminPanelProps {
  tables: PinballTableRecord[];
  onTableUpdated: (updated: PinballTableRecord) => void;
}

export function AdminPanel({ tables, onTableUpdated }: AdminPanelProps) {
  const [drafts, setDrafts] = useState<
    Record<
      number,
      {
        isOfficial: boolean;
        isAdminVerified: boolean;
        bonusThreshold: number;
        difficulty: TableDifficulty;
      }
    >
  >(() =>
    Object.fromEntries(
      tables.map((t) => [
        t.id,
        {
          isOfficial: t.isOfficial,
          isAdminVerified: t.isAdminVerified,
          bonusThreshold: t.bonusThreshold,
          difficulty: t.difficulty,
        },
      ]),
    ),
  );

  const [savingId, setSavingId] = useState<number | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const getDraft = (t: PinballTableRecord) =>
    drafts[t.id] ?? {
      isOfficial: t.isOfficial,
      isAdminVerified: t.isAdminVerified,
      bonusThreshold: t.bonusThreshold,
      difficulty: t.difficulty,
    };

  const setDraftField = (
    table: PinballTableRecord,
    patch: Partial<{
      isOfficial: boolean;
      isAdminVerified: boolean;
      bonusThreshold: number;
      difficulty: TableDifficulty;
    }>,
  ) => {
    const current = getDraft(table);
    setDrafts((prev) => ({
      ...prev,
      [table.id]: { ...current, ...patch },
    }));
  };

  const handleSave = async (table: PinballTableRecord) => {
    const current = getDraft(table);
    setSavingId(table.id);
    setSavedId(null);
    setError(null);

    try {
      const res = await authFetch(`/api/admin/tables/${table.id}`, {
        method: 'PATCH',
        body: JSON.stringify(current),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Mise à jour impossible.');
      }
      onTableUpdated({
        ...table,
        ...data.table,
      });
      setSavedId(table.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Panneau d’administration</h1>
        <p className="mt-1 text-sm text-slate-400">
          Gérez le statut Officiel, la validation Admin des tables communautaires et le palier de score requis pour débloquer le bonus +3 crédits.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {tables.map((table) => {
          const d = getDraft(table);
          const eligible = (d.isOfficial || d.isAdminVerified) && d.bonusThreshold > 0;

          return (
            <div
              key={table.id}
              className="rounded-xl border border-slate-800 bg-[#131823] p-6 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-white">{table.name}</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Créée par {table.creatorPseudo} · {table.playCount} parties
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  {eligible ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                      <ShieldCheck className="w-4 h-4" />
                      Bonus +3 crédits actif ({formatThresholdCompact(d.bonusThreshold)})
                    </span>
                  ) : (
                    <span className="text-slate-400">Bonus +3 crédits désactivé</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div className="space-y-2">
                  <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={d.isOfficial}
                      onChange={(e) => setDraftField(table, { isOfficial: e.target.checked })}
                      className="w-4 h-4 accent-amber-500 rounded"
                    />
                    <span>Table Officielle</span>
                  </label>

                  <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={d.isAdminVerified}
                      onChange={(e) =>
                        setDraftField(table, { isAdminVerified: e.target.checked })
                      }
                      className="w-4 h-4 accent-emerald-500 rounded"
                    />
                    <span>Vérifiée Admin</span>
                  </label>
                </div>

                <div>
                  <label
                    htmlFor={`admin-diff-${table.id}`}
                    className="block text-xs font-medium text-slate-400"
                  >
                    Difficulté
                  </label>
                  <select
                    id={`admin-diff-${table.id}`}
                    value={d.difficulty}
                    onChange={(e) =>
                      setDraftField(table, { difficulty: e.target.value as TableDifficulty })
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="Facile">Facile</option>
                    <option value="Moyenne">Moyenne</option>
                    <option value="Difficile">Difficile</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`admin-threshold-${table.id}`}
                    className="block text-xs font-medium text-slate-400"
                  >
                    Palier +3 crédits (points)
                  </label>
                  <input
                    id={`admin-threshold-${table.id}`}
                    type="number"
                    min={0}
                    step={1_000_000}
                    value={d.bonusThreshold}
                    onChange={(e) =>
                      setDraftField(table, {
                        bonusThreshold: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                      })
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white font-mono-num focus:outline-none focus:border-amber-500"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[
                      [25_000_000, '25M'],
                      [100_000_000, '100M'],
                      [1_000_000_000, '1B'],
                      [0, '0'],
                    ].map(([val, label]) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setDraftField(table, { bonusThreshold: Number(val) })}
                        className="px-2 py-1 rounded border border-slate-700 bg-slate-800 text-[11px] font-mono-num text-slate-300 hover:text-white"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3">
                  {savedId === table.id && (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                      <Check className="w-3.5 h-3.5" />
                      Enregistré
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={savingId === table.id}
                    onClick={() => handleSave(table)}
                    className="px-4 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {savingId === table.id ? 'Enregistrement...' : 'Enregistrer'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
