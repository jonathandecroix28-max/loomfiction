import { memo } from 'react';
import type { ImportedChapter } from '../../services/import';
import { IconUp } from '../icons';

type Props = {
  chapter: ImportedChapter;
  index: number;
  onRename: (id: string, title: string) => void;
  onMergeUp: (id: string) => void;
  onRemove: (id: string) => void;
};

const btn =
  'px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed';

export const ImportChapterRow = memo(function ImportChapterRow({ chapter, index, onRename, onMergeUp, onRemove }: Props) {
  const short = chapter.words < 50;

  return (
    <li className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center">
      <span className="w-8 shrink-0 text-xs text-amber-200/40">{index + 1}</span>
      <input
        value={chapter.title}
        onChange={(event) => onRename(chapter.id, event.target.value)}
        aria-label={`Titre du chapitre ${index + 1}`}
        className="min-w-0 flex-1 rounded-lg border border-amber-900/30 bg-neutral-900 px-3 py-2 text-sm text-amber-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
      />
      <span className={`shrink-0 text-xs ${short ? 'text-amber-400' : 'text-amber-200/50'}`}>
        {chapter.words.toLocaleString('fr-FR')} mots{short ? ' · très court' : ''}
      </span>
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => onMergeUp(chapter.id)}
          className={`${btn} border-amber-900/30 bg-neutral-900 text-amber-200 hover:border-amber-700/60`}
        >
          <span className="inline-flex items-center gap-1">
            Fusionner <IconUp className="size-3.5" aria-hidden="true" />
          </span>
        </button>
        <button
          type="button"
          onClick={() => onRemove(chapter.id)}
          className={`${btn} border-red-900/40 bg-red-950/60 text-red-200 hover:bg-red-900/70`}
        >
          Supprimer
        </button>
      </div>
    </li>
  );
});