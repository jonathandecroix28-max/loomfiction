import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { offlineChapterService } from '../services/offlineChapterService';
import { offlineChapterVersionService } from '../services/offlineChapterVersionService';
import { offlineIdeaService } from '../services/offlineIdeaService';
import { offlineIdeaVersionService } from '../services/offlineIdeaVersionService';
import { offlineBookService } from '../services/offlineBookService';
import { useCategories } from '../modules/categories/hooks/useCategories';
import { offlineSheetService } from '../services/offlineSheetService';
import { offlineSheetVersionService } from '../services/offlineSheetVersionService';
import { bookOfSheet } from '../modules/sheets/sheetLinks';
import type { BookResponse } from '../types/book';
import type { ChapterResponse } from '../types/chapter';
import type { ChapterVersionResponse } from '../types/chapterVersion';
import type { IdeaResponse } from '../types/idea';
import type { IdeaVersionResponse } from '../types/ideaVersion';
import type { SheetResponse } from '../types/sheet';
import type { SheetVersion } from '../types/sheetVersion';
import { IconBooks, IconGlobe, IconSheet } from '../components/icons';
import { useConfirm, useToast } from '../components/feedback/FeedbackProvider';
import { VersionsSection } from '../components/versions/VersionsSection';
import { BookScopeConstellation } from '../components/graph/BookScopeConstellation';
import { OrphanVersionsPanel } from '../components/versions/OrphanVersionsPanel';
import {
  KIND_LABEL as PARENT_KIND_LABEL,
  VersionParentsGraph,
  type GhostNode,
  type ParentNode,
} from '../components/versions/VersionParentsGraph';
import { restoreOrphan, type RestoreOptions } from '../services/versionRestoreService';
import {
  ORPHAN_RETENTION_DAYS,
  buildOrphanGroups,
  daysLeft,
  forgetOrphans,
  isExpired,
  syncOrphanLedger,
  type OrphanGroup,
  type OrphanLedger,
} from '../utils/versions/orphanVersions';
import { HubCompareModal } from '../components/versions/HubCompareModal';
import type { VersionRow } from '../components/versionsHubTypes';
import { htmlToPlainText } from '../utils/versions/sanitizeHtml';

interface Loaded {
  books: BookResponse[];
  chapters: { version: ChapterVersionResponse; chapter: ChapterResponse | null }[];
  ideas: { version: IdeaVersionResponse; idea: IdeaResponse | null }[];
  sheets: SheetResponse[];
  sheetVersions: SheetVersion[];
  sheetBooks: Map<number, number | null>;
}

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function cached<T>(cache: Map<number, Promise<T | null>>, id: number, fetch: (id: number) => Promise<T>) {
  let promise = cache.get(id);
  if (!promise) {
    promise = fetch(id).catch(() => null);
    cache.set(id, promise);
  }
  return promise;
}

const pill =
  'inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border px-2 sm:px-2.5 py-0.5 text-[10px] sm:text-[11px] font-sans font-medium whitespace-nowrap';

export function VersionsHubPage() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const { categories } = useCategories();

  const [loaded, setLoaded] = useState<Loaded>({
    books: [],
    chapters: [],
    ideas: [],
    sheets: [],
    sheetVersions: [],
    sheetBooks: new Map(),
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [bookFilter, setBookFilter] = useState('all');
  const [view, setView] = useState<'books' | 'parents' | 'list'>('books');
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [showGhosts, setShowGhosts] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [ledger, setLedger] = useState<OrphanLedger>({});
  const purging = useRef(false);

  const [activeCompare, setActiveCompare] = useState<{
    parentTitle: string;
    versionA: VersionRow;
    versionB: VersionRow;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        setIsLoading(true);
        setError(null);

        const [chapterVersions, ideaVersions, books] = await Promise.all([
          offlineChapterVersionService.getAll(),
          offlineIdeaVersionService.getAll(),
          offlineBookService.getAll(),
        ]);

        const [sheetVersions, sheets, allIdeas] = await Promise.all([
          offlineSheetVersionService.getAll(),
          offlineSheetService.getAll(),
          offlineIdeaService.getAll(),
        ]).catch((sheetError): [SheetVersion[], SheetResponse[], IdeaResponse[]] => {
          console.error('Erreur de chargement des versions de fiches :', sheetError);
          return [[], [], []];
        });

        const cardsBySheet = new Map<number, IdeaResponse[]>();
        for (const idea of allIdeas ?? []) {
          if (idea.sheetId == null) continue;
          const cards = cardsBySheet.get(idea.sheetId);
          if (cards) cards.push(idea);
          else cardsBySheet.set(idea.sheetId, [idea]);
        }
        const sheetBooks = new Map<number, number | null>();
        cardsBySheet.forEach((cards, sheetId) => sheetBooks.set(sheetId, bookOfSheet(cards) ?? null));

        const chapterCache = new Map<number, Promise<ChapterResponse | null>>();
        const ideaCache = new Map<number, Promise<IdeaResponse | null>>();

        const [chapters, ideas] = await Promise.all([
          Promise.all(
            chapterVersions.map(async (version) => ({
              version,
              chapter: await cached(chapterCache, version.chapterId, (id) => offlineChapterService.getById(id)),
            }))
          ),
          Promise.all(
            ideaVersions.map(async (version) => ({
              version,
              idea: await cached(ideaCache, version.ideaId, (id) => offlineIdeaService.getById(id)),
            }))
          ),
        ]);

        if (cancelled) return;
        setLoaded({
          books: books ?? [],
          chapters,
          ideas,
          sheets: sheets ?? [],
          sheetVersions: sheetVersions ?? [],
          sheetBooks,
        });
        setHasLoaded(true);
      } catch (loadError) {
        console.error('Erreur de chargement du tableau des versions :', loadError);
        if (!cancelled) setError('Impossible de charger les versions.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const handleDeleteVersion = async (row: VersionRow) => {
    const ok = await confirm({
      title: 'Supprimer définitivement cette version ?',
      message: 'Cette action est irréversible.',
      tone: 'danger',
    });
    if (!ok) return;

    try {
      if (row.kind === 'chapter') {
        await offlineChapterVersionService.remove(row.versionId);
        setLoaded((prev) => ({
          ...prev,
          chapters: prev.chapters.filter((c) => c.version.id !== row.versionId),
        }));
      } else if (row.kind === 'idea') {
        await offlineIdeaVersionService.remove(row.versionId);
        setLoaded((prev) => ({
          ...prev,
          ideas: prev.ideas.filter((i) => i.version.id !== row.versionId),
        }));
      } else {
        const removed = await offlineSheetVersionService.remove(row.versionId);
        if (!removed) throw new Error('Suppression de la version de fiche refusée');
        setLoaded((prev) => ({
          ...prev,
          sheetVersions: prev.sheetVersions.filter((v) => v.id !== row.versionId),
        }));
      }
      toast.success(`Version v${row.versionNumber} supprimée.`);
    } catch (err) {
      console.error('Erreur lors de la suppression de la version :', err);
      toast.error('Impossible de supprimer la version.');
    }
  };

  // ── Parents disparus : restauration, et suppression automatique après ORPHAN_RETENTION_DAYS jours ──
  const orphanGroups = useMemo(
    () =>
      buildOrphanGroups({
        chapters: loaded.chapters,
        ideas: loaded.ideas,
        sheetVersions: loaded.sheetVersions,
        sheetIds: new Set(loaded.sheets.map((sheet) => sheet.id)),
      }),
    [loaded.chapters, loaded.ideas, loaded.sheetVersions, loaded.sheets]
  );

  const dropGroups = (groups: OrphanGroup[]) => {
    const ids = { chapter: new Set<number>(), idea: new Set<number>(), sheet: new Set<number>() };
    groups.forEach((group) => group.versions.forEach((version) => ids[group.kind].add(version.id)));
    setLoaded((prev) => ({
      ...prev,
      chapters: prev.chapters.filter((c) => !ids.chapter.has(c.version.id)),
      ideas: prev.ideas.filter((i) => !ids.idea.has(i.version.id)),
      sheetVersions: prev.sheetVersions.filter((v) => !ids.sheet.has(v.id)),
    }));
  };

  /** Supprime toutes les versions de chaque groupe ; renvoie les groupes entièrement supprimés. */
  const removeGroups = async (groups: OrphanGroup[]) => {
    const done: OrphanGroup[] = [];
    for (const group of groups) {
      const remove: (id: number) => Promise<unknown> =
        group.kind === 'chapter'
          ? offlineChapterVersionService.remove
          : group.kind === 'idea'
            ? offlineIdeaVersionService.remove
            : offlineSheetVersionService.remove;
      const results = await Promise.allSettled(group.versions.map((version) => remove(version.id)));
      if (results.every((r) => r.status === 'fulfilled' && r.value !== false)) done.push(group);
    }
    if (done.length > 0) {
      dropGroups(done);
      forgetOrphans(done.map((group) => group.key));
    }
    return done;
  };

  // Le compte à rebours démarre quand un parent est vu introuvable ; il s'arrête si le parent revient.
  // On ne touche à rien tant que le chargement n'est pas terminé sans erreur.
  useEffect(() => {
    if (isLoading || error) return;
    const nextLedger = syncOrphanLedger(orphanGroups.map((group) => group.key));
    setLedger(nextLedger);

    const expired = orphanGroups.filter((group) => isExpired(nextLedger[group.key]));
    if (expired.length === 0 || purging.current) return;

    purging.current = true;
    void removeGroups(expired)
      .then((done) => {
        if (done.length > 0) {
          toast.info(
            `${done.length} ${done.length > 1 ? 'éléments sans parent supprimés' : 'élément sans parent supprimé'} après ${ORPHAN_RETENTION_DAYS} jours.`
          );
        }
      })
      .finally(() => {
        purging.current = false;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orphanGroups, isLoading, error]);

  const handleRestore = async (group: OrphanGroup, options: RestoreOptions) => {
    try {
      await restoreOrphan(group, options);
      forgetOrphans([group.key]);
      toast.success(`« ${group.title} » restauré depuis la v${group.latest.versionNumber}.`);
      setReloadKey((key) => key + 1);
      return true;
    } catch (restoreError) {
      console.error('Erreur lors de la restauration depuis la dernière version :', restoreError);
      toast.error(restoreError instanceof Error ? restoreError.message : 'Impossible de restaurer cet élément.');
      return false;
    }
  };

  const handleDiscard = async (group: OrphanGroup) => {
    const ok = await confirm({
      title: `Supprimer les ${group.versions.length} version(s) de « ${group.title} » ?`,
      message: 'L’élément n’existe plus : ces versions seront perdues définitivement. Cette action est irréversible.',
      tone: 'danger',
    });
    if (!ok) return;

    const done = await removeGroups([group]);
    if (done.length > 0) toast.success('Versions supprimées.');
    else toast.error('Impossible de supprimer ces versions.');
  };

  const bookTitleById = useMemo(
    () => new Map(loaded.books.map((book) => [book.id, book.title] as const)),
    [loaded.books]
  );
  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category] as const)),
    [categories]
  );
  const sheetById = useMemo(
    () => new Map(loaded.sheets.map((sheet) => [sheet.id, sheet] as const)),
    [loaded.sheets]
  );
  const sheetNameById = useMemo(
    () => new Map(loaded.sheets.map((sheet) => [sheet.id, sheet.name] as const)),
    [loaded.sheets]
  );

  const byNewest = (a: VersionRow, b: VersionRow) =>
    new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();

  const chapterRows = useMemo<VersionRow[]>(
    () =>
      loaded.chapters
        .map(({ version, chapter }): VersionRow => ({
          key: `chapter-${version.id}`,
          parentKey: `chapter-parent-${version.chapterId}`,
          versionId: version.id,
          kind: 'chapter',
          versionNumber: version.versionNumber,
          versionName: version.name ?? '',
          updatedAt: version.updatedAt,
          parentTitle: chapter ? chapter.title : 'Chapitre supprimé',
          missing: !chapter,
          bookId: chapter ? Number(chapter.book_id) : null,
          chapterNumber: chapter?.chapter_number,
          openPath: chapter ? `/books/${chapter.book_id}/chapters/${chapter.id}/versions/${version.id}` : null,
          parentEditorPath: chapter ? `/books/${chapter.book_id}/chapters/${chapter.id}` : null,
          rawTextContent: version.content ?? '',
          isRichText: true,
        }))
        .sort(byNewest),
    [loaded.chapters]
  );

  const ideaRows = useMemo<VersionRow[]>(
    () =>
      loaded.ideas
        .map(({ version, idea }): VersionRow => ({
          key: `idea-${version.id}`,
          parentKey: `idea-parent-${version.ideaId}`,
          versionId: version.id,
          kind: 'idea',
          versionNumber: version.versionNumber,
          versionName: version.name ?? '',
          updatedAt: version.updatedAt,
          parentTitle: idea ? idea.name : 'Idée supprimée',
          missing: !idea,
          bookId: idea?.bookId ?? null,
          categoryId: idea?.categoryId ?? null,
          sheetId: idea?.sheetId ?? null,
          openPath: idea ? `/ideas/${idea.id}/versions/${version.id}` : null,
          parentEditorPath: idea ? `/ideas/${idea.id}` : null,
          rawTextContent:
            (version as unknown as { content?: string; description?: string }).content ??
            (version as unknown as { description?: string }).description ??
            '',
          isRichText: true,
        }))
        .sort(byNewest),
    [loaded.ideas]
  );

  const sheetRows = useMemo<VersionRow[]>(
    () =>
      loaded.sheetVersions
        .map((version): VersionRow => {
          const sheet = sheetById.get(version.sheetId);
          const cardsSummary = version.cards.map(
            (c) => `— ${c.name}${c.description ? ` : ${htmlToPlainText(c.description)}` : ''}`
          );
          return {
            key: `sheet-${version.id}`,
            parentKey: `sheet-parent-${version.sheetId}`,
            versionId: version.id,
            kind: 'sheet',
            versionNumber: version.versionNumber,
            versionName: sheet && version.name !== sheet.name ? version.name ?? '' : '',
            updatedAt: version.updatedAt,
            parentTitle: sheet ? sheet.name : version.name || 'Fiche supprimée',
            missing: !sheet,
            bookId: sheet ? loaded.sheetBooks.get(sheet.id) ?? null : null,
            categoryId: sheet?.categoryId ?? null,
            sheetId: sheet?.id ?? null,
            cardCount: version.cards.length,
            openPath: sheet ? `/ideas/fiches/${sheet.id}/versions/${version.id}` : null,
            parentEditorPath: sheet ? `/ideas/fiches/${sheet.id}` : null,
            rawTextContent: cardsSummary.join('\n') || 'Aucune carte dans cette version.',
            isRichText: false,
            sheetCardsSummary: cardsSummary,
          };
        })
        .sort(byNewest),
    [loaded.sheetVersions, loaded.sheetBooks, sheetById]
  );

  const bookLabel = (row: VersionRow): string | null =>
    row.bookId == null ? null : bookTitleById.get(row.bookId) ?? 'Roman introuvable';

  const query = fold(search.trim());
  const matches = (row: VersionRow) => {
    if (bookFilter === 'none') {
      if (row.missing || row.bookId != null) return false;
    } else if (bookFilter !== 'all' && String(row.bookId) !== bookFilter) {
      return false;
    }

    if (!query) return true;
    const category = row.categoryId != null ? categoryById.get(row.categoryId)?.name : '';
    const sheet = row.sheetId != null ? sheetNameById.get(row.sheetId) : '';
    return fold(
      [row.parentTitle, row.versionName, bookLabel(row) ?? '', category ?? '', sheet ?? ''].join('\n')
    ).includes(query);
  };

  const visibleChapters = chapterRows.filter(matches);
  const visibleIdeas = ideaRows.filter(matches);
  const visibleSheets = sheetRows.filter(matches);
  const filtering = bookFilter !== 'all' || query !== '';

  // Versions par roman (même critère que le filtre « Roman » : les parents introuvables sont ignorés)
  const versionsByBook = useMemo(() => {
    const map = new Map<number | null, { chapters: number; ideas: number; sheets: number }>();
    const count = (rows: VersionRow[], key: 'chapters' | 'ideas' | 'sheets') => {
      for (const row of rows) {
        if (row.missing) continue;
        const id = row.bookId ?? null;
        const entry = map.get(id) ?? { chapters: 0, ideas: 0, sheets: 0 };
        entry[key] += 1;
        map.set(id, entry);
      }
    };
    count(chapterRows, 'chapters');
    count(ideaRows, 'ideas');
    count(sheetRows, 'sheets');
    return map;
  }, [chapterRows, ideaRows, sheetRows]);

  const versionCountOf = (bookId: number | null) => {
    const entry = versionsByBook.get(bookId);
    return entry ? entry.chapters + entry.ideas + entry.sheets : 0;
  };
  const versionDetailOf = (bookId: number | null) => {
    const entry = versionsByBook.get(bookId);
    if (!entry) return '';
    const parts: string[] = [];
    if (entry.chapters) parts.push(`${entry.chapters} chap.`);
    if (entry.ideas) parts.push(`${entry.ideas} ${entry.ideas > 1 ? 'idées' : 'idée'}`);
    if (entry.sheets) parts.push(`${entry.sheets} ${entry.sheets > 1 ? 'fiches' : 'fiche'}`);
    return parts.join(' · ');
  };

  const openList = (filter: string) => {
    setSearch('');
    setBookFilter(filter);
    setView('list');
  };
  const openParents = (filter: string) => {
    setSearch('');
    setBookFilter(filter);
    setSelectedNode(null);
    setView('parents');
  };
  const backToGraph = () => {
    setSearch('');
    setBookFilter('all');
    setSelectedNode(null);
    setView('books');
  };
  const scopeLabel =
    bookFilter === 'all'
      ? 'Tous les romans'
      : bookFilter === 'none'
        ? 'Sans roman (carnet global)'
        : bookTitleById.get(Number(bookFilter)) ?? 'Roman';
  const initialLoading = isLoading && !hasLoaded;
  const showGraph = view === 'books' && !initialLoading && !error;
  const showParents = view === 'parents' && !initialLoading && !error;
  const showGraphStatus = view !== 'list' && (initialLoading || !!error);

  const parentNodes: ParentNode[] = (() => {
    const map = new Map<string, ParentNode>();
    for (const row of [...chapterRows, ...ideaRows, ...sheetRows]) {
      if (row.missing || !matches(row)) continue;
      let node = map.get(row.parentKey);
      if (!node) {
        node = { key: row.parentKey, kind: row.kind, title: row.parentTitle, parentPath: row.parentEditorPath ?? null, versions: [] };
        map.set(row.parentKey, node);
      }
      node.versions.push({ id: row.versionId, number: row.versionNumber, name: row.versionName, path: row.openPath ?? null });
    }
    const nodes = [...map.values()];
    nodes.forEach((node) => node.versions.sort((a, b) => a.number - b.number));
    return nodes.sort((a, b) => b.versions.length - a.versions.length);
  })();

  const ghostNodes: GhostNode[] = showGhosts
    ? orphanGroups.map((group) => ({
        key: group.key,
        kind: group.kind,
        title: group.title,
        count: group.versions.length,
        latestNumber: group.latest.versionNumber,
        daysLeft: daysLeft(ledger[group.key]),
      }))
    : [];

  const selectedParent = parentNodes.find((node) => node.key === selectedNode) ?? null;
  const selectedGhost = showGhosts ? orphanGroups.find((group) => group.key === selectedNode) ?? null : null;
  const totalVersions = chapterRows.length + ideaRows.length + sheetRows.length;

  const renderContext = (row: VersionRow): ReactNode => {
    if (row.missing) {
      return (
        <span className={`${pill} border-red-900/40 bg-red-950/40 text-red-300`}>
          Parent introuvable
        </span>
      );
    }

    const book = bookLabel(row);
    const category = row.categoryId != null ? categoryById.get(row.categoryId) : undefined;
    const sheet = row.sheetId != null ? sheetNameById.get(row.sheetId) : undefined;

    return (
      <>
        {book ? (
          <span className={`${pill} border-amber-800/40 bg-amber-950 text-amber-300`} title={book}>
            <IconBooks className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[10rem] sm:max-w-[13rem]">{book}</span>
          </span>
        ) : (
          <span className={`${pill} border-amber-900/30 bg-neutral-900 text-amber-200/70`}>
            <IconGlobe className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{row.kind === 'chapter' ? 'Roman inconnu' : 'Carnet global'}</span>
          </span>
        )}

        {row.kind === 'chapter' && row.chapterNumber != null && (
          <span className={`${pill} border-amber-900/30 bg-neutral-900 text-amber-200`}>
            Chap {row.chapterNumber}
          </span>
        )}

        {(row.kind === 'idea' || row.kind === 'sheet') && category && (
          <span className={`${pill} border-amber-900/30 bg-neutral-900 text-amber-200`} title={category.name}>
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
            <span className="truncate max-w-[9rem] sm:max-w-[11rem]">{category.name}</span>
          </span>
        )}

        {row.kind === 'idea' && row.sheetId != null && (
          <span className={`${pill} border-amber-900/30 bg-neutral-900 text-amber-200`} title={sheet ?? 'Fiche introuvable'}>
            <IconSheet className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[9rem] sm:max-w-[11rem]">{sheet ?? 'Fiche introuvable'}</span>
          </span>
        )}

        {row.kind === 'idea' && row.sheetId == null && (
          <span className={`${pill} border-amber-900/30 bg-neutral-900 text-amber-200/60`}>Note libre</span>
        )}
      </>
    );
  };

  const stats = [
    { label: 'Chapitres', value: visibleChapters.length },
    { label: 'Idées', value: visibleIdeas.length },
    { label: 'Fiches', value: visibleSheets.length },
    { label: 'Total', value: visibleChapters.length + visibleIdeas.length + visibleSheets.length },
  ];

  const inputClass =
    'w-full rounded-xl border border-amber-900/30 bg-neutral-900 px-3 sm:px-4 py-2.5 sm:py-3 text-amber-100 placeholder:text-amber-200/30 focus:outline-none focus:ring-1 focus:ring-amber-500 text-sm sm:text-base';

  return (
    <div className="loom relative flex min-h-[calc(100dvh-var(--nav-top,0px)-var(--nav-bottom,0px))] items-start bg-[var(--c-page)] font-serif text-[var(--c-ink)]">
      {/* overflow-x masqué sur le contenu seulement : sur le parent, il casserait le « sticky » de l’explorateur */}
      <div className="min-w-0 flex-1 self-stretch overflow-x-hidden">
      {showGraphStatus ? (
        <div className="flex h-[calc(100dvh-var(--nav-top,0px)-var(--nav-bottom,0px))] items-center justify-center px-4">
          {error ? (
            <div className="rounded-2xl border border-red-900/30 bg-red-950/20 p-6 text-red-200 shadow-xl">{error}</div>
          ) : (
            <p className="animate-pulse font-serif text-lg italic text-amber-200/60">Ouverture des versions…</p>
          )}
        </div>
      ) : showGraph ? (
        <div className="flex h-[calc(100dvh-var(--nav-top,0px)-var(--nav-bottom,0px))] flex-col">
          <header className="z-20 shrink-0 border-b border-amber-900/35 bg-neutral-950/90 px-3 py-2 sm:px-6 sm:py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/60">
                  Métier à tisser · Versions · {totalVersions} {totalVersions > 1 ? 'versions' : 'version'}
                </p>
                <h1 className="truncate font-display text-lg font-bold text-amber-100 sm:text-xl">Versions par roman</h1>
              </div>
              {orphanGroups.length > 0 && (
                <button
                  onClick={() => openList('all')}
                  className="rounded-xl border border-amber-700/50 bg-amber-950/40 px-3 py-1.5 font-sans text-sm font-medium text-amber-200 transition-colors hover:bg-amber-900/40 cursor-pointer"
                >
                  {orphanGroups.length} {orphanGroups.length > 1 ? 'parents disparus' : 'parent disparu'}
                </button>
              )}
              <button
                onClick={() => openList('all')}
                className="rounded-xl border border-amber-900/30 bg-neutral-900 px-3 py-1.5 font-sans text-sm font-medium text-amber-200 transition-colors hover:bg-neutral-800 cursor-pointer"
              >
                Tout afficher
              </button>
            </div>
          </header>

          <div className="relative flex min-h-0 flex-1">
            <BookScopeConstellation
              books={loaded.books}
              countOf={versionCountOf}
              orphanCount={versionCountOf(null)}
              unit={{ one: 'version', many: 'versions' }}
              detailOf={versionDetailOf}
              ariaLabel="Versions par roman : choisissez un roman pour explorer ses dossiers de versions"
              onOpenBook={(bookId) => openParents(String(bookId))}
              onOpenOrphans={() => openParents('none')}
            />
            <p className="pointer-events-none absolute bottom-3 left-3 max-w-[60%] font-sans text-[11px] text-amber-200/45">
              Cliquez sur un roman pour ouvrir le graphe de ses versions, ou sur « Sans roman » pour le carnet global.
            </p>
          </div>
        </div>
      ) : showParents ? (
        <div className="flex h-[calc(100dvh-var(--nav-top,0px)-var(--nav-bottom,0px))] flex-col">
          <header className="z-20 shrink-0 border-b border-amber-900/35 bg-neutral-950/90 px-3 py-2 sm:px-6 sm:py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div className="flex min-w-0 items-center gap-2 font-sans">
                <button
                  onClick={backToGraph}
                  className="rounded-xl border border-amber-900/30 bg-neutral-900 px-3 py-1.5 text-sm font-medium text-amber-200 transition-colors hover:bg-neutral-800 cursor-pointer"
                >
                  ← Romans
                </button>
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/60">
                    Métier à tisser · Versions · {parentNodes.length} {parentNodes.length > 1 ? 'parents' : 'parent'}
                  </p>
                  <h1 className="truncate font-display text-lg font-bold text-amber-100 sm:text-xl">{scopeLabel}</h1>
                </div>
              </div>
              <div className="flex items-center gap-1.5 font-sans">
                {orphanGroups.length > 0 && (
                  <button
                    aria-pressed={showGhosts}
                    onClick={() => {
                      setShowGhosts((value) => !value);
                      setSelectedNode(null);
                    }}
                    className={`rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                      showGhosts
                        ? 'border-amber-700/50 bg-amber-950/40 text-amber-200 hover:bg-amber-900/40'
                        : 'border-amber-900/30 bg-neutral-900 text-amber-200/60 hover:bg-neutral-800'
                    }`}
                  >
                    Sans parent ({orphanGroups.length})
                  </button>
                )}
                <button
                  onClick={() => setView('list')}
                  className="rounded-xl border border-amber-900/30 bg-neutral-900 px-3 py-1.5 text-sm font-medium text-amber-200 transition-colors hover:bg-neutral-800 cursor-pointer"
                >
                  Liste détaillée
                </button>
              </div>
            </div>
          </header>

          <div className="relative flex min-h-0 flex-1">
            <VersionParentsGraph
              hubLabel={bookFilter === 'none' ? 'Sans roman' : scopeLabel}
              hubDetail={`${parentNodes.length} ${parentNodes.length > 1 ? 'parents' : 'parent'}`}
              parents={parentNodes}
              ghosts={ghostNodes}
              selectedKey={selectedNode}
              onSelect={setSelectedNode}
              ariaLabel={`Versions de ${scopeLabel} : parents et versions sans parent`}
            />
            <p className="pointer-events-none absolute bottom-3 left-3 max-w-[60%] font-sans text-[11px] text-amber-200/45">
              Cliquez sur un nœud pour voir ses versions. Les cercles en pointillés sont des éléments supprimés dont il reste des versions.
            </p>
          </div>

          {selectedParent && (
            <div className="max-h-[40%] shrink-0 overflow-y-auto border-t border-amber-900/35 bg-neutral-950/90 px-3 py-3 font-sans sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 truncate font-serif text-base font-semibold text-amber-100">
                  <span className="mr-2 rounded-full border border-amber-900/30 bg-neutral-900 px-2 py-0.5 font-sans text-[10px] uppercase tracking-wider text-amber-200/70">
                    {PARENT_KIND_LABEL[selectedParent.kind]}
                  </span>
                  {selectedParent.title}
                </p>
                {selectedParent.parentPath && (
                  <button
                    onClick={() => navigate(`${selectedParent.parentPath}/versions`)}
                    className="rounded-lg border border-amber-900/30 bg-neutral-900 px-3 py-1 text-xs text-amber-200 transition-colors hover:bg-neutral-800 cursor-pointer"
                  >
                    Comparer les versions
                  </button>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selectedParent.versions.map((version) => (
                  <button
                    key={version.id}
                    disabled={!version.path}
                    onClick={() => version.path && navigate(version.path)}
                    title={version.name || `Version ${version.number}`}
                    className="rounded-full border border-amber-900/30 bg-neutral-900 px-2.5 py-0.5 text-[11px] text-amber-200 transition-colors hover:bg-neutral-800 cursor-pointer disabled:cursor-default disabled:opacity-50"
                  >
                    v{version.number}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedGhost && (
            <div className="max-h-[55%] shrink-0 overflow-y-auto border-t border-amber-900/35 bg-neutral-950/90 p-3 sm:px-6">
              <OrphanVersionsPanel
                groups={[selectedGhost]}
                ledger={ledger}
                books={loaded.books}
                categories={categories}
                defaultBookId={/^\d+$/.test(bookFilter) ? Number(bookFilter) : null}
                onRestore={async (group, options) => {
                  const ok = await handleRestore(group, options);
                  if (ok) setSelectedNode(null);
                  return ok;
                }}
                onDiscard={async (group) => {
                  await handleDiscard(group);
                  setSelectedNode(null);
                }}
              />
            </div>
          )}
        </div>
      ) : (
      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-10 space-y-5 sm:space-y-8">
        <div className="flex items-center gap-2 font-sans">
          <button
            onClick={backToGraph}
            className="rounded-xl border border-amber-900/30 bg-neutral-900 px-3 py-1.5 text-sm font-medium text-amber-200 transition-colors hover:bg-neutral-800 cursor-pointer"
          >
            ← Romans
          </button>
          {bookFilter !== 'all' && (
            <button
              onClick={() => setView('parents')}
              className="rounded-xl border border-amber-900/30 bg-neutral-900 px-3 py-1.5 text-sm font-medium text-amber-200 transition-colors hover:bg-neutral-800 cursor-pointer"
            >
              Graphe
            </button>
          )}
          <span className="min-w-0 truncate text-sm text-amber-100">{scopeLabel}</span>
        </div>

        <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[11px] sm:text-xs uppercase tracking-[0.28em] text-amber-200/40 mb-1 sm:mb-2">
              Administration
            </p>
            <h1 className="text-2xl sm:text-4xl font-bold text-amber-100">Versions</h1>
            <p className="text-sm sm:text-base text-amber-200/55 mt-1 sm:mt-2 max-w-2xl">
              Explorez les dossiers de versions des chapitres, des idées et des fiches, et comparez leurs révisions.
            </p>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-4">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl sm:rounded-3xl border border-amber-900/25 bg-neutral-950/60 p-3 sm:p-6 shadow-xl"
            >
              <div className="text-[10px] sm:text-xs uppercase tracking-[0.18em] sm:tracking-[0.28em] text-amber-200/40 mb-1 sm:mb-2 truncate">
                {stat.label}
              </div>
              <div className="text-2xl sm:text-4xl font-bold text-amber-100">{stat.value}</div>
            </div>
          ))}
        </section>

        {!isLoading && !error && orphanGroups.length > 0 && (
          <OrphanVersionsPanel
            groups={orphanGroups}
            ledger={ledger}
            books={loaded.books}
            categories={categories}
            onRestore={handleRestore}
            onDiscard={handleDiscard}
          />
        )}

        <section className="rounded-2xl sm:rounded-3xl border border-amber-900/25 bg-neutral-950/55 p-3 sm:p-5 shadow-xl">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)_auto] sm:items-end">
            <div>
              <label className="block text-[11px] sm:text-xs uppercase tracking-[0.22em] text-amber-200/40 mb-1.5">
                Rechercher
              </label>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Titre, roman, catégorie, fiche..."
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] sm:text-xs uppercase tracking-[0.22em] text-amber-200/40 mb-1.5">
                Roman
              </label>
              <select
                value={bookFilter}
                onChange={(event) => setBookFilter(event.target.value)}
                className={`${inputClass} cursor-pointer`}
              >
                <option value="all">Tous les romans</option>
                <option value="none">Sans roman (carnet global)</option>
                {[...loaded.books]
                  .sort((a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' }))
                  .map((book) => (
                    <option key={book.id} value={String(book.id)}>
                      {book.title}
                    </option>
                  ))}
              </select>
            </div>
            {filtering && (
              <button
                onClick={() => {
                  setSearch('');
                  setBookFilter('all');
                }}
                className="rounded-xl border border-amber-900/30 bg-neutral-900 px-4 py-2.5 sm:py-3 text-sm font-medium text-amber-200 transition-colors hover:bg-neutral-800 cursor-pointer"
              >
                Réinitialiser
              </button>
            )}
          </div>
        </section>

        {isLoading ? (
          <div className="rounded-2xl sm:rounded-3xl border border-amber-900/25 bg-neutral-950/55 p-6 sm:p-8 text-amber-200/60 shadow-xl">
            Chargement du tableau des versions...
          </div>
        ) : error ? (
          <div className="rounded-2xl sm:rounded-3xl border border-red-900/30 bg-red-950/20 p-6 sm:p-8 text-red-200 shadow-xl">
            {error}
          </div>
        ) : (
          <>
            <VersionsSection
              title="Versions des chapitres"
              subtitle="Cliquez sur un chapitre pour déplier ses versions et les comparer"
              tag="Chapter versions"
              emptyLabel={filtering ? 'Aucune version de chapitre ne correspond.' : 'Aucune version de chapitre.'}
              rows={visibleChapters}
              renderContext={renderContext}
              onOpen={navigate}
              onDelete={handleDeleteVersion}
              onComparePair={(parentTitle, versionA, versionB) =>
                setActiveCompare({ parentTitle, versionA, versionB })
              }
            />

            <VersionsSection
              title="Versions des idées"
              subtitle="Cliquez sur une idée pour déplier ses versions et les comparer"
              tag="Idea versions"
              emptyLabel={filtering ? 'Aucune version d’idée ne correspond.' : 'Aucune version d’idée.'}
              rows={visibleIdeas}
              renderContext={renderContext}
              onOpen={navigate}
              onDelete={handleDeleteVersion}
              onComparePair={(parentTitle, versionA, versionB) =>
                setActiveCompare({ parentTitle, versionA, versionB })
              }
            />

            <VersionsSection
              title="Versions des fiches"
              subtitle="Cliquez sur une fiche pour déplier ses versions et comparer leurs cartes"
              tag="Sheet versions"
              emptyLabel={filtering ? 'Aucune version de fiche ne correspond.' : 'Aucune version de fiche.'}
              rows={visibleSheets}
              renderContext={renderContext}
              onOpen={navigate}
              onDelete={handleDeleteVersion}
              onComparePair={(parentTitle, versionA, versionB) =>
                setActiveCompare({ parentTitle, versionA, versionB })
              }
            />
          </>
        )}
      </main>
      )}
      </div>

      {activeCompare && (
        <HubCompareModal
          parentTitle={activeCompare.parentTitle}
          versionA={activeCompare.versionA}
          versionB={activeCompare.versionB}
          onClose={() => setActiveCompare(null)}
          onOpenVersion={(path) => {
            setActiveCompare(null);
            navigate(path);
          }}
        />
      )}
    </div>
  );
}

export default VersionsHubPage;