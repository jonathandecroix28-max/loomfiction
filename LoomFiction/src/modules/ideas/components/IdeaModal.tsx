import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useCreateIdea } from '../hooks/useCreateIdea';
import { useUpdateIdea } from '../hooks/useUpdateIdea';
import { offlineBookService } from '../../../services/offlineBookService';
import { offlineCategoryService } from '../../../services/offlineCategoryService';
import type { IdeaResponse, IdeaUpsertRequest, IdeaStatus } from '../../../types/idea';
import type { BookResponse } from '../../../types/book';
import type { CategoryResponse } from '../../../types/category';
import type { SheetResponse } from '../../../types/sheet';
import type { LucideIcon } from '../../../components/icons';
import { IconClose, IconGlobe, IconMic, IconSave, IconUser, IconZap } from '../../../components/icons';
import { useToast } from '../../../components/feedback/FeedbackProvider';
import { htmlToPlainText } from '../../../utils/versions/sanitizeHtml';
import { formatTextAsHtml } from '../utils/sheetText';
import { ActionButton } from './ActionButton';
import { MentionTextarea } from './MentionTextarea';
import { LOOM_WEAVE } from './styles';

interface IdeaModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookId?: number | null;
  ideaToEdit?: IdeaResponse | null;
  sheetId?: number | null;
  sortOrder?: number;
  lockedCategoryId?: number | null;
  defaultCategoryId?: number | null;
  /** Fiches mentionnables : active l'autocomplétion « @ » et la conversion en vraies mentions. */
  sheets?: SheetResponse[];
  onSuccess: (updatedIdeas: IdeaResponse[]) => void;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  start(): void;
  stop(): void;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

const TEMPLATES = {
  personnage: {
    label: 'Personnage',
    Icon: IconUser,
    text: 'Nom:\nÂge:\nObjectif:\nSecret:\nApparence:\nTraits de caractère:\n',
  },
  intrigue: {
    label: 'Rebondissement',
    Icon: IconZap,
    text: "Situation initiale:\nL'élément perturbateur:\nAction(s) entreprise(s):\nConséquence:\n",
  },
  univers: {
    label: 'Lieu / Lore',
    Icon: IconGlobe,
    text: 'Nom du lieu:\nAtmosphère/Ambiance:\nParticularité/Règle magique:\nDanger potentiel:\n',
  },
} as const satisfies Record<string, { label: string; Icon: LucideIcon; text: string }>;

const STATUSES: Array<{ value: IdeaStatus; label: string }> = [
  { value: 'draft', label: 'Brin brut' },
  { value: 'in-progress', label: 'En cours' },
  { value: 'integrated', label: 'Tissée' },
];

const LABEL = 'mb-1.5 block font-sans text-[11px] font-semibold uppercase tracking-wider text-amber-200/55';
const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

/** La feuille n'existe que lorsqu'elle est ouverte : son état repart de zéro à chaque ouverture. */
export function IdeaModal(props: IdeaModalProps) {
  if (!props.isOpen) return null;
  return <IdeaSheet key={props.ideaToEdit?.id ?? 'new'} {...props} />;
}

function IdeaSheet({
  onClose,
  bookId,
  ideaToEdit,
  sheetId,
  sortOrder,
  lockedCategoryId,
  defaultCategoryId,
  sheets = [],
  onSuccess,
}: IdeaModalProps) {
  const toast = useToast();
  const { createIdea, isCreating } = useCreateIdea();
  const { updateIdea, isUpdating } = useUpdateIdea();
  const formRef = useRef<HTMLFormElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [name, setName] = useState(ideaToEdit?.name ?? '');
  const [description, setDescription] = useState(() =>
    htmlToPlainText(ideaToEdit?.description ?? '', { mentions: 'at' }),
  );
  const [categoryId, setCategoryId] = useState<number>(
    ideaToEdit?.categoryId ?? lockedCategoryId ?? defaultCategoryId ?? 0,
  );
  const [status, setStatus] = useState<IdeaStatus>(ideaToEdit?.status || 'draft');
  const [selectedBookId, setSelectedBookId] = useState<number>(
    ideaToEdit ? ideaToEdit.bookId || 0 : bookId || 0,
  );
  const [books, setBooks] = useState<BookResponse[]>([]);
  const [categories, setCategories] = useState<CategoryResponse[]>([]);
  const [isListening, setIsListening] = useState(false);

  const categoryLocked = lockedCategoryId != null || ideaToEdit?.sheetId != null;
  const isCard = !!sheetId || ideaToEdit?.sheetId != null;
  const isSaving = isCreating || isUpdating;
  const currentCategory = categories.find((c) => c.id === categoryId);
  const threadColor = currentCategory?.color || '#d97706';

  useEffect(() => {
    let active = true;
    Promise.all([
      offlineBookService.getAll().catch(() => []),
      offlineCategoryService.getAll().catch(() => []),
    ]).then(([booksData, catsData]) => {
      if (!active) return;
      setBooks(booksData || []);
      setCategories(catsData || []);
      // Aucune catégorie choisie : on prend celle par défaut, sinon la première.
      setCategoryId((prev) => prev || lockedCategoryId || defaultCategoryId || catsData?.[0]?.id || 0);
    });
    return () => {
      active = false;
    };
  }, [lockedCategoryId, defaultCategoryId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      recognitionRef.current?.stop();
    };
  }, [onClose]);

  const toggleDictation = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }
    const speechWindow = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      toast.info("La dictée vocale n'est pas supportée par votre navigateur.");
      return;
    }

    const recognition = new Recognition();
    recognition.lang = 'fr-FR';
    recognition.interimResults = false;
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setDescription((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    recognitionRef.current = recognition;
    recognition.start();
  };

  const addTemplate = (key: keyof typeof TEMPLATES) => {
    const text = TEMPLATES[key].text;
    setDescription((prev) => (prev ? `${prev}\n\n${text}` : text));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || isSaving) return;
    if (!categoryId) {
      toast.error('Choisissez un fil (catégorie) pour tisser cette note.');
      return;
    }

    const targetBookId = bookId && bookId !== 0 ? bookId : selectedBookId;
    const data: IdeaUpsertRequest = {
      name: name.trim(),
      // « @NomDeFiche » devient une vraie mention reliée à la fiche.
      description: formatTextAsHtml(description, sheets),
      bookId: targetBookId && targetBookId !== 0 ? Number(targetBookId) : null,
      categoryId: Number(categoryId),
      status,
      ...(ideaToEdit ? {} : { sheetId: sheetId ?? undefined, sortOrder }),
    };

    const result: IdeaResponse[] | null = ideaToEdit
      ? await updateIdea(ideaToEdit.id, data)
      : await createIdea(data);

    if (result) {
      onSuccess(result);
      onClose();
    } else {
      toast.error("Une erreur est survenue lors de l'enregistrement de l'idée.");
    }
  };

  const title = ideaToEdit ? 'Reprendre la note' : isCard ? 'Nouvelle caractéristique' : 'Nouveau brin de grimoire';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        ref={formRef}
        onSubmit={(e) => void handleSubmit(e)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            formRef.current?.requestSubmit();
          }
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="idea-sheet-title"
        className={`flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-amber-900/40 bg-[#1c1411] text-amber-50 shadow-2xl sm:max-h-[90dvh] sm:rounded-3xl ${LOOM_WEAVE}`}
      >
        {/* Lisière : le fil de la catégorie choisie */}
        <div aria-hidden="true" className="h-1.5 shrink-0 transition-colors" style={{ backgroundColor: threadColor }} />

        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-3 sm:px-7 sm:pt-5">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/55">Feuille d’écriture</p>
            <h2 id="idea-sheet-title" className="truncate font-display text-xl font-bold text-amber-100 sm:text-2xl">
              {title}
            </h2>
          </div>
          <ActionButton icon={IconClose} label="Fermer" tone="ghost" labels="never" onClick={onClose} />
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 font-sans sm:space-y-5 sm:px-7">
          {/* Fil (catégorie) */}
          <div>
            <span className={LABEL}>Fil</span>
            {categoryLocked ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-amber-900/40 bg-neutral-900/70 px-3 py-1.5 text-xs text-amber-100/85">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: threadColor }} aria-hidden="true" />
                {currentCategory?.name ?? '—'}
                <span className="text-amber-200/40">(catégorie de la fiche)</span>
              </span>
            ) : categories.length === 0 ? (
              <p className="text-xs italic text-amber-200/50">Aucun fil disponible : créez d’abord une catégorie.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Catégorie">
                {categories.map((cat) => {
                  const active = cat.id === categoryId;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setCategoryId(cat.id)}
                      className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs transition ${
                        active
                          ? 'border-amber-500 bg-amber-900/50 text-amber-50'
                          : 'border-amber-900/35 bg-neutral-900/70 text-amber-200/70 hover:bg-neutral-800'
                      }`}
                    >
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: cat.color || '#d97706' }} aria-hidden="true" />
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Titre : écrit comme un titre de page */}
          <div>
            <label htmlFor="idea-title" className={LABEL}>
              {isCard ? 'Titre de la caractéristique' : 'Titre'}
            </label>
            <input
              id="idea-title"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isCard ? 'Apparence, Passé, Motivation…' : 'Le secret du grimoire maudit…'}
              required
              autoFocus={!ideaToEdit}
              className="w-full rounded-xl border border-amber-900/40 bg-neutral-900/80 px-4 py-3 font-display text-lg font-bold text-amber-100 placeholder:font-serif placeholder:text-base placeholder:font-normal placeholder:text-amber-200/30 focus:border-amber-500 focus:outline-none"
            />
          </div>

          {/* Texte : on écrit directement, @ pour relier une fiche */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="idea-body" className={`${LABEL} mb-0`}>
                Écriture
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {(Object.keys(TEMPLATES) as Array<keyof typeof TEMPLATES>).map((key) => {
                  const { label, Icon } = TEMPLATES[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => addTemplate(key)}
                      title={`Insérer le modèle « ${label} »`}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-amber-800/40 bg-amber-950/60 px-2.5 text-[11px] font-medium text-amber-200 transition hover:bg-amber-900/60"
                    >
                      <Icon className="size-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">{label}</span>
                      <span className="sr-only sm:hidden">{label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={toggleDictation}
                  aria-pressed={isListening}
                  title={isListening ? 'Arrêter la dictée' : 'Dicter à la voix'}
                  className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition ${
                    isListening
                      ? 'animate-pulse border-red-800 bg-red-950 text-red-300'
                      : 'border-amber-800/50 bg-amber-950 text-amber-200 hover:bg-amber-900'
                  }`}
                >
                  <IconMic className="size-3.5" aria-hidden="true" />
                  {isListening ? 'Écoute…' : 'Dicter'}
                </button>
              </div>
            </div>

            <MentionTextarea
              value={description}
              onChange={setDescription}
              sheets={sheets}
              rows={9}
              ariaLabel="Texte de la note"
              placeholder={isListening ? 'Je vous écoute…' : 'Écrivez ici… tapez @ pour relier une fiche.'}
              className="min-h-48 w-full resize-y rounded-xl border border-amber-900/40 bg-neutral-950/70 px-4 py-3 font-serif text-base leading-relaxed text-amber-100 placeholder:text-amber-200/30 focus:border-amber-500 focus:outline-none sm:min-h-56"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className={LABEL}>Avancement</span>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-amber-900/40 bg-neutral-950 p-0.5" role="radiogroup" aria-label="Statut">
                {STATUSES.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={status === option.value}
                    onClick={() => setStatus(option.value)}
                    className={`min-h-9 cursor-pointer rounded-lg px-1.5 text-xs font-medium transition ${
                      status === option.value ? 'bg-amber-700 text-amber-50' : 'text-amber-200/70 hover:text-amber-100'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {(!bookId || bookId === 0) && (
              <div>
                <label htmlFor="idea-book" className={LABEL}>
                  Roman associé
                </label>
                <select
                  id="idea-book"
                  value={selectedBookId}
                  onChange={(e) => setSelectedBookId(Number(e.target.value))}
                  className="min-h-11 w-full cursor-pointer rounded-xl border border-amber-900/40 bg-neutral-900 px-3 text-base text-amber-100 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:min-h-10 sm:text-sm"
                >
                  <option value={0}>Aucun (global)</option>
                  {books.map((book) => (
                    <option key={book.id} value={book.id}>
                      {book.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-amber-900/30 bg-neutral-950/70 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] font-sans sm:px-7">
          <span className="text-[11px] tabular-nums text-amber-200/45">
            {countWords(description)} mots <span className="hidden sm:inline">· Ctrl/Cmd + Entrée pour enregistrer</span>
          </span>
          <div className="flex items-center gap-2">
            <ActionButton icon={IconClose} label="Annuler" labels="always" disabled={isSaving} onClick={onClose} />
            <ActionButton
              type="submit"
              icon={IconSave}
              label={isSaving ? 'Enregistrement…' : ideaToEdit ? 'Mettre à jour' : 'Tisser la note'}
              tone="primary"
              labels="always"
              disabled={isSaving || !name.trim()}
            />
          </div>
        </div>
      </form>
    </div>
  );
}