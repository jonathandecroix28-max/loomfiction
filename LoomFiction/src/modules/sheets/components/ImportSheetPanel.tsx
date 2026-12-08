import { useState, type ChangeEvent } from 'react';
import type { CategoryResponse } from '../../../types/category';
import type { SheetResponse } from '../../../types/sheet';
import { parseSheetContent, createSheetFromImport } from '../services/sheetExchange';
import { IconClose, IconDone, IconImport } from '../../../components/icons';

export const MAX_IMPORT_FILES = 5;
const MAX_FILE_BYTES = 2 * 1024 * 1024;

type ParsedSheet = ReturnType<typeof parseSheetContent>;

type Entry = {
  key: string;
  fileName: string;
  parsed: ParsedSheet | null;
  error: string | null;
  status: 'ready' | 'importing' | 'done' | 'failed';
};

interface ImportSheetPanelProps {
  categories: CategoryResponse[];
  defaultCategoryId?: number | null;
  onClose: () => void;
  onImported: (sheets: SheetResponse[], result: { failed: number }) => void | Promise<void>;
}

const fileKey = (file: File) => `${file.name}|${file.size}|${file.lastModified}`;

async function readEntry(file: File): Promise<Entry> {
  const base = { key: fileKey(file), fileName: file.name, status: 'ready' as const };
  if (file.size > MAX_FILE_BYTES) {
    return { ...base, parsed: null, error: 'Fichier trop volumineux (2 Mo max).' };
  }
  try {
    return { ...base, parsed: parseSheetContent(await file.text()), error: null };
  } catch {
    return { ...base, parsed: null, error: 'Structure de fichier non reconnue.' };
  }
}

const STATUS_LABEL: Record<Entry['status'], { text: string; className: string } | null> = {
  ready: null,
  importing: { text: 'Tissage…', className: 'text-amber-300 animate-pulse' },
  done: { text: 'Tissée', className: 'text-emerald-300' },
  failed: { text: 'Échec', className: 'text-red-300' },
};

export function ImportSheetPanel({
  categories,
  defaultCategoryId,
  onClose,
  onImported,
}: ImportSheetPanelProps) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const categoryId =
    [selectedCategoryId, defaultCategoryId].find(
      (id): id is number => id != null && categories.some((category) => category.id === id),
    ) ??
    categories[0]?.id ??
    null;

  const activeCategory = categories.find((c) => c.id === categoryId) ?? null;
  const accentColor = activeCategory?.color || '#d97706';

  const patchEntry = (key: string, patch: Partial<Entry>) =>
    setEntries((list) => list.map((entry) => (entry.key === key ? { ...entry, ...patch } : entry)));

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (picked.length === 0) return;

    const known = new Set(entries.map((entry) => entry.key));
    const fresh = picked.filter((file, index) => {
      const key = fileKey(file);
      return !known.has(key) && picked.findIndex((other) => fileKey(other) === key) === index;
    });
    const accepted = fresh.slice(0, MAX_IMPORT_FILES - entries.length);
    const overLimit = fresh.length - accepted.length;

    if (overLimit > 0) {
      setNotice(`${MAX_IMPORT_FILES} fichiers max : ${overLimit} ignoré${overLimit > 1 ? 's' : ''}.`);
    } else if (fresh.length < picked.length) {
      setNotice('Fichier déjà présent dans la liste.');
    } else {
      setNotice('');
    }

    const read = await Promise.all(accepted.map(readEntry));
    setEntries((list) => [...list, ...read.filter((entry) => !list.some((other) => other.key === entry.key))]);
  };

  const importable = entries.filter((entry) => entry.parsed && entry.status !== 'done');
  const doneCount = entries.filter((entry) => entry.status === 'done').length;
  const canPickMore = entries.length < MAX_IMPORT_FILES && !busy;

  const handleImport = async () => {
    if (importable.length === 0 || categoryId == null || busy) return;
    setBusy(true);
    setNotice('');

    const created: SheetResponse[] = [];
    for (const entry of importable) {
      patchEntry(entry.key, { status: 'importing' });
      try {
        created.push(await createSheetFromImport(entry.parsed!, categoryId));
        patchEntry(entry.key, { status: 'done' });
      } catch (err) {
        console.error(`Erreur lors de l’importation de « ${entry.fileName} » :`, err);
        patchEntry(entry.key, { status: 'failed' });
      }
    }

    setBusy(false);
    const failed = importable.length - created.length;
    if (created.length > 0) await onImported(created, { failed });
    if (failed === 0) onClose();
  };

  return (
    <section
      aria-label="Importer des fiches sur place"
      className="relative space-y-4 overflow-hidden rounded-r-2xl rounded-l-md border border-amber-800/35 border-l-4 bg-neutral-950/95 p-4 font-sans text-amber-50 shadow-xl sm:p-5"
      style={{
        borderLeftColor: accentColor,
        backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${accentColor} 9%, transparent) 0%, transparent 45%)`,
      }}
    >
      <div className="flex items-start justify-between gap-2 border-b border-amber-900/30 pb-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/55">
            Entrée de métier
          </p>
          <h2 className="inline-flex items-center gap-2 font-serif text-lg font-bold text-amber-100">
            <IconImport className="size-4 shrink-0" aria-hidden="true" />
            Importer des fiches
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Fermer l’import"
          className="cursor-pointer rounded-lg p-1.5 text-amber-200/60 transition hover:bg-neutral-900 hover:text-amber-100 disabled:opacity-40"
        >
          <IconClose className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div>
        <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.18em] text-amber-200/60">
          Fichiers (.json, .md, .txt) · {entries.length}/{MAX_IMPORT_FILES}
        </label>
        <input
          type="file"
          multiple
          accept=".json,.md,.txt"
          disabled={!canPickMore}
          onChange={(e) => void handleFiles(e)}
          className="w-full text-xs text-amber-200/80 file:mr-3 file:cursor-pointer file:rounded-xl file:border-0 file:bg-amber-700 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-amber-50 hover:file:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
        />
        {notice && (
          <p role="status" className="mt-1.5 text-xs text-amber-300">
            {notice}
          </p>
        )}
      </div>

      {entries.length > 0 && (
        <ul className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
          {entries.map((entry) => {
            const status = STATUS_LABEL[entry.status];
            return (
              <li
                key={entry.key}
                className={`flex items-start gap-2.5 rounded-xl border p-2.5 ${
                  entry.error
                    ? 'border-red-900/40 bg-red-950/25'
                    : 'border-amber-900/25 bg-neutral-900/75'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="truncate font-serif text-sm font-bold text-amber-100">
                    {entry.parsed?.name ?? entry.fileName}
                  </p>
                  {entry.error ? (
                    <p className="text-[11px] text-red-300">
                      {entry.fileName} · {entry.error}
                    </p>
                  ) : (
                    <p className="truncate font-mono text-[11px] text-amber-200/60">
                      {entry.fileName} · {entry.parsed!.cards.length}{' '}
                      {entry.parsed!.cards.length > 1 ? 'duites' : 'duite'}
                    </p>
                  )}
                  {status && (
                    <p className={`inline-flex items-center gap-1 text-[11px] font-medium ${status.className}`}>
                      {entry.status === 'done' && <IconDone className="size-3" aria-hidden="true" />}
                      {status.text}
                    </p>
                  )}
                </div>

                {!busy && entry.status !== 'done' && (
                  <button
                    type="button"
                    onClick={() => setEntries((list) => list.filter((other) => other.key !== entry.key))}
                    aria-label={`Retirer ${entry.fileName}`}
                    className="shrink-0 cursor-pointer rounded-lg p-1 text-amber-200/50 transition hover:bg-neutral-800 hover:text-amber-100"
                  >
                    <IconClose className="size-3.5" aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div>
        <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.18em] text-amber-200/60">
          Fil de destination
        </label>
        {categories.length === 0 ? (
          <p className="text-xs text-amber-300">Créez d’abord une catégorie pour importer.</p>
        ) : (
          <select
            value={categoryId ?? ''}
            disabled={busy}
            onChange={(e) => setSelectedCategoryId(Number(e.target.value))}
            className="w-full cursor-pointer rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-2 font-serif text-sm text-amber-100 focus:border-amber-500 focus:outline-none"
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-amber-900/30 pt-3">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="cursor-pointer rounded-xl px-4 py-2 text-xs font-medium text-amber-200/70 transition hover:bg-neutral-900 disabled:opacity-50"
        >
          {doneCount > 0 ? 'Fermer' : 'Annuler'}
        </button>
        <button
          type="button"
          onClick={() => void handleImport()}
          disabled={importable.length === 0 || categoryId == null || busy}
          className="cursor-pointer rounded-xl border border-amber-600 bg-amber-700 px-4 py-2 text-xs font-semibold text-amber-50 shadow-md transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {busy
            ? 'Tissage…'
            : importable.length > 1
              ? `Tisser ${importable.length} fiches`
              : 'Tisser la fiche'}
        </button>
      </div>
    </section>
  );
}

export default ImportSheetPanel;