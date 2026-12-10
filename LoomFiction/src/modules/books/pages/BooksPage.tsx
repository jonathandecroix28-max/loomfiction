import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useBooks } from '../hooks/useBooks';
import { useDeleteBook } from '../hooks/useDeleteBook';
import { useChapterCounts } from '../hooks/useChapterCounts';
import { useArcCounts } from '../hooks/useArcCounts';
import { BookCard } from '../components/BookCard';
import { BookModal } from '../components/BookModal';
import { BookConstellation } from '../components/BookConstellation';
import { ImportBookButton } from '../components/ImportBookButton';
import { offlineArcService } from '../../../services/offlineArcService';
import { useConfirm, useToast } from '../../../components/feedback/FeedbackProvider';
import { IconAdd, IconLayers, IconList } from '../../../components/icons';
import { ActionButton } from '../../../components/ActionButton';
import { PageMessage } from '../components/layout/PageShell';

type ViewMode = 'graph' | 'list';
const VIEW_KEY = 'loomfiction:books-view';

function readView(): ViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'graph';
  } catch {
    return 'graph';
  }
}

export function BooksPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [view, setView] = useState<ViewMode>(readView);

  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const { books, isLoading, error, setBooks } = useBooks();
  const { deleteBook } = useDeleteBook();
  const chapterCountOf = useChapterCounts(books);
  const arcCountOf = useArcCounts();
  const confirm = useConfirm();
  const toast = useToast();

  // Raccourci « Nouveau livre » de la PWA (/books?action=new) : on ouvre la fenêtre, puis on nettoie l'URL.
  if (searchParams.get('action') === 'new' && !isModalOpen) {
    setIsModalOpen(true);
  }

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const changeView = (next: ViewMode) => {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // stockage indisponible : le choix vaut pour cette session seulement
    }
  };

  const handleDeleteBook = async (bookId: number) => {
    const title = books.find((b) => b.id === bookId)?.title;
    const ok = await confirm({
      title: title ? `Supprimer « ${title} » ?` : 'Supprimer ce livre ?',
      message: 'Le livre, tous ses chapitres et ses arcs seront supprimés. Cette action est irréversible.',
      tone: 'danger',
    });
    if (!ok) return;

    const updatedBooks = await deleteBook(bookId);
    if (updatedBooks) {
      await offlineArcService.removeByBook(bookId).catch((err) => console.error('Erreur nettoyage des arcs :', err));
      setBooks(updatedBooks);
      toast.success('Livre supprimé');
    } else {
      toast.error('Erreur lors de la suppression du livre.');
    }
  };

  if (isLoading && books.length === 0) return <PageMessage>Ouverture de la bibliothèque…</PageMessage>;
  if (error && books.length === 0) return <PageMessage tone="error">{error}</PageMessage>;

  return (
    <div className="relative flex h-[calc(100dvh-var(--nav-top,0px)-var(--nav-bottom,0px))] w-full flex-col overflow-hidden bg-[#1c1411] font-serif text-[#fcf9f2]">
      <header className="z-20 shrink-0 border-b border-amber-900/35 bg-neutral-950/90 px-3 py-2 backdrop-blur-xs sm:px-6 sm:py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/60">
              Métier à tisser · Bibliothèque · {books.length} {books.length > 1 ? 'romans' : 'roman'}
            </p>
            <h1 className="truncate font-display text-lg font-bold text-amber-100 sm:text-xl">Votre Bibliothèque</h1>
          </div>

          <div className="flex items-center gap-1.5 font-sans">
            <ActionButton
              icon={IconLayers}
              label="Toile"
              tone={view === 'graph' ? 'active' : 'secondary'}
              aria-pressed={view === 'graph'}
              onClick={() => changeView('graph')}
            />
            <ActionButton
              icon={IconList}
              label="Liste"
              tone={view === 'list' ? 'active' : 'secondary'}
              aria-pressed={view === 'list'}
              onClick={() => changeView('list')}
            />
            <ImportBookButton size="sm" />
            <ActionButton icon={IconAdd} label="Nouveau roman" tone="primary" onClick={() => setIsModalOpen(true)} />
          </div>
        </div>
      </header>

      {view === 'graph' ? (
        <div className="relative flex min-h-0 flex-1">
          <BookConstellation
            books={books}
            chapterCountOf={chapterCountOf}
            arcCountOf={arcCountOf}
            onOpen={(bookId) => navigate(`/books/${bookId}`)}
            onCreate={() => setIsModalOpen(true)}
          />
          <p className="pointer-events-none absolute bottom-3 left-3 max-w-[60%] font-sans text-[11px] text-amber-200/45">
            Cliquez sur un roman pour ouvrir son graphe d’arcs. Glissez pour déplacer, molette ou pincement pour zoomer.
          </p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6">
          {books.length === 0 ? (
            <div className="mx-auto max-w-md rounded-3xl border border-dashed border-amber-900/30 bg-neutral-950/50 px-6 py-14 text-center">
              <p className="mb-2 font-serif text-xl text-amber-200/65">Votre bibliothèque est vide.</p>
              <p className="mb-6 font-sans text-xs text-amber-200/40">Posez votre première pierre narrative dès aujourd'hui.</p>
              <ActionButton icon={IconAdd} label="Créer mon premier roman" tone="primary" labels="always" onClick={() => setIsModalOpen(true)} />
            </div>
          ) : (
            <ul className="mx-auto grid max-w-6xl grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {books.map((book) => (
                <li key={book.id} className="min-w-0">
                  <BookCard
                    book={book}
                    chapterCount={chapterCountOf(book)}
                    onSelect={(bookId) => navigate(`/books/${bookId}`)}
                    onDelete={handleDeleteBook}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <BookModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onBookCreated={(newBooksList) => setBooks(newBooksList)}
      />
    </div>
  );
}

export default BooksPage;