import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ListChecks,
  Lock,
  MousePointer,
  Play,
  Plus,
  PlusCircle,
  RotateCcw,
  Send,
  Sliders,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  PLAYFIELD_HEIGHT,
  PLAYFIELD_WIDTH,
  TABLE_THEMES,
  WALL_MAX_CURVE_OFFSET,
  WALL_MAX_POINTS,
  createDefaultBaseTableData,
  createEmptyTableData,
  getAllRuleTargetOptions,
  getRampControlPoint,
  getWallCurveOffsetFromPoint,
  getWallCurves,
  getWallPoints,
  getWallSegmentApex,
  getWallSegmentCount,
  getWallSubSegments,
  normalizeTableData,
  resolveThemeId,
  syncWallLegacyEndpoints,
  validateTableData,
  type BumperShape,
  type ElementActivationRule,
  type PinballSequenceRule,
  type PinballTableData,
  type PinballTableRecord,
  type RuleTargetOption,
  type SequenceRewardType,
  type TableDifficulty,
  type WallElement,
} from '../shared/tableTypes';
import { renderEditorPreview } from '../game/renderer';
import { getThemeVisualMeta } from '../game/themeArt';
import { onThemeBackdropLoaded } from '../game/themeModels';
import { authFetch } from '../lib/supabase';
import type { PlayerProfile } from '../types/app';

interface TableEditorProps {
  profile: PlayerProfile | null;
  editingTable: PinballTableRecord | null;
  draftName: string;
  draftDesc: string;
  draftDifficulty: TableDifficulty;
  draftData: PinballTableData;
  isCurrentDraftTested: boolean;
  onChangeDraft: (next: {
    name: string;
    description: string;
    difficulty: TableDifficulty;
    tableData: PinballTableData;
  }) => void;
  onCancelEdit: () => void;
  onTestTable: (previewRecord: PinballTableRecord) => void;
  onPublished: (saved: PinballTableRecord, bonusCleared?: boolean) => void;
  onRequireSignIn: () => void;
}

type EditorTool =
  | 'select'
  | 'bumper'
  | 'target'
  | 'lane'
  | 'ramp'
  | 'spinner'
  | 'scoop'
  | 'post'
  | 'upperFlipper'
  | 'wall';

type DragKind = 'element' | 'ramp-exit' | 'ramp-ctrl' | 'wall-pt' | 'wall-curve';

interface DragSession {
  id: string;
  kind: DragKind;
  index?: number;
}

type RightPanelTab = 'design' | 'rules';

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 7)}`;
}

function getFlipperGapPreset(flippers: PinballTableData['flippers']): 'serre' | 'standard' | 'pro' {
  const span = flippers.rightX - flippers.leftX;
  if (span <= 150) return 'serre';
  if (span >= 164) return 'pro';
  return 'standard';
}

const BUMPER_SHAPE_LABELS: Record<BumperShape, string> = {
  round: 'Rond',
  square: 'Carré',
  triangle: 'Triangle',
  slingshot: 'Slingshot',
};

function ElementActivationPanel({
  elementId,
  activation,
  ruleOptions,
  ruleOptionById,
  sequences,
  onChange,
}: {
  elementId: string;
  activation?: ElementActivationRule;
  ruleOptions: RuleTargetOption[];
  ruleOptionById: Map<string, string>;
  sequences: PinballSequenceRule[];
  onChange: (next: ElementActivationRule | undefined) => void;
}) {
  const enabled = Boolean(activation?.enabled);
  const current: ElementActivationRule = activation ?? {
    enabled: false,
    triggerMode: 'elements',
    triggerElementIds: [],
    sequenceId: sequences[0]?.id,
    ordered: false,
    durationSeconds: 10,
  };
  const availableTriggers = ruleOptions.filter((o) => o.id !== elementId);

  return (
    <div className="mt-4 pt-3 border-t border-slate-800 space-y-3 text-xs">
      <label className="inline-flex items-center gap-2 cursor-pointer text-emerald-300 font-medium">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => {
            if (!e.target.checked) {
              onChange(undefined);
            } else {
              onChange({
                enabled: true,
                triggerMode: current.triggerMode ?? 'elements',
                triggerElementIds:
                  current.triggerElementIds.length > 0
                    ? current.triggerElementIds
                    : availableTriggers.slice(0, 3).map((o) => o.id),
                sequenceId: current.sequenceId ?? sequences[0]?.id,
                ordered: current.ordered,
                durationSeconds: current.durationSeconds || 10,
              });
            }
          }}
          className="accent-emerald-400"
        />
        <span>Activable uniquement après une séquence</span>
      </label>

      {enabled && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300">Condition d’ouverture</label>
              <select
                value={current.triggerMode ?? 'elements'}
                onChange={(e) => {
                  const mode = e.target.value as 'elements' | 'sequence';
                  onChange({
                    ...current,
                    enabled: true,
                    triggerMode: mode,
                    sequenceId: current.sequenceId ?? sequences[0]?.id,
                  });
                }}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
              >
                <option value="elements">Toucher des éléments (ex: C1, C2, C3)</option>
                <option value="sequence">Terminer une séquence</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300">
                Durée active (sec · 0 = toute la bille)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                step={1}
                value={current.durationSeconds}
                onChange={(e) => {
                  const dur = Math.max(0, Math.min(120, Math.floor(Number(e.target.value) || 0)));
                  onChange({ ...current, enabled: true, durationSeconds: dur });
                }}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white font-mono-num"
              />
            </div>
          </div>

          {current.triggerMode === 'sequence' ? (
            <div>
              <label className="block text-slate-300">Séquence requise</label>
              <select
                value={current.sequenceId ?? ''}
                onChange={(e) =>
                  onChange({ ...current, enabled: true, sequenceId: e.target.value })
                }
                className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
              >
                {sequences.length === 0 && <option value="">Aucune séquence disponible</option>}
                {sequences.map((seq) => (
                  <option key={seq.id} value={seq.id}>
                    {seq.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300">
                  Éléments à toucher ({current.triggerElementIds.length})
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-emerald-200">
                  <input
                    type="checkbox"
                    checked={current.ordered}
                    onChange={(e) =>
                      onChange({ ...current, enabled: true, ordered: e.target.checked })
                    }
                    className="accent-emerald-400"
                  />
                  <span>Dans l’ordre exact</span>
                </label>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {current.triggerElementIds.map((elId, idx) => (
                  <span
                    key={`${elId}-${idx}`}
                    className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-950/60 px-2 py-0.5 text-emerald-200"
                  >
                    <span>
                      {current.ordered ? `${idx + 1}. ` : ''}
                      {ruleOptionById.get(elId) ?? elId}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...current,
                          enabled: true,
                          triggerElementIds: current.triggerElementIds.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-emerald-300 hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap gap-1">
                {availableTriggers.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...current,
                        enabled: true,
                        triggerElementIds: [...current.triggerElementIds, opt.id],
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-400 hover:text-emerald-200"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    <span>{opt.displayName}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function TableEditor({
  profile,
  editingTable,
  draftName,
  draftDesc,
  draftDifficulty,
  draftData,
  isCurrentDraftTested,
  onChangeDraft,
  onCancelEdit,
  onTestTable,
  onPublished,
  onRequireSignIn,
}: TableEditorProps) {
  const normalizedData = useMemo(() => normalizeTableData(draftData), [draftData]);
  const themeMeta = useMemo(
    () => getThemeVisualMeta(normalizedData.theme.id),
    [normalizedData.theme.id],
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<EditorTool>('select');
  const [bumperPlacementShape, setBumperPlacementShape] = useState<BumperShape>('round');
  const [rightTab, setRightTab] = useState<RightPanelTab>('design');
  const [selectedId, setSelectedId] = useState<string | null>(
    normalizedData.bumpers[0]?.id ?? null,
  );
  const [dragSession, setDragSession] = useState<DragSession | null>(null);
  const dragPrevRef = useRef<{ x: number; y: number } | null>(null);

  const [confirmClear, setConfirmClear] = useState(false);
  const [undoData, setUndoData] = useState<PinballTableData | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderEditorPreview(ctx, normalizedData, selectedId);
    const themeId = resolveThemeId(normalizedData.theme.id);
    return onThemeBackdropLoaded(themeId, () => {
      const c = canvasRef.current;
      const g = c?.getContext('2d');
      if (g) renderEditorPreview(g, normalizedData, selectedId);
    });
  }, [normalizedData, selectedId]);

  const updateTableData = useCallback(
    (updater: (prev: PinballTableData) => PinballTableData) => {
      onChangeDraft({
        name: draftName,
        description: draftDesc,
        difficulty: draftDifficulty,
        tableData: updater(normalizedData),
      });
    },
    [draftDesc, draftDifficulty, draftName, normalizedData, onChangeDraft],
  );

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    const stripTrigger = (act?: ElementActivationRule): ElementActivationRule | undefined =>
      act
        ? {
            ...act,
            triggerElementIds: act.triggerElementIds.filter((id) => id !== selectedId),
          }
        : undefined;

    updateTableData((prev) => {
      const nextRules = prev.rules
        ? {
            ...prev.rules,
            sequences: prev.rules.sequences.map((seq) => ({
              ...seq,
              elementIds: seq.elementIds.filter((id) => id !== selectedId),
            })),
            multiball: {
              ...prev.rules.multiball,
              elementIds: prev.rules.multiball.elementIds.filter((id) => id !== selectedId),
              jackpotElementIds: prev.rules.multiball.jackpotElementIds.filter(
                (id) => id !== selectedId,
              ),
            },
          }
        : undefined;

      return {
        ...prev,
        bumpers: prev.bumpers
          .filter((b) => b.id !== selectedId)
          .map((b) => (b.activation ? { ...b, activation: stripTrigger(b.activation) } : b)),
        targets: prev.targets
          .filter((t) => t.id !== selectedId)
          .map((t) => (t.activation ? { ...t, activation: stripTrigger(t.activation) } : t)),
        lanes: prev.lanes
          .filter((l) => l.id !== selectedId)
          .map((l) => (l.activation ? { ...l, activation: stripTrigger(l.activation) } : l)),
        ramps: (prev.ramps ?? [])
          .filter((r) => r.id !== selectedId)
          .map((r) => (r.activation ? { ...r, activation: stripTrigger(r.activation) } : r)),
        spinners: (prev.spinners ?? [])
          .filter((sp) => sp.id !== selectedId)
          .map((sp) => (sp.activation ? { ...sp, activation: stripTrigger(sp.activation) } : sp)),
        scoops: (prev.scoops ?? [])
          .filter((sc) => sc.id !== selectedId)
          .map((sc) => (sc.activation ? { ...sc, activation: stripTrigger(sc.activation) } : sc)),
        posts: (prev.posts ?? []).filter((p) => p.id !== selectedId),
        upperFlippers: (prev.upperFlippers ?? []).filter((uf) => uf.id !== selectedId),
        slingshots: prev.slingshots.filter((s) => s.id !== selectedId),
        walls: prev.walls.filter((w) => w.id !== selectedId),
        rules: nextRules,
      };
    });
    setSelectedId(null);
  }, [selectedId, updateTableData]);

  // Touche Suppr / Backspace pour supprimer l'élément sélectionné (hors champs de texte)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const active = document.activeElement;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          (active as HTMLElement).isContentEditable)
      ) {
        return;
      }
      if (selectedId) {
        e.preventDefault();
        deleteSelected();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteSelected, selectedId]);

  const toPlayfieldCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * PLAYFIELD_WIDTH);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * PLAYFIELD_HEIGHT);
    return {
      x: Math.max(24, Math.min(410, x)),
      y: Math.max(46, Math.min(660, y)),
    };
  };

  const findHandleAt = (x: number, y: number): DragSession | null => {
    if (!selectedId) return null;
    const r = (normalizedData.ramps ?? []).find((item) => item.id === selectedId);
    if (r) {
      const { cx, cy } = getRampControlPoint(r);
      if (Math.hypot(x - r.exitX, y - r.exitY) <= 15) {
        return { id: r.id, kind: 'ramp-exit' };
      }
      if (Math.hypot(x - cx, y - cy) <= 14) {
        return { id: r.id, kind: 'ramp-ctrl' };
      }
    }
    const w = normalizedData.walls.find((item) => item.id === selectedId);
    if (w) {
      const pts = getWallPoints(w);
      // Vertices first so endpoints stay easy to grab
      for (let i = 0; i < pts.length; i++) {
        if (Math.hypot(x - pts[i].x, y - pts[i].y) <= 13) {
          return { id: w.id, kind: 'wall-pt', index: i };
        }
      }
      const curves = getWallCurves(w);
      const segCount = getWallSegmentCount(w);
      for (let i = 0; i < segCount; i++) {
        const apex = getWallSegmentApex(pts[i], pts[(i + 1) % pts.length], curves[i] ?? 0);
        if (Math.hypot(x - apex.x, y - apex.y) <= 13) {
          return { id: w.id, kind: 'wall-curve', index: i };
        }
      }
    }
    return null;
  };

  const findElementAt = (x: number, y: number): string | null => {
    for (const uf of normalizedData.upperFlippers ?? []) {
      if (Math.hypot(x - uf.x, y - uf.y) <= 22) return uf.id;
    }
    for (const b of normalizedData.bumpers) {
      if (Math.hypot(x - b.x, y - b.y) <= b.radius + 8) return b.id;
    }
    for (const t of normalizedData.targets) {
      if (Math.abs(x - t.x) <= 18 && Math.abs(y - t.y) <= 24) return t.id;
    }
    for (const l of normalizedData.lanes) {
      if (Math.abs(x - l.x) <= l.width / 2 + 6 && Math.abs(y - l.y) <= l.height / 2 + 6) {
        return l.id;
      }
    }
    for (const r of normalizedData.ramps ?? []) {
      if (Math.hypot(x - r.x, y - r.y) <= r.radius + 8) return r.id;
    }
    for (const sp of normalizedData.spinners ?? []) {
      if (Math.abs(x - sp.x) <= sp.width / 2 + 8 && Math.abs(y - sp.y) <= 16) return sp.id;
    }
    for (const sc of normalizedData.scoops ?? []) {
      if (Math.hypot(x - sc.x, y - sc.y) <= sc.radius + 8) return sc.id;
    }
    for (const p of normalizedData.posts ?? []) {
      if (Math.hypot(x - p.x, y - p.y) <= p.radius + 8) return p.id;
    }
    for (const s of normalizedData.slingshots) {
      const cx = (s.x1 + s.x2 + s.x3) / 3;
      const cy = (s.y1 + s.y2 + s.y3) / 3;
      if (Math.hypot(x - cx, y - cy) <= 36) return s.id;
    }
    for (const w of normalizedData.walls) {
      for (const seg of getWallSubSegments(w, 10)) {
        const dx = seg.x2 - seg.x1;
        const dy = seg.y2 - seg.y1;
        const lenSq = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - seg.x1) * dx + (y - seg.y1) * dy) / lenSq));
        const px = seg.x1 + t * dx;
        const py = seg.y1 + t * dy;
        if (Math.hypot(x - px, y - py) <= 15) return w.id;
      }
    }
    return null;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const { x, y } = toPlayfieldCoords(e);
    setError(null);
    setSuccessMsg(null);
    setConfirmClear(false);

    if (tool === 'select') {
      const handleHit = findHandleAt(x, y);
      if (handleHit) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if unsupported
        }
        setDragSession(handleHit);
        dragPrevRef.current = { x, y };
        return;
      }

      const hit = findElementAt(x, y);
      setSelectedId(hit);
      if (hit) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if unsupported
        }
        setDragSession({ id: hit, kind: 'element' });
        dragPrevRef.current = { x, y };
      }
      return;
    }

    if (tool === 'bumper') {
      const id = uid('b');
      updateTableData((prev) => ({
        ...prev,
        bumpers: [
          ...prev.bumpers,
          {
            id,
            x,
            y,
            radius: bumperPlacementShape === 'slingshot' ? 24 : 22,
            points: bumperPlacementShape === 'slingshot' ? 160_000 : 250_000,
            label: `B${prev.bumpers.length + 1}`,
            shape: bumperPlacementShape,
            angle: 0,
            bounceForce: bumperPlacementShape === 'slingshot' ? 560 : 460,
          },
        ],
      }));
      setSelectedId(id);
      setTool('select');
      return;
    }

    if (tool === 'target') {
      const id = uid('t');
      updateTableData((prev) => ({
        ...prev,
        targets: [
          ...prev.targets,
          {
            id,
            x,
            y,
            width: 14,
            height: 34,
            angle: 0,
            points: 650_000,
            multiplierBoost: 1,
            label: `C${prev.targets.length + 1}`,
          },
        ],
      }));
      setSelectedId(id);
      setTool('select');
      return;
    }

    if (tool === 'lane') {
      const id = uid('l');
      updateTableData((prev) => ({
        ...prev,
        lanes: [
          ...prev.lanes,
          {
            id,
            x,
            y,
            width: 40,
            height: 28,
            points: 850_000,
            multiplierBoost: 1,
            label: `L${prev.lanes.length + 1}`,
          },
        ],
      }));
      setSelectedId(id);
      setTool('select');
      return;
    }

    if (tool === 'ramp') {
      const id = uid('r');
      const exitX = x < 224 ? 39 : 397;
      const exitY = 516;
      const ctrlX = x < 224 ? 40 : 395;
      const ctrlY = Math.max(52, Math.min(y - 70, 120));
      updateTableData((prev) => ({
        ...prev,
        ramps: [
          ...(prev.ramps ?? []),
          {
            id,
            x,
            y,
            ctrlX,
            ctrlY,
            exitX,
            exitY,
            radius: 19,
            points: 2_000_000,
            label: `R${(prev.ramps?.length ?? 0) + 1}`,
          },
        ],
      }));
      setSelectedId(id);
      setTool('select');
      return;
    }

    if (tool === 'spinner') {
      const id = uid('sp');
      updateTableData((prev) => ({
        ...prev,
        spinners: [
          ...(prev.spinners ?? []),
          {
            id,
            x,
            y,
            width: 32,
            angle: 0,
            pointsPerSpin: 180_000,
            label: `SP${(prev.spinners?.length ?? 0) + 1}`,
          },
        ],
      }));
      setSelectedId(id);
      setTool('select');
      return;
    }

    if (tool === 'scoop') {
      const id = uid('sc');
      updateTableData((prev) => ({
        ...prev,
        scoops: [
          ...(prev.scoops ?? []),
          {
            id,
            x,
            y,
            radius: 14,
            ejectVx: x < 224 ? 95 : -95,
            ejectVy: 320,
            points: 1_800_000,
            label: `LK${(prev.scoops?.length ?? 0) + 1}`,
          },
        ],
      }));
      setSelectedId(id);
      setTool('select');
      return;
    }

    if (tool === 'post') {
      const id = uid('p');
      updateTableData((prev) => ({
        ...prev,
        posts: [
          ...(prev.posts ?? []),
          {
            id,
            x,
            y,
            radius: 7,
            elasticity: 0.85,
            label: `P${(prev.posts?.length ?? 0) + 1}`,
          },
        ],
      }));
      setSelectedId(id);
      setTool('select');
      return;
    }

    if (tool === 'upperFlipper') {
      const id = uid('uf');
      const side: 'left' | 'right' = x < 224 ? 'left' : 'right';
      const anchorX = side === 'left' ? Math.min(x, 80) : Math.max(x, 360);
      updateTableData((prev) => ({
        ...prev,
        upperFlippers: [
          ...(prev.upperFlippers ?? []),
          {
            id,
            side,
            x: anchorX,
            y,
            length: 42,
            label: `FH${(prev.upperFlippers?.length ?? 0) + 1}`,
          },
        ],
      }));
      setSelectedId(id);
      setTool('select');
      return;
    }

    if (tool === 'wall') {
      const id = uid('w');
      const newWall: WallElement = syncWallLegacyEndpoints({
        id,
        x1: x - 44,
        y1: y,
        x2: x + 44,
        y2: y + 12,
        points: [
          { x: x - 44, y },
          { x: x + 44, y: y + 12 },
        ],
        curves: [0],
        closed: false,
        elasticity: 0.72,
      });
      updateTableData((prev) => ({
        ...prev,
        walls: [...prev.walls, newWall],
      }));
      setSelectedId(id);
      setTool('select');
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragSession || !dragPrevRef.current) return;
    const { x, y } = toPlayfieldCoords(e);
    const dx = x - dragPrevRef.current.x;
    const dy = y - dragPrevRef.current.y;
    if (dx === 0 && dy === 0) return;
    dragPrevRef.current = { x, y };

    if (dragSession.kind === 'ramp-exit') {
      updateTableData((prev) => ({
        ...prev,
        ramps: (prev.ramps ?? []).map((r) =>
          r.id === dragSession.id ? { ...r, exitX: x, exitY: y } : r,
        ),
      }));
      return;
    }

    if (dragSession.kind === 'ramp-ctrl') {
      updateTableData((prev) => ({
        ...prev,
        ramps: (prev.ramps ?? []).map((r) =>
          r.id === dragSession.id ? { ...r, ctrlX: x, ctrlY: y } : r,
        ),
      }));
      return;
    }

    if (dragSession.kind === 'wall-pt' && typeof dragSession.index === 'number') {
      const ptIdx = dragSession.index;
      updateTableData((prev) => ({
        ...prev,
        walls: prev.walls.map((w) => {
          if (w.id !== dragSession.id) return w;
          const pts = getWallPoints(w);
          if (ptIdx < 0 || ptIdx >= pts.length) return w;
          pts[ptIdx] = { x, y };
          return syncWallLegacyEndpoints({ ...w, points: pts, curves: getWallCurves(w) });
        }),
      }));
      return;
    }

    if (dragSession.kind === 'wall-curve' && typeof dragSession.index === 'number') {
      const segIdx = dragSession.index;
      updateTableData((prev) => ({
        ...prev,
        walls: prev.walls.map((w) => {
          if (w.id !== dragSession.id) return w;
          const pts = getWallPoints(w);
          const curves = getWallCurves(w);
          if (segIdx < 0 || segIdx >= curves.length) return w;
          const p1 = pts[segIdx];
          const p2 = pts[(segIdx + 1) % pts.length];
          curves[segIdx] = getWallCurveOffsetFromPoint(p1, p2, { x, y });
          return syncWallLegacyEndpoints({ ...w, points: pts, curves });
        }),
      }));
      return;
    }

    updateTableData((prev) => ({
      ...prev,
      bumpers: prev.bumpers.map((b) =>
        b.id === dragSession.id ? { ...b, x: b.x + dx, y: b.y + dy } : b,
      ),
      targets: prev.targets.map((t) =>
        t.id === dragSession.id ? { ...t, x: t.x + dx, y: t.y + dy } : t,
      ),
      lanes: prev.lanes.map((l) =>
        l.id === dragSession.id ? { ...l, x: l.x + dx, y: l.y + dy } : l,
      ),
      ramps: (prev.ramps ?? []).map((r) =>
        r.id === dragSession.id ? { ...r, x: r.x + dx, y: r.y + dy } : r,
      ),
      spinners: (prev.spinners ?? []).map((sp) =>
        sp.id === dragSession.id ? { ...sp, x: sp.x + dx, y: sp.y + dy } : sp,
      ),
      scoops: (prev.scoops ?? []).map((sc) =>
        sc.id === dragSession.id ? { ...sc, x: sc.x + dx, y: sc.y + dy } : sc,
      ),
      posts: (prev.posts ?? []).map((p) =>
        p.id === dragSession.id ? { ...p, x: p.x + dx, y: p.y + dy } : p,
      ),
      upperFlippers: (prev.upperFlippers ?? []).map((uf) =>
        uf.id === dragSession.id ? { ...uf, x: uf.x + dx, y: uf.y + dy } : uf,
      ),
      slingshots: prev.slingshots.map((s) =>
        s.id === dragSession.id
          ? {
              ...s,
              x1: s.x1 + dx,
              y1: s.y1 + dy,
              x2: s.x2 + dx,
              y2: s.y2 + dy,
              x3: s.x3 + dx,
              y3: s.y3 + dy,
            }
          : s,
      ),
      walls: prev.walls.map((w) => {
        if (w.id !== dragSession.id) return w;
        const shiftedPts = getWallPoints(w).map((p) => ({ x: p.x + dx, y: p.y + dy }));
        return syncWallLegacyEndpoints({ ...w, points: shiftedPts, curves: getWallCurves(w) });
      }),
    }));
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if unsupported
    }
    setDragSession(null);
    dragPrevRef.current = null;
  };

  const handleClearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setUndoData(normalizedData);
    setConfirmClear(false);
    setSelectedId(null);
    updateTableData((prev) => ({
      ...createEmptyTableData(),
      theme: prev.theme,
      physics: prev.physics,
      outlaneConfig: prev.outlaneConfig,
      flippers: prev.flippers,
    }));
  };

  const handleUndoClear = () => {
    if (!undoData) return;
    updateTableData(() => undoData);
    setUndoData(null);
  };

  const ruleOptions = useMemo(() => getAllRuleTargetOptions(normalizedData), [normalizedData]);
  const ruleOptionById = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of ruleOptions) m.set(o.id, o.displayName);
    return m;
  }, [ruleOptions]);

  const selectedBumper = normalizedData.bumpers.find((b) => b.id === selectedId);
  const selectedTarget = normalizedData.targets.find((t) => t.id === selectedId);
  const selectedLane = normalizedData.lanes.find((l) => l.id === selectedId);
  const selectedRamp = (normalizedData.ramps ?? []).find((r) => r.id === selectedId);
  const selectedSpinner = (normalizedData.spinners ?? []).find((sp) => sp.id === selectedId);
  const selectedScoop = (normalizedData.scoops ?? []).find((sc) => sc.id === selectedId);
  const selectedPost = (normalizedData.posts ?? []).find((p) => p.id === selectedId);
  const selectedUpperFlipper = (normalizedData.upperFlippers ?? []).find(
    (uf) => uf.id === selectedId,
  );
  const selectedWall = normalizedData.walls.find((w) => w.id === selectedId);
  const selectedSling = normalizedData.slingshots.find((s) => s.id === selectedId);

  const handleTest = () => {
    const err = validateTableData(normalizedData);
    if (err) {
      setError(err);
      return;
    }
    onTestTable({
      id: 0,
      name: draftName.trim() || 'Table en cours de test',
      description: draftDesc.trim() || 'Aperçu interactif depuis l’éditeur.',
      creatorId: profile?.id ?? 0,
      creatorPseudo: profile?.pseudo ?? 'Créateur',
      isOfficial: false,
      isAdminVerified: false,
      bonusThreshold: 0,
      difficulty: draftDifficulty,
      tableData: normalizedData,
      playCount: 0,
      topScore: 0,
      topPlayerPseudo: null,
      createdAt: new Date().toISOString(),
    });
  };

  const handlePublish = async () => {
    setError(null);
    setSuccessMsg(null);
    if (!isCurrentDraftTested) {
      setError('Terminez au moins 1 partie test complète sur votre table avant de publier.');
      return;
    }
    if (!profile) {
      onRequireSignIn();
      return;
    }
    const validationErr = validateTableData(normalizedData);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setPublishing(true);
    try {
      const endpoint = editingTable ? `/api/tables/${editingTable.id}` : '/api/tables';
      const method = editingTable ? 'PUT' : 'POST';
      const res = await authFetch(endpoint, {
        method,
        body: JSON.stringify({
          name: draftName,
          description: draftDesc,
          difficulty: draftDifficulty,
          tableData: normalizedData,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Enregistrement impossible.');
      }
      setSuccessMsg(
        data.bonusCleared
          ? 'Table mise à jour : le bonus Admin +2 crédits a été retiré suite à la modification.'
          : editingTable
            ? 'Table publiée mise à jour avec succès.'
            : 'Table publiée dans la Communauté (en attente de validation Admin pour le bonus).',
      );
      onPublished(data.table, Boolean(data.bonusCleared));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setPublishing(false);
    }
  };

  const rules = normalizedData.rules!;
  const flipperPreset = getFlipperGapPreset(normalizedData.flippers);
  const outlanesEnabled = normalizedData.outlaneConfig?.enabled !== false;

  const wallMetrics = useMemo(() => {
    if (!selectedWall) return null;
    const dx = selectedWall.x2 - selectedWall.x1;
    const dy = selectedWall.y2 - selectedWall.y1;
    return {
      cx: (selectedWall.x1 + selectedWall.x2) / 2,
      cy: (selectedWall.y1 + selectedWall.y2) / 2,
      length: Math.max(20, Math.round(Math.hypot(dx, dy))),
      angleDeg: Math.round((Math.atan2(dy, dx) * 180) / Math.PI),
    };
  }, [selectedWall]);

  const scoopMetrics = useMemo(() => {
    if (!selectedScoop) return null;
    return {
      angleDeg: Math.round(
        ((Math.atan2(selectedScoop.ejectVy, selectedScoop.ejectVx) * 180) / Math.PI + 360) % 360,
      ),
      force: Math.max(150, Math.round(Math.hypot(selectedScoop.ejectVx, selectedScoop.ejectVy))),
    };
  }, [selectedScoop]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Éditeur de Flipper</h1>
          <p className="mt-1 text-sm text-slate-400">
            Orientez chaque mur, tracez vos rampes filaires jusqu’aux couloirs, ajoutez un batteur haut et programmez pouvoirs &amp; Multibille.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {undoData && (
            <button
              type="button"
              onClick={handleUndoClear}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-500/50 bg-sky-950/60 text-xs font-medium text-sky-200 hover:bg-sky-900/60 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Annuler la suppression</span>
            </button>
          )}

          {confirmClear ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleClearAll}
                className="px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0"
              >
                Confirmer tout vider
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-2 rounded-lg border border-slate-700 bg-slate-800 text-xs text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Annuler
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-500/40 bg-rose-950/40 text-xs font-medium text-rose-200 hover:bg-rose-900/50 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Tout supprimer</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setConfirmClear(false);
              onChangeDraft({
                name: draftName,
                description: draftDesc,
                difficulty: draftDifficulty,
                tableData: createDefaultBaseTableData(0),
              });
            }}
            className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800/80 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            Modèle par défaut
          </button>

          <button
            type="button"
            onClick={handleTest}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-500/60 bg-amber-500/15 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Tester la table</span>
          </button>

          <button
            type="button"
            disabled={publishing || !isCurrentDraftTested}
            onClick={handlePublish}
            title={
              isCurrentDraftTested
                ? editingTable
                  ? 'Enregistrer les modifications de cette table'
                  : 'Publier cette table dans la Communauté'
                : 'Terminez 1 partie test avant de publier'
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            {isCurrentDraftTested ? <Send className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>
              {editingTable
                ? publishing
                  ? 'Enregistrement...'
                  : 'Enregistrer les modifications'
                : publishing
                  ? 'Publication...'
                  : 'Publier dans la Communauté'}
            </span>
          </button>
        </div>
      </div>

      {editingTable && (
        <div className="rounded-lg border border-sky-500/40 bg-sky-950/40 px-4 py-3 text-xs text-sky-100 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="font-semibold text-sky-200">
              Modification de la table publiée : {editingTable.name}
            </p>
            {!editingTable.isOfficial &&
              (editingTable.isAdminVerified || editingTable.bonusThreshold > 0) && (
                <p className="text-amber-300">
                  Attention : cette table communautaire possède une validation Admin (+2 crédits). Enregistrer vos modifications supprimera ce bonus jusqu’à nouvelle validation.
                </p>
              )}
          </div>
          <button
            type="button"
            onClick={onCancelEdit}
            className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Quitter l’édition (nouvelle table)
          </button>
        </div>
      )}

      {/* Statut obligatoire du test avant publication */}
      <div
        data-testid="editor-publish-gate"
        className={`rounded-lg border px-4 py-2.5 text-xs flex items-center gap-2 ${
          isCurrentDraftTested
            ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
            : 'border-amber-500/35 bg-amber-950/30 text-amber-200'
        }`}
      >
        {isCurrentDraftTested ? (
          <>
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>
              {editingTable
                ? 'Version testée : vous pouvez enregistrer vos modifications.'
                : 'Partie test validée sur cette configuration : la publication dans la Communauté est déverrouillée.'}
            </span>
          </>
        ) : (
          <>
            <Lock className="w-4 h-4 shrink-0 text-amber-400" />
            <span>
              {editingTable
                ? 'La table a été modifiée : terminez 1 partie test complète (3 billes) avant d’enregistrer.'
                : 'Fais au moins 1 partie test complète (jusqu’à la fin des 3 billes) sur ta table avant de la publier.'}
            </span>
          </>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-4 py-3 text-xs text-emerald-200">
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[440px_1fr] gap-6 items-start">
        {/* Zone Canvas éditeur */}
        <div className="space-y-3">
          <div className="space-y-2 rounded-lg border border-slate-800 bg-[#131823] p-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['select', 'Déplacer', MousePointer],
                  ['bumper', '+ Bumper', PlusCircle],
                  ['target', '+ Cible', PlusCircle],
                  ['lane', '+ Couloir', PlusCircle],
                  ['ramp', '+ Rampe', PlusCircle],
                  ['spinner', '+ Moulinet', PlusCircle],
                  ['scoop', '+ Trou Lock', PlusCircle],
                  ['post', '+ Plot', PlusCircle],
                  ['upperFlipper', '+ Batteur haut', PlusCircle],
                  ['wall', '+ Mur', PlusCircle],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTool(key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    tool === key
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {tool === 'bumper' && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800 text-xs">
                <span className="text-slate-400 mr-1">Style du bumper :</span>
                {(['round', 'square', 'triangle', 'slingshot'] as const).map((shape) => (
                  <button
                    key={shape}
                    type="button"
                    onClick={() => setBumperPlacementShape(shape)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                      bumperPlacementShape === shape
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200 font-semibold'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                  >
                    {BUMPER_SHAPE_LABELS[shape]}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className={`rounded-xl border-2 ${themeMeta.bezelClass} p-2`}>
            <canvas
              ref={canvasRef}
              width={PLAYFIELD_WIDTH}
              height={PLAYFIELD_HEIGHT}
              data-testid="editor-canvas"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className="max-h-[calc(100vh-250px)] w-auto max-w-full mx-auto block rounded-lg cursor-crosshair aspect-[480/780] touch-none shadow-[inset_0_0_16px_rgba(0,0,0,0.8)]"
            />
          </div>
        </div>

        {/* Panneau droit : Onglets Plateau / Règles & Pouvoirs */}
        <div className="space-y-5">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#131823] border border-slate-800">
            <button
              type="button"
              onClick={() => setRightTab('design')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-medium transition-colors ${
                rightTab === 'design'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Plateau &amp; Élément</span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab('rules')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-medium transition-colors ${
                rightTab === 'rules'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>Règles : Séquences &amp; Pouvoirs</span>
            </button>
          </div>

          {rightTab === 'design' && (
            <div className="space-y-5">
              {/* Inspecteur de l'élément sélectionné en premier pour visibilité immédiate */}
              <div className="rounded-xl border border-slate-800 bg-[#131823] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white">Élément sélectionné</h2>
                  {selectedId && (
                    <button
                      type="button"
                      onClick={deleteSelected}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-950/50 text-xs font-medium text-rose-200 hover:bg-rose-900/60 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Supprimer (Suppr)</span>
                    </button>
                  )}
                </div>

                {!selectedId && (
                  <p className="text-xs text-slate-400">
                    Cliquez sur un élément du plateau pour le déplacer, tracer une rampe (poignées COURBE &amp; SORTIE), tourner un mur (poignées A &amp; B) ou appuyez sur Suppr pour l’effacer.
                  </p>
                )}

                {selectedBumper && (
                  <div className="space-y-4 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-slate-300 mr-1">Style :</span>
                      {(['round', 'square', 'triangle', 'slingshot'] as const).map((shape) => {
                        const active = (selectedBumper.shape ?? 'round') === shape;
                        return (
                          <button
                            key={shape}
                            type="button"
                            onClick={() =>
                              updateTableData((prev) => ({
                                ...prev,
                                bumpers: prev.bumpers.map((b) =>
                                  b.id === selectedBumper.id
                                    ? {
                                        ...b,
                                        shape,
                                        bounceForce:
                                          b.bounceForce ?? (shape === 'slingshot' ? 560 : 460),
                                      }
                                    : b,
                                ),
                              }))
                            }
                            className={`px-2.5 py-1 rounded border font-medium transition-colors ${
                              active
                                ? 'border-amber-400 bg-amber-500/20 text-amber-200 font-semibold'
                                : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                            }`}
                          >
                            {BUMPER_SHAPE_LABELS[shape]}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-slate-300">Nom / Repère (Règles)</label>
                        <input
                          type="text"
                          maxLength={6}
                          value={selectedBumper.label ?? ''}
                          onChange={(e) => {
                            const lbl = e.target.value;
                            updateTableData((prev) => ({
                              ...prev,
                              bumpers: prev.bumpers.map((b) =>
                                b.id === selectedBumper.id ? { ...b, label: lbl } : b,
                              ),
                            }));
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300">Points par impact</label>
                        <input
                          type="number"
                          min={1000}
                          step={50000}
                          value={selectedBumper.points}
                          onChange={(e) => {
                            const val = Math.max(1000, Number(e.target.value) || 1000);
                            updateTableData((prev) => ({
                              ...prev,
                              bumpers: prev.bumpers.map((b) =>
                                b.id === selectedBumper.id ? { ...b, points: val } : b,
                              ),
                            }));
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300">
                          Taille ({selectedBumper.radius}px)
                        </label>
                        <input
                          type="range"
                          min={16}
                          max={38}
                          value={selectedBumper.radius}
                          onChange={(e) => {
                            const r = Number(e.target.value);
                            updateTableData((prev) => ({
                              ...prev,
                              bumpers: prev.bumpers.map((b) =>
                                b.id === selectedBumper.id ? { ...b, radius: r } : b,
                              ),
                            }));
                          }}
                          className="mt-3 w-full accent-amber-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {(selectedBumper.shape ?? 'round') !== 'round' && (
                        <div>
                          <label className="block text-slate-300">
                            Rotation (
                            {Math.round(((selectedBumper.angle ?? 0) * 180) / Math.PI)}°)
                          </label>
                          <input
                            type="range"
                            min={-3.14}
                            max={3.14}
                            step={0.05}
                            value={selectedBumper.angle ?? 0}
                            onChange={(e) => {
                              const ang = Number(e.target.value);
                              updateTableData((prev) => ({
                                ...prev,
                                bumpers: prev.bumpers.map((b) =>
                                  b.id === selectedBumper.id ? { ...b, angle: ang } : b,
                                ),
                              }));
                            }}
                            className="mt-2 w-full accent-amber-500"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-slate-300">
                          Force de rebond (
                          {selectedBumper.bounceForce ??
                            ((selectedBumper.shape ?? 'round') === 'slingshot' ? 560 : 460)}
                          )
                        </label>
                        <input
                          type="range"
                          min={320}
                          max={760}
                          step={20}
                          value={
                            selectedBumper.bounceForce ??
                            ((selectedBumper.shape ?? 'round') === 'slingshot' ? 560 : 460)
                          }
                          onChange={(e) => {
                            const f = Number(e.target.value);
                            updateTableData((prev) => ({
                              ...prev,
                              bumpers: prev.bumpers.map((b) =>
                                b.id === selectedBumper.id ? { ...b, bounceForce: f } : b,
                              ),
                            }));
                          }}
                          className="mt-2 w-full accent-amber-500"
                        />
                      </div>
                    </div>

                    <ElementActivationPanel
                      elementId={selectedBumper.id}
                      activation={selectedBumper.activation}
                      ruleOptions={ruleOptions}
                      ruleOptionById={ruleOptionById}
                      sequences={rules.sequences}
                      onChange={(nextAct) =>
                        updateTableData((prev) => ({
                          ...prev,
                          bumpers: prev.bumpers.map((b) =>
                            b.id === selectedBumper.id ? { ...b, activation: nextAct } : b,
                          ),
                        }))
                      }
                    />
                  </div>
                )}

                {selectedTarget && (
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-slate-300">Nom / Repère</label>
                        <input
                          type="text"
                          maxLength={5}
                          value={selectedTarget.label ?? ''}
                          onChange={(e) => {
                            const lbl = e.target.value;
                            updateTableData((prev) => ({
                              ...prev,
                              targets: prev.targets.map((t) =>
                                t.id === selectedTarget.id ? { ...t, label: lbl } : t,
                              ),
                            }));
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300">Points de cible</label>
                        <input
                          type="number"
                          min={1000}
                          step={50000}
                          value={selectedTarget.points}
                          onChange={(e) => {
                            const val = Math.max(1000, Number(e.target.value) || 1000);
                            updateTableData((prev) => ({
                              ...prev,
                              targets: prev.targets.map((t) =>
                                t.id === selectedTarget.id ? { ...t, points: val } : t,
                              ),
                            }));
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300">
                          Rotation ({Math.round((selectedTarget.angle * 180) / Math.PI)}°)
                        </label>
                        <input
                          type="range"
                          min={-3.14}
                          max={3.14}
                          step={0.05}
                          value={selectedTarget.angle}
                          onChange={(e) => {
                            const ang = Number(e.target.value);
                            updateTableData((prev) => ({
                              ...prev,
                              targets: prev.targets.map((t) =>
                                t.id === selectedTarget.id ? { ...t, angle: ang } : t,
                              ),
                            }));
                          }}
                          className="mt-3 w-full accent-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300">Longueur ({selectedTarget.height}px)</label>
                        <input
                          type="range"
                          min={22}
                          max={54}
                          step={2}
                          value={selectedTarget.height}
                          onChange={(e) => {
                            const h = Number(e.target.value);
                            updateTableData((prev) => ({
                              ...prev,
                              targets: prev.targets.map((t) =>
                                t.id === selectedTarget.id ? { ...t, height: h } : t,
                              ),
                            }));
                          }}
                          className="mt-3 w-full accent-amber-500"
                        />
                      </div>
                    </div>

                    <ElementActivationPanel
                      elementId={selectedTarget.id}
                      activation={selectedTarget.activation}
                      ruleOptions={ruleOptions}
                      ruleOptionById={ruleOptionById}
                      sequences={rules.sequences}
                      onChange={(nextAct) =>
                        updateTableData((prev) => ({
                          ...prev,
                          targets: prev.targets.map((t) =>
                            t.id === selectedTarget.id ? { ...t, activation: nextAct } : t,
                          ),
                        }))
                      }
                    />
                  </div>
                )}

                {selectedLane && (
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-slate-300">Points du couloir</label>
                        <input
                          type="number"
                          min={1000}
                          step={100000}
                          value={selectedLane.points}
                          onChange={(e) => {
                            const val = Math.max(1000, Number(e.target.value) || 1000);
                            updateTableData((prev) => ({
                              ...prev,
                              lanes: prev.lanes.map((l) =>
                                l.id === selectedLane.id ? { ...l, points: val } : l,
                              ),
                            }));
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300">Lettre / Repère</label>
                        <input
                          type="text"
                          maxLength={4}
                          value={selectedLane.label}
                          onChange={(e) => {
                            const lbl = e.target.value;
                            updateTableData((prev) => ({
                              ...prev,
                              lanes: prev.lanes.map((l) =>
                                l.id === selectedLane.id ? { ...l, label: lbl } : l,
                              ),
                            }));
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                        />
                      </div>
                    </div>

                    <ElementActivationPanel
                      elementId={selectedLane.id}
                      activation={selectedLane.activation}
                      ruleOptions={ruleOptions}
                      ruleOptionById={ruleOptionById}
                      sequences={rules.sequences}
                      onChange={(nextAct) =>
                        updateTableData((prev) => ({
                          ...prev,
                          lanes: prev.lanes.map((l) =>
                            l.id === selectedLane.id ? { ...l, activation: nextAct } : l,
                          ),
                        }))
                      }
                    />
                  </div>
                )}

                {selectedRamp && (
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-slate-300">Nom de rampe</label>
                        <input
                          type="text"
                          maxLength={8}
                          value={selectedRamp.label}
                          onChange={(e) => {
                            const lbl = e.target.value;
                            updateTableData((prev) => ({
                              ...prev,
                              ramps: (prev.ramps ?? []).map((r) =>
                                r.id === selectedRamp.id ? { ...r, label: lbl } : r,
                              ),
                            }));
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300">Points de rampe</label>
                        <input
                          type="number"
                          min={1000}
                          step={100000}
                          value={selectedRamp.points}
                          onChange={(e) => {
                            const val = Math.max(1000, Number(e.target.value) || 1000);
                            updateTableData((prev) => ({
                              ...prev,
                              ramps: (prev.ramps ?? []).map((r) =>
                                r.id === selectedRamp.id ? { ...r, points: val } : r,
                              ),
                            }));
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white font-mono-num"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-slate-300">
                          Sortie X ({selectedRamp.exitX}px)
                        </label>
                        <input
                          type="range"
                          min={34}
                          max={402}
                          value={selectedRamp.exitX}
                          onChange={(e) => {
                            const exitX = Number(e.target.value);
                            updateTableData((prev) => ({
                              ...prev,
                              ramps: (prev.ramps ?? []).map((r) =>
                                r.id === selectedRamp.id ? { ...r, exitX } : r,
                              ),
                            }));
                          }}
                          className="mt-2 w-full accent-sky-400"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300">
                          Sortie Y ({selectedRamp.exitY}px)
                        </label>
                        <input
                          type="range"
                          min={160}
                          max={560}
                          value={selectedRamp.exitY}
                          onChange={(e) => {
                            const exitY = Number(e.target.value);
                            updateTableData((prev) => ({
                              ...prev,
                              ramps: (prev.ramps ?? []).map((r) =>
                                r.id === selectedRamp.id ? { ...r, exitY } : r,
                              ),
                            }));
                          }}
                          className="mt-2 w-full accent-sky-400"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateTableData((prev) => ({
                            ...prev,
                            ramps: (prev.ramps ?? []).map((r) =>
                              r.id === selectedRamp.id
                                ? { ...r, ctrlX: 38, ctrlY: 84, exitX: 39, exitY: 516 }
                                : r,
                            ),
                          }))
                        }
                        className="px-3 py-1.5 rounded-lg border border-sky-500/40 bg-sky-950/50 text-sky-200 hover:bg-sky-900/50 transition-colors"
                      >
                        Retour vers Inlane Gauche
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateTableData((prev) => ({
                            ...prev,
                            ramps: (prev.ramps ?? []).map((r) =>
                              r.id === selectedRamp.id
                                ? { ...r, ctrlX: 396, ctrlY: 84, exitX: 397, exitY: 516 }
                                : r,
                            ),
                          }))
                        }
                        className="px-3 py-1.5 rounded-lg border border-sky-500/40 bg-sky-950/50 text-sky-200 hover:bg-sky-900/50 transition-colors"
                      >
                        Retour vers Inlane Droit
                      </button>
                      <span className="text-slate-400">
                        Ou glissez directement SORTIE et COURBE sur le plateau.
                      </span>
                    </div>

                    <ElementActivationPanel
                      elementId={selectedRamp.id}
                      activation={selectedRamp.activation}
                      ruleOptions={ruleOptions}
                      ruleOptionById={ruleOptionById}
                      sequences={rules.sequences}
                      onChange={(nextAct) =>
                        updateTableData((prev) => ({
                          ...prev,
                          ramps: (prev.ramps ?? []).map((r) =>
                            r.id === selectedRamp.id ? { ...r, activation: nextAct } : r,
                          ),
                        }))
                      }
                    />
                  </div>
                )}

                {selectedSpinner && (
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-slate-300">Nom du moulinet</label>
                        <input
                          type="text"
                          maxLength={6}
                          value={selectedSpinner.label}
                          onChange={(e) => {
                            const lbl = e.target.value;
                            updateTableData((prev) => ({
                              ...prev,
                              spinners: (prev.spinners ?? []).map((sp) =>
                                sp.id === selectedSpinner.id ? { ...sp, label: lbl } : sp,
                              ),
                            }));
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300">Points / demi-tour</label>
                        <input
                          type="number"
                          min={1000}
                          step={25000}
                          value={selectedSpinner.pointsPerSpin}
                          onChange={(e) => {
                            const val = Math.max(1000, Number(e.target.value) || 1000);
                            updateTableData((prev) => ({
                              ...prev,
                              spinners: (prev.spinners ?? []).map((sp) =>
                                sp.id === selectedSpinner.id ? { ...sp, pointsPerSpin: val } : sp,
                              ),
                            }));
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300">
                          Orientation ({Math.round((selectedSpinner.angle * 180) / Math.PI)}°)
                        </label>
                        <input
                          type="range"
                          min={-3.14}
                          max={3.14}
                          step={0.05}
                          value={selectedSpinner.angle}
                          onChange={(e) => {
                            const ang = Number(e.target.value);
                            updateTableData((prev) => ({
                              ...prev,
                              spinners: (prev.spinners ?? []).map((sp) =>
                                sp.id === selectedSpinner.id ? { ...sp, angle: ang } : sp,
                              ),
                            }));
                          }}
                          className="mt-3 w-full accent-amber-500"
                        />
                      </div>
                    </div>

                    <ElementActivationPanel
                      elementId={selectedSpinner.id}
                      activation={selectedSpinner.activation}
                      ruleOptions={ruleOptions}
                      ruleOptionById={ruleOptionById}
                      sequences={rules.sequences}
                      onChange={(nextAct) =>
                        updateTableData((prev) => ({
                          ...prev,
                          spinners: (prev.spinners ?? []).map((sp) =>
                            sp.id === selectedSpinner.id ? { ...sp, activation: nextAct } : sp,
                          ),
                        }))
                      }
                    />
                  </div>
                )}

                {selectedScoop && scoopMetrics && (
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-slate-300">Nom du Trou Lock</label>
                        <input
                          type="text"
                          maxLength={6}
                          value={selectedScoop.label}
                          onChange={(e) => {
                            const lbl = e.target.value;
                            updateTableData((prev) => ({
                              ...prev,
                              scoops: (prev.scoops ?? []).map((sc) =>
                                sc.id === selectedScoop.id ? { ...sc, label: lbl } : sc,
                              ),
                            }));
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300">Points de capture</label>
                        <input
                          type="number"
                          min={1000}
                          step={100000}
                          value={selectedScoop.points}
                          onChange={(e) => {
                            const val = Math.max(1000, Number(e.target.value) || 1000);
                            updateTableData((prev) => ({
                              ...prev,
                              scoops: (prev.scoops ?? []).map((sc) =>
                                sc.id === selectedScoop.id ? { ...sc, points: val } : sc,
                              ),
                            }));
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300">
                          Angle d’éjection ({scoopMetrics.angleDeg}°)
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={355}
                          step={5}
                          value={scoopMetrics.angleDeg}
                          onChange={(e) => {
                            const rad = (Number(e.target.value) * Math.PI) / 180;
                            const force = scoopMetrics.force;
                            updateTableData((prev) => ({
                              ...prev,
                              scoops: (prev.scoops ?? []).map((sc) =>
                                sc.id === selectedScoop.id
                                  ? {
                                      ...sc,
                                      ejectVx: Math.round(Math.cos(rad) * force),
                                      ejectVy: Math.round(Math.sin(rad) * force),
                                    }
                                  : sc,
                              ),
                            }));
                          }}
                          className="mt-3 w-full accent-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300">Force ({scoopMetrics.force})</label>
                        <input
                          type="range"
                          min={160}
                          max={480}
                          step={15}
                          value={scoopMetrics.force}
                          onChange={(e) => {
                            const rad = (scoopMetrics.angleDeg * Math.PI) / 180;
                            const force = Number(e.target.value);
                            updateTableData((prev) => ({
                              ...prev,
                              scoops: (prev.scoops ?? []).map((sc) =>
                                sc.id === selectedScoop.id
                                  ? {
                                      ...sc,
                                      ejectVx: Math.round(Math.cos(rad) * force),
                                      ejectVy: Math.round(Math.sin(rad) * force),
                                    }
                                  : sc,
                              ),
                            }));
                          }}
                          className="mt-3 w-full accent-amber-500"
                        />
                      </div>
                    </div>

                    <ElementActivationPanel
                      elementId={selectedScoop.id}
                      activation={selectedScoop.activation}
                      ruleOptions={ruleOptions}
                      ruleOptionById={ruleOptionById}
                      sequences={rules.sequences}
                      onChange={(nextAct) =>
                        updateTableData((prev) => ({
                          ...prev,
                          scoops: (prev.scoops ?? []).map((sc) =>
                            sc.id === selectedScoop.id ? { ...sc, activation: nextAct } : sc,
                          ),
                        }))
                      }
                    />
                  </div>
                )}

                {selectedUpperFlipper && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <label className="block text-slate-300">Côté d’actionnement</label>
                      <select
                        value={selectedUpperFlipper.side}
                        onChange={(e) => {
                          const side = e.target.value as 'left' | 'right';
                          updateTableData((prev) => ({
                            ...prev,
                            upperFlippers: (prev.upperFlippers ?? []).map((uf) =>
                              uf.id === selectedUpperFlipper.id ? { ...uf, side } : uf,
                            ),
                          }));
                        }}
                        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                      >
                        <option value="left">Batteur haut Gauche (←/Q)</option>
                        <option value="right">Batteur haut Droit (→/D)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-300">
                        Longueur ({selectedUpperFlipper.length}px)
                      </label>
                      <input
                        type="range"
                        min={28}
                        max={52}
                        step={2}
                        value={selectedUpperFlipper.length}
                        onChange={(e) => {
                          const len = Number(e.target.value);
                          updateTableData((prev) => ({
                            ...prev,
                            upperFlippers: (prev.upperFlippers ?? []).map((uf) =>
                              uf.id === selectedUpperFlipper.id ? { ...uf, length: len } : uf,
                            ),
                          }));
                        }}
                        className="mt-3 w-full accent-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-300">Nom</label>
                      <input
                        type="text"
                        maxLength={6}
                        value={selectedUpperFlipper.label ?? ''}
                        onChange={(e) => {
                          const lbl = e.target.value;
                          updateTableData((prev) => ({
                            ...prev,
                            upperFlippers: (prev.upperFlippers ?? []).map((uf) =>
                              uf.id === selectedUpperFlipper.id ? { ...uf, label: lbl } : uf,
                            ),
                          }));
                        }}
                        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                      />
                    </div>
                  </div>
                )}

                {selectedPost && (
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block text-slate-300">Rayon du plot ({selectedPost.radius}px)</label>
                      <input
                        type="range"
                        min={5}
                        max={14}
                        value={selectedPost.radius}
                        onChange={(e) => {
                          const r = Number(e.target.value);
                          updateTableData((prev) => ({
                            ...prev,
                            posts: (prev.posts ?? []).map((p) =>
                              p.id === selectedPost.id ? { ...p, radius: r } : p,
                            ),
                          }));
                        }}
                        className="mt-3 w-full accent-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-300">
                        Rebond ({selectedPost.elasticity.toFixed(2)})
                      </label>
                      <input
                        type="range"
                        min={0.4}
                        max={0.95}
                        step={0.05}
                        value={selectedPost.elasticity}
                        onChange={(e) => {
                          const el = Number(e.target.value);
                          updateTableData((prev) => ({
                            ...prev,
                            posts: (prev.posts ?? []).map((p) =>
                              p.id === selectedPost.id ? { ...p, elasticity: el } : p,
                            ),
                          }));
                        }}
                        className="mt-3 w-full accent-amber-500"
                      />
                    </div>
                  </div>
                )}

                {selectedSling && (
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block text-slate-300">Points par renvoi</label>
                      <input
                        type="number"
                        min={1000}
                        step={25000}
                        value={selectedSling.points}
                        onChange={(e) => {
                          const val = Math.max(1000, Number(e.target.value) || 1000);
                          updateTableData((prev) => ({
                            ...prev,
                            slingshots: prev.slingshots.map((s) =>
                              s.id === selectedSling.id ? { ...s, points: val } : s,
                            ),
                          }));
                        }}
                        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-300">
                        Puissance ({selectedSling.bounceForce})
                      </label>
                      <input
                        type="range"
                        min={300}
                        max={750}
                        step={20}
                        value={selectedSling.bounceForce}
                        onChange={(e) => {
                          const f = Number(e.target.value);
                          updateTableData((prev) => ({
                            ...prev,
                            slingshots: prev.slingshots.map((s) =>
                              s.id === selectedSling.id ? { ...s, bounceForce: f } : s,
                            ),
                          }));
                        }}
                        className="mt-3 w-full accent-amber-500"
                      />
                    </div>
                  </div>
                )}

                {selectedWall && wallMetrics && (() => {
                  const pts = getWallPoints(selectedWall);
                  const curves = getWallCurves(selectedWall);
                  const segCount = getWallSegmentCount(selectedWall);
                  const isSimpleLine = pts.length === 2 && !selectedWall.closed;

                  const mutateWall = (fn: (w: WallElement) => WallElement) => {
                    updateTableData((prev) => ({
                      ...prev,
                      walls: prev.walls.map((w) =>
                        w.id === selectedWall.id ? syncWallLegacyEndpoints(fn(w)) : w,
                      ),
                    }));
                  };

                  const centerX = Math.round(pts.reduce((s, p) => s + p.x, 0) / pts.length);
                  const centerY = Math.round(pts.reduce((s, p) => s + p.y, 0) / pts.length);
                  const clampPt = (px: number, py: number) => ({
                    x: Math.max(24, Math.min(410, Math.round(px))),
                    y: Math.max(46, Math.min(660, Math.round(py))),
                  });

                  return (
                    <div className="space-y-4 text-xs">
                      {/* Préréglages de forme rapides */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-slate-400">Forme :</span>
                        <button
                          type="button"
                          onClick={() =>
                            mutateWall((w) => ({
                              ...w,
                              closed: false,
                              points: [
                                clampPt(centerX - 46, centerY),
                                clampPt(centerX + 46, centerY),
                              ],
                              curves: [0],
                            }))
                          }
                          className="px-2.5 py-1 rounded border border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400 hover:text-amber-200 transition-colors"
                        >
                          Droit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            mutateWall((w) => ({
                              ...w,
                              closed: false,
                              points: [
                                clampPt(centerX - 54, centerY + 14),
                                clampPt(centerX + 54, centerY + 14),
                              ],
                              curves: [-68],
                            }))
                          }
                          className="px-2.5 py-1 rounded border border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400 hover:text-amber-200 transition-colors"
                        >
                          Arc
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            mutateWall((w) => ({
                              ...w,
                              closed: false,
                              points: [
                                clampPt(centerX - 46, centerY - 26),
                                clampPt(centerX - 46, centerY + 22),
                                clampPt(centerX + 46, centerY + 22),
                                clampPt(centerX + 46, centerY - 26),
                              ],
                              curves: [0, 42, 0],
                            }))
                          }
                          className="px-2.5 py-1 rounded border border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400 hover:text-amber-200 transition-colors"
                        >
                          En U
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            mutateWall((w) => ({
                              ...w,
                              closed: true,
                              points: [
                                clampPt(centerX, centerY - 28),
                                clampPt(centerX + 34, centerY),
                                clampPt(centerX, centerY + 28),
                                clampPt(centerX - 34, centerY),
                              ],
                              curves: [28, 28, 28, 28],
                            }))
                          }
                          className="px-2.5 py-1 rounded border border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400 hover:text-amber-200 transition-colors"
                        >
                          Îlot rond
                        </button>
                      </div>

                      {/* Actions principales : ajouter point / fermer / aplatir */}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={pts.length >= WALL_MAX_POINTS}
                          onClick={() =>
                            mutateWall((w) => {
                              const curPts = getWallPoints(w);
                              const curCurves = getWallCurves(w);
                              if (curPts.length >= WALL_MAX_POINTS) return w;
                              const last = curPts[curPts.length - 1];
                              const prev = curPts[curPts.length - 2] ?? last;
                              const dx = last.x - prev.x;
                              const dy = last.y - prev.y;
                              const len = Math.hypot(dx, dy) || 1;
                              const nextPt = clampPt(
                                last.x + (dx / len) * 44,
                                last.y + (dy / len) * 44,
                              );
                              return {
                                ...w,
                                points: [...curPts, nextPt],
                                curves: [...curCurves, 0],
                              };
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-sky-500/50 bg-sky-950/60 text-sky-200 hover:bg-sky-900/60 disabled:opacity-40 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Ajouter un point ({pts.length}/{WALL_MAX_POINTS})</span>
                        </button>

                        {pts.length >= 3 && (
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-700 bg-slate-900 text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedWall.closed)}
                              onChange={(e) =>
                                mutateWall((w) => {
                                  const nextClosed = e.target.checked;
                                  const curCurves = getWallCurves(w);
                                  const nextCurves = nextClosed
                                    ? [...curCurves, 0].slice(0, getWallPoints(w).length)
                                    : curCurves.slice(0, Math.max(1, getWallPoints(w).length - 1));
                                  return { ...w, closed: nextClosed, curves: nextCurves };
                                })
                              }
                              className="w-3.5 h-3.5 accent-amber-500 rounded"
                            />
                            <span>Fermer la forme</span>
                          </label>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            mutateWall((w) => ({
                              ...w,
                              curves: new Array(getWallSegmentCount(w)).fill(0),
                            }))
                          }
                          className="px-2.5 py-1 rounded border border-slate-700 bg-slate-900 text-slate-300 hover:text-white transition-colors"
                        >
                          Aplatir courbes
                        </button>
                      </div>

                      {/* Sliders de base */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        {isSimpleLine && (
                          <>
                            <div>
                              <label className="block text-slate-300">
                                Orientation ({wallMetrics.angleDeg}°)
                              </label>
                              <input
                                type="range"
                                min={-180}
                                max={180}
                                step={5}
                                value={wallMetrics.angleDeg}
                                onChange={(e) => {
                                  const rad = (Number(e.target.value) * Math.PI) / 180;
                                  const half = wallMetrics.length / 2;
                                  mutateWall((w) => ({
                                    ...w,
                                    points: [
                                      {
                                        x: Math.round(wallMetrics.cx - Math.cos(rad) * half),
                                        y: Math.round(wallMetrics.cy - Math.sin(rad) * half),
                                      },
                                      {
                                        x: Math.round(wallMetrics.cx + Math.cos(rad) * half),
                                        y: Math.round(wallMetrics.cy + Math.sin(rad) * half),
                                      },
                                    ],
                                  }));
                                }}
                                className="mt-2 w-full accent-amber-500"
                              />
                            </div>

                            <div>
                              <label className="block text-slate-300">
                                Longueur ({wallMetrics.length}px)
                              </label>
                              <input
                                type="range"
                                min={20}
                                max={220}
                                step={4}
                                value={wallMetrics.length}
                                onChange={(e) => {
                                  const rad = (wallMetrics.angleDeg * Math.PI) / 180;
                                  const half = Number(e.target.value) / 2;
                                  mutateWall((w) => ({
                                    ...w,
                                    points: [
                                      {
                                        x: Math.round(wallMetrics.cx - Math.cos(rad) * half),
                                        y: Math.round(wallMetrics.cy - Math.sin(rad) * half),
                                      },
                                      {
                                        x: Math.round(wallMetrics.cx + Math.cos(rad) * half),
                                        y: Math.round(wallMetrics.cy + Math.sin(rad) * half),
                                      },
                                    ],
                                  }));
                                }}
                                className="mt-2 w-full accent-amber-500"
                              />
                            </div>
                          </>
                        )}

                        <div>
                          <label className="block text-slate-300">
                            Élasticité ({selectedWall.elasticity.toFixed(2)})
                          </label>
                          <input
                            type="range"
                            min={0.35}
                            max={0.95}
                            step={0.05}
                            value={selectedWall.elasticity}
                            onChange={(e) => {
                              const el = Number(e.target.value);
                              mutateWall((w) => ({ ...w, elasticity: el }));
                            }}
                            className="mt-2 w-full accent-amber-500"
                          />
                        </div>
                      </div>

                      {/* Courbure par segment */}
                      <div className="space-y-2 border-t border-slate-800/80 pt-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                          Courbure des segments
                        </p>
                        <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                          {Array.from({ length: segCount }).map((_, idx) => {
                            const p1 = pts[idx];
                            const p2Idx = (idx + 1) % pts.length;
                            const p2 = pts[p2Idx];
                            const curveVal = curves[idx] ?? 0;
                            return (
                              <div
                                key={idx}
                                className="flex items-center gap-2 rounded border border-slate-800 bg-slate-900/70 px-2.5 py-1.5"
                              >
                                <span className="w-16 shrink-0 font-mono-num text-[11px] text-slate-300">
                                  P{idx + 1} → P{p2Idx + 1}
                                </span>
                                <input
                                  type="range"
                                  min={-WALL_MAX_CURVE_OFFSET}
                                  max={WALL_MAX_CURVE_OFFSET}
                                  step={2}
                                  value={curveVal}
                                  onChange={(e) => {
                                    const nextC = Number(e.target.value);
                                    mutateWall((w) => {
                                      const nextCurves = getWallCurves(w);
                                      nextCurves[idx] = nextC;
                                      return { ...w, curves: nextCurves };
                                    });
                                  }}
                                  className="flex-1 accent-amber-500"
                                />
                                <span className="w-10 shrink-0 text-right font-mono-num text-[11px] text-amber-300">
                                  {curveVal > 0 ? `+${curveVal}` : curveVal}
                                </span>
                                {pts.length < WALL_MAX_POINTS && (
                                  <button
                                    type="button"
                                    title={`Insérer un point entre P${idx + 1} et P${p2Idx + 1}`}
                                    onClick={() =>
                                      mutateWall((w) => {
                                        const curPts = getWallPoints(w);
                                        const curCurves = getWallCurves(w);
                                        const mid = getWallSegmentApex(p1, p2, curveVal);
                                        const nextPts = [...curPts];
                                        nextPts.splice(idx + 1, 0, clampPt(mid.x, mid.y));
                                        const nextCurves = [...curCurves];
                                        nextCurves.splice(idx, 1, Math.round(curveVal * 0.25), Math.round(curveVal * 0.25));
                                        return { ...w, points: nextPts, curves: nextCurves };
                                      })
                                    }
                                    className="px-1.5 py-0.5 rounded border border-sky-500/40 text-sky-300 hover:bg-sky-950/70 transition-colors"
                                  >
                                    +Pt
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Gestion des sommets */}
                      {pts.length > 2 && (
                        <div className="space-y-1.5 border-t border-slate-800/80 pt-3">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-300">
                            Points ({pts.length})
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {pts.map((pt, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono-num text-[11px] text-slate-300"
                              >
                                <span className="text-sky-300 font-semibold">P{idx + 1}</span>
                                <span>
                                  ({Math.round(pt.x)},{Math.round(pt.y)})
                                </span>
                                <button
                                  type="button"
                                  title={`Supprimer P${idx + 1}`}
                                  onClick={() =>
                                    mutateWall((w) => {
                                      const curPts = getWallPoints(w);
                                      if (curPts.length <= 2) return w;
                                      const nextPts = curPts.filter((_, i) => i !== idx);
                                      const nextClosed = nextPts.length >= 3 ? w.closed : false;
                                      const curCurves = getWallCurves(w);
                                      const nextCurves = curCurves.filter((_, i) => i !== Math.min(idx, curCurves.length - 1));
                                      return {
                                        ...w,
                                        points: nextPts,
                                        closed: nextClosed,
                                        curves: nextCurves,
                                      };
                                    })
                                  }
                                  className="text-rose-400 hover:text-rose-300 ml-0.5"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      <p className="text-slate-400">
                        Astuce : déplacez les points bleus (1, 2, 3...) pour sculpter la forme, et tirez les losanges ambre pour courber chaque segment directement sur le plateau.
                      </p>
                    </div>
                  );
                })()}
              </div>

              {/* Réglages généraux du plateau */}
              <div className="rounded-xl border border-slate-800 bg-[#131823] p-6 space-y-4">
                <h2 className="text-base font-bold text-white">Réglages &amp; Physique du flipper</h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="editor-table-name" className="block text-xs font-medium text-slate-300">
                      Nom de la table
                    </label>
                    <input
                      id="editor-table-name"
                      type="text"
                      value={draftName}
                      onChange={(e) =>
                        onChangeDraft({
                          name: e.target.value,
                          description: draftDesc,
                          difficulty: draftDifficulty,
                          tableData: normalizedData,
                        })
                      }
                      maxLength={50}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label htmlFor="editor-table-diff" className="block text-xs font-medium text-slate-300">
                      Difficulté estimée
                    </label>
                    <select
                      id="editor-table-diff"
                      value={draftDifficulty}
                      onChange={(e) =>
                        onChangeDraft({
                          name: draftName,
                          description: draftDesc,
                          difficulty: e.target.value as TableDifficulty,
                          tableData: normalizedData,
                        })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                    >
                      <option value="Facile">Facile</option>
                      <option value="Moyenne">Moyenne</option>
                      <option value="Difficile">Difficile</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="editor-table-desc" className="block text-xs font-medium text-slate-300">
                    Description
                  </label>
                  <textarea
                    id="editor-table-desc"
                    rows={2}
                    value={draftDesc}
                    onChange={(e) =>
                      onChangeDraft({
                        name: draftName,
                        description: e.target.value,
                        difficulty: draftDifficulty,
                        tableData: normalizedData,
                      })
                    }
                    maxLength={300}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="space-y-4 pt-2 border-t border-slate-800">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="block text-xs font-medium text-slate-300">
                        Thème visuel &amp; style 2.5D des éléments
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Tous les éléments du plateau adoptent les couleurs &amp; reliefs du thème
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {TABLE_THEMES.map((t) => {
                        const active = normalizedData.theme.id === t.id;
                        const meta = getThemeVisualMeta(t.id);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            data-testid={`editor-theme-${t.id}`}
                            onClick={() => updateTableData((prev) => ({ ...prev, theme: t }))}
                            className={`group rounded-lg border p-2.5 text-left transition-all bg-gradient-to-br ${meta.previewGradient} ${
                              active
                                ? `${meta.borderGlowClass} ring-1 ring-amber-400/60 shadow-[0_6px_16px_rgba(0,0,0,0.45)]`
                                : 'border-slate-800 opacity-85 hover:opacity-100 hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-bold text-white truncate">
                                {t.name}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-white/50 shadow-sm"
                                  style={{ backgroundColor: t.accentColor }}
                                />
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-white/40 shadow-sm"
                                  style={{ backgroundColor: t.railColor }}
                                />
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-white/40 shadow-sm"
                                  style={{ backgroundColor: t.bumperColor }}
                                />
                              </div>
                            </div>
                            <p className="mt-1 text-[10px] text-slate-300/85 truncate">
                              {meta.tagline}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="editor-gravity" className="block text-xs font-medium text-slate-300">
                        Gravité (<span className="font-mono-num">{normalizedData.physics.gravity}</span>)
                      </label>
                      <input
                        id="editor-gravity"
                        type="range"
                        min={450}
                        max={880}
                        step={10}
                        value={normalizedData.physics.gravity}
                        onChange={(e) =>
                          updateTableData((prev) => ({
                            ...prev,
                            physics: { ...prev.physics, gravity: Number(e.target.value) },
                          }))
                        }
                        className="mt-3 w-full accent-amber-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="editor-elasticity" className="block text-xs font-medium text-slate-300">
                        Rebond (
                        <span className="font-mono-num">{normalizedData.physics.elasticity.toFixed(2)}</span>)
                      </label>
                      <input
                        id="editor-elasticity"
                        type="range"
                        min={0.55}
                        max={0.9}
                        step={0.01}
                        value={normalizedData.physics.elasticity}
                        onChange={(e) =>
                          updateTableData((prev) => ({
                            ...prev,
                            physics: { ...prev.physics, elasticity: Number(e.target.value) },
                          }))
                        }
                        className="mt-3 w-full accent-amber-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Réglages du bas de plateau (Écartement des batteurs & Outlanes) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-800 text-xs">
                  <div>
                    <label htmlFor="editor-flipper-gap" className="block font-medium text-slate-300">
                      Écartement des batteurs (Drain central)
                    </label>
                    <select
                      id="editor-flipper-gap"
                      value={flipperPreset}
                      onChange={(e) => {
                        const mode = e.target.value as 'serre' | 'standard' | 'pro';
                        const preset =
                          mode === 'serre'
                            ? { leftX: 149, rightX: 295, y: 696, length: 55 }
                            : mode === 'pro'
                              ? { leftX: 139, rightX: 305, y: 696, length: 53 }
                              : { leftX: 143, rightX: 301, y: 696, length: 54 };
                        updateTableData((prev) => ({ ...prev, flippers: preset }));
                      }}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                    >
                      <option value="serre">Serré (Facile · 36 px libres)</option>
                      <option value="standard">Standard Arcade (47 px libres)</option>
                      <option value="pro">Pro Tournoi (57 px libres)</option>
                    </select>
                  </div>

                  <div className="flex flex-col justify-between gap-2">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-200">
                      <input
                        type="checkbox"
                        checked={outlanesEnabled}
                        onChange={(e) =>
                          updateTableData((prev) => ({
                            ...prev,
                            outlaneConfig: {
                              enabled: e.target.checked,
                              leftKickbackDefault: prev.outlaneConfig?.leftKickbackDefault ?? false,
                            },
                          }))
                        }
                        className="accent-amber-500"
                      />
                      <span>Couloirs latéraux Inlane / Outlane actifs</span>
                    </label>

                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-300">
                      <input
                        type="checkbox"
                        disabled={!outlanesEnabled}
                        checked={normalizedData.outlaneConfig?.leftKickbackDefault ?? false}
                        onChange={(e) =>
                          updateTableData((prev) => ({
                            ...prev,
                            outlaneConfig: {
                              enabled: prev.outlaneConfig?.enabled ?? true,
                              leftKickbackDefault: e.target.checked,
                            },
                          }))
                        }
                        className="accent-amber-500"
                      />
                      <span>Kickback gauche allumé au départ</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {rightTab === 'rules' && (
            <div className="space-y-5">
              {/* Paramètre Sauve-Bille */}
              <div className="rounded-xl border border-slate-800 bg-[#131823] p-5 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white">Sauve-Bille au lancement</span>
                  <span className="font-mono-num text-emerald-300">{rules.ballSaverSeconds} s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={15}
                  step={1}
                  value={rules.ballSaverSeconds}
                  onChange={(e) => {
                    const sec = Number(e.target.value);
                    updateTableData((prev) => ({
                      ...prev,
                      rules: { ...prev.rules!, ballSaverSeconds: sec },
                    }));
                  }}
                  className="w-full accent-emerald-400"
                />
              </div>

              {/* Activation du Multibille */}
              <div
                data-testid="multiball-rule-builder"
                className="rounded-xl border border-amber-500/35 bg-[#131823] p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <h2 className="text-base font-bold text-white">Activation du Multibille</h2>
                  </div>

                  <select
                    value={rules.multiball.ballCount}
                    onChange={(e) => {
                      const cnt = Number(e.target.value) as 2 | 3;
                      updateTableData((prev) => ({
                        ...prev,
                        rules: {
                          ...prev.rules!,
                          multiball: { ...prev.rules!.multiball, ballCount: cnt },
                        },
                      }));
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                  >
                    <option value={2}>2 billes</option>
                    <option value={3}>3 billes</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-300">Condition de déclenchement</label>
                    <select
                      value={rules.multiball.triggerMode}
                      onChange={(e) => {
                        const mode = e.target.value as 'combo_elements' | 'sequence_complete';
                        updateTableData((prev) => ({
                          ...prev,
                          rules: {
                            ...prev.rules!,
                            multiball: {
                              ...prev.rules!.multiball,
                              triggerMode: mode,
                              sequenceId:
                                prev.rules!.multiball.sequenceId ?? prev.rules!.sequences[0]?.id,
                            },
                          },
                        }));
                      }}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                    >
                      <option value="combo_elements">Combinaison d’éléments précis</option>
                      <option value="sequence_complete">En terminant une Séquence</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300">Points du Jackpot Multibille</label>
                    <input
                      type="number"
                      min={100000}
                      step={500000}
                      value={rules.multiball.jackpotPoints}
                      onChange={(e) => {
                        const val = Math.max(100000, Number(e.target.value) || 100000);
                        updateTableData((prev) => ({
                          ...prev,
                          rules: {
                            ...prev.rules!,
                            multiball: {
                              ...prev.rules!.multiball,
                              jackpotPoints: val,
                              superJackpotPoints: Math.round(val * 2.5),
                            },
                          },
                        }));
                      }}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white font-mono-num"
                    />
                  </div>
                </div>

                {rules.multiball.triggerMode === 'sequence_complete' ? (
                  <div className="text-xs">
                    <label className="block text-slate-300">Séquence déclenchant le Multibille</label>
                    <select
                      value={rules.multiball.sequenceId ?? ''}
                      onChange={(e) => {
                        const seqId = e.target.value;
                        updateTableData((prev) => ({
                          ...prev,
                          rules: {
                            ...prev.rules!,
                            multiball: { ...prev.rules!.multiball, sequenceId: seqId },
                          },
                        }));
                      }}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                    >
                      {rules.sequences.map((seq) => (
                        <option key={seq.id} value={seq.id}>
                          {seq.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-300 font-medium">
                        Éléments à toucher ({rules.multiball.elementIds.length})
                      </span>
                      <label className="inline-flex items-center gap-2 cursor-pointer text-amber-200">
                        <input
                          type="checkbox"
                          checked={rules.multiball.ordered}
                          onChange={(e) => {
                            const ord = e.target.checked;
                            updateTableData((prev) => ({
                              ...prev,
                              rules: {
                                ...prev.rules!,
                                multiball: { ...prev.rules!.multiball, ordered: ord },
                              },
                            }));
                          }}
                          className="accent-amber-500"
                        />
                        <span>Dans l’ordre exact</span>
                      </label>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {rules.multiball.elementIds.map((elId, idx) => (
                        <span
                          key={`${elId}-${idx}`}
                          className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-950/50 px-2 py-1 text-amber-200"
                        >
                          <span>
                            {rules.multiball.ordered ? `${idx + 1}. ` : ''}
                            {ruleOptionById.get(elId) ?? elId}
                          </span>
                          <button
                            type="button"
                            aria-label="Retirer étape"
                            onClick={() =>
                              updateTableData((prev) => ({
                                ...prev,
                                rules: {
                                  ...prev.rules!,
                                  multiball: {
                                    ...prev.rules!.multiball,
                                    elementIds: prev.rules!.multiball.elementIds.filter(
                                      (_, i) => i !== idx,
                                    ),
                                  },
                                },
                              }))
                            }
                            className="text-amber-300 hover:text-white"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>

                    <div>
                      <label className="block text-slate-400 mb-1.5">
                        Ajouter un élément du plateau à la combinaison :
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {ruleOptions.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              updateTableData((prev) => ({
                                ...prev,
                                rules: {
                                  ...prev.rules!,
                                  multiball: {
                                    ...prev.rules!.multiball,
                                    elementIds: [...prev.rules!.multiball.elementIds, opt.id],
                                  },
                                },
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400 hover:text-amber-200 transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                            <span>{opt.displayName}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Cibles Jackpot pendant le Multibille */}
                <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
                  <span className="block text-slate-300 font-medium">
                    Éléments qui donnent un Jackpot pendant le Multibille :
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ruleOptions.map((opt) => {
                      const active = rules.multiball.jackpotElementIds.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateTableData((prev) => {
                              const current = prev.rules!.multiball.jackpotElementIds;
                              const next = current.includes(opt.id)
                                ? current.filter((x) => x !== opt.id)
                                : [...current, opt.id];
                              return {
                                ...prev,
                                rules: {
                                  ...prev.rules!,
                                  multiball: {
                                    ...prev.rules!.multiball,
                                    jackpotElementIds: next,
                                  },
                                },
                              };
                            })
                          }
                          className={`px-2 py-1 rounded border text-[11px] transition-colors ${
                            active
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200 font-semibold'
                              : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                          }`}
                        >
                          {opt.displayName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Séquences / Missions & Pouvoirs personnalisés */}
              <div className="rounded-xl border border-slate-800 bg-[#131823] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white">Séquences &amp; Pouvoirs</h2>
                  <button
                    type="button"
                    onClick={() => {
                      const newSeq: PinballSequenceRule = {
                        id: uid('seq'),
                        name: `Pouvoir ${rules.sequences.length + 1}`,
                        elementIds: ruleOptions.slice(0, 2).map((o) => o.id),
                        ordered: false,
                        rewardType: 'bumper_surge',
                        bonusPoints: 2_500_000,
                        multiplierGain: 1,
                      };
                      updateTableData((prev) => ({
                        ...prev,
                        rules: {
                          ...prev.rules!,
                          sequences: [...prev.rules!.sequences, newSeq],
                        },
                      }));
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-sky-500/50 bg-sky-950/50 text-xs font-medium text-sky-200 hover:bg-sky-900/50 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ajouter une séquence</span>
                  </button>
                </div>

                {rules.sequences.length === 0 && (
                  <p className="text-xs text-slate-400">
                    Aucune séquence définie. Ajoutez-en une pour activer un pouvoir (Bumpers 3x, Double Score, Kickback ou Multibille).
                  </p>
                )}

                <div className="space-y-4">
                  {rules.sequences.map((seq, seqIdx) => (
                    <div
                      key={seq.id}
                      className="rounded-lg border border-slate-800 bg-slate-900/60 p-4 space-y-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={seq.name}
                          maxLength={35}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateTableData((prev) => ({
                              ...prev,
                              rules: {
                                ...prev.rules!,
                                sequences: prev.rules!.sequences.map((item) =>
                                  item.id === seq.id ? { ...item, name: val } : item,
                                ),
                              },
                            }));
                          }}
                          className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-semibold text-white"
                        />
                        <button
                          type="button"
                          aria-label={`Supprimer ${seq.name}`}
                          onClick={() =>
                            updateTableData((prev) => ({
                              ...prev,
                              rules: {
                                ...prev.rules!,
                                sequences: prev.rules!.sequences.filter((_, i) => i !== seqIdx),
                              },
                            }))
                          }
                          className="p-1.5 rounded border border-rose-500/40 text-rose-300 hover:bg-rose-950/60"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-slate-400">Pouvoir / Récompense</label>
                          <select
                            value={seq.rewardType}
                            onChange={(e) => {
                              const rt = e.target.value as SequenceRewardType;
                              updateTableData((prev) => ({
                                ...prev,
                                rules: {
                                  ...prev.rules!,
                                  sequences: prev.rules!.sequences.map((item) =>
                                    item.id === seq.id
                                      ? {
                                          ...item,
                                          rewardType: rt,
                                          durationSeconds:
                                            item.durationSeconds ?? (rt === 'ball_saver' ? 10 : 15),
                                          powerFactor:
                                            item.powerFactor ?? (rt === 'bumper_surge' ? 3 : 2),
                                        }
                                      : item,
                                  ),
                                },
                              }));
                            }}
                            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
                          >
                            <option value="bumper_surge">Supercharge Bumpers</option>
                            <option value="double_scoring">Frénésie Multiplicateur Score</option>
                            <option value="kickback">Allumer Kickback Outlane</option>
                            <option value="ball_saver">Sauve-Bille prolongé</option>
                            <option value="points_multiplier">Points + Multiplicateur</option>
                            <option value="multiball">Déclencher Multibille</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-slate-400">Points bonus</label>
                          <input
                            type="number"
                            min={100000}
                            step={250000}
                            value={seq.bonusPoints}
                            onChange={(e) => {
                              const pts = Math.max(100000, Number(e.target.value) || 100000);
                              updateTableData((prev) => ({
                                ...prev,
                                rules: {
                                  ...prev.rules!,
                                  sequences: prev.rules!.sequences.map((item) =>
                                    item.id === seq.id ? { ...item, bonusPoints: pts } : item,
                                  ),
                                },
                              }));
                            }}
                            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono-num"
                          />
                        </div>

                        <div className="flex items-end pb-1">
                          <label className="inline-flex items-center gap-2 cursor-pointer text-sky-200">
                            <input
                              type="checkbox"
                              checked={seq.ordered}
                              onChange={(e) => {
                                const ord = e.target.checked;
                                updateTableData((prev) => ({
                                  ...prev,
                                  rules: {
                                    ...prev.rules!,
                                    sequences: prev.rules!.sequences.map((item) =>
                                      item.id === seq.id ? { ...item, ordered: ord } : item,
                                    ),
                                  },
                                }));
                              }}
                              className="accent-sky-400"
                            />
                            <span>Dans l’ordre exact</span>
                          </label>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                        <div>
                          <label className="block text-slate-400">
                            +Multiplicateur plateau (+{seq.multiplierGain}x)
                          </label>
                          <input
                            type="range"
                            min={0}
                            max={5}
                            step={1}
                            value={seq.multiplierGain}
                            onChange={(e) => {
                              const mg = Number(e.target.value);
                              updateTableData((prev) => ({
                                ...prev,
                                rules: {
                                  ...prev.rules!,
                                  sequences: prev.rules!.sequences.map((item) =>
                                    item.id === seq.id ? { ...item, multiplierGain: mg } : item,
                                  ),
                                },
                              }));
                            }}
                            className="mt-2 w-full accent-sky-400"
                          />
                        </div>

                        {(seq.rewardType === 'bumper_surge' ||
                          seq.rewardType === 'double_scoring' ||
                          seq.rewardType === 'ball_saver') && (
                          <div>
                            <label className="block text-slate-400">
                              Durée (
                              {seq.durationSeconds ?? (seq.rewardType === 'ball_saver' ? 10 : 15)}
                              s)
                            </label>
                            <input
                              type="range"
                              min={3}
                              max={60}
                              step={1}
                              value={
                                seq.durationSeconds ?? (seq.rewardType === 'ball_saver' ? 10 : 15)
                              }
                              onChange={(e) => {
                                const dur = Number(e.target.value);
                                updateTableData((prev) => ({
                                  ...prev,
                                  rules: {
                                    ...prev.rules!,
                                    sequences: prev.rules!.sequences.map((item) =>
                                      item.id === seq.id ? { ...item, durationSeconds: dur } : item,
                                    ),
                                  },
                                }));
                              }}
                              className="mt-2 w-full accent-amber-500"
                            />
                          </div>
                        )}

                        {(seq.rewardType === 'bumper_surge' ||
                          seq.rewardType === 'double_scoring') && (
                          <div>
                            <label className="block text-slate-400">
                              Multiplicateur du pouvoir (
                              {seq.powerFactor ?? (seq.rewardType === 'bumper_surge' ? 3 : 2)}x)
                            </label>
                            <input
                              type="range"
                              min={2}
                              max={seq.rewardType === 'bumper_surge' ? 8 : 5}
                              step={1}
                              value={seq.powerFactor ?? (seq.rewardType === 'bumper_surge' ? 3 : 2)}
                              onChange={(e) => {
                                const pf = Number(e.target.value);
                                updateTableData((prev) => ({
                                  ...prev,
                                  rules: {
                                    ...prev.rules!,
                                    sequences: prev.rules!.sequences.map((item) =>
                                      item.id === seq.id ? { ...item, powerFactor: pf } : item,
                                    ),
                                  },
                                }));
                              }}
                              className="mt-2 w-full accent-amber-500"
                            />
                          </div>
                        )}

                        {seq.rewardType === 'multiball' && (
                          <div>
                            <label className="block text-slate-400">Nombre de billes</label>
                            <select
                              value={seq.multiballCount ?? rules.multiball.ballCount}
                              onChange={(e) => {
                                const cnt = Number(e.target.value) as 2 | 3;
                                updateTableData((prev) => ({
                                  ...prev,
                                  rules: {
                                    ...prev.rules!,
                                    sequences: prev.rules!.sequences.map((item) =>
                                      item.id === seq.id ? { ...item, multiballCount: cnt } : item,
                                    ),
                                  },
                                }));
                              }}
                              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                            >
                              <option value={2}>2 billes</option>
                              <option value={3}>3 billes</option>
                            </select>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {seq.elementIds.map((elId, stepIdx) => (
                          <span
                            key={`${elId}-${stepIdx}`}
                            className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-950/50 px-2 py-1 text-sky-200"
                          >
                            <span>
                              {seq.ordered ? `${stepIdx + 1}. ` : ''}
                              {ruleOptionById.get(elId) ?? elId}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateTableData((prev) => ({
                                  ...prev,
                                  rules: {
                                    ...prev.rules!,
                                    sequences: prev.rules!.sequences.map((item) =>
                                      item.id === seq.id
                                        ? {
                                            ...item,
                                            elementIds: item.elementIds.filter(
                                              (_, i) => i !== stepIdx,
                                            ),
                                          }
                                        : item,
                                    ),
                                  },
                                }))
                              }
                              className="text-sky-300 hover:text-white"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {ruleOptions.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              updateTableData((prev) => ({
                                ...prev,
                                rules: {
                                  ...prev.rules!,
                                  sequences: prev.rules!.sequences.map((item) =>
                                    item.id === seq.id
                                      ? { ...item, elementIds: [...item.elementIds, opt.id] }
                                      : item,
                                  ),
                                },
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-700 bg-slate-950 text-slate-300 hover:border-sky-400 hover:text-sky-200"
                          >
                            <Plus className="w-2.5 h-2.5" />
                            <span>{opt.displayName}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
