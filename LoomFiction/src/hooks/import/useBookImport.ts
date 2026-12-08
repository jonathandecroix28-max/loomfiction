import { useCallback, useRef, useState } from 'react';
import {
  importFile,
  saveImportedBook,
  ImportError,
  type ImportedBook,
  type ImportedChapter,
} from '../../services/import';

type Phase = 'idle' | 'parsing' | 'review' | 'saving' | 'done';
type Progress = { done: number; total: number } | null;

export function useBookImport() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<Progress>(null);
  const [book, setBook] = useState<ImportedBook | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedBookId, setSavedBookId] = useState<number | null>(null);
  const runId = useRef(0); // ignore les résultats d'une analyse abandonnée

  const start = useCallback(async (file: File) => {
    const run = (runId.current += 1);
    setPhase('parsing');
    setError(null);
    setProgress(null);

    try {
      const parsed = await importFile(file, (done, total) => {
        if (run === runId.current) setProgress({ done, total });
      });
      if (run !== runId.current) return;
      setBook(parsed);
      setPhase('review');
    } catch (err) {
      if (run !== runId.current) return;
      console.error('Erreur lors de l’import :', err);
      setError(err instanceof ImportError ? err.message : 'Impossible de lire ce fichier.');
      setPhase('idle');
    } finally {
      if (run === runId.current) setProgress(null);
    }
  }, []);

  const editChapters = useCallback((fn: (chapters: ImportedChapter[]) => ImportedChapter[]) => {
    setBook((current) => (current ? { ...current, chapters: fn(current.chapters) } : current));
  }, []);

  const rename = useCallback(
    (id: string, title: string) => editChapters((list) => list.map((c) => (c.id === id ? { ...c, title } : c))),
    [editChapters]
  );

  const remove = useCallback(
    (id: string) => editChapters((list) => list.filter((c) => c.id !== id)),
    [editChapters]
  );

  const mergeUp = useCallback(
    (id: string) =>
      editChapters((list) => {
        const index = list.findIndex((c) => c.id === id);
        if (index < 1) return list;
        const previous = list[index - 1];
        const current = list[index];
        const merged = { ...previous, html: `${previous.html}\n${current.html}`, words: previous.words + current.words };
        return [...list.slice(0, index - 1), merged, ...list.slice(index + 1)];
      }),
    [editChapters]
  );

  const setMeta = useCallback((meta: Partial<Pick<ImportedBook, 'title' | 'author'>>) => {
    setBook((current) => (current ? { ...current, ...meta } : current));
  }, []);

  const save = useCallback(async () => {
    if (!book || book.chapters.length === 0) return;
    setPhase('saving');
    setError(null);

    try {
      const id = await saveImportedBook(book, (done, total) => setProgress({ done, total }));
      setSavedBookId(id);
      setPhase('done');
    } catch (err) {
      console.error('Erreur lors de l’enregistrement :', err);
      setError('L’enregistrement a échoué. Réessaie dans un instant.');
      setPhase('review');
    } finally {
      setProgress(null);
    }
  }, [book]);

  const reset = useCallback(() => {
    runId.current += 1;
    setPhase('idle');
    setBook(null);
    setError(null);
    setProgress(null);
    setSavedBookId(null);
  }, []);

  return { phase, progress, book, error, savedBookId, start, rename, remove, mergeUp, setMeta, save, reset };
}