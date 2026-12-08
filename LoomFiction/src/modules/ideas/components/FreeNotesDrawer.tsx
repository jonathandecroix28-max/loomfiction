import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { IdeaStatus } from '../../../types/idea';
import type { SheetResponse } from '../../../types/sheet';
import { IconAdd, IconAttach, IconDelete, IconExternal, IconSave } from '../../../components/icons';
import type { FreeIdea } from '../hooks/useIdeasFilters';
import type { FreeNotes } from '../hooks/useFreeNotes';
import { ActionButton } from './ActionButton';
import { DrawerHeader, DrawerShell } from './Drawer';
import { MentionTextarea } from './MentionTextarea';
import { FIELD_INNER, SCROLL_AREA } from './styles';

interface Props {
  notes: FreeNotes;
  ideas: FreeIdea[];
  sheets: SheetResponse[];
  statusFilter: IdeaStatus | 'all';
  onStatusChange: (value: IdeaStatus | 'all') => void;
  onAttach: (idea: FreeIdea) => void;
  onDelete: (ideaId: number) => void;
  onNewNote: () => void;
  onClose: () => void;
  attachPanel?: ReactNode;
}

export function FreeNotesDrawer({
  notes,
  ideas,
  sheets,
  statusFilter,
  onStatusChange,
  onAttach,
  onDelete,
  onNewNote,
  onClose,
  attachPanel,
}: Props) {
  const navigate = useNavigate();

  return (
    <DrawerShell label="Notes libres" size="md">
      <DrawerHeader
        title="Notes libres"
        subtitle="Écrivez directement dans les cartes d’idée"
        closeLabel="Fermer les notes libres"
        onClose={onClose}
      >
        <ActionButton icon={IconExternal} label="Plein écran" onClick={() => navigate('/ideas/libres')} />
      </DrawerHeader>

      <div className="shrink-0 border-b border-amber-900/25 p-3 font-sans">
        <select
          value={statusFilter}
          onChange={(e) => onStatusChange(e.target.value as IdeaStatus | 'all')}
          aria-label="Filtrer par statut"
          className="w-full cursor-pointer rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-2 text-base text-amber-100 sm:text-xs"
        >
          <option value="all">Tous les statuts</option>
          <option value="draft">Brutes</option>
          <option value="in-progress">En cours</option>
          <option value="integrated">Intégrées</option>
        </select>
      </div>

      <div className={`${SCROLL_AREA} space-y-3 p-3`}>
        {attachPanel}

        {ideas.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-amber-900/35 p-6 text-center">
            <p className="mb-3 text-xs text-amber-200/60">Aucune note libre ici.</p>
            <ActionButton icon={IconAdd} label="Nouvelle note" tone="primary" labels="always" onClick={onNewNote} />
          </div>
        ) : (
          ideas.map((idea) => {
            const draft = notes.draftOf(idea);
            return (
              <div key={idea.id} className="space-y-2 rounded-2xl border border-amber-900/35 bg-neutral-900/75 p-3">
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => notes.setDraft(idea, { name: e.target.value })}
                  onBlur={() => void notes.save(idea)}
                  aria-label="Titre de la note"
                  className={`${FIELD_INNER} font-bold`}
                />
                <MentionTextarea
                  value={draft.description}
                  onChange={(value) => notes.setDraft(idea, { description: value })}
                  onBlur={() => void notes.save(idea)}
                  sheets={sheets}
                  rows={4}
                  ariaLabel={`Contenu de ${draft.name}`}
                  placeholder="Écrire directement dans cette carte d’idée… (@ pour relier une fiche)"
                  className={`${FIELD_INNER} resize-y leading-relaxed`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2 font-sans text-[11px] text-amber-200/60">
                  <span className="min-w-0 truncate">{idea.bookTitle}</span>
                  <div className="flex items-center gap-1.5">
                    <ActionButton icon={IconAttach} label="Rattacher" tone="ghost" onClick={() => onAttach(idea)} />
                    <ActionButton icon={IconDelete} label="Supprimer" tone="danger" onClick={() => onDelete(idea.id)} />
                    <ActionButton
                      icon={IconSave}
                      label={notes.savingId === idea.id ? 'Enregistrement…' : 'Enregistrer'}
                      tone="accent"
                      disabled={notes.savingId === idea.id}
                      onClick={() => void notes.save(idea)}
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </DrawerShell>
  );
}