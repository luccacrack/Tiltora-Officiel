import { useEffect, useState } from 'react';
import { formatScore } from '../shared/credits';
import type { PinballTableRecord } from '../shared/tableTypes';
import type {
  GlobalLeaderboardEntry,
  PlayerProfile,
  TableLeaderboardEntry,
} from '../types/app';

interface LeaderboardsViewProps {
  tables: PinballTableRecord[];
  initialTableId: number | null;
  profile: PlayerProfile | null;
}

export function LeaderboardsView({
  tables,
  initialTableId,
  profile,
}: LeaderboardsViewProps) {
  const [tab, setTab] = useState<'global' | 'table'>(initialTableId ? 'table' : 'global');
  const [selectedTableId, setSelectedTableId] = useState<number>(
    initialTableId ?? tables[0]?.id ?? 1,
  );
  const [globalRows, setGlobalRows] = useState<GlobalLeaderboardEntry[]>([]);
  const [tableRows, setTableRows] = useState<TableLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialTableId) {
      setTab('table');
      setSelectedTableId(initialTableId);
    }
  }, [initialTableId]);

  useEffect(() => {
    if (!selectedTableId && tables[0]?.id) {
      setSelectedTableId(tables[0].id);
    }
  }, [selectedTableId, tables]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        if (tab === 'global') {
          const res = await fetch('/api/leaderboard/global');
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Chargement impossible.');
          if (active) setGlobalRows(data.entries ?? []);
        } else if (selectedTableId) {
          const res = await fetch(`/api/tables/${selectedTableId}/leaderboard`);
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Chargement impossible.');
          if (active) setTableRows(data.entries ?? []);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Erreur réseau.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [tab, selectedTableId]);

  const currentTable = tables.find((t) => t.id === selectedTableId);

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Classements en ligne</h1>
          <p className="mt-1 text-sm text-slate-400">
            Meilleurs scores officiels enregistrés en parties classées (cumul global et records par table).
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#131823] border border-slate-800">
          <button
            type="button"
            onClick={() => setTab('global')}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'global'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Classement Général
          </button>
          <button
            type="button"
            onClick={() => setTab('table')}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'table'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Par Table
          </button>
        </div>
      </div>

      {tab === 'table' && (
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="leaderboard-table-select" className="text-sm font-medium text-slate-300">
            Table sélectionnée :
          </label>
          <select
            id="leaderboard-table-select"
            value={selectedTableId}
            onChange={(e) => setSelectedTableId(Number(e.target.value))}
            className="w-full sm:w-auto max-w-full rounded-lg border border-slate-700 bg-[#131823] px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
          >
            {tables.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.isOfficial ? 'Officiel' : t.isAdminVerified ? 'Vérifié Admin' : 'Communauté'})
              </option>
            ))}
          </select>
          {currentTable && (
            <span className="text-xs text-slate-400">
              {currentTable.difficulty} · {currentTable.playCount} parties
            </span>
          )}
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-slate-800 bg-[#131823] p-10 text-center text-sm text-slate-400">
          Chargement du classement...
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-6 text-sm text-rose-200">
          {error}
        </div>
      )}

      {!loading && !error && tab === 'global' && (
        <div className="overflow-x-auto rounded-xl border border-slate-800/90 arcade-surface">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                <th className="py-3.5 px-3 sm:px-5">Rang</th>
                <th className="py-3.5 px-3 sm:px-5">Joueur</th>
                <th className="py-3.5 px-3 sm:px-5 text-right">Parties</th>
                <th className="py-3.5 px-3 sm:px-5 text-right">Cumul Records</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {globalRows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    Aucun score enregistré pour le moment.
                  </td>
                </tr>
              ) : (
                globalRows.map((row, index) => {
                  const isSelf = profile?.id === row.playerId;
                  return (
                    <tr
                      key={row.playerId}
                      className={isSelf ? 'bg-amber-500/10' : 'hover:bg-slate-800/30'}
                    >
                      <td className="py-3.5 px-3 sm:px-5 font-mono-num font-bold text-slate-300">
                        #{index + 1}
                      </td>
                      <td className="py-3.5 px-3 sm:px-5 font-semibold text-white">
                        {row.pseudo}
                        {isSelf && (
                          <span className="ml-2 text-xs font-normal text-amber-400">(Vous)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 sm:px-5 text-right font-mono-num text-slate-300">
                        {row.gamesPlayed}
                      </td>
                      <td className="py-3.5 px-3 sm:px-5 text-right font-mono-num font-bold text-amber-300">
                        {formatScore(row.totalBestScore)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && tab === 'table' && (
        <div className="overflow-x-auto rounded-xl border border-slate-800/90 arcade-surface">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                <th className="py-3.5 px-3 sm:px-5">Rang</th>
                <th className="py-3.5 px-3 sm:px-5">Joueur</th>
                <th className="py-3.5 px-3 sm:px-5 text-right">Meilleur Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {tableRows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-slate-400">
                    Aucun score officiel sur cette table. Soyez le premier à établir un record !
                  </td>
                </tr>
              ) : (
                tableRows.map((row, index) => {
                  const isSelf = profile?.id === row.playerId;
                  return (
                    <tr
                      key={row.playerId}
                      className={isSelf ? 'bg-amber-500/10' : 'hover:bg-slate-800/30'}
                    >
                      <td className="py-3.5 px-3 sm:px-5 font-mono-num font-bold text-slate-300">
                        #{index + 1}
                      </td>
                      <td className="py-3.5 px-3 sm:px-5 font-semibold text-white">
                        {row.pseudo}
                        {isSelf && (
                          <span className="ml-2 text-xs font-normal text-amber-400">(Vous)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 sm:px-5 text-right font-mono-num font-bold text-amber-300">
                        {formatScore(row.bestScore)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
