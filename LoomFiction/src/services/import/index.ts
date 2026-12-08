import { ImportError, type ImportedBook, type ImportProgress } from './types';

export * from './types';
export { saveImportedBook } from './saveImportedBook';

export const ACCEPT = '.epub,application/epub+zip';
const MAX_BYTES = 100 * 1024 * 1024;

export async function importFile(file: File, onProgress?: ImportProgress): Promise<ImportedBook> {
  if (file.size > MAX_BYTES) throw new ImportError('Fichier trop volumineux (100 Mo maximum).');

  switch (file.name.split('.').pop()?.toLowerCase()) {
    case 'epub': {
      const { importEpub } = await import('./epub'); 
      return importEpub(file, onProgress);
    }
    default:
      throw new ImportError('Format non pris en charge pour le moment. Formats acceptés : EPUB.');
  }
}