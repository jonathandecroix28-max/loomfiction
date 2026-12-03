import { estimatePages, readingTime } from '../../utils/export/exportMetrics';
import { plural } from '../../utils/export/text';

type Props = {
  chapterCount: number;
  totalChapters: number;
  totalWords: number;
  formatLabel?: string;
  author: string;
  titlePage: boolean;
  chapterNumbers: boolean;
  spacedParagraphs: boolean;
};

export function ExportSummary({
  chapterCount,
  totalChapters,
  totalWords,
  formatLabel,
  author,
  titlePage,
  chapterNumbers,
  spacedParagraphs,
}: Props) {
  const empty = chapterCount === 0;
  const chips = [
    titlePage && 'Page de titre',
    chapterNumbers && 'Numéros de chapitre',
    spacedParagraphs ? 'Paragraphes espacés' : 'Retrait de première ligne',
  ].filter(Boolean) as string[];

  return (
    <div className="rounded-xl border border-amber-900/30 bg-neutral-950/60 p-3.5 font-sans">
      <p className="text-[11px] uppercase tracking-[0.22em] text-amber-200/55">Récapitulatif</p>

      {empty ? (
        <p className="mt-1.5 text-sm text-amber-200/60">Aucun chapitre sélectionné.</p>
      ) : (
        <>
          <p className="mt-1.5 text-sm text-amber-100">
            {chapterCount} {plural(chapterCount, 'chapitre')} sur {totalChapters}
            {formatLabel ? ` en ${formatLabel}` : ''}
            {author.trim() ? ` · par ${author.trim()}` : ''}
          </p>
          <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-neutral-900/70 px-2 py-2">
              <dt className="text-[10px] uppercase tracking-widest text-amber-200/45">Mots</dt>
              <dd className="text-sm font-semibold text-amber-100">{totalWords.toLocaleString('fr-FR')}</dd>
            </div>
            <div className="rounded-lg bg-neutral-900/70 px-2 py-2">
              <dt className="text-[10px] uppercase tracking-widest text-amber-200/45">Pages ≈</dt>
              <dd className="text-sm font-semibold text-amber-100">{estimatePages(totalWords)}</dd>
            </div>
            <div className="rounded-lg bg-neutral-900/70 px-2 py-2">
              <dt className="text-[10px] uppercase tracking-widest text-amber-200/45">Lecture</dt>
              <dd className="text-sm font-semibold text-amber-100">{readingTime(totalWords)}</dd>
            </div>
          </dl>
          <ul className="mt-2.5 flex flex-wrap gap-1.5">
            {chips.map((chip) => (
              <li
                key={chip}
                className="rounded-full border border-amber-900/40 bg-neutral-900 px-2.5 py-0.5 text-[11px] text-amber-200/80"
              >
                {chip}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}