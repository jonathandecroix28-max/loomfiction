import type { IdeaResponse } from '../types/idea';
import type { SheetSnapshotCard } from '../types/sheetVersion';
import { offlineChapterService } from './offlineChapterService';
import { offlineChapterVersionService } from './offlineChapterVersionService';
import { offlineIdeaService } from './offlineIdeaService';
import { offlineIdeaVersionService } from './offlineIdeaVersionService';
import { offlineSheetService } from './offlineSheetService';
import { getSheetVersionsDb } from './offlineSheetVersionService';
import type { OrphanGroup } from '../utils/versions/orphanVersions';

export interface RestoreOptions {
  bookId: number | null;
  categoryId: number | null;
}


const adapters = {
  async createChapter(input: { bookId: number; title: string; content: string }): Promise<number> {
    const existing = await offlineChapterService.getByBookId(input.bookId);
    const chapterNumber = existing.reduce((max, chapter) => Math.max(max, Number(chapter.chapter_number)), 0) + 1;

    const chapters = await offlineChapterService.create(input.bookId, input.title, chapterNumber, input.content);
    const created = chapters.find((chapter) => Number(chapter.chapter_number) === chapterNumber);
    if (!created) throw new Error('Le chapitre restauré est introuvable après sa création.');
    return created.id;
  },

  /** create() renvoie toutes les idées locales : le nouvel id est celui qui n'existait pas avant. */
  async createIdea(input: {
    name: string;
    description: string;
    bookId: number | null;
    categoryId: number;
    status?: IdeaResponse['status'];
    sheetId?: number | null;
    sortOrder?: number;
  }): Promise<number> {
    const before = new Set((await offlineIdeaService.getLocalIdeas()).map((idea) => idea.id));
    const after = await offlineIdeaService.create(input);
    const created = after.find((idea) => !before.has(idea.id));
    if (!created) throw new Error('L’idée restaurée est introuvable après sa création.');
    return created.id;
  },

  async createSheet(input: { name: string; categoryId: number }): Promise<number> {
    return (await offlineSheetService.create(input)).id;
  },

  async findIdea(id: number): Promise<IdeaResponse | null> {
    try {
      return (await offlineIdeaService.getById(id)) ?? null;
    } catch {
      return null;
    }
  },

  async moveIdeaToSheet(idea: IdeaResponse, sheetId: number, sortOrder: number): Promise<void> {
    await offlineIdeaService.update(idea.id, {
      name: idea.name,
      description: idea.description,
      bookId: idea.bookId,
      categoryId: idea.categoryId,
      status: idea.status,
      sheetId,
      sortOrder,
    });
  },
};

async function restoreChapter(group: Extract<OrphanGroup, { kind: 'chapter' }>, options: RestoreOptions) {
  if (options.bookId == null) throw new Error('Choisissez le roman où restaurer ce chapitre.');

  const newId = await adapters.createChapter({
    bookId: options.bookId,
    title: group.latest.name,
    content: group.latest.content ?? '',
  });

  for (const version of group.versions) {
    await offlineChapterVersionService.update(version.id, {
      chapterId: newId,
      versionNumber: version.versionNumber,
      name: version.name,
      content: version.content,
    });
  }
}

async function restoreIdea(group: Extract<OrphanGroup, { kind: 'idea' }>, options: RestoreOptions) {
  if (options.categoryId == null) throw new Error('Choisissez la catégorie de cette idée.');

  const newId = await adapters.createIdea({
    name: group.latest.name,
    description: group.latest.description ?? '',
    bookId: options.bookId,
    categoryId: options.categoryId,
    sheetId: null,
  });

  for (const version of group.versions) {
    await offlineIdeaVersionService.update(version.id, {
      ideaId: newId,
      versionNumber: version.versionNumber,
      name: version.name,
      description: version.description,
    });
  }
}

async function restoreSheet(group: Extract<OrphanGroup, { kind: 'sheet' }>, options: RestoreOptions) {
  const snapshot = [...group.latest.cards].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const categoryId = options.categoryId ?? snapshot[0]?.categoryId ?? null;
  if (categoryId == null) throw new Error('Choisissez la catégorie de cette fiche.');

  const newSheetId = await adapters.createSheet({ name: group.latest.name, categoryId });

  for (const [position, card] of snapshot.entries()) {
    const existing = await adapters.findIdea(card.id);
    if (existing) {
      await adapters.moveIdeaToSheet(existing, newSheetId, position);
    } else {
      await recreateCard(card, newSheetId, position);
    }
  }

  const db = await getSheetVersionsDb();
  const tx = db.transaction('versions', 'readwrite');
  for (const version of group.versions) {
    await tx.store.put({ ...version, sheetId: newSheetId });
  }
  await tx.done;
}

function recreateCard(card: SheetSnapshotCard, sheetId: number, sortOrder: number) {
  return adapters.createIdea({
    name: card.name,
    description: card.description,
    bookId: card.bookId,
    categoryId: card.categoryId,
    status: card.status,
    sheetId,
    sortOrder,
  });
}

export async function restoreOrphan(group: OrphanGroup, options: RestoreOptions): Promise<void> {
  switch (group.kind) {
    case 'chapter':
      return restoreChapter(group, options);
    case 'idea':
      return restoreIdea(group, options);
    case 'sheet':
      return restoreSheet(group, options);
  }
}