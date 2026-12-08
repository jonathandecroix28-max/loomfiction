import type { ChapterResponse } from '../../../types/chapter';
import type { Arc } from '../../../types/arc';
import { DrawerHeader, DrawerShell } from '../../../components/Drawer';

interface Props {
  arc: Arc;
  chapters: ChapterResponse[];
  allArcs: Arc[];
  onToggle: (chapterId: number, included: boolean) => void;
  onClose: () => void;
}

export function ChapterPicker({ arc, chapters, allArcs, onToggle, onClose }: Props) {
  const sorted = [...chapters].sort((a, b) => a.chapter_number - b.chapter_number);

  return (
    <DrawerShell label="Chapitres de l’arc" side="right" size="sm">
      <DrawerHeader
        title={`Chapitres de « ${arc.name} »`}
        subtitle={`${arc.chapterIds.length} sur ${sorted.length} cochés`}
        closeLabel="Fermer la sélection de chapitres"
        onClose={onClose}
      />
      <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] font-sans">
        {sorted.length === 0 && (
          <li className="py-6 text-center font-serif text-xs italic text-amber-200/50">Aucun chapitre dans ce roman pour l’instant.</li>
        )}
        {sorted.map((chapter) => {
          const included = arc.chapterIds.includes(chapter.id);
          const others = allArcs.filter((a) => a.id !== arc.id && a.chapterIds.includes(chapter.id));
          return (
            <li key={chapter.id}>
              <label
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition ${
                  included ? 'border-amber-600/60 bg-amber-950/50' : 'border-amber-900/30 bg-neutral-900/70 hover:bg-neutral-900'
                }`}
              >
                <input
                  type="checkbox"
                  checked={included}
                  onChange={(e) => onToggle(chapter.id, e.target.checked)}
                  className="size-5 shrink-0 accent-amber-500"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-serif text-sm text-amber-100">
                    {chapter.chapter_number}. {chapter.title}
                  </span>
                  {others.length > 0 && (
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-200/50">
                      aussi :
                      {others.map((o) => (
                        <span key={o.id} className="inline-flex items-center gap-1">
                          <span className="size-2 rounded-full" style={{ backgroundColor: o.color }} aria-hidden="true" />
                          {o.name}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </DrawerShell>
  );
}