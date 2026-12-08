import { useMemo, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ACCEPT } from '../services/import';
import { useBookImport } from '../hooks/import/useBookImport';
import { ImportChapterRow } from '../components/import/ImportChapterRow';
import { IconBack, IconBooks } from '../components/icons';

const card = 'rounded-3xl border border-amber-900/25 bg-neutral-950/55 p-5 shadow-xl space-y-4';
const label = 'block text-xs uppercase tracking-[0.22em] text-amber-200/40 mb-2';
const field =
  'w-full rounded-xl border border-amber-900/30 bg-neutral-900 px-4 py-2.5 text-amber-100 placeholder:text-amber-200/30 focus:outline-none focus:ring-1 focus:ring-amber-500';
const primary =
  'px-5 py-3 rounded-xl bg-amber-700 hover:bg-amber-600 text-amber-50 text-sm font-medium transition-colors shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const secondary =
  'px-5 py-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-amber-900/30 text-amber-200 text-sm font-medium transition-colors cursor-pointer';

export function ImportPage() {
  const navigate = useNavigate();
  const imp = useBookImport();
  const [dragging, setDragging] = useState(false);

  const totalWords = useMemo(
    () => imp.book?.chapters.reduce((sum, chapter) => sum + chapter.words, 0) ?? 0,
    [imp.book]
  );
  const percent = imp.progress ? Math.round((imp.progress.done / imp.progress.total) * 100) : 0;

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void imp.start(file);
  };

  return (
    <div className="min-h-screen bg-[#1c1411] text-[#fcf9f2] font-serif">
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <header>
          <button
            onClick={() => navigate(-1)}
            className="mb-2 flex items-center gap-1 font-sans text-sm text-amber-200/60 transition-colors hover:text-amber-100 cursor-pointer"
          >
            <IconBack className="size-4" aria-hidden="true" /> Retour
          </button>
          <h1 className="text-3xl font-bold text-amber-100">Importer un livre</h1>
          <p className="mt-1 text-sm text-amber-200/50">
            Le livre est lu et enregistré sur cet appareil, rien n’est envoyé nulle part.
          </p>
        </header>

        {imp.error && (
          <div role="alert" className="rounded-xl border border-red-900/40 bg-red-950/30 px-4 py-3 text-sm text-red-200">
            {imp.error}
          </div>
        )}

        {imp.phase === 'idle' && (
          <label
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`${card} flex cursor-pointer flex-col items-center justify-center gap-2 border-dashed py-16 text-center transition ${
              dragging ? 'border-amber-500 bg-amber-950/30' : ''
            }`}
          >
            <IconBooks className="size-10" aria-hidden="true" />
            <span className="text-amber-100">Glisse un fichier EPUB ici ou touche pour en choisir un</span>
            <span className="text-xs text-amber-200/40">EPUB · 100 Mo maximum</span>
            <input
              type="file"
              accept={ACCEPT}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = ''; // permet de re-choisir le même fichier
                if (file) void imp.start(file);
              }}
            />
          </label>
        )}

        {(imp.phase === 'parsing' || imp.phase === 'saving') && (
          <section className={card} aria-live="polite">
            <p className="text-amber-100">
              {imp.phase === 'parsing' ? 'Analyse du livre…' : 'Enregistrement des chapitres…'}
            </p>
            <div className="h-2 overflow-hidden rounded-full bg-amber-900/30">
              <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${percent}%` }} />
            </div>
          </section>
        )}

        {imp.phase === 'review' && imp.book && (
          <>
            <section className={card}>
              <div>
                <label htmlFor="import-title" className={label}>Titre</label>
                <input id="import-title" value={imp.book.title} onChange={(e) => imp.setMeta({ title: e.target.value })} className={field} />
              </div>
              <div>
                <label htmlFor="import-author" className={label}>Auteur</label>
                <input id="import-author" value={imp.book.author ?? ''} onChange={(e) => imp.setMeta({ author: e.target.value })} className={field} />
              </div>
            </section>

            <section className={card}>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <span className={label}>Chapitres détectés</span>
                  <p className="text-xs text-amber-200/50">
                    Vérifie le découpage : supprime les pages inutiles (copyright, remerciements…) et fusionne les morceaux d’un même chapitre.
                  </p>
                </div>
                <span className="shrink-0 text-xs text-amber-200/50">
                  {imp.book.chapters.length} chapitres · {totalWords.toLocaleString('fr-FR')} mots
                </span>
              </div>

              <ul className="max-h-[55vh] divide-y divide-amber-900/10 overflow-y-auto rounded-xl border border-amber-900/20">
                {imp.book.chapters.map((chapter, index) => (
                  <ImportChapterRow
                    key={chapter.id}
                    chapter={chapter}
                    index={index}
                    onRename={imp.rename}
                    onMergeUp={imp.mergeUp}
                    onRemove={imp.remove}
                  />
                ))}
              </ul>
            </section>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button onClick={() => void imp.save()} disabled={imp.book.chapters.length === 0} className={primary}>
                Enregistrer dans ma bibliothèque
              </button>
              <button onClick={imp.reset} className={secondary}>Annuler</button>
            </div>
          </>
        )}

        {imp.phase === 'done' && (
          <section className={card}>
            <p className="text-emerald-300">Livre importé.</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <button onClick={() => navigate(`/books/${imp.savedBookId}`)} className={primary}>Ouvrir le livre</button>
              <button onClick={imp.reset} className={secondary}>Importer un autre livre</button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default ImportPage;