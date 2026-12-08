import { offlineBookService } from '../offlineBookService';
import { offlineChapterService } from '../offlineChapterService';
import { ImportError, type ImportedBook, type ImportProgress } from './types';
import { yieldToBrowser } from './utils';

export async function saveImportedBook(book: ImportedBook, onProgress?: ImportProgress): Promise<number> {
  const knownIds = new Set((await offlineBookService.getLocalBooks()).map((b) => b.id));

  const author = book.author?.trim();
  const books = await offlineBookService.create(
    book.title.trim() || 'Livre importé',
    author ? `Par ${author}` : undefined
  );

  const created = books.find((b) => !knownIds.has(b.id));
  if (!created) throw new ImportError('Le livre importé est introuvable après sa création.');

  try {
    for (let i = 0; i < book.chapters.length; i += 1) {
      const chapter = book.chapters[i];
      await offlineChapterService.create(
        created.id,
        chapter.title.trim() || `Chapitre ${i + 1}`,
        i + 1,
        chapter.html
      );
      onProgress?.(i + 1, book.chapters.length);
      if (i % 5 === 4) await yieldToBrowser();
    }
    return created.id;
  } catch (error) {
    await offlineBookService.remove(created.id).catch(() => undefined);
    throw error;
  }
}