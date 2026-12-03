import { useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EXPORT_FORMATS } from '../services/exportService';
import { useExportBooks } from '../hooks/export/useExportBooks';
import { useExportBook } from '../hooks/export/useExportBook';
import { useChapterSelection } from '../hooks/export/useChapterSelection';
import { useExportPreview } from '../hooks/export/useExportPreview';
import { useExportActions } from '../hooks/export/useExportActions';
import { useStoredAuthor } from '../hooks/export/useStoredAuthor';
import { useExportPrefs } from '../hooks/export/useExportPrefs';
import { BookPicker } from '../components/export/lists/BookPicker';
import { ChapterList } from '../components/export/lists/ChapterList';
import { FormatPicker } from '../components/export/FormatPicker';
import { ExportOptions } from '../components/export/options/ExportOptions';
import { ExportActions } from '../components/export/options/ExportActions';
import { exportButtonLabel } from '../utils/export/exportButtonLabel';
import { ExportSummary } from '../components/export/ExportSummary';
import { StepCard } from '../components/export/StepCard';
import { StatusBanner } from '../components/export/StatusBanner';
import { ExportPreview } from '../components/export/preview/ExportPreview';
import { FullscreenPreview } from '../components/export/preview/FullscreenPreview';
import { PreviewControls } from '../components/export/preview/PreviewControls';
import { MoreChaptersButton } from '../components/export/MoreChaptersButton';
import { primaryBtn, secondaryBtn } from '../utils/export/exportStyles';
import { IconBooks } from '../components/icons';
import '../components/diff/diff.css';

export function ExportPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const bookId = Number(searchParams.get('book')) || null;

  const { books, loading: booksLoading, error: booksError } = useExportBooks();
  const { book, loading: bookLoading, error: bookError } = useExportBook(bookId);
  const selection = useChapterSelection(book);

  // Format et options sont mémorisés d'une visite à l'autre.
  const [prefs, setPref] = useExportPrefs();
  const { format, titlePage, chapterNumbers, spacedParagraphs } = prefs;
  const options = useMemo(
    () => ({ titlePage, chapterNumbers, spacedParagraphs }),
    [titlePage, chapterNumbers, spacedParagraphs],
  );
  const { author, setAuthor, remember } = useStoredAuthor();

  useEffect(() => {
    if (!bookId && books.length > 0) setSearchParams({ book: String(books[0].id) }, { replace: true });
  }, [bookId, books, setSearchParams]);

  const canAct = !!book && selection.chapters.length > 0 && !bookLoading;
  const preview = useExportPreview({ book, chapters: selection.chapters, author, options });
  const actions = useExportActions({ book, chapters: selection.chapters, author, remember, format, options, canAct });

  const formatLabel = EXPORT_FORMATS.find((f) => f.key === format)?.label;
  const status = bookError ? ({ type: 'error', text: bookError } as const) : actions.status;
  const exportBusy = actions.busy || actions.copying;

  // Ctrl / ⌘ + Entrée : lancer l'export.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && canAct && !exportBusy) {
        event.preventDefault();
        actions.doExport();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canAct, exportBusy, actions]);

  const previewControls = (
    <PreviewControls dark={preview.dark} onSmaller={preview.smaller} onBigger={preview.bigger} onToggleDark={preview.toggleDark} />
  );
  const moreButton = <MoreChaptersButton hidden={preview.hidden} onClick={preview.showMore} />;

  return (
    <div className="loom grow overflow-x-hidden bg-[var(--c-page)] font-serif text-[var(--c-ink)]">
      <div className="mx-auto max-w-7xl space-y-4 px-3 py-4 pb-28 sm:space-y-6 sm:px-6 sm:py-8 lg:pb-8">
        <header>
          <p className="font-sans text-[11px] uppercase tracking-[0.28em] text-amber-200/50">Exportation</p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-amber-100 sm:text-4xl">Exporter un roman</h1>
          <p className="mt-1.5 max-w-2xl font-sans text-sm text-amber-200/60">
            Choisis le roman, les chapitres à inclure, le format et les options. L’aperçu se met à jour au fil de tes choix.
          </p>
        </header>

        {booksLoading ? (
          <div className="ld-sheet ld-sheet-neutral p-6 font-sans text-amber-200/60">Chargement de tes romans...</div>
        ) : booksError ? (
          <div className="rounded-2xl border border-red-900/30 bg-red-950/20 p-6 font-sans text-red-200">{booksError}</div>
        ) : books.length === 0 ? (
          <div className="ld-sheet ld-sheet-neutral space-y-4 px-6 py-12 text-center">
            <div className="flex justify-center text-amber-500">
              <IconBooks className="size-10" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-amber-100 sm:text-2xl">Aucun roman à exporter</h2>
            <p className="mx-auto max-w-md font-sans text-sm text-amber-200/60">
              Crée un roman et écris au moins un chapitre : il apparaîtra ici, prêt à être exporté en Word, PDF, EPUB…
            </p>
            <Link to="/books" className={`${primaryBtn} inline-flex`}>
              Aller à mes romans
            </Link>
          </div>
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-6">
            <div className="space-y-4">
              <StepCard step={1} title="Roman">
                <BookPicker books={books} value={bookId} onChange={(id) => setSearchParams({ book: id })} />
              </StepCard>

              <StepCard step={2} title="Chapitres" hint="Coche ce qui doit apparaître dans l’export.">
                <ChapterList
                  key={bookId ?? 'none'}
                  book={book}
                  loading={bookLoading}
                  selected={selection.selected}
                  count={selection.chapters.length}
                  totalWords={selection.totalWords}
                  onToggle={selection.toggle}
                  onAll={selection.selectAll}
                  onNone={selection.selectNone}
                />
              </StepCard>

              <StepCard step={3} title="Format et options" hint="Tes choix sont mémorisés pour la prochaine fois.">
                <FormatPicker value={format} onChange={(value) => setPref('format', value)} />
                <ExportOptions
                  author={author}
                  onAuthor={setAuthor}
                  titlePage={titlePage}
                  onTitlePage={(value) => setPref('titlePage', value)}
                  chapterNumbers={chapterNumbers}
                  onChapterNumbers={(value) => setPref('chapterNumbers', value)}
                  spacedParagraphs={spacedParagraphs}
                  onSpacedParagraphs={(value) => setPref('spacedParagraphs', value)}
                />
              </StepCard>

              <StepCard step={4} title="Exporter" hint="Ctrl + Entrée lance l’export.">
                <ExportSummary
                  chapterCount={selection.chapters.length}
                  totalChapters={book?.chapters.length ?? 0}
                  totalWords={selection.totalWords}
                  formatLabel={formatLabel}
                  author={author}
                  titlePage={titlePage}
                  chapterNumbers={chapterNumbers}
                  spacedParagraphs={spacedParagraphs}
                />
                <ExportActions
                  status={status}
                  busy={actions.busy}
                  copying={actions.copying}
                  progress={actions.progress}
                  canAct={canAct}
                  formatLabel={formatLabel}
                  showSelectHint={!canAct && !bookLoading && !!book && book.chapters.length > 0}
                  onExport={actions.doExport}
                  onCopy={actions.doCopy}
                />
              </StepCard>
            </div>

            <ExportPreview
              show={preview.show}
              html={preview.html}
              canAct={canAct}
              fullscreen={preview.fullscreen}
              hasBook={!!book}
              bookLoading={bookLoading}
              hasSelection={selection.chapters.length > 0}
              controls={previewControls}
              moreButton={moreButton}
              onToggle={preview.toggleShow}
              onFullscreen={preview.openFullscreen}
            />
          </div>
        )}
      </div>

      {/* Petits écrans : l'action principale reste à portée de pouce, au-dessus de la barre de navigation. */}
      {books.length > 0 && !booksLoading && (
        <div className="fixed inset-x-0 bottom-[var(--nav-bottom,0px)] z-30 space-y-2 border-t border-amber-900/40 bg-[var(--c-surface)] px-3 py-2.5 lg:hidden">
          {status && <StatusBanner status={status} />}
          <div className="flex gap-2">
            <button type="button" onClick={preview.openFullscreen} disabled={!canAct} className={`${secondaryBtn} px-4 py-3`}>
              Aperçu
            </button>
            <button type="button" onClick={actions.doExport} disabled={!canAct || exportBusy} className={`${primaryBtn} min-w-0 flex-1 truncate`}>
              {exportButtonLabel(actions.busy, actions.progress, formatLabel)}
            </button>
          </div>
        </div>
      )}

      {preview.fullscreen && (
        <FullscreenPreview
          title={book?.title}
          html={preview.html}
          controls={previewControls}
          footer={moreButton}
          onClose={preview.closeFullscreen}
        />
      )}
    </div>
  );
}

export default ExportPage;