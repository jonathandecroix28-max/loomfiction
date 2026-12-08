export type ImportedChapter = { id: string; title: string; html: string; words: number };
export type ImportedBook = { title: string; author?: string; chapters: ImportedChapter[] };
export type ImportProgress = (done: number, total: number) => void;

/** Erreur dont le message peut être affiché tel quel à l'utilisateur. */
export class ImportError extends Error {}