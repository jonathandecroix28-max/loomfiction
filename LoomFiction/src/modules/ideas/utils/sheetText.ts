import type { SheetResponse } from '../../../types/sheet';
import { escapeHtml, escapeRegExp, injectMentionSpans } from '../../sheets/mentionHtml';

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

/**
 * Texte brut → HTML (paragraphes). Si `sheets` est fourni, chaque « @NomDeFiche »
 * devient une vraie mention (cliquable / reconnue par l'éditeur Tiptap).
 */
export function formatTextAsHtml(raw: string, sheets: SheetResponse[] = []): string {
  const blocks = raw
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  if (blocks.length === 0) return '';
  const html = blocks.map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br />')}</p>`).join('');
  return injectMentionSpans(html, sheets);
}

export function htmlToPlainText(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p>/gi, '\n\n')
    .replace(/<\/?p>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

/**
 * Ajoute le préfixe « @ » devant les noms d'autres fiches trouvés dans le texte brut
 * (sauf s'ils sont déjà préfixés).
 */
export function injectSheetMentions(
  plainText: string,
  otherSheets: SheetResponse[],
): { updatedText: string; addedCount: number } {
  if (!plainText.trim() || otherSheets.length === 0) {
    return { updatedText: plainText, addedCount: 0 };
  }

  // Du nom le plus long au plus court, pour éviter les collisions partielles.
  const candidates = [...otherSheets]
    .filter((s) => s.name.trim().length >= 2)
    .sort((a, b) => b.name.trim().length - a.name.trim().length);

  let updatedText = plainText;
  let addedCount = 0;

  for (const target of candidates) {
    const escaped = escapeRegExp(target.name.trim());
    const regex = new RegExp(`(?<![@\\p{L}\\p{N}_])(${escaped})(?![\\p{L}\\p{N}_])`, 'giu');
    updatedText = updatedText.replace(regex, (match) => {
      addedCount += 1;
      return `@${match}`;
    });
  }

  return { updatedText, addedCount };
}