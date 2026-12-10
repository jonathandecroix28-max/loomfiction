import { useCallback, useEffect, useMemo, useState } from 'react';

import { useIdeas } from '../hooks/useIdeas';
import { useDeleteIdea } from '../hooks/useDeleteIdea';
import { useIdeasFilters, type BookFilter } from '../hooks/useIdeasFilters';
import { useSheetEditor } from '../hooks/useSheetEditor';
import { useFreeNotes } from '../hooks/useFreeNotes';
import { useQuickCompose } from '../hooks/useQuickCompose';
import { useCategories } from '../../categories/hooks/useCategories';
import { useSheets } from '../../sheets/hooks/useSheets';
import { offlineBookService } from '../../../services/offlineBookService';
import { plural } from '../utils/sheetText';

import type { IdeaResponse } from '../../../types/idea';
import type { BookResponse } from '../../../types/book';
import type { CategoryResponse, CategoryUpsertRequest } from '../../../types/category';
import type { SheetResponse } from '../../../types/sheet';

import { SheetNetwork, type NetworkPlaceholderTarget } from '../../sheets/components/SheetNetwork';
import { IdeaModal } from '../components/IdeaModal';
import { ManageCategoriesModal } from '../../categories/components/ManageCategoriesModal';
import { AttachToSheetPanel } from '../../sheets/components/AttachToSheetPanel';
import { AttachNotesPanel } from '../../sheets/components/AttachNotesPanel';
import { ImportSheetPanel } from '../../sheets/components/ImportSheetPanel';
import { ExportSheetsModal } from '../../sheets/components/ExportSheetsModal';
import { useConfirm, useToast } from '../../../components/feedback/FeedbackProvider';
import { notifyDataChanged, useDataChanged } from '../../../hooks/useDataChanged';
import { IconAdd, IconBack } from '../../../components/icons';
import { ActionButton } from '../../../components/ActionButton';

import { IdeasHeader, type DrawerMode } from '../components/IdeasHeader';
import { QuickComposeBar } from '../components/QuickComposeBar';
import { DrawerShell } from '../components/Drawer';
import { SheetListPane } from '../components/SheetListPane';
import { SheetDetailPane } from '../components/SheetDetailPane';
import { FreeNotesDrawer } from '../components/FreeNotesDrawer';
import { CategoriesDrawer } from '../components/CategoriesDrawer';
import { IdeaBookConstellation } from '../components/IdeaBookConstellation';

/** Niveau de navigation : constellation de romans → graphe des fiches d'un roman (ou des fiches sans roman). */
type Scope = { kind: 'books' } | { kind: 'book'; bookId: number } | { kind: 'orphans' };

const IMMERSIVE_KEY = 'loomfiction:ideas-immersive';

/** Plein écran du graphe : mémorisé ; au premier passage, activé d’office sur téléphone. */
function readImmersive(): boolean {
  try {
    const saved = localStorage.getItem(IMMERSIVE_KEY);
    if (saved != null) return saved === '1';
  } catch {
    // stockage indisponible : on retombe sur la valeur par défaut
  }
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches;
}

export function IdeasPage() {
  const confirm = useConfirm();
  const toast = useToast();

  const { ideas, setIdeas, isLoading, error, refreshIdeas } = useIdeas(null);
  const { deleteIdea } = useDeleteIdea();
  const {
    categories,
    isLoading: areCategoriesLoading,
    createCategory,
    updateCategory,
    deleteCategory,
    refreshCategories,
  } = useCategories();
  const { sheets, refreshSheets } = useSheets();

  const [books, setBooks] = useState<BookResponse[]>([]);
  const [scope, setScope] = useState<Scope>({ kind: 'books' });
  const [drawer, setDrawer] = useState<DrawerMode>('none');
  const [selectedSheetId, setSelectedSheetId] = useState<number | null>(null);
  const [newSheetCategory, setNewSheetCategory] = useState<CategoryResponse | null>(null);
  const [sheetToAttach, setSheetToAttach] = useState<SheetResponse | null>(null);
  const [ideaToAttach, setIdeaToAttach] = useState<IdeaResponse | null>(null);
  const [isIdeaModalOpen, setIsIdeaModalOpen] = useState(false);
  const [isManageCategoriesOpen, setIsManageCategoriesOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [immersive, setImmersive] = useState(readImmersive);

  const toggleImmersive = useCallback(() => {
    const next = !immersive;
    setImmersive(next);
    try {
      localStorage.setItem(IMMERSIVE_KEY, next ? '1' : '0');
    } catch {
      // le choix vaut pour cette session seulement
    }
  }, [immersive]);

  useEffect(() => {
    offlineBookService
      .getAll()
      .then((data) => setBooks(data || []))
      .catch((err) => console.error('Erreur de chargement des romans :', err));
  }, []);

  useDataChanged((source) => {
    if (source === 'ideas-loom') return;
    void refreshIdeas();
    void refreshSheets();
  });

  const filters = useIdeasFilters({ ideas, sheets, books });
  const {
    selectedBookId,
    setSelectedBookId,
    selectedCategoryId,
    setSelectedCategoryId,
    cardsBySheet,
    freeIdeas,
  } = filters;

  const editor = useSheetEditor({ sheets, cardsBySheet, refreshIdeas, refreshSheets });
  const { open: openEditor, close: closeEditor } = editor;
  const notes = useFreeNotes({ freeIdeas, sheets, refreshIdeas });

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshIdeas(), refreshSheets()]);
    notifyDataChanged('ideas-loom');
  }, [refreshIdeas, refreshSheets]);

  /** Change de niveau et garde le filtre « roman » des tiroirs aligné sur le graphe. */
  const goTo = useCallback(
    (next: Scope) => {
      closeEditor();
      setDrawer('none');
      setSheetToAttach(null);
      setIdeaToAttach(null);
      setSelectedSheetId(null);
      setSelectedBookId(next.kind === 'book' ? next.bookId : next.kind === 'orphans' ? null : 'all');
      setScope(next);
    },
    [closeEditor, setSelectedBookId],
  );

  // Le sélecteur de roman de IdeasHeader passe aussi par goTo : le titre et le graphe ne dérivent jamais.
  const handleBookChange = useCallback(
    (value: BookFilter) => {
      if (value === 'all') goTo({ kind: 'books' });
      else if (value === null) goTo({ kind: 'orphans' });
      else goTo({ kind: 'book', bookId: value });
    },
    [goTo],
  );

  // Fiches par roman, avec le même critère que SheetNetwork (idea.bookId ; null = sans roman).
  const sheetsByBook = useMemo(() => {
    const map = new Map<number | null, Set<number>>();
    for (const idea of ideas) {
      if (idea.sheetId == null) continue;
      const key = idea.bookId ?? null;
      let set = map.get(key);
      if (!set) {
        set = new Set();
        map.set(key, set);
      }
      set.add(idea.sheetId);
    }
    return map;
  }, [ideas]);

  const sheetCountOf = useCallback((bookId: number) => sheetsByBook.get(bookId)?.size ?? 0, [sheetsByBook]);
  const orphanCount = sheetsByBook.get(null)?.size ?? 0;

  const scopeTitle =
    scope.kind === 'orphans'
      ? 'Sans roman'
      : scope.kind === 'book'
        ? (books.find((b) => b.id === scope.bookId)?.title ?? 'Roman')
        : '';

  const openSheetInDrawer = useCallback(
    (sheetId: number, fallback?: SheetResponse) => {
      openEditor(sheetId, fallback);
      setSelectedSheetId(sheetId);
      setDrawer('sheets');
    },
    [openEditor],
  );

  const compose = useQuickCompose({
    categories,
    createCategory,
    selectedCategoryId,
    setSelectedCategoryId,
    selectedBookId,
    freeIdeasCount: freeIdeas.length,
    sheets,
    refreshIdeas,
    refreshSheets,
    onSheetCreated: (sheet) => openSheetInDrawer(sheet.id, sheet),
  });

  const activeCategory =
    selectedCategoryId !== 'all' && selectedCategoryId !== null
      ? categories.find((c) => c.id === selectedCategoryId) ?? null
      : null;

  const startNewSheet = useCallback(
    (categoryOverride?: CategoryResponse) => {
      if (categories.length === 0) {
        compose.setKind('category');
        toast.info('Ajoutez d’abord une catégorie pour tisser une fiche.');
        return;
      }
      closeEditor();
      setNewSheetCategory(categoryOverride ?? activeCategory ?? categories[0]);
      setDrawer('sheets');
    },
    [categories, activeCategory, compose, toast, closeEditor],
  );

  const toggleDrawer = (target: Exclude<DrawerMode, 'none'>) => {
    if (target !== 'sheets') closeEditor();
    setDrawer((current) => (current === target ? 'none' : target));
  };

  const handleArcClick = useCallback(
    (categoryKey: string) => {
      closeEditor();
      setDrawer('sheets');
      if (categoryKey === 'none') {
        setSelectedCategoryId(selectedCategoryId === null ? 'all' : null);
        return;
      }
      const id = Number(categoryKey);
      if (Number.isNaN(id)) return;
      setSelectedCategoryId(selectedCategoryId === id ? 'all' : id);
    },
    [closeEditor, selectedCategoryId, setSelectedCategoryId],
  );

  const handlePlaceholderClick = useCallback(
    (target: NetworkPlaceholderTarget) => {
      if (target.kind === 'category') {
        compose.setKind('category');
        compose.focusTitle();
        return;
      }
      if (target.categoryId != null) {
        compose.setCategoryId(target.categoryId);
        setSelectedCategoryId(target.categoryId);
      } else if (categories[0]?.id != null) {
        compose.setCategoryId(categories[0].id);
      }
      compose.setKind('sheet');
      compose.focusTitle();
    },
    [categories, compose, setSelectedCategoryId],
  );

  const handleCreateCategory = async (data: CategoryUpsertRequest) => {
    const updated = await createCategory(data);
    notifyDataChanged('ideas-loom');
    return updated;
  };

  const handleDeleteCategory = async (id: number) => {
    await deleteCategory(id);
    if (selectedCategoryId === id) setSelectedCategoryId('all');
    notifyDataChanged('ideas-loom');
  };

  const handleDeleteIdea = async (ideaId: number) => {
    const ok = await confirm({
      title: 'Supprimer cette note ?',
      message: 'Cette action est irréversible.',
      tone: 'danger',
    });
    if (!ok) return;

    if (await deleteIdea(ideaId)) {
      setIdeas(ideas.filter((i) => i.id !== ideaId));
      await refreshIdeas();
      notifyDataChanged('ideas-loom');
      toast.success('Note supprimée');
    } else {
      toast.error('Impossible de supprimer la note.');
    }
  };

  const handleImported = async (imported: SheetResponse[], { failed }: { failed: number }) => {
    await refreshAll();
    if (imported.length === 1 && failed === 0) {
      openSheetInDrawer(imported[0].id, imported[0]);
      return;
    }
    if (imported[0]) setSelectedCategoryId(imported[0].categoryId ?? null);
    toast.info(
      `${plural(imported.length, 'fiche importée', 'fiches importées')}${failed > 0 ? ` · ${failed} en échec` : ''}.`,
    );
  };

  const openNewNote = () => setIsIdeaModalOpen(true);

  if (isLoading) {
    return (
      <div className="flex h-[calc(100dvh-var(--nav-top,0px)-var(--nav-bottom,0px))] items-center justify-center bg-[#1c1411]">
        <p className="animate-pulse font-serif text-lg italic text-amber-200/60">Préparation du métier à tisser...</p>
      </div>
    );
  }

  if (error) return null;

  const inGraph = scope.kind !== 'books';

  return (
    <div className="relative flex h-[calc(100dvh-var(--nav-top,0px)-var(--nav-bottom,0px))] w-full flex-col overflow-hidden bg-[#1c1411] font-serif text-[#fcf9f2]">
      {inGraph && immersive ? null : inGraph ? (
        <>
          <IdeasHeader
            books={books}
            selectedBookId={selectedBookId}
            onBookChange={handleBookChange}
            drawer={drawer}
            onToggleDrawer={toggleDrawer}
            sheetsCount={filters.filteredSheets.length}
            notesCount={filters.filteredFreeIdeas.length}
            categoriesCount={categories.length}
            canImport={categories.length > 0}
            canExport={sheets.length > 0}
            onNewSheet={() => startNewSheet()}
            onNewNote={openNewNote}
            onExport={() => setIsExportOpen(true)}
          />

          <div className="flex shrink-0 items-center gap-2 border-b border-amber-900/25 bg-neutral-950/70 px-3 py-1.5 font-sans sm:px-6">
            <ActionButton icon={IconBack} label="Romans" tone="ghost" onClick={() => goTo({ kind: 'books' })} />
            <span className="min-w-0 truncate text-sm text-amber-100">{scopeTitle}</span>
          </div>

          <QuickComposeBar compose={compose} categories={categories} />
        </>
      ) : (
        <header className="z-20 shrink-0 border-b border-amber-900/35 bg-neutral-950/90 px-3 py-2 backdrop-blur-xs sm:px-6 sm:py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/60">
                Métier à tisser · Fiches · {sheets.length} {sheets.length > 1 ? 'fiches' : 'fiche'}
              </p>
              <h1 className="truncate font-display text-lg font-bold text-amber-100 sm:text-xl">Vos fiches par roman</h1>
            </div>
            <div className="flex items-center gap-1.5 font-sans">
              <ActionButton icon={IconAdd} label="Nouvelle note" tone="primary" onClick={openNewNote} />
            </div>
          </div>
        </header>
      )}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {scope.kind === 'books' ? (
          <>
            <IdeaBookConstellation
              books={books}
              sheetCountOf={sheetCountOf}
              orphanCount={orphanCount}
              onOpenBook={(bookId) => goTo({ kind: 'book', bookId })}
              onOpenOrphans={() => goTo({ kind: 'orphans' })}
            />
            <p className="pointer-events-none absolute bottom-3 left-3 max-w-[60%] font-sans text-[11px] text-amber-200/45">
              Cliquez sur un roman pour ouvrir son graphe de fiches, ou sur « Sans roman » pour les fiches non rattachées.
            </p>
          </>
        ) : (
          <SheetNetwork
            key={scope.kind === 'book' ? `book-${scope.bookId}` : 'orphans'}
            currentSheetId={selectedSheetId}
            bookId={scope.kind === 'book' ? scope.bookId : null}
            books={books}
            hideBookPicker
            isImmersive={immersive}
            onToggleImmersive={toggleImmersive}
            onArcClick={handleArcClick}
            onPlaceholderClick={handlePlaceholderClick}
            onOpenSheet={(id) => openSheetInDrawer(id)}
          />
        )}

        {inGraph && drawer === 'sheets' && (
          <DrawerShell label="Fiches tissées" size="lg">
            {editor.activeSheet ? (
              <SheetDetailPane
                editor={editor}
                sheets={sheets}
                onBack={closeEditor}
                onClose={() => {
                  closeEditor();
                  setDrawer('none');
                }}
                onAttachNotes={setSheetToAttach}
                onDeleteCard={(id) => void handleDeleteIdea(id)}
                attachPanel={
                  sheetToAttach && (
                    <AttachNotesPanel
                      sheet={sheetToAttach}
                      cards={cardsBySheet.get(sheetToAttach.id) ?? []}
                      onClose={() => setSheetToAttach(null)}
                      onAttached={refreshAll}
                    />
                  )
                }
              />
            ) : (
              <SheetListPane
                sheetsCount={sheets.length}
                filteredSheets={filters.filteredSheets}
                freeIdeasCount={freeIdeas.length}
                categories={categories}
                books={books}
                cardsBySheet={cardsBySheet}
                search={filters.search}
                onSearch={filters.setSearch}
                selectedCategoryId={selectedCategoryId}
                onSelectCategory={setSelectedCategoryId}
                newSheetCategory={newSheetCategory}
                onChangeNewSheetCategory={setNewSheetCategory}
                onStartNewSheet={() => startNewSheet()}
                onOpenSheet={openSheetInDrawer}
                onAttach={setSheetToAttach}
                detecting={editor.detecting}
                onDetectAll={() => void editor.detectMentions()}
                onClose={() => setDrawer('none')}
                attachPanel={
                  sheetToAttach && (
                    <AttachNotesPanel
                      sheet={sheetToAttach}
                      cards={cardsBySheet.get(sheetToAttach.id) ?? []}
                      onClose={() => setSheetToAttach(null)}
                      onAttached={refreshAll}
                    />
                  )
                }
              />
            )}
          </DrawerShell>
        )}

        {inGraph && drawer === 'notes' && (
          <FreeNotesDrawer
            notes={notes}
            ideas={filters.filteredFreeIdeas}
            sheets={sheets}
            statusFilter={filters.statusFilter}
            onStatusChange={filters.setStatusFilter}
            onAttach={setIdeaToAttach}
            onDelete={(id) => void handleDeleteIdea(id)}
            onNewNote={openNewNote}
            onClose={() => setDrawer('none')}
            attachPanel={
              ideaToAttach && (
                <AttachToSheetPanel
                  idea={ideaToAttach}
                  sheets={sheets}
                  categories={categories}
                  books={books}
                  cardsBySheet={cardsBySheet}
                  onClose={() => setIdeaToAttach(null)}
                  onAttached={refreshAll}
                />
              )
            }
          />
        )}

        {inGraph && drawer === 'categories' && (
          <CategoriesDrawer
            categories={categories}
            sheets={sheets}
            loading={areCategoriesLoading}
            selectedCategoryId={selectedCategoryId}
            onSelectCategory={setSelectedCategoryId}
            onCreateCategory={handleCreateCategory}
            onStartNewSheet={startNewSheet}
            onManage={() => setIsManageCategoriesOpen(true)}
            onClose={() => setDrawer('none')}
          />
        )}

        {inGraph && drawer === 'import' && categories.length > 0 && (
          <DrawerShell label="Importer des fiches" side="right" size="sm">
            <div className="min-h-0 flex-1 overflow-y-auto p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <ImportSheetPanel
                categories={categories}
                defaultCategoryId={activeCategory?.id ?? null}
                onClose={() => setDrawer('none')}
                onImported={handleImported}
              />
            </div>
          </DrawerShell>
        )}
      </div>

      <IdeaModal
        isOpen={isIdeaModalOpen}
        onClose={() => setIsIdeaModalOpen(false)}
        bookId={selectedBookId !== 'all' ? selectedBookId : null}
        ideaToEdit={null}
        sheets={sheets}
        defaultCategoryId={activeCategory?.id ?? null}
        onSuccess={async () => {
          await refreshIdeas();
          await refreshCategories();
          notifyDataChanged('ideas-loom');
        }}
      />

      <ManageCategoriesModal
        isOpen={isManageCategoriesOpen}
        onClose={() => setIsManageCategoriesOpen(false)}
        categories={categories}
        onCreate={handleCreateCategory}
        onUpdate={updateCategory}
        onDelete={handleDeleteCategory}
        onContentChanged={async () => {
          await Promise.all([refreshIdeas(), refreshSheets(), refreshCategories()]);
          notifyDataChanged('ideas-loom');
        }}
      />

      {isExportOpen && (
        <ExportSheetsModal
          sheets={sheets}
          categories={categories}
          cardsBySheet={cardsBySheet}
          defaultSelectedIds={
            activeCategory
              ? sheets.filter((s) => s.categoryId === activeCategory.id).map((s) => s.id)
              : sheets.map((s) => s.id)
          }
          onClose={() => setIsExportOpen(false)}
          onExported={(count) => toast.info(`${plural(count, 'fiche exportée', 'fiches exportées')}.`)}
        />
      )}
    </div>
  );
}

export default IdeasPage;