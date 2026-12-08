import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SheetResponse } from '../../../types/sheet';
import {
  IconBack,
  IconZap,
  IconAttach,
  IconExternal,
  IconClose,
  IconSave,
  IconDelete,
  IconAdd,
} from '../../../components/icons';
import type { SheetEditor } from '../hooks/useSheetEditor';
import { ActionButton } from './ActionButton';
import { MentionTextarea } from './MentionTextarea';
import { CARD, FIELD_INNER, SCROLL_AREA } from './styles';

interface Props {
  editor: SheetEditor;
  sheets: SheetResponse[];
  onBack: () => void;
  onClose: () => void;
  onAttachNotes: (sheet: SheetResponse) => void;
  onDeleteCard: (ideaId: number) => void;
  /** Panneau « lier des notes » affiché en tête. */
  attachPanel?: ReactNode;
}

export function SheetDetailPane({ editor, sheets, onBack, onClose, onAttachNotes, onDeleteCard, attachPanel }: Props) {
  const navigate = useNavigate();
  const { activeSheet } = editor;
  if (!activeSheet) return null;

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-900/30 px-3 py-2.5 font-sans sm:px-4 sm:py-3">
        <ActionButton icon={IconBack} label="Fiches" labels="always" onClick={onBack} />

        <div className="flex items-center gap-1.5">
          <ActionButton
            icon={IconZap}
            label={editor.detecting ? 'Analyse…' : 'Détecter les fiches'}
            tone="accent"
            disabled={editor.detecting || sheets.length < 2}
            title="Analyser le texte de cette fiche et relier automatiquement les autres fiches mentionnées"
            onClick={() => void editor.detectMentions(activeSheet)}
          />
          <ActionButton icon={IconAttach} label="Lier des notes" onClick={() => onAttachNotes(activeSheet)} />
          <ActionButton
            icon={IconExternal}
            label="Page complète"
            tone="primary"
            title="Ouvrir cette fiche en pleine page"
            onClick={() => navigate(`/ideas/fiches/${activeSheet.id}`)}
          />
          <ActionButton icon={IconClose} label="Fermer les fiches" tone="ghost" labels="never" onClick={onClose} />
        </div>
      </div>

      <div className={`${SCROLL_AREA} space-y-4 p-3 sm:p-4`}>
        {attachPanel}

        <div className={CARD}>
          <label htmlFor="sheet-title" className="block font-sans text-[11px] uppercase tracking-wider text-amber-200/60">
            Titre de la fiche
          </label>
          <div className="flex gap-2">
            <input
              id="sheet-title"
              type="text"
              value={editor.titleDraft}
              onChange={(e) => editor.setTitleDraft(e.target.value)}
              onBlur={() => void editor.saveTitle()}
              className={`${FIELD_INNER} font-bold`}
            />
            <ActionButton
              icon={IconSave}
              label={editor.savingTitle ? '…' : 'Enregistrer'}
              tone="primary"
              disabled={editor.savingTitle || !editor.titleDraft.trim()}
              onClick={() => void editor.saveTitle()}
            />
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-sans">
            <p className="text-[11px] uppercase tracking-wider text-amber-200/60">
              Duite &amp; sections ({editor.activeCards.length})
            </p>
            <span className="text-[11px] text-amber-200/45">Tapez @ pour relier une fiche</span>
          </div>

          {editor.activeCards.map((card) => {
            const draft = editor.draftOf(card);
            return (
              <div key={card.id} className={`${CARD} bg-neutral-900/60`}>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => editor.setDraft(card, { name: e.target.value })}
                  onBlur={() => void editor.saveCard(card)}
                  aria-label="Titre de la duite"
                  className={`${FIELD_INNER} font-bold`}
                />
                <MentionTextarea
                  value={draft.description}
                  onChange={(value) => editor.setDraft(card, { description: value })}
                  onBlur={() => void editor.saveCard(card)}
                  sheets={sheets}
                  rows={4}
                  ariaLabel={`Contenu de ${draft.name}`}
                  placeholder="Écrire directement dans cette partie de la fiche…"
                  className={`${FIELD_INNER} resize-y leading-relaxed`}
                />
                <div className="flex items-center justify-between gap-2 font-sans">
                  <ActionButton
                    icon={IconDelete}
                    label="Supprimer"
                    tone="danger"
                    onClick={() => onDeleteCard(card.id)}
                  />
                  <ActionButton
                    icon={IconSave}
                    label={editor.savingCardId === card.id ? 'Enregistrement…' : 'Enregistrer'}
                    tone="accent"
                    disabled={editor.savingCardId === card.id}
                    onClick={() => void editor.saveCard(card)}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <form
          onSubmit={(e) => void editor.addCard(e)}
          className="space-y-2 rounded-2xl border border-dashed border-amber-900/40 bg-neutral-900/40 p-3 font-sans"
        >
          <p className="text-[11px] font-medium text-amber-200/70">Nouvelle duite dans la fiche</p>
          <input
            type="text"
            value={editor.newCardTitle}
            onChange={(e) => editor.setNewCardTitle(e.target.value)}
            placeholder="Titre de la nouvelle section (ex : Pouvoirs, Secrets…)"
            aria-label="Titre de la nouvelle duite"
            className={FIELD_INNER}
          />
          <MentionTextarea
            value={editor.newCardBody}
            onChange={editor.setNewCardBody}
            sheets={sheets}
            rows={2}
            ariaLabel="Contenu de la nouvelle duite"
            placeholder="Contenu initial (optionnel)…"
            className={`${FIELD_INNER} resize-none`}
          />
          <div className="flex justify-end">
            <ActionButton
              type="submit"
              icon={IconAdd}
              label={editor.addingCard ? 'Ajout…' : 'Ajouter la duite'}
              tone="primary"
              labels="always"
              disabled={!editor.newCardTitle.trim() || editor.addingCard}
            />
          </div>
        </form>
      </div>
    </>
  );
}