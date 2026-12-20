import { useCallback, useEffect, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { AdminPanel } from './components/AdminPanel';
import { LeaderboardsView } from './components/LeaderboardsView';
import { PinballPlayScreen } from './components/PinballPlayScreen';
import { ShopView } from './components/ShopView';
import { TableCatalog } from './components/TableCatalog';
import { TableEditor } from './components/TableEditor';
import { authFetch, logOut, signInWithGoogle, supabase } from './lib/supabase';
import {
  computeTableSignature,
  createDefaultBaseTableData,
  normalizeTableData,
  type PinballTableData,
  type PinballTableRecord,
  type TableDifficulty,
} from './shared/tableTypes';
import type { AppView, PlayerProfile, PlaySessionContext } from './types/app';

export default function App() {
  const [view, setView] = useState<AppView>('catalog');
  const [tables, setTables] = useState<PinballTableRecord[]>([]);
  const [tablesLoading, setTablesLoading] = useState(true);
  const [tablesError, setTablesError] = useState<string | null>(null);

  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  const [playSession, setPlaySession] = useState<PlaySessionContext | null>(null);
  const [returnToEditorOnExit, setReturnToEditorOnExit] = useState(false);
  const [leaderboardTableId, setLeaderboardTableId] = useState<number | null>(null);

  // Brouillon persistant de l'éditeur (conservé pendant les tests)
  const [draftName, setDraftName] = useState('Ma Table Custom');
  const [draftDesc, setDraftDesc] = useState(
    'Table créée dans l’éditeur avec bumpers centraux et couloirs multiplicateurs.',
  );
  const [draftDifficulty, setDraftDifficulty] = useState<TableDifficulty>('Moyenne');
  const [draftData, setDraftData] = useState<PinballTableData>(() =>
    createDefaultBaseTableData(0),
  );
  const [testedSignature, setTestedSignature] = useState<string | null>(null);
  const [editingTable, setEditingTable] = useState<PinballTableRecord | null>(null);
  const [catalogNotice, setCatalogNotice] = useState<string | null>(null);

  const currentDraftSignature = computeTableSignature(draftData, draftDifficulty);
  const isCurrentDraftTested = testedSignature === currentDraftSignature;

  const [autostartHandled, setAutostartHandled] = useState(false);

  const fetchTables = useCallback(async () => {
    setTablesLoading(true);
    setTablesError(null);
    try {
      const res = await fetch('/api/tables');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chargement des tables impossible.');
      setTables(data.tables ?? []);
    } catch (err) {
      setTablesError(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setTablesLoading(false);
    }
  }, []);

  const syncProfile = useCallback(async () => {
    if (!supabase) {
      setProfile(null);
      return;
    }
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      setProfile(null);
      return;
    }
    try {
      const res = await authFetch('/api/auth/me');
      const data = await res.json();
      if (res.ok && data.profile) {
        setProfile(data.profile);
        if (data.profile.pseudoNeedsSetup) {
          setAccountModalOpen(true);
        }
      }
    } catch (err) {
      console.error('Failed to sync profile:', err);
    }
  }, []);

  useEffect(() => {
    fetchTables();
  }, [fetchTables]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const oauthErr = params.get('error_description') || params.get('error');
    if (oauthErr) {
      setAuthError(oauthErr);
      setAccountModalOpen(true);
      params.delete('error');
      params.delete('error_code');
      params.delete('error_description');
      const nextQuery = params.toString();
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`,
      );
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    syncProfile().then(() => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      if (params.has('code')) {
        params.delete('code');
        const nextQuery = params.toString();
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`,
        );
      }
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        syncProfile();
      } else {
        setProfile(null);
      }
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [syncProfile]);

  // Support ?autostart=1 pour ouvrir directement la table vedette en jeu
  useEffect(() => {
    if (autostartHandled || tables.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setAutostartHandled(true);
      setReturnToEditorOnExit(false);
      setPlaySession({
        table: tables[0],
        mode: 'free',
        runId: null,
      });
      setView('play');
    }
  }, [autostartHandled, tables]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Connexion Google impossible.');
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setProfile(null);
    setAccountModalOpen(false);
    if (view === 'admin') setView('catalog');
  };

  const handlePlayTable = (table: PinballTableRecord) => {
    setReturnToEditorOnExit(false);
    setPlaySession({
      table,
      mode: 'free',
      runId: null,
    });
    setView('play');
  };

  const handleTestEditorTable = (previewRecord: PinballTableRecord) => {
    setReturnToEditorOnExit(true);
    setPlaySession({
      table: previewRecord,
      mode: 'test',
      runId: null,
    });
    setView('play');
  };

  const handleExitPlay = () => {
    setPlaySession(null);
    if (returnToEditorOnExit) {
      setView('editor');
    } else {
      setView('catalog');
      fetchTables();
    }
  };

  const handleEditTable = (table: PinballTableRecord) => {
    const normalized = normalizeTableData(table.tableData);
    setEditingTable(table);
    setDraftName(table.name);
    setDraftDesc(table.description);
    setDraftDifficulty(table.difficulty);
    setDraftData(normalized);
    setTestedSignature(computeTableSignature(normalized, table.difficulty));
    setCatalogNotice(null);
    setView('editor');
  };

  const handleCancelEdit = () => {
    setEditingTable(null);
    setDraftName('Ma Table Custom');
    setDraftDesc('Table créée dans l’éditeur avec bumpers centraux et couloirs multiplicateurs.');
    setDraftDifficulty('Moyenne');
    setDraftData(createDefaultBaseTableData(0));
    setTestedSignature(null);
  };

  const handleDeleteTable = async (tableId: number) => {
    const res = await authFetch(`/api/tables/${tableId}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Suppression impossible.');
    }
    setTables((prev) => prev.filter((t) => t.id !== tableId));
    if (editingTable?.id === tableId) {
      handleCancelEdit();
    }
    setCatalogNotice('Table supprimée du catalogue.');
  };

  // En mode Jeu actif, on affiche uniquement le Game Shell dédié sans barre de navigation web
  if (view === 'play' && playSession) {
    const isAuto =
      new URLSearchParams(window.location.search).get('autostart') === '1' &&
      !returnToEditorOnExit;
    return (
      <>
        <PinballPlayScreen
          table={playSession.table}
          profile={profile}
          isTestMode={playSession.mode === 'test'}
          autostart={isAuto}
          onExit={handleExitPlay}
          onTestCompleted={
            playSession.mode === 'test'
              ? () => setTestedSignature(currentDraftSignature)
              : undefined
          }
          onRequireSignIn={() => setAccountModalOpen(true)}
          onProfileUpdated={(credits, totalBestScore) => {
            setProfile((prev) =>
              prev
                ? {
                    ...prev,
                    credits,
                    totalBestScore:
                      typeof totalBestScore === 'number' ? totalBestScore : prev.totalBestScore,
                  }
                : null,
            );
          }}
        />
        <AccountModal
          open={accountModalOpen}
          profile={profile}
          authLoading={authLoading}
          authError={authError}
          onClose={() => setAccountModalOpen(false)}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onProfileRefreshed={(next) => setProfile(next)}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen text-slate-100 flex flex-col">
      {/* Top Bar Contract : 3 zones (Titre — Liens de navigation — Action Compte/Crédits) */}
      <header className="border-b border-slate-800/90 bg-[#0B0E14]/90 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3.5 sm:py-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 sm:gap-8">
          <button
            type="button"
            onClick={() => setView('catalog')}
            className="text-lg sm:text-xl font-bold tracking-tight text-white font-display whitespace-nowrap shrink-0 hover:text-amber-400 transition-colors"
          >
            Flipper Club
          </button>

          <nav className="order-3 sm:order-2 w-full sm:w-auto flex items-center gap-4 sm:gap-6 text-xs sm:text-sm font-medium border-t border-slate-800/70 pt-2.5 sm:border-t-0 sm:pt-0">
            <button
              type="button"
              onClick={() => setView('catalog')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                view === 'catalog'
                  ? 'text-amber-400 underline underline-offset-8'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Catalogue
            </button>
            <button
              type="button"
              onClick={() => {
                setLeaderboardTableId(null);
                setView('leaderboards');
              }}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                view === 'leaderboards'
                  ? 'text-amber-400 underline underline-offset-8'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Classements
            </button>
            <button
              type="button"
              onClick={() => setView('editor')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                view === 'editor'
                  ? 'text-amber-400 underline underline-offset-8'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Éditeur
            </button>
            <button
              type="button"
              onClick={() => setView('shop')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                view === 'shop'
                  ? 'text-amber-400 underline underline-offset-8'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Boutique
            </button>
            {profile?.role === 'admin' && (
              <button
                type="button"
                onClick={() => setView('admin')}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  view === 'admin'
                    ? 'text-amber-400 underline underline-offset-8'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Admin
              </button>
            )}
          </nav>

          <div className="shrink-0 sm:order-3">
            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              {profile ? `${profile.pseudo} · ${profile.credits} cr.` : 'Connexion'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-5 sm:py-8">
        {view === 'catalog' && (
          <TableCatalog
            tables={tables}
            profile={profile}
            loading={tablesLoading}
            error={tablesError}
            notice={catalogNotice}
            onPlayTable={handlePlayTable}
            onViewLeaderboard={(tableId) => {
              setLeaderboardTableId(tableId);
              setView('leaderboards');
            }}
            onOpenEditor={() => {
              setCatalogNotice(null);
              setView('editor');
            }}
            onEditTable={handleEditTable}
            onDeleteTable={handleDeleteTable}
          />
        )}

        {view === 'leaderboards' && (
          <LeaderboardsView
            tables={tables}
            initialTableId={leaderboardTableId}
            profile={profile}
          />
        )}

        {view === 'editor' && (
          <TableEditor
            profile={profile}
            editingTable={editingTable}
            draftName={draftName}
            draftDesc={draftDesc}
            draftDifficulty={draftDifficulty}
            draftData={draftData}
            isCurrentDraftTested={isCurrentDraftTested}
            onChangeDraft={({ name, description, difficulty, tableData }) => {
              setDraftName(name);
              setDraftDesc(description);
              setDraftDifficulty(difficulty);
              setDraftData(tableData);
            }}
            onCancelEdit={handleCancelEdit}
            onTestTable={handleTestEditorTable}
            onPublished={(saved, bonusCleared) => {
              setTables((prev) => {
                const exists = prev.some((t) => t.id === saved.id);
                return exists ? prev.map((t) => (t.id === saved.id ? saved : t)) : [...prev, saved];
              });
              setEditingTable(null);
              setTestedSignature(null);
              if (bonusCleared) {
                setCatalogNotice(
                  `« ${saved.name} » a été mise à jour : le bonus +2 crédits et la validation Admin ont été réinitialisés.`,
                );
              } else if (editingTable) {
                setCatalogNotice(`« ${saved.name} » a bien été mise à jour.`);
              } else {
                setCatalogNotice(`« ${saved.name} » a bien été publiée dans la Communauté.`);
              }
              setView('catalog');
            }}
            onRequireSignIn={() => setAccountModalOpen(true)}
          />
        )}

        {view === 'shop' && (
          <ShopView
            profile={profile}
            onRequireSignIn={() => setAccountModalOpen(true)}
            onProfileUpdated={(next) => setProfile(next)}
          />
        )}

        {view === 'admin' && profile?.role === 'admin' && (
          <AdminPanel
            tables={tables}
            onTableUpdated={(updated) => {
              setTables((prev) =>
                prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)),
              );
            }}
            onDeleteTable={handleDeleteTable}
          />
        )}
      </main>

      <AccountModal
        open={accountModalOpen}
        profile={profile}
        authLoading={authLoading}
        authError={authError}
        onClose={() => setAccountModalOpen(false)}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onProfileRefreshed={(next) => setProfile(next)}
      />
    </div>
  );
}
