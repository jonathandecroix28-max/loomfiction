import type { ChapterResponse } from '../../types/chapter';
import type { ChapterVersionResponse } from '../../types/chapterVersion';
import type { IdeaResponse } from '../../types/idea';
import type { IdeaVersionResponse } from '../../types/ideaVersion';
import type { SheetVersion } from '../../types/sheetVersion';

export const ORPHAN_RETENTION_DAYS = 30;

const DAY_MS = 86_400_000;
const LEDGER_KEY = 'loomfiction:orphan-versions';

export type OrphanLedger = Record<string, string>;

export type OrphanGroup =
  | { kind: 'chapter'; key: string; parentId: number; title: string; versions: ChapterVersionResponse[]; latest: ChapterVersionResponse }
  | { kind: 'idea'; key: string; parentId: number; title: string; versions: IdeaVersionResponse[]; latest: IdeaVersionResponse }
  | { kind: 'sheet'; key: string; parentId: number; title: string; versions: SheetVersion[]; latest: SheetVersion };

export function buildOrphanGroups(args: {
  chapters: { version: ChapterVersionResponse; chapter: ChapterResponse | null }[];
  ideas: { version: IdeaVersionResponse; idea: IdeaResponse | null }[];
  sheetVersions: SheetVersion[];
  sheetIds: Set<number>;
}): OrphanGroup[] {
  const chapterGroups = new Map<number, ChapterVersionResponse[]>();
  for (const { version, chapter } of args.chapters) {
    if (chapter) continue;
    const list = chapterGroups.get(version.chapterId);
    if (list) list.push(version);
    else chapterGroups.set(version.chapterId, [version]);
  }

  const ideaGroups = new Map<number, IdeaVersionResponse[]>();
  for (const { version, idea } of args.ideas) {
    if (idea) continue;
    const list = ideaGroups.get(version.ideaId);
    if (list) list.push(version);
    else ideaGroups.set(version.ideaId, [version]);
  }

  const sheetGroups = new Map<number, SheetVersion[]>();
  for (const version of args.sheetVersions) {
    if (args.sheetIds.has(version.sheetId)) continue;
    const list = sheetGroups.get(version.sheetId);
    if (list) list.push(version);
    else sheetGroups.set(version.sheetId, [version]);
  }

  const byNumber = <V extends { versionNumber: number }>(list: V[]) =>
    [...list].sort((a, b) => Number(a.versionNumber) - Number(b.versionNumber));

  const groups: OrphanGroup[] = [];

  chapterGroups.forEach((list, parentId) => {
    const versions = byNumber(list);
    const latest = versions[versions.length - 1];
    groups.push({ kind: 'chapter', key: `chapter-parent-${parentId}`, parentId, title: latest.name || 'Chapitre supprimé', versions, latest });
  });
  ideaGroups.forEach((list, parentId) => {
    const versions = byNumber(list);
    const latest = versions[versions.length - 1];
    groups.push({ kind: 'idea', key: `idea-parent-${parentId}`, parentId, title: latest.name || 'Idée supprimée', versions, latest });
  });
  sheetGroups.forEach((list, parentId) => {
    const versions = byNumber(list);
    const latest = versions[versions.length - 1];
    groups.push({ kind: 'sheet', key: `sheet-parent-${parentId}`, parentId, title: latest.name || 'Fiche supprimée', versions, latest });
  });

  return groups.sort((a, b) => new Date(b.latest.updatedAt).getTime() - new Date(a.latest.updatedAt).getTime());
}

function readLedger(): OrphanLedger {
  try {
    const raw = localStorage.getItem(LEDGER_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as OrphanLedger) : {};
  } catch {
    return {};
  }
}

function writeLedger(ledger: OrphanLedger) {
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger));
  } catch {
    // stockage indisponible : le registre repart de « maintenant » à chaque chargement, donc rien n'expire jamais
  }
}


export function syncOrphanLedger(orphanKeys: string[], now: Date = new Date()): OrphanLedger {
  const previous = readLedger();
  const next: OrphanLedger = {};
  for (const key of orphanKeys) next[key] = previous[key] ?? now.toISOString();
  writeLedger(next);
  return next;
}

export function forgetOrphans(keys: string[]) {
  const ledger = readLedger();
  for (const key of keys) delete ledger[key];
  writeLedger(ledger);
}

export function isExpired(since: string | undefined, now: Date = new Date()): boolean {
  if (!since) return false;
  return now.getTime() - new Date(since).getTime() >= ORPHAN_RETENTION_DAYS * DAY_MS;
}

export function daysLeft(since: string | undefined, now: Date = new Date()): number {
  if (!since) return ORPHAN_RETENTION_DAYS;
  const remaining = new Date(since).getTime() + ORPHAN_RETENTION_DAYS * DAY_MS - now.getTime();
  return Number.isNaN(remaining) ? ORPHAN_RETENTION_DAYS : Math.max(0, Math.ceil(remaining / DAY_MS));
}