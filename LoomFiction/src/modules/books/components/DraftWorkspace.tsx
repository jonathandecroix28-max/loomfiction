import { useMemo, useState } from 'react';
import { ARC_LINK_TYPES, type ArcLinkType } from '../../../types/arc';
import type {
  DraftArc,
  DraftArcLink,
  DraftBookData,
  DraftChapter,
  DraftChapterKind,
  DraftLayerSettings,
} from '../../../types/draft';
import { ActionButton } from '../../../components/ActionButton';
import { IconAdd, IconDelete, IconEdit, IconLayers } from '../../../components/icons';
import { DraftItemEditor, type DraftItemPatch } from './DraftItemEditor';
import {
  KIND_BADGE,
  KIND_DEFAULT_TITLE,
  KIND_HINT,
  KIND_LABEL,
  KIND_ORDER,
  KIND_PLURAL,
  KIND_SHORT,
  countWords,
  excerpt,
  parseTarget,
  targetKeyOf,
} from '../utils/draftKinds';

export interface OfficialArcOption {
  id: number;
  name: string;
  color?: string;
}

interface Props {
  data: DraftBookData | null;
  officialArcs?: OfficialArcOption[];
  /** Où l’atelier s’ouvre : « all », « none », « draft:3 » ou « official:1 ». */
  initialScope?: string;
  /** Élément ouvert dans l’éditeur. Piloté par la page pour que le graphe puisse l’ouvrir directement. */
  openItemId: number | null;
  onOpenItem: (itemId: number | null) => void;
  /** Ferme l’atelier et ouvre l’arc brouillon sur le graphe. */
  onShowOnGraph?: (draftArcId: number) => void;
  onCreateDraftArc: (payload: { name: string; color: string; synopsis?: string }) => Promise<DraftArc | null>;
  onUpdateDraftArc: (
    id: number,
    patch: Partial<Pick<DraftArc, 'name' | 'color' | 'synopsis'>>,
  ) => Promise<DraftArc | null>;
  onDeleteDraftArc: (id: number) => Promise<void>;
  onCreateDraftChapter: (payload: {
    arcId?: number | null;
    arcType?: 'official' | 'draft' | null;
    kind: DraftChapterKind;
    title: string;
    content?: string;
  }) => Promise<DraftChapter | null>;
  onUpdateDraftChapter: (id: number, patch: DraftItemPatch) => Promise<DraftChapter | null>;
  onDeleteDraftChapter: (id: number) => Promise<void>;
  onCreateDraftLink: (payload: {
    fromArcId: number;
    fromArcType: 'official' | 'draft';
    toArcId: number;
    toArcType: 'official' | 'draft';
    type: ArcLinkType;
    label?: string;
  }) => Promise<DraftArcLink | null>;
  onDeleteDraftLink: (id: number) => Promise<void>;
  onToggleLayer: (key: keyof DraftLayerSettings, checked: boolean) => Promise<void>;
}

type TabId = 'elements' | 'arcs' | 'display';
type KindFilter = 'all' | DraftChapterKind;

const TABS: Array<{ id: TabId; label: string; help: string }> = [
  { id: 'elements', label: 'Éléments', help: 'Vos chapitres provisoires, scènes et idées. Touchez-en un pour l’écrire.' },
  { id: 'arcs', label: 'Arcs & liens', help: 'Regroupez les éléments par piste et reliez les arcs entre eux.' },
  { id: 'display', label: 'Affichage', help: 'Choisissez ce qui est visible sur le graphe du roman.' },
];

/** Un élément dont l’arc n’existe plus est considéré comme libre. */
const placeOf = (item: DraftChapter, known: Set<string>) => {
  const key = targetKeyOf(item);
  return known.has(key) ? key : 'none';
};

type Group = { key: string; title: string; badge: string; color?: string; items: DraftChapter[] };

const LAYER_GROUPS: Array<{
  title: string;
  items: Array<[keyof DraftLayerSettings, string, string]>;
}> = [
  {
    title: 'Plan officiel',
    items: [
      ['showOfficialArcs', 'Arcs officiels', 'Les arcs du roman sur le graphe général'],
      ['showOfficialChapters', 'Chapitres officiels', 'Les chapitres à l’intérieur d’un arc'],
    ],
  },
  {
    title: 'Plan brouillon',
    items: [
      ['showDraftArcs', 'Arcs brouillons', 'Les arcs provisoires sur le graphe général'],
      ['showDraftLinks', 'Liens brouillons', 'Les relations entre arcs provisoires'],
      ['showDraftChapters', 'Chapitres & scènes', 'Les éléments rattachés à un arc'],
      ['showFreeIdeas', 'Idées libres', 'Les idées qui ne sont dans aucun arc'],
    ],
  },
];

const PRESETS: Array<{ label: string; values: Partial<DraftLayerSettings> }> = [
  {
    label: 'Tout afficher',
    values: {
      showOfficialArcs: true,
      showOfficialChapters: true,
      showDraftArcs: true,
      showDraftLinks: true,
      showDraftChapters: true,
      showFreeIdeas: true,
    },
  },
  {
    label: 'Officiel seul',
    values: {
      showOfficialArcs: true,
      showOfficialChapters: true,
      showDraftArcs: false,
      showDraftLinks: false,
      showDraftChapters: false,
      showFreeIdeas: false,
    },
  },
  {
    label: 'Brouillons seuls',
    values: {
      showOfficialArcs: false,
      showOfficialChapters: false,
      showDraftArcs: true,
      showDraftLinks: true,
      showDraftChapters: true,
      showFreeIdeas: true,
    },
  },
];

const INPUT =
  'rounded-lg border border-amber-900/40 bg-neutral-900 px-2.5 py-1.5 text-amber-50 outline-none focus:border-amber-500';
const CARD = 'space-y-2 rounded-xl border border-amber-900/35 bg-neutral-950/50 p-3';
const HEADING = 'text-xs font-semibold uppercase tracking-wider text-amber-200/75';

/** Suppression en deux temps, sans boîte de dialogue. */
function DeleteButton({ label, onConfirm, disabled }: { label: string; onConfirm: () => void; disabled?: boolean }) {
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setArmed(true)}
        title={label}
        aria-label={label}
        className="cursor-pointer p-1 text-red-300/80 hover:text-red-200 disabled:opacity-40"
      >
        <IconDelete className="size-4" />
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px]">
      <button
        type="button"
        onClick={() => {
          setArmed(false);
          onConfirm();
        }}
        className="cursor-pointer rounded bg-red-900/60 px-2 py-0.5 text-red-100 hover:bg-red-800"
      >
        Confirmer
      </button>
      <button type="button" onClick={() => setArmed(false)} className="cursor-pointer px-1 text-slate-300 hover:underline">
        Annuler
      </button>
    </span>
  );
}

export function DraftWorkspace({
  data,
  officialArcs = [],
  initialScope = 'all',
  openItemId,
  onOpenItem,
  onShowOnGraph,
  onCreateDraftArc,
  onUpdateDraftArc,
  onDeleteDraftArc,
  onCreateDraftChapter,
  onUpdateDraftChapter,
  onDeleteDraftChapter,
  onCreateDraftLink,
  onDeleteDraftLink,
  onToggleLayer,
}: Props) {
  const [tab, setTab] = useState<TabId>('elements');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [scope, setScope] = useState(initialScope);
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [query, setQuery] = useState('');

  const [newArcName, setNewArcName] = useState('');
  const [newArcSynopsis, setNewArcSynopsis] = useState('');

  const [linkFrom, setLinkFrom] = useState('');
  const [linkTo, setLinkTo] = useState('');
  const [linkKind, setLinkKind] = useState<ArcLinkType>('then');
  const [linkLabel, setLinkLabel] = useState('');

  const arcs = data?.arcs ?? [];
  const chapters = data?.chapters ?? [];
  const links = data?.links ?? [];
  const layers = data?.layers;

  const knownKeys = useMemo(
    () => new Set([...arcs.map((a) => `draft:${a.id}`), ...officialArcs.map((a) => `official:${a.id}`)]),
    [arcs, officialArcs],
  );

  // Pastilles « où ? » : tout, hors arc, puis chaque arc avec son nombre d’éléments.
  const scopeChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of chapters) {
      const key = placeOf(c, knownKeys);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [
      { key: 'all', label: 'Tout', count: chapters.length, color: undefined as string | undefined, kind: '' },
      { key: 'none', label: 'Hors arc', count: counts.get('none') ?? 0, color: undefined, kind: '' },
      ...arcs.map((a) => ({
        key: `draft:${a.id}`,
        label: a.name,
        count: counts.get(`draft:${a.id}`) ?? 0,
        color: a.color || '#94a3b8',
        kind: 'Arc brouillon',
      })),
      ...officialArcs.map((a) => ({
        key: `official:${a.id}`,
        label: a.name,
        count: counts.get(`official:${a.id}`) ?? 0,
        color: a.color,
        kind: 'Arc officiel',
      })),
    ];
  }, [chapters, arcs, officialArcs, knownKeys]);

  // Un arc supprimé depuis la dernière visite : retour à « Tout ».
  const activeScope = scopeChips.some((c) => c.key === scope) ? scope : 'all';
  const activeChip = scopeChips.find((c) => c.key === activeScope);

  const scoped = useMemo(
    () => (activeScope === 'all' ? chapters : chapters.filter((c) => placeOf(c, knownKeys) === activeScope)),
    [chapters, activeScope, knownKeys],
  );

  const kindCounts = useMemo(() => {
    const counts: Record<DraftChapterKind, number> = { chapter: 0, scene: 0, idea: 0 };
    for (const c of scoped) counts[c.kind] += 1;
    return counts;
  }, [scoped]);

  const groups = useMemo<Group[]>(() => {
    const q = query.trim().toLowerCase();
    const visible = scoped.filter(
      (c) =>
        (kindFilter === 'all' || c.kind === kindFilter) &&
        (!q || c.title.toLowerCase().includes(q) || (c.content ?? '').toLowerCase().includes(q)),
    );
    const list: Group[] = [
      { key: 'none', title: 'Hors arc', badge: 'Libre', items: visible.filter((c) => placeOf(c, knownKeys) === 'none') },
      ...arcs.map((a) => ({
        key: `draft:${a.id}`,
        title: a.name,
        badge: 'Arc brouillon',
        color: a.color || '#94a3b8',
        items: visible.filter((c) => placeOf(c, knownKeys) === `draft:${a.id}`),
      })),
      ...officialArcs.map((a) => ({
        key: `official:${a.id}`,
        title: a.name,
        badge: 'Arc officiel',
        color: a.color,
        items: visible.filter((c) => placeOf(c, knownKeys) === `official:${a.id}`),
      })),
    ];
    return list.filter((g) => g.items.length > 0);
  }, [scoped, kindFilter, query, arcs, officialArcs, knownKeys]);

  const hasFilters = kindFilter !== 'all' || query.trim() !== '';
  const createTargetLabel = activeScope === 'all' ? 'aucun arc (modifiable ensuite)' : (activeChip?.label ?? '');

  const selectableNodes = useMemo(
    () => [
      ...arcs.map((a) => ({ key: `draft:${a.id}`, label: `[Brouillon] ${a.name}` })),
      ...officialArcs.map((a) => ({ key: `official:${a.id}`, label: `[Officiel] ${a.name}` })),
    ],
    [arcs, officialArcs],
  );
  const effectiveFrom = linkFrom || selectableNodes[0]?.key || '';
  const effectiveTo = linkTo || selectableNodes[1]?.key || '';

  const notify = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage((prev) => (prev === msg ? null : prev)), 2200);
  };

  const resolveNodeName = (id: number, type: 'official' | 'draft') => {
    if (type === 'draft') return arcs.find((a) => a.id === id)?.name ?? `Brouillon #${id}`;
    return officialArcs.find((a) => a.id === id)?.name ?? `Arc #${id}`;
  };

  /** Un appui : l’élément est créé dans la cible courante et s’ouvre dans l’éditeur. */
  const createElement = async (kind: DraftChapterKind) => {
    if (busy) return;
    setBusy(true);
    try {
      const target = parseTarget(activeScope === 'all' ? 'none' : activeScope);
      const created = await onCreateDraftChapter({ kind, title: KIND_DEFAULT_TITLE[kind], ...target });
      if (created) onOpenItem(created.id);
    } catch (err) {
      console.error('Erreur création de l’élément brouillon :', err);
      notify('Impossible de créer l’élément');
    } finally {
      setBusy(false);
    }
  };

  const addArc = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const created = await onCreateDraftArc({
        name: newArcName.trim() || `Arc provisoire ${arcs.length + 1}`,
        color: '#94a3b8',
        synopsis: newArcSynopsis.trim(),
      });
      setNewArcName('');
      setNewArcSynopsis('');
      if (created) notify('Arc brouillon ajouté');
    } finally {
      setBusy(false);
    }
  };

  const addLink = async () => {
    if (busy || !effectiveFrom || !effectiveTo || effectiveFrom === effectiveTo) return;
    const [fromType, fromId] = effectiveFrom.split(':');
    const [toType, toId] = effectiveTo.split(':');
    setBusy(true);
    try {
      const created = await onCreateDraftLink({
        fromArcId: Number(fromId),
        fromArcType: fromType as 'official' | 'draft',
        toArcId: Number(toId),
        toArcType: toType as 'official' | 'draft',
        type: linkKind,
        label: linkLabel.trim(),
      });
      setLinkLabel('');
      if (created) notify('Relation créée');
    } finally {
      setBusy(false);
    }
  };

  const applyPreset = async (values: Partial<DraftLayerSettings>) => {
    // En séquence : chaque réglage s’appuie sur l’état enregistré par le précédent.
    for (const [key, value] of Object.entries(values) as Array<[keyof DraftLayerSettings, boolean]>) {
      await onToggleLayer(key, value);
    }
    notify('Affichage mis à jour');
  };

  if (!data) {
    return <p className="text-sm text-amber-100/60">Chargement des brouillons…</p>;
  }

  const openItem = openItemId != null ? chapters.find((c) => c.id === openItemId) ?? null : null;
  if (openItem) {
    return (
      <DraftItemEditor
        key={openItem.id}
        item={openItem}
        draftArcs={arcs}
        officialArcs={officialArcs}
        onUpdate={onUpdateDraftChapter}
        onDelete={onDeleteDraftChapter}
        onBack={() => onOpenItem(null)}
        onClose={() => onOpenItem(null)}
      />
    );
  }

  const currentTab = TABS.find((t) => t.id === tab) ?? TABS[0];

  return (
    <div className="space-y-4 font-sans text-amber-50">
      <p className="text-xs text-amber-200/70">
        Ici, ce qui n’est <strong className="text-amber-100">pas encore dans le roman</strong>. Rien de ce que vous
        créez ne modifie vos chapitres officiels.
      </p>

      <div>
        <div role="tablist" aria-label="Sections de l’atelier" className="grid grid-cols-3 gap-1.5 rounded-xl border border-amber-900/35 bg-neutral-900/70 p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`cursor-pointer rounded-lg py-1.5 text-xs font-medium transition ${
                tab === t.id ? 'bg-amber-600/30 text-amber-100' : 'text-amber-200/65 hover:text-amber-100'
              }`}
            >
              {t.label}
              {t.id === 'elements' && ` (${chapters.length})`}
              {t.id === 'arcs' && ` (${arcs.length})`}
            </button>
          ))}
        </div>
        <p className="mt-1.5 px-1 text-[11px] text-amber-200/55">{currentTab.help}</p>
      </div>

      {statusMessage && (
        <p role="status" className="rounded-lg border border-emerald-700/40 bg-emerald-950/40 px-3 py-1.5 text-xs text-emerald-200">
          {statusMessage}
        </p>
      )}

      {/* ===================== ÉLÉMENTS ===================== */}
      {tab === 'elements' && (
        <div className="space-y-4">
          <section className={CARD} aria-label="Créer un élément">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <h3 className={HEADING}>Créer</h3>
              <p className="min-w-0 truncate text-[11px] text-amber-200/55">
                Rangé dans : <strong className="text-amber-100">{createTargetLabel}</strong>
              </p>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {KIND_ORDER.map((k) => (
                <button
                  key={k}
                  type="button"
                  disabled={busy}
                  title={KIND_HINT[k]}
                  onClick={() => void createElement(k)}
                  className="flex cursor-pointer flex-col items-center gap-0.5 rounded-xl border border-amber-900/40 bg-neutral-900/70 px-2 py-2.5 text-center transition hover:border-amber-500/70 hover:bg-neutral-800 disabled:cursor-wait disabled:opacity-50"
                >
                  <span className="flex items-center gap-1 text-sm font-semibold text-amber-100">
                    <IconAdd className="size-3.5" aria-hidden="true" />
                    {KIND_LABEL[k]}
                  </span>
                  <span className="text-[10px] text-amber-200/50">{KIND_SHORT[k]}</span>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-amber-200/45">
              L’élément s’ouvre aussitôt dans l’éditeur : titre, type et arc s’y modifient.
            </p>
          </section>

          <section className="space-y-1.5" aria-label="Filtrer par arc">
            <h3 className={HEADING}>Où ?</h3>
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Arc affiché">
              {scopeChips.map((chip) => {
                const on = chip.key === activeScope;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    title={chip.kind || undefined}
                    onClick={() => setScope(chip.key)}
                    className={`inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs transition ${
                      chip.kind === 'Arc brouillon' ? 'border-dashed' : ''
                    } ${
                      on
                        ? 'border-amber-500 bg-amber-900/50 text-amber-50'
                        : 'border-amber-900/35 bg-neutral-900/60 text-amber-200/70 hover:bg-neutral-800'
                    }`}
                  >
                    {chip.color && <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: chip.color }} aria-hidden="true" />}
                    <span className="max-w-[10rem] truncate">{chip.label}</span>
                    <span className="text-amber-200/50">{chip.count}</span>
                  </button>
                );
              })}
            </div>
            {activeScope.startsWith('draft:') && onShowOnGraph && (
              <button
                type="button"
                onClick={() => onShowOnGraph(Number(activeScope.split(':')[1]))}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-amber-300 hover:underline"
              >
                <IconLayers className="size-3" aria-hidden="true" />
                Ouvrir cet arc sur le graphe
              </button>
            )}
          </section>

          <section className="space-y-2" aria-label="Liste des éléments">
            <div className="flex flex-wrap items-center gap-1.5">
              {([['all', 'Tous', scoped.length], ...KIND_ORDER.map((k) => [k, KIND_PLURAL[k], kindCounts[k]])] as Array<[KindFilter, string, number]>).map(
                ([key, label, count]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={kindFilter === key}
                    onClick={() => setKindFilter(key)}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs transition ${
                      kindFilter === key
                        ? 'border-amber-500 bg-amber-900/50 text-amber-100'
                        : 'border-amber-900/35 bg-neutral-900/60 text-amber-200/65 hover:bg-neutral-800'
                    }`}
                  >
                    {label} ({count})
                  </button>
                ),
              )}
            </div>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher dans les titres et les textes…"
              aria-label="Rechercher un élément"
              className={`${INPUT} w-full text-xs`}
            />

            {groups.length === 0 && (
              <p className="rounded-xl border border-dashed border-slate-700/60 p-3 text-xs text-slate-400">
                {hasFilters
                  ? 'Aucun élément ne correspond à cette recherche.'
                  : activeScope === 'all'
                    ? 'L’atelier est vide. Une idée est le plus rapide : appuyez sur « Idée » ci-dessus et notez-la.'
                    : `Rien dans « ${activeChip?.label ?? ''} » pour l’instant. Créez-y un chapitre, une scène ou une idée avec les boutons ci-dessus.`}
              </p>
            )}

            {groups.map((group) => (
              <div key={group.key} className="space-y-1.5">
                {activeScope === 'all' && (
                  <h3 className="flex items-center gap-2 pt-1 text-xs font-semibold text-amber-100">
                    {group.color && <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: group.color }} aria-hidden="true" />}
                    <span className="truncate">{group.title}</span>
                    <span className="shrink-0 rounded border border-slate-600/50 px-1.5 py-px font-mono text-[9px] uppercase tracking-wider text-slate-400">
                      {group.badge}
                    </span>
                    <span className="ml-auto shrink-0 text-[11px] font-normal text-amber-200/50">{group.items.length}</span>
                  </h3>
                )}
                <ul className="space-y-1.5">
                  {group.items.map((item) => {
                    const words = countWords(item.content ?? '');
                    return (
                      <li
                        key={item.id}
                        className="flex items-start gap-2 rounded-xl border border-dashed border-slate-600/45 bg-slate-950/35 p-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenItem(item.id)}
                          aria-label={`Ouvrir dans l’éditeur : ${item.title}`}
                          className="min-w-0 flex-1 cursor-pointer text-left"
                        >
                          <span className="flex items-center gap-2">
                            <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] ${KIND_BADGE[item.kind]}`}>
                              {KIND_LABEL[item.kind]}
                            </span>
                            <span className="truncate text-sm font-medium text-amber-50">{item.title || 'Sans titre'}</span>
                          </span>
                          <span className="mt-1 block truncate text-xs text-slate-400">
                            {excerpt(item.content) || 'Vide : touchez pour écrire'}
                          </span>
                          {words > 0 && (
                            <span className="text-[10px] text-slate-500">
                              {words} mot{words > 1 ? 's' : ''}
                            </span>
                          )}
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          <ActionButton icon={IconEdit} label="Écrire" tone="ghost" labels="never" onClick={() => onOpenItem(item.id)} />
                          <DeleteButton
                            label={`Supprimer « ${item.title || 'Sans titre'} »`}
                            onConfirm={() => void onDeleteDraftChapter(item.id).then(() => notify('Élément supprimé'))}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* ===================== ARCS & LIENS ===================== */}
      {tab === 'arcs' && (
        <div className="space-y-4">
          <section className="space-y-2">
            <h3 className={HEADING}>Arcs brouillons ({arcs.length})</h3>
            {arcs.length === 0 && (
              <p className="rounded-xl border border-dashed border-slate-700/60 p-3 text-xs text-slate-400">
                Aucun arc brouillon. Un arc regroupe des éléments autour d’une piste : intrigue secondaire, flashback…
              </p>
            )}
            {arcs.map((arc) => {
              const count = chapters.filter((c) => c.arcType === 'draft' && c.arcId === arc.id).length;
              return (
                <article key={arc.id} className="space-y-2 rounded-xl border border-dashed border-slate-600/50 bg-slate-950/40 p-3">
                  <div className="flex items-center gap-2">
                    <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: arc.color || '#94a3b8' }} aria-hidden="true" />
                    <input
                      key={`${arc.id}-n-${arc.name}`}
                      defaultValue={arc.name}
                      aria-label="Nom de l’arc brouillon"
                      onBlur={(e) => {
                        const val = e.target.value.trim();
                        if (val && val !== arc.name) void onUpdateDraftArc(arc.id, { name: val }).then(() => notify('Nom enregistré'));
                      }}
                      className="min-w-0 flex-1 rounded bg-neutral-900 px-2 py-1 text-sm font-medium text-amber-50 outline-none focus:ring-1 focus:ring-amber-500"
                    />
                    <DeleteButton
                      label={`Supprimer l’arc « ${arc.name} »`}
                      disabled={busy}
                      onConfirm={() => void onDeleteDraftArc(arc.id).then(() => notify('Arc supprimé'))}
                    />
                  </div>
                  <textarea
                    key={`${arc.id}-s-${arc.synopsis ?? ''}`}
                    defaultValue={arc.synopsis ?? ''}
                    aria-label="Synopsis de l’arc brouillon"
                    placeholder="Synopsis provisoire…"
                    rows={2}
                    onBlur={(e) => {
                      if (e.target.value !== (arc.synopsis ?? '')) {
                        void onUpdateDraftArc(arc.id, { synopsis: e.target.value }).then(() => notify('Synopsis enregistré'));
                      }
                    }}
                    className="w-full resize-none rounded bg-neutral-900 px-2 py-1.5 text-xs text-slate-200 outline-none focus:ring-1 focus:ring-amber-500"
                  />
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-400">
                      {count} élément{count > 1 ? 's' : ''}
                    </span>
                    <span className="ml-auto flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setScope(`draft:${arc.id}`);
                          setTab('elements');
                        }}
                        className="cursor-pointer rounded bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700"
                      >
                        Voir ses éléments
                      </button>
                      {onShowOnGraph && (
                        <button
                          type="button"
                          onClick={() => onShowOnGraph(arc.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700"
                        >
                          <IconLayers className="size-3" aria-hidden="true" />
                          Ouvrir sur le graphe
                        </button>
                      )}
                    </span>
                  </div>
                </article>
              );
            })}
          </section>

          <details className={CARD}>
            <summary className={`cursor-pointer ${HEADING}`}>Nouvel arc brouillon</summary>
            <div className="space-y-2 pt-2">
              <input
                type="text"
                value={newArcName}
                onChange={(e) => setNewArcName(e.target.value)}
                placeholder="Nom (ex. Piste secondaire, Flashback…)"
                aria-label="Nom du nouvel arc"
                className={`${INPUT} w-full text-sm`}
              />
              <textarea
                value={newArcSynopsis}
                onChange={(e) => setNewArcSynopsis(e.target.value)}
                placeholder="Résumé rapide (facultatif)"
                rows={2}
                className={`${INPUT} w-full resize-none text-xs`}
              />
              <div className="flex justify-end">
                <ActionButton label="Ajouter l’arc" icon={IconAdd} tone="primary" labels="always" disabled={busy} onClick={() => void addArc()} />
              </div>
            </div>
          </details>

          <section className="space-y-2">
            <h3 className={HEADING}>Relations ({links.length})</h3>
            {links.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-700/60 p-3 text-xs text-slate-400">
                Aucune relation. Reliez deux arcs pour montrer leur ordre ou leur parallélisme.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {links.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 rounded-lg bg-neutral-900/80 px-2.5 py-1.5 text-xs">
                    <span className="truncate text-slate-200">
                      <strong>{resolveNodeName(l.fromArcId, l.fromArcType)}</strong> →{' '}
                      <strong>{resolveNodeName(l.toArcId, l.toArcType)}</strong>{' '}
                      <span className="text-amber-300/80">({ARC_LINK_TYPES[l.type].short})</span>
                      {l.label ? <span className="text-slate-400"> · {l.label}</span> : null}
                    </span>
                    <DeleteButton label="Supprimer cette relation" onConfirm={() => void onDeleteDraftLink(l.id).then(() => notify('Relation supprimée'))} />
                  </li>
                ))}
              </ul>
            )}

            <details className={CARD}>
              <summary className={`cursor-pointer ${HEADING}`}>Relier deux arcs</summary>
              {selectableNodes.length < 2 ? (
                <p className="pt-2 text-xs text-slate-400">Il faut au moins deux arcs (brouillons ou officiels).</p>
              ) : (
                <div className="space-y-2 pt-2">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <select aria-label="Arc source" value={effectiveFrom} onChange={(e) => setLinkFrom(e.target.value)} className={`${INPUT} text-xs text-amber-100`}>
                      {selectableNodes.map((n) => (
                        <option key={n.key} value={n.key}>
                          De : {n.label}
                        </option>
                      ))}
                    </select>
                    <select aria-label="Arc cible" value={effectiveTo} onChange={(e) => setLinkTo(e.target.value)} className={`${INPUT} text-xs text-amber-100`}>
                      {selectableNodes.map((n) => (
                        <option key={n.key} value={n.key}>
                          Vers : {n.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <select aria-label="Type de relation" value={linkKind} onChange={(e) => setLinkKind(e.target.value as ArcLinkType)} className={`${INPUT} text-xs text-amber-100`}>
                      {(Object.keys(ARC_LINK_TYPES) as ArcLinkType[]).map((t) => (
                        <option key={t} value={t}>
                          {ARC_LINK_TYPES[t].label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={linkLabel}
                      onChange={(e) => setLinkLabel(e.target.value)}
                      placeholder="Libellé (facultatif)"
                      className={`${INPUT} text-xs`}
                    />
                  </div>
                  <div className="flex justify-end">
                    <ActionButton
                      label="Créer la relation"
                      icon={IconAdd}
                      tone="secondary"
                      labels="always"
                      disabled={busy || !effectiveFrom || !effectiveTo || effectiveFrom === effectiveTo}
                      onClick={() => void addLink()}
                    />
                  </div>
                </div>
              )}
            </details>
          </section>
        </div>
      )}

      {/* ===================== AFFICHAGE ===================== */}
      {tab === 'display' && layers && (
        <div className="space-y-4">
          <p className="text-xs text-amber-200/60">Choisissez ce qui est visible sur le graphe de ce roman.</p>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => void applyPreset(p.values)}
                className="cursor-pointer rounded-full border border-amber-900/35 bg-neutral-900/70 px-3 py-1 text-xs text-amber-200/80 transition hover:bg-neutral-800"
              >
                {p.label}
              </button>
            ))}
          </div>
          {LAYER_GROUPS.map((group) => (
            <fieldset key={group.title} className={CARD}>
              <legend className={`px-1 ${HEADING}`}>{group.title}</legend>
              {group.items.map(([key, label, desc]) => (
                <label key={key} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-900/25 bg-neutral-900/60 p-2.5">
                  <input
                    type="checkbox"
                    checked={Boolean(layers[key])}
                    onChange={(e) => void onToggleLayer(key, e.target.checked)}
                    className="mt-0.5 accent-amber-500"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium text-amber-100">{label}</span>
                    <span className="block text-[11px] text-amber-200/50">{desc}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
        </div>
      )}

    </div>
  );
}