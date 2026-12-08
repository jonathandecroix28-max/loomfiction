import DOMPurify from 'dompurify';
import { ImportError, type ImportedBook, type ImportedChapter, type ImportProgress } from './types';
import { countWordsInHtml, nextId, normalizeTitle, yieldToBrowser } from './utils';

const DC_NS = 'http://purl.org/dc/elements/1.1/';


const CLEAN_CONFIG = {
  ALLOWED_TAGS: [
    'p', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'em', 'i', 'strong', 'b', 'u', 's', 'del',
    'blockquote', 'ul', 'ol', 'li', 'hr', 'sup', 'sub',
  ],
  ALLOWED_ATTR: [] as string[],
};

type ManifestItem = { path: string; type: string; props: string };
type ZipReader = (path: string) => Promise<string | null>;

const dirOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '');

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function resolvePath(baseDir: string, href: string): string {
  const out: string[] = [];
  for (const part of (baseDir + safeDecode(href.split('#')[0])).split('/')) {
    if (part === '..') out.pop();
    else if (part && part !== '.') out.push(part);
  }
  return out.join('/');
}

const parseXml = (text: string) => new DOMParser().parseFromString(text, 'application/xml');
const parseHtml = (text: string) => new DOMParser().parseFromString(text, 'text/html');

async function readToc(read: ZipReader, manifest: Map<string, ManifestItem>): Promise<Map<string, string>> {
  const titles = new Map<string, string>();
  const add = (path: string, label: string | null | undefined) => {
    const clean = label?.replace(/\s+/g, ' ').trim();
    if (clean && !titles.has(path)) titles.set(path, clean);
  };

  const items = [...manifest.values()];
  const navItem = items.find((item) => item.props.split(/\s+/).includes('nav'));
  if (navItem) {
    const raw = await read(navItem.path);
    if (raw) {
      const doc = parseHtml(raw);
      const nav =
        Array.from(doc.querySelectorAll('nav')).find((n) => (n.getAttribute('epub:type') ?? '').includes('toc')) ??
        doc.querySelector('nav');
      const dir = dirOf(navItem.path);
      nav?.querySelectorAll('a[href]').forEach((a) => add(resolvePath(dir, a.getAttribute('href') ?? ''), a.textContent));
    }
  }

  if (titles.size === 0) {
    const ncxItem = items.find((item) => item.type === 'application/x-dtbncx+xml');
    const raw = ncxItem ? await read(ncxItem.path) : null;
    if (ncxItem && raw) {
      const dir = dirOf(ncxItem.path);
      parseXml(raw)
        .querySelectorAll('navPoint')
        .forEach((point) =>
          add(
            resolvePath(dir, point.querySelector('content')?.getAttribute('src') ?? ''),
            point.querySelector('navLabel > text')?.textContent
          )
        );
    }
  }

  return titles;
}

function convertDocument(raw: string, tocTitle: string | undefined, index: number): ImportedChapter | null {
  const body = parseHtml(raw).body;
  if (!body) return null;

  body.querySelectorAll('script, style, nav, img, svg, image, audio, video, iframe, object').forEach((el) => el.remove());

  const heading = body.querySelector('h1, h2, h3');
  const headingText = heading?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const title = tocTitle || headingText || `Chapitre ${index}`;
  if (heading && headingText && normalizeTitle(headingText) === normalizeTitle(title)) heading.remove();

  const html = DOMPurify.sanitize(body.innerHTML, CLEAN_CONFIG).trim();
  const words = countWordsInHtml(html);
  if (words === 0) return null; // couverture, page d'images...

  return { id: nextId('epub'), title, html, words };
}

export async function importEpub(file: File, onProgress?: ImportProgress): Promise<ImportedBook> {
  const { default: JSZip } = await import('jszip');

  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new ImportError('Ce fichier n’est pas un EPUB valide.');
  }
  const read: ZipReader = async (path) => (await zip.file(path)?.async('string')) ?? null;

  const containerXml = await read('META-INF/container.xml');
  const opfPath = containerXml ? parseXml(containerXml).querySelector('rootfile')?.getAttribute('full-path') : null;
  const opfRaw = opfPath ? await read(opfPath) : null;
  if (!opfPath || !opfRaw) throw new ImportError('EPUB invalide : description du livre introuvable.');

  const opf = parseXml(opfRaw);
  const opfDir = dirOf(opfPath);

  const manifest = new Map<string, ManifestItem>();
  opf.querySelectorAll('manifest > item').forEach((el) => {
    const id = el.getAttribute('id');
    const href = el.getAttribute('href');
    if (!id || !href) return;
    manifest.set(id, {
      path: resolvePath(opfDir, href),
      type: el.getAttribute('media-type') ?? '',
      props: el.getAttribute('properties') ?? '',
    });
  });

  const spine = Array.from(opf.querySelectorAll('spine > itemref'))
    .filter((ref) => ref.getAttribute('linear') !== 'no')
    .map((ref) => manifest.get(ref.getAttribute('idref') ?? ''))
    .filter((item): item is ManifestItem => !!item && item.type.includes('html') && !item.props.split(/\s+/).includes('nav'));

  const meta = (tag: string) => opf.getElementsByTagNameNS(DC_NS, tag)[0]?.textContent?.trim() || undefined;
  const tocTitles = await readToc(read, manifest);

  const chapters: ImportedChapter[] = [];
  for (let i = 0; i < spine.length; i += 1) {
    const raw = await read(spine[i].path);
    const chapter = raw ? convertDocument(raw, tocTitles.get(spine[i].path), chapters.length + 1) : null;
    if (chapter) chapters.push(chapter);

    onProgress?.(i + 1, spine.length);
    if (i % 3 === 2) await yieldToBrowser();
  }

  if (chapters.length === 0) throw new ImportError('Aucun texte lisible trouvé dans cet EPUB.');

  return {
    title: meta('title') ?? file.name.replace(/\.[^.]+$/, ''),
    author: meta('creator'),
    chapters,
  };
}