import { useState } from 'react';
import type { ExportBook } from '../../../services/exportService';
import { fieldClass, smallBtn } from '../../../utils/export/exportStyles';
import { readingTime } from '../../../utils/export/exportMetrics';
import { plural } from '../../../utils/export/text';

type Props = {
  book: ExportBook | null;
  loading: boolean;
  selected: Set<number>;
  count: number;
  totalWords: number;
  onToggle: (i: number) => void;
  onAll: () => void;
  onNone: () => void;
};

const FILTER_FROM = 8; 

export function ChapterList({ book, loading, selected, count, totalWords, onToggle, onAll, onNone }: Props) {
  const [filter, setFilter] = useState('');
  const chapters = book?.chapters ?? [];
  const total = chapters.length;
  const hasChapters = total > 0;
  const query = filter.trim().toLowerCase();

  const rows = chapters
    .map((chapter, index) => ({ chapter, index }))
    .filter(({ chapter }) => !query || `${chapter.number} ${chapter.title}`.toLowerCase().includes(query));

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {total >= FILTER_FROM && (
          <>
            <label htmlFor="export-chapter-filter" className="sr-only">
              Filtrer les chapitres
            </label>
            <input
              id="export-chapter-filter"
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filtrer les chapitres…"
              className={`${fieldClass} min-w-0 flex-1 py-1.5 text-xs`}
            />
          </>
        )}
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={onAll} disabled={!hasChapters} className={smallBtn}>
            Tous
          </button>
          <button type="button" onClick={onNone} disabled={!hasChapters} className={smallBtn}>
            Aucun
          </button>
        </div>
      </div>

      {loading ? (
        <p className="py-4 font-sans text-sm text-amber-200/55">Chargement des chapitres...</p>
      ) : !hasChapters ? (
        <p className="py-4 font-sans text-sm text-amber-200/55">Ce roman ne contient aucun chapitre.</p>
      ) : rows.length === 0 ? (
        <p className="py-4 font-sans text-sm text-amber-200/55">Aucun chapitre ne correspond à « {filter.trim()} ».</p>
      ) : (
        <ul className="max-h-[min(24rem,50vh)] divide-y divide-amber-900/15 overflow-y-auto rounded-xl border border-amber-900/25">
          {rows.map(({ chapter, index }) => {
            const checked = selected.has(index);
            return (
              <li key={`${chapter.number}-${index}`}>
                <label
                  className={`flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 font-sans text-sm transition-colors ${
                    checked ? 'bg-amber-900/20 text-amber-100' : 'text-amber-200/80 hover:bg-neutral-900/60'
                  }`}
                >
                  <input type="checkbox" checked={checked} onChange={() => onToggle(index)} className="size-4 shrink-0" />
                  <span className="w-7 shrink-0 text-right tabular-nums text-amber-200/45">{chapter.number}.</span>
                  <span className="min-w-0 flex-1 truncate">{chapter.title}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}

      {hasChapters && (
        <div className="space-y-1.5 font-sans">
          <div
            className="h-1.5 overflow-hidden rounded-full bg-neutral-900"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={count}
            aria-label="Chapitres sélectionnés"
          >
            <div className="h-full rounded-full bg-amber-600 transition-[width] duration-300" style={{ width: `${(count / total) * 100}%` }} />
          </div>
          <p className="text-xs text-amber-200/60">
            {count} {plural(count, 'chapitre')} {plural(count, 'sélectionné')} sur {total} · {totalWords.toLocaleString('fr-FR')} mots
            {count > 0 ? ` · ≈ ${readingTime(totalWords)} de lecture` : ''}
          </p>
        </div>
      )}
    </>
  );
}