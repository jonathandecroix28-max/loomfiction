import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useBook } from '../hooks/useBook';
import { useBookArcs } from '../hooks/useBookArcs';
import { useChapters } from '../../chapters/hooks/useChapter';
import { ChapterModal } from '../../chapters/components/ChapterModal';
import { BookEditModal } from '../components/BookEditModal';
import { BookChapterList } from '../components/BookChapterList';
import { ArcOverviewGraph } from '../components/ArcOverviewGraph';
import { ArcChapterGraph } from '../components/ArcChapterGraph';
import { ArcToolbar } from '../components/ArcToolbar';
import { ArcEditorPanel, type ArcDraft } from '../components/ArcEditorPanel';
import { ArcSelectionPanel } from '../components/ArcSelectionPanel';
import { ChapterPicker } from '../components/ChapterPicker';
import { useConfirm, useToast } from '../../../components/feedback/FeedbackProvider';
import { offlineArcService } from '../../../services/offlineArcService';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { ARC_PALETTE, type GraphSelection } from '../../../types/arc';
import { IconAdd, IconBack, IconBook, IconClose, IconList, IconSettings } from '../../../components/icons';
import { ActionButton } from '../../../components/ActionButton';
import { DrawerHeader, DrawerShell } from '../../../components/Drawer';
import { PageMessage } from '../components/layout/PageShell';

const DEFAULT_THREADS = ['#d97706', '#b45309', '#92400e', '#b45309', '#d97706'];

type EditorState = { mode: 'create' } | { mode: 'edit'; arcId: number } | null;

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
  } = useBookArcs(bookId);

  const vertical = useMediaQuery('(max-width: 640px)');

  const [isChapterModalOpen, setIsChapterModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isListOpen, setIsListOpen] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [focusArcId, setFocusArcId] = useState<number | null>(null);
  const [linkMode, setLinkMode] = useState(false);
  const [linkFromId, setLinkFromId] = useState<number | null>(null);
  const [selection, setSelection] = useState<GraphSelection | null>(null);
  const [editor, setEditor] = useState<EditorState>(null);

  const sortedChapters = useMemo(
    () => [...chapters].sort((a, b) => a.chapter_number - b.chapter_number),
    [chapters],
  );

  const focusArc = arcs.find((a) => a.id === focusArcId) ?? null;
  const linkFrom = arcs.find((a) => a.id === linkFromId) ?? null;

  const focusChapters = useMemo(
    () => (focusArc ? sortedChapters.filter((c) => focusArc.chapterIds.includes(c.id)) : []),
    [focusArc, sortedChapters],
  );

  const unassignedCount = useMemo(() => {
    const assigned = new Set(arcs.flatMap((a) => a.chapterIds));
    return sortedChapters.filter((c) => !assigned.has(c.id)).length;
  }, [arcs, sortedChapters]);

  // Un arc supprimé (ici ou après une synchro) ne peut plus rester « ouvert » : retour à la vue d'ensemble.
  if (focusArcId != null && !focusArc) {
    setFocusArcId(null);
  }

  const resetTransient = useCallback(() => {
    setSelection(null);
    setEditor(null);
    setIsPickerOpen(false);
    setLinkMode(false);
    setLinkFromId(null);
  }, []);

  // Échap : on ferme d'abord le plus « léger », puis on remonte d'un niveau.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (editor) setEditor(null);
      else if (selection) setSelection(null);
      else if (linkFromId != null) setLinkFromId(null);
      else if (linkMode) setLinkMode(false);
      else if (isPickerOpen) setIsPickerOpen(false);
      else if (focusArcId != null) setFocusArcId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editor, selection, linkFromId, linkMode, isPickerOpen, focusArcId]);

  const openArc = (arcId: number) => {
    resetTransient();
    setFocusArcId(arcId);
  };

  const backToOverview = () => {
    resetTransient();
    setFocusArcId(null);
  };

  const toggleLinkMode = () => {
    setSelection(null);
    setLinkFromId(null);
    setLinkMode((v) => !v);
  };

  const handleArcClick = async (arcId: number) => {
    if (!linkMode) {
      openArc(arcId);
      return;
    }
    if (linkFromId == null) {
      setLinkFromId(arcId);
      return;
    }
    if (linkFromId === arcId) {
      setLinkFromId(null);
      return;
    }
    try {
      const link = await createArcLink(linkFromId, arcId);
      if (link) {
        toast.success('Arcs reliés : cliquez la relation pour la nommer');
        setSelection({ type: 'arcLink', id: link.id });
      } else {
        toast.info('Ces deux arcs sont déjà reliés dans ce sens.');
      }
      setLinkFromId(null);
      setLinkMode(false);
    } catch (err) {
      console.error('Erreur création de la relation :', err);
      toast.error('Impossible de relier ces arcs.');
    }
  };

  const colorForNewArc = () => ARC_PALETTE.find((c) => !arcs.some((a) => a.color === c)) ?? ARC_PALETTE[arcs.length % ARC_PALETTE.length];

  const startCreate = () => {
    setSelection(null);
    setIsPickerOpen(false);
    setLinkMode(false);
    setLinkFromId(null);
    setEditor({ mode: 'create' });
  };

  const submitEditor = async (draft: ArcDraft) => {
    if (!editor) return;
    try {
      if (editor.mode === 'create') {
        const arc = await createArc(draft);
        setEditor(null);
        if (arc) {
          setFocusArcId(arc.id);
          setIsPickerOpen(true);
          toast.success(`Arc « ${arc.name} » créé : cochez ses chapitres`);
        }
      } else {
        await updateArc(editor.arcId, draft);
        setEditor(null);
        toast.success('Arc enregistré');
      }
    } catch (err) {
      console.error('Erreur enregistrement arc :', err);
      toast.error('Impossible d’enregistrer l’arc.');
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
  const editedArc = editor?.mode === 'edit' ? arcs.find((a) => a.id === editor.arcId) ?? null : null;

  return (
    <div className="relative flex h-[calc(100dvh-var(--nav-top,0px)-var(--nav-bottom,0px))] w-full flex-col overflow-hidden bg-[#1c1411] font-serif text-[#fcf9f2]">
      {/* Lisière : un fil par arc du roman */}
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
            <ActionButton icon={IconAdd} label="Chapitre" tone="primary" onClick={() => setIsChapterModalOpen(true)} />
            <ActionButton icon={IconSettings} label="Paramètres" onClick={() => setIsEditModalOpen(true)} />
          </div>
        </div>
      </header>

      <ArcToolbar
        arcs={arcs}
        arcLinks={arcLinks}
        focusArc={focusArc}
        linkMode={linkMode}
        unassignedCount={unassignedCount}
        pickerOpen={isPickerOpen}
        onBack={backToOverview}
        onOpenArc={openArc}
        onCreateArc={startCreate}
        onToggleLinkMode={toggleLinkMode}
        onEditArc={() => focusArc && setEditor({ mode: 'edit', arcId: focusArc.id })}
        onDeleteArc={() => void handleDeleteArc()}
        onTogglePicker={() => {
          setIsListOpen(false);
          setIsPickerOpen((v) => !v);
        }}
        onShowUnassigned={() => {
          setIsPickerOpen(false);
          setIsListOpen(true);
        }}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {focusArc ? (
          <ArcChapterGraph
            arc={focusArc}
            chapters={focusChapters}
            allArcs={arcs}
            vertical={vertical}
            selection={selection}
            onChapterClick={(chapterId) => setSelection({ type: 'chapter', id: chapterId })}
            onAddClick={() => {
              setIsListOpen(false);
              setIsPickerOpen(true);
            }}
            onBackgroundClick={() => setSelection(null)}
          />
        ) : (
          <ArcOverviewGraph
            arcs={arcs}
            arcLinks={arcLinks}
            vertical={vertical}
            linkMode={linkMode}
            linkFromId={linkFromId}
            selection={selection}
            onArcClick={(arcId) => void handleArcClick(arcId)}
            onLinkClick={(linkId) => setSelection({ type: 'arcLink', id: linkId })}
            onCreateArc={startCreate}
            onBackgroundClick={() => {
              setSelection(null);
              setLinkFromId(null);
            }}
          />
        )}

        {/* Consigne du mode « relier » */}
        {linkMode && !focusArc && (
          <div role="status" className="pointer-events-none absolute inset-x-2 top-2 z-10 flex justify-center font-sans">
            <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full border border-amber-500 bg-neutral-950/95 py-1.5 pl-3.5 pr-1.5 text-xs text-amber-100 shadow-xl backdrop-blur-md">
              <span className="min-w-0 truncate">
                {linkFrom ? `Depuis « ${linkFrom.name} » : cliquez l’arc d’arrivée` : 'Cliquez l’arc de départ, puis l’arc d’arrivée'}
              </span>
              <ActionButton icon={IconClose} label="Annuler" tone="ghost" labels="never" onClick={toggleLinkMode} />
            </div>
          </div>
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
            onDeleteLink={(linkId) => {
              void deleteArcLink(linkId);
              setSelection(null);
              toast.success('Relation supprimée');
            }}
          />
        )}

        {editor && (editor.mode === 'create' || editedArc) && (
          <ArcEditorPanel
            key={editor.mode === 'edit' ? `edit-${editor.arcId}` : 'create'}
            mode={editor.mode}
            initial={
              editedArc
                ? { name: editedArc.name, color: editedArc.color, synopsis: editedArc.synopsis }
                : { name: '', color: colorForNewArc(), synopsis: '' }
            }
            usedColors={arcs.map((a) => a.color)}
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