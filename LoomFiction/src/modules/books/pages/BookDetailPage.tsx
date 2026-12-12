import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useBook } from '../hooks/useBook';
import { useBookArcs } from '../hooks/useBookArcs';
import { useBookDrafts } from '../hooks/useBookDrafts';
import { DraftWorkspace } from '../components/DraftWorkspace';
import { KIND_DEFAULT_TITLE } from '../utils/draftKinds';
import { SheetPicker } from '../components/SheetPicker';
import { SheetPinPanel } from '../components/SheetPinPanel';
import { useSheetPlacements } from '../hooks/useSheetPlacements';
import { useSheetCards } from '../hooks/useSheetCards';
import { useArcLayout } from '../hooks/useArcLayout';
import { scopedPositions } from '../utils/arcLayout';
import { htmlToText } from '../../../utils/versions/htmlText';
import { useSheets } from '../../sheets/hooks/useSheets';
import { useCategories } from '../../categories/hooks/useCategories';
import { useChapters } from '../../chapters/hooks/useChapter';
import { ChapterModal } from '../../chapters/components/ChapterModal';
import { BookEditModal } from '../components/BookEditModal';
import { BookChapterList } from '../components/BookChapterList';
import { ArcOverviewGraph, type NodeRef } from '../components/ArcOverviewGraph';
import { ArcChapterGraph, type SheetPin } from '../components/ArcChapterGraph';
import { ArcToolbar } from '../components/ArcToolbar';
import { ArcEditorPanel, type ArcDraft } from '../components/ArcEditorPanel';
import { ArcSelectionPanel } from '../components/ArcSelectionPanel';
import { ChapterPicker } from '../components/ChapterPicker';
import { useConfirm, useToast } from '../../../components/feedback/FeedbackProvider';
import { offlineArcService } from '../../../services/offlineArcService';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { ARC_LINK_TYPES, ARC_PALETTE, type ArcLinkType, type GraphSelection } from '../../../types/arc';
import type { DraftChapterKind } from '../../../types/draft';
import { IconAdd, IconBack, IconBook, IconClose, IconLayers, IconList, IconSettings } from '../../../components/icons';
import { ActionButton } from '../../../components/ActionButton';
import { DrawerHeader, DrawerShell } from '../../../components/Drawer';
import { PageMessage } from '../components/layout/PageShell';

const TOOLBAR_COLLAPSED_KEY = 'loomfiction:arc-toolbar-collapsed';


const DEFAULT_THREADS = ['#d97706', '#b45309', '#92400e', '#b45309', '#d97706'];

type EditorState =
  | { mode: 'create'; target: 'official' | 'draft' }
  | { mode: 'edit'; target: 'official'; arcId: number }
  | { mode: 'edit'; target: 'draft'; draftArcId: number }
  | null;

export function BookDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const bookId = id ? Number(id) : null;
  const confirm = useConfirm();
  const toast = useToast();

  const { book, refreshBook, isLoading: isBookLoading, error } = useBook(bookId!);
  const { chapters, isLoadingChapters, setChapters } = useChapters(bookId);
  const {
    arcs,
    arcLinks,
    reload: reloadArcs,
    createArc,
    updateArc,
    deleteArc,
    setChapterInArc,
    createArcLink,
    updateArcLink,
    deleteArcLink,
    setPositions,
    clearPositions,
  } = useBookArcs(bookId);

  const {
    draftData,
    updateLayerSettings,
    createDraftArc,
    updateDraftArc,
    deleteDraftArc,
    createDraftChapter,
    updateDraftChapter,
    deleteDraftChapter,
    createDraftLink,
    deleteDraftLink,
  } = useBookDrafts(bookId);

  const vertical = useMediaQuery('(max-width: 640px)');

  const [isChapterModalOpen, setIsChapterModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isListOpen, setIsListOpen] = useState(false);
  const [isDraftWorkspaceOpen, setIsDraftWorkspaceOpen] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [focusArcId, setFocusArcId] = useState<number | null>(null);
  const [focusDraftArcId, setFocusDraftArcId] = useState<number | null>(null);
  const [linkMode, setLinkMode] = useState(false);
  const [linkType, setLinkType] = useState<ArcLinkType>('then');
  const [linkFromRef, setLinkFromRef] = useState<NodeRef | null>(null);
  const [selectedDraftLinkId, setSelectedDraftLinkId] = useState<number | null>(null);
  const [selection, setSelection] = useState<GraphSelection | null>(null);
  const [editor, setEditor] = useState<EditorState>(null);
  const [editingDraftItemId, setEditingDraftItemId] = useState<number | null>(null);

  const sortedChapters = useMemo(
    () => [...chapters].sort((a, b) => a.chapter_number - b.chapter_number),
    [chapters],
  );

  const focusArc = arcs.find((a) => a.id === focusArcId) ?? null;
  const focusDraftArc = draftData?.arcs.find((a) => a.id === focusDraftArcId) ?? null;
  const editingDraftItem = draftData?.chapters.find((c) => c.id === editingDraftItemId) ?? null;

  const focusChapters = useMemo(
    () => (focusArc ? sortedChapters.filter((c) => focusArc.chapterIds.includes(c.id)) : []),
    [focusArc, sortedChapters],
  );

  const unassignedCount = useMemo(() => {
    const assigned = new Set(arcs.flatMap((a) => a.chapterIds));
    return sortedChapters.filter((c) => !assigned.has(c.id)).length;
  }, [arcs, sortedChapters]);

  // ---- Plan « fiches » (3e plan) ----
  const { sheets, isLoading: sheetsLoading } = useSheets();
  const { categories } = useCategories();
  const sheetPlane = useSheetPlacements(bookId);
  const { cardsBySheet } = useSheetCards();
  const arcLayout = useArcLayout(bookId);
  // Vue générale sur mobile : positions propres à l’appareil (celles du serveur restent celles du grand écran).
  const overviewLocalPositions = useMemo(
    () => scopedPositions(arcLayout.positions, 'overview:v'),
    [arcLayout.positions],
  );
  const [selectedSheetId, setSelectedSheetId] = useState<number | null>(null);
  const [isSheetPickerOpen, setIsSheetPickerOpen] = useState(false);

  const sheetArcType: 'official' | 'draft' | null = focusDraftArc ? 'draft' : focusArc ? 'official' : null;
  const sheetArcId = focusDraftArc?.id ?? focusArc?.id ?? null;
  const sheetArcName = focusDraftArc?.name ?? focusArc?.name ?? '';

  // Une disposition par orientation : ce qu’on déplace sur mobile ne bouleverse pas le grand écran, et inversement.
  const layoutScope =
    sheetArcType != null && sheetArcId != null ? `${sheetArcType}:${sheetArcId}:${vertical ? 'v' : 'h'}` : null;
  const nodePositions = useMemo(
    () => scopedPositions(arcLayout.positions, layoutScope),
    [arcLayout.positions, layoutScope],
  );
  const elementLinks = useMemo(
    () => arcLayout.links.filter((l) => l.scope === layoutScope).map((l) => ({ id: l.id, from: l.from, to: l.to })),
    [arcLayout.links, layoutScope],
  );

  const sheetPins = useMemo<SheetPin[]>(() => {
    if (sheetArcType == null || sheetArcId == null) return [];
    return sheetPlane.placements
      .filter((p) => p.arcType === sheetArcType && p.arcId === sheetArcId)
      .flatMap((p) => {
        const sheet = sheets.find((s) => s.id === p.sheetId);
        if (!sheet) return []; // fiche supprimée entre-temps : ignorée
        const category = categories.find((c) => c.id === sheet.categoryId);
        const cards = (cardsBySheet.get(sheet.id) ?? []).map((c) => ({
          id: c.id,
          name: c.name,
          text: htmlToText(c.description ?? '').replace(/\s+/g, ' ').trim(),
        }));
        return [{ id: sheet.id, name: sheet.name, color: category?.color || '#d97706', expanded: Boolean(p.expanded), cards }];
      });
  }, [sheetPlane.placements, sheetArcType, sheetArcId, sheets, categories, cardsBySheet]);

  const selectedSheet = selectedSheetId != null ? (sheets.find((s) => s.id === selectedSheetId) ?? null) : null;
  const selectedSheetCategory = selectedSheet
    ? (categories.find((c) => c.id === selectedSheet.categoryId) ?? null)
    : null;

  const toggleSheetOnArc = (sheetId: number) => {
    if (sheetArcType == null || sheetArcId == null) return;
    sheetPlane.toggle({ sheetId, arcType: sheetArcType, arcId: sheetArcId });
  };

  const resetTransient = useCallback(() => {
    setSelectedSheetId(null);
    setIsSheetPickerOpen(false);
    setSelection(null);
    setSelectedDraftLinkId(null);
    setEditor(null);
    setIsPickerOpen(false);
    setLinkMode(false);
    setLinkFromRef(null);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (isSheetPickerOpen) setIsSheetPickerOpen(false);
      else if (editingDraftItem) setEditingDraftItemId(null);
      else if (selectedSheetId != null) setSelectedSheetId(null);
      else if (editor) setEditor(null);
      else if (selection) setSelection(null);
      else if (selectedDraftLinkId != null) setSelectedDraftLinkId(null);
      else if (linkFromRef != null) setLinkFromRef(null);
      else if (linkMode) setLinkMode(false);
      else if (isPickerOpen) setIsPickerOpen(false);
      else if (focusArc || focusDraftArc) {
        setFocusArcId(null);
        setFocusDraftArcId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isSheetPickerOpen, selectedSheetId, editingDraftItem, editor, selection, selectedDraftLinkId, linkFromRef, linkMode, isPickerOpen, focusArc, focusDraftArc]);

  const openArc = (arcId: number) => {
    resetTransient();
    setFocusDraftArcId(null);
    setFocusArcId(arcId);
  };

  const openDraftArc = (draftArcId: number) => {
    resetTransient();
    setFocusArcId(null);
    setFocusDraftArcId(draftArcId);
  };

  const backToOverview = () => {
    resetTransient();
    setFocusArcId(null);
    setFocusDraftArcId(null);
  };

  const toggleLinkMode = () => {
    setSelection(null);
    setSelectedDraftLinkId(null);
    setLinkFromRef(null);
    setLinkMode((v) => !v);
  };

  const linkArcs = async (fromId: number, toId: number) => {
    try {
      const link = await createArcLink(fromId, toId, linkType);
      if (link) {
        toast.success(`Arcs reliés (${ARC_LINK_TYPES[linkType].label.toLowerCase()}) : cliquez la relation pour la modifier`);
        setSelection({ type: 'arcLink', id: link.id });
      } else {
        toast.info('Cette relation existe déjà entre ces deux arcs.');
      }
    } catch (err) {
      console.error('Erreur création de la relation :', err);
      toast.error('Impossible de relier ces arcs.');
    }
  };

  const handleCreateDraftLinkBetween = async (
    from: { id: number; type: 'official' | 'draft' },
    to: { id: number; type: 'official' | 'draft' },
  ) => {
    try {
      const link = await createDraftLink({
        fromArcId: from.id,
        fromArcType: from.type,
        toArcId: to.id,
        toArcType: to.type,
        type: linkType,
      });
      if (link) {
        toast.success(`Lien brouillon créé (${ARC_LINK_TYPES[linkType].label.toLowerCase()})`);
        setSelectedDraftLinkId(link.id);
      } else {
        toast.info('Cette relation brouillon existe déjà.');
      }
    } catch (err) {
      console.error(err);
      toast.error('Impossible de créer ce lien brouillon.');
    }
  };

  const handleNodeClickInLinkMode = async (clicked: NodeRef) => {
    if (!linkFromRef) {
      setLinkFromRef(clicked);
      return;
    }
    if (linkFromRef.kind === clicked.kind && linkFromRef.id === clicked.id) {
      setLinkFromRef(null);
      return;
    }

    if (linkFromRef.kind === 'official' && clicked.kind === 'official') {
      await linkArcs(linkFromRef.id, clicked.id);
    } else {
      await handleCreateDraftLinkBetween(
        { id: linkFromRef.id, type: linkFromRef.kind },
        { id: clicked.id, type: clicked.kind },
      );
    }
    setLinkFromRef(null);
    setLinkMode(false);
  };

  const handleArcClick = async (arcId: number) => {
    if (linkMode) {
      await handleNodeClickInLinkMode({ kind: 'official', id: arcId });
      return;
    }
    openArc(arcId);
  };

  const handleDraftArcClick = async (draftArcId: number) => {
    if (linkMode) {
      await handleNodeClickInLinkMode({ kind: 'draft', id: draftArcId });
      return;
    }
    setEditor({ mode: 'edit', target: 'draft', draftArcId });
  };

  const [toolbarCollapsed, setToolbarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(TOOLBAR_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const toggleToolbar = () => {
    const next = !toolbarCollapsed;
    setToolbarCollapsed(next);
    try {
      localStorage.setItem(TOOLBAR_COLLAPSED_KEY, next ? '1' : '0');
    } catch {
      /* stockage indisponible : le choix vaut pour cette session seulement */
    }
  };

  const commitPositions = async (positions: Record<number, { x: number; y: number }>) => {
    try {
      await setPositions(positions);
    } catch (err) {
      console.error('Erreur enregistrement des positions :', err);
      toast.error('Impossible d’enregistrer la position des arcs.');
    }
  };

  const commitDraftArcPosition = async (draftArcId: number, pos: { x: number; y: number }) => {
    try {
      await updateDraftArc(draftArcId, { x: pos.x, y: pos.y });
    } catch (err) {
      console.error(err);
      toast.error('Impossible d’enregistrer la position du brouillon.');
    }
  };

  const handleAutoLayout = async () => {
    const ok = await confirm({
      title: 'Réorganiser automatiquement ?',
      message: 'Les arcs seront replacés selon la chronologie de leurs relations. Les positions choisies à la main seront perdues.',
      tone: 'danger',
    });
    if (!ok) return;
    await clearPositions();
    toast.success('Arcs replacés');
  };

  const colorForNewArc = () =>
    ARC_PALETTE.find((c) => !arcs.some((a) => a.color === c)) ?? ARC_PALETTE[arcs.length % ARC_PALETTE.length];

  const startCreateOfficial = () => {
    setSelection(null);
    setSelectedDraftLinkId(null);
    setIsPickerOpen(false);
    setLinkMode(false);
    setLinkFromRef(null);
    setEditor({ mode: 'create', target: 'official' });
  };

  const startCreateDraft = () => {
    setSelection(null);
    setSelectedDraftLinkId(null);
    setIsPickerOpen(false);
    setLinkMode(false);
    setLinkFromRef(null);
    setEditor({ mode: 'create', target: 'draft' });
  };

  const submitEditor = async (draft: ArcDraft) => {
    if (!editor) return;
    try {
      if (editor.mode === 'create' && editor.target === 'official') {
        const arc = await createArc(draft);
        setEditor(null);
        if (arc) {
          setFocusArcId(arc.id);
          setIsPickerOpen(true);
          toast.success(`Arc « ${arc.name} » créé : cochez ses chapitres`);
        }
      } else if (editor.mode === 'create' && editor.target === 'draft') {
        const created = await createDraftArc(draft);
        setEditor(null);
        if (created) {
          toast.success(`Brouillon « ${created.name} » ajouté au graphe`);
        }
      } else if (editor.mode === 'edit' && editor.target === 'official') {
        await updateArc(editor.arcId, draft);
        setEditor(null);
        toast.success('Arc enregistré');
      } else if (editor.mode === 'edit' && editor.target === 'draft') {
        await updateDraftArc(editor.draftArcId, draft);
        setEditor(null);
        toast.success('Brouillon enregistré');
      }
    } catch (err) {
      console.error('Erreur enregistrement :', err);
      toast.error('Impossible d’enregistrer.');
    }
  };

  const handleDeleteArc = async () => {
    if (!focusArc) return;
    const relations = arcLinks.filter((l) => l.fromArcId === focusArc.id || l.toArcId === focusArc.id).length;
    const ok = await confirm({
      title: `Supprimer l’arc « ${focusArc.name} » ?`,
      message: `Ses ${relations} relation${relations > 1 ? 's' : ''} avec d’autres arcs seront supprimée${relations > 1 ? 's' : ''}. Les chapitres ne sont pas touchés.`,
      tone: 'danger',
    });
    if (!ok) return;
    const arcId = focusArc.id;
    backToOverview();
    await deleteArc(arcId);
    toast.success('Arc supprimé');
  };

  const handleDeleteFocusedDraftArc = async () => {
    if (!focusDraftArc) return;
    const ok = await confirm({
      title: `Supprimer le brouillon « ${focusDraftArc.name} » ?`,
      message: 'Cet arc provisoire et ses éléments rattachés seront supprimés.',
      tone: 'danger',
    });
    if (!ok) return;
    const targetId = focusDraftArc.id;
    backToOverview();
    await deleteDraftArc(targetId);
    toast.success('Brouillon supprimé');
  };

  const openDraftItem = (itemId: number | null) => {
    if (itemId == null) {
      setEditingDraftItemId(null);
      return;
    }
    // L’éditeur vit dans l’atelier : on ouvre l’atelier directement sur cet élément.
    setIsListOpen(false);
    setIsPickerOpen(false);
    setIsDraftWorkspaceOpen(true);
    setEditingDraftItemId(itemId);
  };

  const addDraftItem = async (kind: DraftChapterKind) => {
    const target = focusDraftArc
      ? { arcId: focusDraftArc.id, arcType: 'draft' as const }
      : focusArc
        ? { arcId: focusArc.id, arcType: 'official' as const }
        : null;
    if (!target) return;
    try {
      const created = await createDraftChapter({ ...target, kind, title: KIND_DEFAULT_TITLE[kind] });
      if (created) openDraftItem(created.id);
    } catch (err) {
      console.error('Erreur création de l’élément brouillon :', err);
      toast.error('Impossible de créer cet élément.');
    }
  };

  const handleToggleChapter = async (chapterId: number, included: boolean) => {
    if (!focusArc) return;
    try {
      await setChapterInArc(focusArc.id, chapterId, included);
    } catch (err) {
      console.error('Erreur mise à jour des chapitres de l’arc :', err);
      toast.error('Impossible de modifier les chapitres de l’arc.');
    }
  };

  const handleChapterDeleted = async (chapterId: number) => {
    await offlineArcService.removeChapterFromArcs(chapterId);
    await reloadArcs();
    setSelection(null);
  };

  if (isBookLoading || isLoadingChapters) return <PageMessage>Ouverture du grimoire…</PageMessage>;
  if (error || !book) return null;

  const firstChapter = sortedChapters[0] ?? null;
  const coverImage = (book as unknown as { cover_image?: string }).cover_image || book.coverImage;
  const threads = arcs.length > 0 ? arcs.map((a) => a.color) : DEFAULT_THREADS;

  const editedOfficialArc =
    editor?.mode === 'edit' && editor.target === 'official'
      ? arcs.find((a) => a.id === editor.arcId) ?? null
      : null;
  const editedDraftArc =
    editor?.mode === 'edit' && editor.target === 'draft'
      ? draftData?.arcs.find((a) => a.id === editor.draftArcId) ?? null
      : null;

  const activeFocusedArc = focusArc ?? focusDraftArc;
  const selectedDraftLink =
    selectedDraftLinkId != null
      ? draftData?.links.find((l) => l.id === selectedDraftLinkId) ?? null
      : null;

  const linkFromLabel = linkFromRef
    ? linkFromRef.kind === 'official'
      ? arcs.find((a) => a.id === linkFromRef.id)?.name ?? 'Arc'
      : draftData?.arcs.find((a) => a.id === linkFromRef.id)?.name ?? 'Brouillon'
    : null;

  return (
    <div className="relative flex h-[calc(100dvh-var(--nav-top,0px)-var(--nav-bottom,0px))] w-full flex-col overflow-hidden bg-[#1c1411] font-serif text-[#fcf9f2]">
      <div aria-hidden="true" className="flex h-1.5 shrink-0">
        {threads.map((color, index) => (
          <span key={`${color}-${index}`} className="flex-1" style={{ backgroundColor: color }} />
        ))}
      </div>

      <header className="z-20 shrink-0 border-b border-amber-900/35 bg-neutral-950/90 px-3 py-2 backdrop-blur-xs sm:px-6 sm:py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <ActionButton icon={IconBack} label="Bibliothèque" tone="ghost" labels="never" onClick={() => navigate('/books')} />
            {coverImage && (
              <img src={coverImage} alt="" className="hidden size-10 shrink-0 rounded-lg border border-amber-900/40 object-cover sm:block" />
            )}
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/60">
                Graphe du roman · {arcs.length} {arcs.length > 1 ? 'arcs' : 'arc'} · {sortedChapters.length} {sortedChapters.length > 1 ? 'chapitres' : 'chapitre'}
              </p>
              <h1 className="truncate font-display text-lg font-bold text-amber-100 sm:text-xl">{book.title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 font-sans">
            {firstChapter && (
              <ActionButton icon={IconBook} label="Lire" onClick={() => navigate(`/books/${bookId}/chapters/${firstChapter.id}/read`)} />
            )}
            <ActionButton
              icon={IconList}
              label="Chapitres"
              tone={isListOpen ? 'active' : 'secondary'}
              aria-pressed={isListOpen}
              onClick={() => {
                setIsPickerOpen(false);
                setIsListOpen((v) => !v);
              }}
            />
            <ActionButton
              icon={IconLayers}
              label="Brouillons"
              tone={isDraftWorkspaceOpen ? 'active' : 'secondary'}
              aria-pressed={isDraftWorkspaceOpen}
              onClick={() => {
                setIsListOpen(false);
                setIsPickerOpen(false);
                setEditingDraftItemId(null);
                setIsDraftWorkspaceOpen((v) => !v);
              }}
            />
            <ActionButton icon={IconAdd} label="Chapitre" tone="primary" onClick={() => setIsChapterModalOpen(true)} />
            <ActionButton icon={IconSettings} label="Paramètres" onClick={() => setIsEditModalOpen(true)} />
          </div>
        </div>
      </header>

      {!toolbarCollapsed && (
        <div className="relative z-20">
          <ArcToolbar
            arcs={arcs}
            arcLinks={arcLinks}
            focusArc={focusArc}
            focusDraftArc={focusDraftArc}
            draftItemCount={
              focusDraftArc
                ? (draftData?.chapters ?? []).filter((c) => c.arcType === 'draft' && c.arcId === focusDraftArc.id).length
                : 0
            }
            showSheets={sheetPlane.show}
            sheetCount={sheetPins.length}
            hasManualLayout={Object.keys(nodePositions).length > 0}
            onResetLayout={() => layoutScope && arcLayout.resetPositions(layoutScope)}
            onToggleSheets={() => sheetPlane.setShow(!sheetPlane.show)}
            linkMode={linkMode}
            linkType={linkType}
            manualLayout={
          vertical
            ? Object.keys(overviewLocalPositions).length > 0
            : arcs.some((a) => typeof a.x === 'number' && typeof a.y === 'number')
        }
            unassignedCount={unassignedCount}
            pickerOpen={isPickerOpen}
            layers={draftData?.layers}
            onToggleLayer={(key, value) => void updateLayerSettings({ [key]: value })}
            onBack={backToOverview}
            onOpenArc={openArc}
            onCreateArc={startCreateOfficial}
            onCreateDraftArc={startCreateDraft}
            onToggleLinkMode={toggleLinkMode}
            onLinkType={setLinkType}
            onAutoLayout={() => (vertical ? arcLayout.resetPositions('overview:v') : void handleAutoLayout())}
            onEditArc={() => focusArc && setEditor({ mode: 'edit', target: 'official', arcId: focusArc.id })}
            onEditDraftArc={() =>
              focusDraftArc && setEditor({ mode: 'edit', target: 'draft', draftArcId: focusDraftArc.id })
            }
            onDeleteArc={() => void handleDeleteArc()}
            onDeleteDraftArc={() => void handleDeleteFocusedDraftArc()}
            onTogglePicker={() => {
              setIsListOpen(false);
              setIsPickerOpen((v) => !v);
            }}
            onShowUnassigned={() => {
              setIsPickerOpen(false);
              setIsListOpen(true);
            }}
          />
          <button
            type="button"
            onClick={toggleToolbar}
            aria-expanded="true"
            aria-label="Masquer la barre d’outils"
            title="Masquer la barre d’outils"
            className="absolute left-3 top-full z-20 mt-1 inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-amber-700/50 bg-neutral-950/90 text-amber-200 shadow-lg backdrop-blur-md transition hover:bg-neutral-800"
          >
            <ChevronUp className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {toolbarCollapsed && (
          <div className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded-full border border-amber-900/50 bg-neutral-950/90 p-1 font-sans shadow-xl backdrop-blur-md">
            {activeFocusedArc && (
              <ActionButton icon={IconBack} label="Tous les arcs" tone="ghost" labels="never" onClick={backToOverview} />
            )}
            <button
              type="button"
              onClick={toggleToolbar}
              aria-expanded="false"
              aria-label="Afficher la barre d’outils"
              title="Afficher la barre d’outils (liens, plans, fiches)"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-amber-200 transition hover:bg-neutral-800"
            >
              <ChevronDown className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
        {activeFocusedArc ? (
          <ArcChapterGraph
            arc={activeFocusedArc}
            isDraftArc={Boolean(focusDraftArc)}
            chapters={focusChapters}
            allArcs={arcs}
            draftChapters={draftData?.chapters ?? []}
            layers={draftData?.layers}
            vertical={vertical}
            selection={selection}
            onChapterClick={(chapterId) => {
              setSelectedSheetId(null);
              setSelection({ type: 'chapter', id: chapterId });
            }}
            showSheets={sheetPlane.show}
            sheetPins={sheetPins}
            selectedSheetId={selectedSheetId}
            onSheetClick={(sheetId) => {
              setSelection(null);
              setSelectedSheetId(sheetId);
            }}
            onAddSheetClick={() => setIsSheetPickerOpen(true)}
            onToggleSheetExpanded={(sheetId) => {
              if (sheetArcType != null && sheetArcId != null) {
                sheetPlane.toggleExpanded({ sheetId, arcType: sheetArcType, arcId: sheetArcId });
              }
            }}
            nodePositions={nodePositions}
            onMoveNode={(nodeKey, pos) => layoutScope && arcLayout.setPosition(layoutScope, nodeKey, pos)}
            elementLinks={elementLinks}
            onCreateElementLink={(from, to) => layoutScope && arcLayout.addLink(layoutScope, from, to)}
            onDeleteElementLink={(linkId) => arcLayout.removeLink(linkId)}
            selectedDraftItemId={editingDraftItemId}
            onDraftChapterClick={openDraftItem}
            onAddClick={() => {
              setIsListOpen(false);
              setIsPickerOpen(true);
            }}
            onAddDraftItemClick={(kind) => void addDraftItem(kind)}
            onBackgroundClick={() => {
              setSelection(null);
              setSelectedSheetId(null);
            }}
          />
        ) : (
          <ArcOverviewGraph
            arcs={arcs}
            arcLinks={arcLinks}
            draftArcs={draftData?.arcs ?? []}
            draftLinks={draftData?.links ?? []}
            layers={draftData?.layers}
            vertical={vertical}
            linkType={linkType}
            linkMode={linkMode}
            linkFromRef={linkFromRef}
            selectedDraftLinkId={selectedDraftLinkId}
            focusDraftArcId={focusDraftArcId}
            selection={selection}
            onArcClick={(arcId) => void handleArcClick(arcId)}
            onDraftArcClick={(draftArcId) => void handleDraftArcClick(draftArcId)}
            onDraftArcOpenChapters={(draftArcId) => openDraftArc(draftArcId)}
            onLinkClick={(linkId) => {
              setSelectedDraftLinkId(null);
              setSelection({ type: 'arcLink', id: linkId });
            }}
            onDraftLinkClick={(linkId) => {
              setSelection(null);
              setSelectedDraftLinkId(linkId);
            }}
            onCreateArc={startCreateOfficial}
            onCreateDraftArc={startCreateDraft}
            onCommitPositions={commitPositions}
            onCommitDraftArcPosition={commitDraftArcPosition}
            localPositions={overviewLocalPositions}
            onCommitLocalPosition={(key, pos) => arcLayout.setPosition('overview:v', key, pos)}
            onCreateLink={(fromId, toId) => void linkArcs(fromId, toId)}
            onCreateDraftLink={(from, to) => void handleCreateDraftLinkBetween(from, to)}
            onBackgroundClick={() => {
              setSelection(null);
              setSelectedDraftLinkId(null);
              setLinkFromRef(null);
            }}
          />
        )}

        {linkMode && !activeFocusedArc && (
          <div role="status" className={`pointer-events-none absolute inset-x-2 z-10 flex justify-center font-sans ${toolbarCollapsed ? 'top-12' : 'top-2'}`}>
            <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full border border-amber-500 bg-neutral-950/95 py-1.5 pl-3.5 pr-1.5 text-xs text-amber-100 shadow-xl backdrop-blur-md">
              <span className="min-w-0 truncate">
                {linkFromLabel
                  ? `${ARC_LINK_TYPES[linkType].label} · depuis « ${linkFromLabel} » : cliquez une autre carte`
                  : `${ARC_LINK_TYPES[linkType].label} : cliquez un premier arc (officiel ou brouillon), puis le second`}
              </span>
              <ActionButton icon={IconClose} label="Annuler" tone="ghost" labels="never" onClick={toggleLinkMode} />
            </div>
          </div>
        )}

        {selectedDraftLink && !editor && (
          <aside
            aria-label="Relation brouillon"
            className="absolute inset-x-2 bottom-2 z-10 flex items-center justify-between gap-3 rounded-2xl border border-slate-500/50 bg-slate-950/95 p-3 font-sans text-xs text-slate-100 shadow-2xl backdrop-blur-md sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-96"
          >
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                Relation brouillon · {ARC_LINK_TYPES[selectedDraftLink.type].label}
              </p>
              <p className="truncate font-medium">
                {selectedDraftLink.label || ARC_LINK_TYPES[selectedDraftLink.type].short}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <ActionButton
                icon={IconClose}
                label="Supprimer"
                tone="danger"
                onClick={() => {
                  void deleteDraftLink(selectedDraftLink.id);
                  setSelectedDraftLinkId(null);
                  toast.success('Lien brouillon supprimé');
                }}
              />
            </div>
          </aside>
        )}

        {selectedSheet && !selection && !editor && (
          <SheetPinPanel
            sheet={selectedSheet}
            category={selectedSheetCategory}
            arcName={sheetArcName}
            cards={cardsBySheet.get(selectedSheet.id) ?? []}
            expanded={Boolean(sheetPins.find((p) => p.id === selectedSheet.id)?.expanded)}
            onToggleExpanded={() => {
              if (sheetArcType != null && sheetArcId != null) {
                sheetPlane.toggleExpanded({ sheetId: selectedSheet.id, arcType: sheetArcType, arcId: sheetArcId });
              }
            }}
            onOpen={() => navigate(`/ideas/fiches/${selectedSheet.id}`)}
            onRemove={() => {
              if (sheetArcType != null && sheetArcId != null) {
                sheetPlane.remove({ sheetId: selectedSheet.id, arcType: sheetArcType, arcId: sheetArcId });
              }
              setSelectedSheetId(null);
            }}
            onClose={() => setSelectedSheetId(null)}
          />
        )}

        {selection && !editor && (
          <ArcSelectionPanel
            selection={selection}
            arcs={arcs}
            arcLinks={arcLinks}
            chapters={sortedChapters}
            focusArc={focusArc}
            onClose={() => setSelection(null)}
            onRead={(chapterId) => navigate(`/books/${bookId}/chapters/${chapterId}/read`)}
            onEditChapter={(chapterId) => navigate(`/books/${bookId}/chapters/${chapterId}`)}
            onRemoveFromArc={(chapterId) => {
              void handleToggleChapter(chapterId, false);
              setSelection(null);
            }}
            onSaveLabel={(linkId, label) => void updateArcLink(linkId, { label })}
            onSwapLink={(linkId) => void updateArcLink(linkId, { swap: true })}
            onChangeType={(linkId, type) => void updateArcLink(linkId, { type })}
            onDeleteLink={(linkId) => {
              void deleteArcLink(linkId);
              setSelection(null);
              toast.success('Relation supprimée');
            }}
          />
        )}

        {editor &&
          (editor.mode === 'create' ||
            (editor.target === 'official' && editedOfficialArc) ||
            (editor.target === 'draft' && editedDraftArc)) && (
            <ArcEditorPanel
              key={
                editor.mode === 'create'
                  ? `create-${editor.target}`
                  : editor.target === 'official'
                    ? `edit-official-${editor.arcId}`
                    : `edit-draft-${editor.draftArcId}`
              }
              mode={editor.mode}
              initial={
                editedOfficialArc
                  ? {
                      name: editedOfficialArc.name,
                      color: editedOfficialArc.color,
                      synopsis: editedOfficialArc.synopsis,
                    }
                  : editedDraftArc
                    ? {
                        name: editedDraftArc.name,
                        color: editedDraftArc.color || '#94a3b8',
                        synopsis: editedDraftArc.synopsis ?? '',
                      }
                    : {
                        name: '',
                        color: editor.target === 'draft' ? '#94a3b8' : colorForNewArc(),
                        synopsis: '',
                      }
              }
              usedColors={
                editor.target === 'draft'
                  ? (draftData?.arcs.map((a) => a.color) ?? [])
                  : arcs.map((a) => a.color)
              }
              onSubmit={submitEditor}
              onCancel={() => setEditor(null)}
            />
          )}

        {isPickerOpen && focusArc && (
          <ChapterPicker
            arc={focusArc}
            chapters={sortedChapters}
            allArcs={arcs}
            onToggle={(chapterId, included) => void handleToggleChapter(chapterId, included)}
            onClose={() => setIsPickerOpen(false)}
          />
        )}

        {isListOpen && (
          <DrawerShell label="Table des matières" side="right" size="lg">
            <DrawerHeader
              title="Table des matières"
              subtitle="Versions, comparaison et fusion des chapitres"
              closeLabel="Fermer la table des matières"
              onClose={() => setIsListOpen(false)}
            />
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <BookChapterList
                bookId={book.id}
                chapters={chapters}
                setChapters={setChapters}
                onAddChapter={() => setIsChapterModalOpen(true)}
                onChapterDeleted={(chapterId) => void handleChapterDeleted(chapterId)}
              />
            </div>
          </DrawerShell>
        )}

        {isDraftWorkspaceOpen && (
          <DrawerShell label="Atelier de brouillons" side="right" size="lg">
            <DrawerHeader
              title="Atelier de brouillons"
              subtitle="Chapitres, scènes et idées pas encore dans le roman"
              closeLabel="Fermer l’atelier de brouillons"
              onClose={() => {
                setEditingDraftItemId(null);
                setIsDraftWorkspaceOpen(false);
              }}
            />
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <DraftWorkspace
                data={draftData}
                officialArcs={arcs.map((a) => ({ id: a.id, name: a.name, color: a.color }))}
                initialScope={focusDraftArc ? `draft:${focusDraftArc.id}` : focusArc ? `official:${focusArc.id}` : 'all'}
                openItemId={editingDraftItemId}
                onOpenItem={openDraftItem}
                onShowOnGraph={(id: number) => {
                  openDraftArc(id);
                  setEditingDraftItemId(null);
                  setIsDraftWorkspaceOpen(false);
                }}
                onCreateDraftArc={createDraftArc}
                onUpdateDraftArc={updateDraftArc}
                onDeleteDraftArc={deleteDraftArc}
                onCreateDraftChapter={createDraftChapter}
                onUpdateDraftChapter={updateDraftChapter}
                onDeleteDraftChapter={deleteDraftChapter}
                onCreateDraftLink={createDraftLink}
                onDeleteDraftLink={deleteDraftLink}
                onToggleLayer={(key, checked) => updateLayerSettings({ [key]: checked })}
              />
            </div>
          </DrawerShell>
        )}

        {isSheetPickerOpen && sheetArcType != null && (
          <DrawerShell label="Fiches de l’arc" side="right" size="lg">
            <DrawerHeader
              title="Placer des fiches"
              subtitle={`Plan fiches · ${sheetArcName}`}
              closeLabel="Fermer la sélection de fiches"
              onClose={() => setIsSheetPickerOpen(false)}
            />
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <SheetPicker
                sheets={sheets}
                categories={categories}
                placedIds={new Set(sheetPins.map((p) => p.id))}
                isLoading={sheetsLoading}
                onToggle={toggleSheetOnArc}
              />
            </div>
          </DrawerShell>
        )}
      </div>

      <ChapterModal
        isOpen={isChapterModalOpen}
        onClose={() => setIsChapterModalOpen(false)}
        bookId={book.id}
        nextChapterNumber={chapters.length + 1}
        onChapterCreated={(newChapters) => setChapters(newChapters)}
      />

      <BookEditModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        book={book}
        onBookUpdated={() => refreshBook()}
      />
    </div>
  );
}

export default BookDetailPage;