import { fieldClass } from '../../../utils/export/exportStyles';

type Props = {
  author: string;
  onAuthor: (value: string) => void;
  titlePage: boolean;
  onTitlePage: (value: boolean) => void;
  chapterNumbers: boolean;
  onChapterNumbers: (value: boolean) => void;
  spacedParagraphs: boolean;
  onSpacedParagraphs: (value: boolean) => void;
};

function OptionSwitch({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl px-1 py-1.5 font-sans transition-colors hover:bg-neutral-900/50">
      <input type="checkbox" className="sr-only" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="ld-switch mt-0.5" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block text-sm text-amber-100">{label}</span>
        {hint && <span className="block text-xs text-amber-200/55">{hint}</span>}
      </span>
    </label>
  );
}

export function ExportOptions({
  author,
  onAuthor,
  titlePage,
  onTitlePage,
  chapterNumbers,
  onChapterNumbers,
  spacedParagraphs,
  onSpacedParagraphs,
}: Props) {
  return (
    <>
      <div>
        <label htmlFor="export-author" className="mb-1.5 block font-sans text-xs text-amber-200/70">
          Auteur (facultatif)
        </label>
        <input
          id="export-author"
          value={author}
          onChange={(event) => onAuthor(event.target.value)}
          placeholder="Ton nom ou ton pseudo"
          className={fieldClass}
        />
      </div>

      <div className="space-y-0.5">
        <OptionSwitch checked={titlePage} onChange={onTitlePage} label="Ajouter une page de titre" />
        <OptionSwitch checked={chapterNumbers} onChange={onChapterNumbers} label="Afficher les numéros de chapitre" />
        <OptionSwitch
          checked={spacedParagraphs}
          onChange={onSpacedParagraphs}
          label="Espacer les paragraphes"
          hint="Désactivé : retrait de première ligne, comme dans un livre imprimé."
        />
      </div>
    </>
  );
}