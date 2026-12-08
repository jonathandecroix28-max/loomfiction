import { useEffect, useMemo, useState } from 'react';
import type { MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useIdeas } from '../hooks/useIdeas';
import { useDeleteIdea } from '../hooks/useDeleteIdea';
import { useUpdateIdea } from '../hooks/useUpdateIdea';
import { useIdeasFilters } from '../hooks/useIdeasFilters';
import { useCategories } from '../../categories/hooks/useCategories';
import { useSheets } from '../../sheets/hooks/useSheets';
import { offlineBookService } from '../../../services/offlineBookService';
import type { IdeaResponse, IdeaStatus } from '../../../types/idea';
import type { BookResponse } from '../../../types/book';
import { IdeaCard, type IdeaDirectPatch } from '../components/IdeaCard';
import { IdeaModal } from '../components/IdeaModal';
import { AttachToSheetPanel } from '../../sheets/components/AttachToSheetPanel';
import { SheetExplorer } from '../../sheets/components/SheetExplorer';
import { useConfirm, useToast } from '../../../components/feedback/FeedbackProvider';
import { useDataChanged, notifyDataChanged } from '../../../hooks/useDataChanged';
import {
  IconAdd,
  IconBack,
  IconFilters,
  IconIdea,
  IconLayers,
  IconOpen,
  IconSearch,
} from '../../../components/icons';
import { ActionButton } from '../components/ActionButton';
import { FIELD, LOOM_WEAVE } from '../components/styles';
import { formatTextAsHtml, plural } from '../utils/sheetText';

const FALLBACK_THREAD = '#d97706';

export function IsolatedIdeasPage() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const { ideas, setIdeas, isLoading, error, refreshIdeas } = useIdeas(null);
  const { deleteIdea } = useDeleteIdea();
  const { updateIdea } = useUpdateIdea();
  const { categories } = useCategories();
  const { sheets, refreshSheets } = useSheets();

  const [books, setBooks] = useState<BookResponse[]>([]);
  const [isExplorerOpen, setIsExplorerOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedIdea, setSelectedIdea] = useState<IdeaResponse | null>(null);
  const [ideaToAttach, setIdeaToAttach] = useState<IdeaResponse | null>(null);

  const {
    selectedBookId,
    setSelectedBookId,
    selectedCategoryId,
    setSelectedCategoryId,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    cardsBySheet,
    filteredFreeIdeas,
  } = useIdeasFilters({ ideas, sheets, books });

  useEffect(() => {
    offlineBookService
      .getAll()
      .then((list) => setBooks(list ?? []))
      .catch((err) => console.error('Erreur de chargement des romans :', err));
  }, []);

  useDataChanged(() => {
    void refreshIdeas();
    void refreshSheets();
    offlineBookService
      .getAll()
      .then((list) => setBooks(list ?? []))
      .catch(() => {});
  });

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c] as const)), [categories]);

  const activeFilters =
    (selectedBookId !== 'all' ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0);

  const openEditor = (idea: IdeaResponse | null) => {
    setSelectedIdea(idea);
    setIsModalOpen(true);
  };

  const handleDeleteIdea = async (ideaId: number, e: MouseEvent) => {
    e.stopPropagation();
    const ok = await confirm({
      title: 'Supprimer cette note libre ?',
      message: 'Cette action est irréversible.',
      tone: 'danger',
    });
    if (!ok) return;

    if (await deleteIdea(ideaId)) {
      setIdeas(ideas.filter((i) => i.id !== ideaId));
      await refreshIdeas();
      notifyDataChanged('isolated-ideas');
      toast.success('Note libre supprimée');
    } else {
      toast.error('Impossible de supprimer la note libre.');
    }
  };

  /** Écriture directe dans une carte : « @Fiche » devient une vraie mention à l'enregistrement. */
  const handleDirectSave = async (ideaId: number, patch: IdeaDirectPatch) => {
    const idea = ideas.find((i) => i.id === ideaId);
    if (!idea) return;

    const saved = await updateIdea(ideaId, {
      name: patch.name,
      description: formatTextAsHtml(patch.description, sheets),
      categoryId: idea.categoryId,
      bookId: idea.bookId ?? null,
      status: patch.status ?? idea.status,
      sortOrder: idea.sortOrder,
    });
    if (!saved) {
      toast.error('Impossible d’enregistrer la note.');
      throw new Error('save-failed');
    }
    await refreshIdeas();
    notifyDataChanged('isolated-ideas');
  };

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#1c1411]">
        <p className="animate-pulse font-serif text-lg italic text-amber-200/60">Dévidage des brins…</p>
      </div>
    );
  }

  if (error) return null;

  return (
    <div className={`relative flex min-h-dvh bg-[#1c1411] text-[#fcf9f2] ${LOOM_WEAVE}`}>
      <SheetExplorer isOpen={isExplorerOpen} onClose={() => setIsExplorerOpen(false)} currentSheetId={null} />

      <div className="min-w-0 flex-1">
        {/* Lisière : un fil par catégorie, comme les bords colorés d'un tissu */}
        <div aria-hidden="true" className="flex h-1.5">
          {(categories.length > 0 ? categories : [{ id: 0, color: FALLBACK_THREAD }]).map((cat) => (
            <span key={cat.id} className="flex-1" style={{ backgroundColor: cat.color || FALLBACK_THREAD }} />
          ))}
        </div>

        <div className="mx-auto max-w-6xl px-3 pb-[max(2rem,env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-8">
          <header className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 border-b border-amber-900/30 pb-4">
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/60">
                Métier à tisser · Réserve de brins
              </p>
              <h1 className="flex items-center gap-2.5 font-display text-2xl font-bold text-amber-100 sm:text-3xl">
                <IconLayers className="size-6 shrink-0 text-amber-500 sm:size-7" aria-hidden="true" />
                Notes libres
              </h1>
              <p className="mt-0.5 font-sans text-xs text-amber-200/55">
                {plural(filteredFreeIdeas.length, 'brin prêt', 'brins prêts')} à être tissé{filteredFreeIdeas.length > 1 ? 's' : ''} dans une fiche
              </p>
            </div>

            <div className="flex items-center gap-1.5 font-sans">
              <ActionButton icon={IconBack} label="Toile des fiches" onClick={() => navigate('/ideas')} />
              <ActionButton
                icon={IconOpen}
                label="Explorateur"
                tone={isExplorerOpen ? 'active' : 'secondary'}
                aria-pressed={isExplorerOpen}
                onClick={() => setIsExplorerOpen((v) => !v)}
              />
              <ActionButton icon={IconAdd} label="Nouvelle note" tone="primary" onClick={() => openEditor(null)} />
            </div>
          </header>

          {/* Peigne : recherche, filtres et fils */}
          <section
            aria-label="Filtres"
            className="mb-5 space-y-3 rounded-2xl border border-amber-900/30 bg-neutral-950/70 p-3 font-sans backdrop-blur-xs sm:p-4"
          >
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <IconSearch
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-amber-200/40"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher un brin…"
                  aria-label="Rechercher une note"
                  className={`${FIELD} pl-9 font-sans`}
                />
              </div>
              <ActionButton
                icon={IconFilters}
                label="Filtres"
                tone={showFilters || activeFilters > 0 ? 'accent' : 'secondary'}
                aria-expanded={showFilters}
                className="lg:hidden"
                suffix={activeFilters > 0 ? <span className="tabular-nums">({activeFilters})</span> : null}
                onClick={() => setShowFilters((v) => !v)}
              />
            </div>

            <div className={`gap-2 sm:grid-cols-2 lg:grid-cols-2 ${showFilters ? 'grid' : 'hidden lg:grid'}`}>
              <select
                value={selectedBookId === 'all' ? 'all' : selectedBookId === null ? 'none' : String(selectedBookId)}
                onChange={(e) => {
                  const v = e.target.value;
                  setSelectedBookId(v === 'all' ? 'all' : v === 'none' ? null : Number(v));
                }}
                aria-label="Filtrer par roman"
                className={`${FIELD} cursor-pointer font-sans`}
              >
                <option value="all">Tous les romans</option>
                <option value="none">Sans roman</option>
                {books.map((book) => (
                  <option key={book.id} value={String(book.id)}>
                    {book.title}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as IdeaStatus | 'all')}
                aria-label="Filtrer par avancement"
                className={`${FIELD} cursor-pointer font-sans`}
              >
                <option value="all">Tous les avancements</option>
                <option value="draft">Brins bruts</option>
                <option value="in-progress">En cours de tissage</option>
                <option value="integrated">Tissées</option>
              </select>
            </div>

            {categories.length > 0 && (
              <div
                className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
                role="group"
                aria-label="Filtrer par fil"
              >
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId('all')}
                  aria-pressed={selectedCategoryId === 'all'}
                  className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center rounded-full border px-3 text-xs transition ${
                    selectedCategoryId === 'all'
                      ? 'border-amber-500 bg-amber-900/50 text-amber-50'
                      : 'border-amber-900/35 bg-neutral-900/70 text-amber-200/70 hover:bg-neutral-800'
                  }`}
                >
                  Tous les fils
                </button>
                {categories.map((cat) => {
                  const active = selectedCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(active ? 'all' : cat.id)}
                      aria-pressed={active}
                      className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs transition ${
                        active
                          ? 'border-amber-500 bg-amber-900/50 text-amber-50'
                          : 'border-amber-900/35 bg-neutral-900/70 text-amber-200/70 hover:bg-neutral-800'
                      }`}
                    >
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: cat.color || FALLBACK_THREAD }} aria-hidden="true" />
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {ideaToAttach && (
            <div className="mb-5">
              <AttachToSheetPanel
                idea={ideaToAttach}
                sheets={sheets}
                categories={categories}
                books={books}
                cardsBySheet={cardsBySheet}
                onClose={() => setIdeaToAttach(null)}
                onAttached={async () => {
                  await Promise.all([refreshIdeas(), refreshSheets()]);
                  notifyDataChanged('isolated-ideas');
                }}
              />
            </div>
          )}

          {filteredFreeIdeas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-amber-900/35 bg-neutral-950/60 p-8 text-center sm:p-12">
              <IconIdea className="mx-auto mb-3 size-8 text-amber-500/60" aria-hidden="true" />
              <p className="mb-4 font-serif text-amber-200/65">
                Aucun brin ne correspond à vos filtres. Le métier attend votre prochaine idée.
              </p>
              <ActionButton icon={IconAdd} label="Nouvelle note" tone="primary" labels="always" onClick={() => openEditor(null)} />
            </div>
          ) : (
            // Colonnes « tissu » : chaque carte garde sa hauteur, sans trous entre les rangées.
            <div className="columns-1 gap-4 sm:columns-2 xl:columns-3">
              {filteredFreeIdeas.map((idea) => {
                const category = idea.categoryId != null ? categoryById.get(idea.categoryId) : undefined;
                return (
                  <div key={idea.id} className="mb-4 break-inside-avoid">
                    <IdeaCard
                      idea={idea}
                      sheets={sheets}
                      color={category?.color || FALLBACK_THREAD}
                      categoryName={category?.name}
                      onEdit={openEditor}
                      onDelete={(id, e) => void handleDeleteIdea(id, e)}
                      onVersions={(item) => navigate(`/ideas/${item.id}/versions`)}
                      onAttach={setIdeaToAttach}
                      onDirectSave={handleDirectSave}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <IdeaModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        bookId={selectedBookId !== 'all' ? selectedBookId : null}
        ideaToEdit={selectedIdea}
        defaultCategoryId={selectedCategoryId !== 'all' ? selectedCategoryId : null}
        sheets={sheets}
        onSuccess={async () => {
          await refreshIdeas();
          notifyDataChanged('isolated-ideas');
        }}
      />
    </div>
  );
}

export default IsolatedIdeasPage;