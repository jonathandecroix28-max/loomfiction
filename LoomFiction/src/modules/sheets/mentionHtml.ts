import type { SheetResponse } from '../../types/sheet';

/** Classes d'une mention rendue en HTML (identiques à l'extension Tiptap). */
export const MENTION_HTML_CLASSES =
  'inline-flex items-center gap-0.5 font-semibold text-amber-300 underline decoration-amber-600/60 decoration-dotted cursor-pointer hover:bg-amber-950/60 px-1 py-0.5 rounded transition-colors mention-item';

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Transforme chaque « @NomDeFiche » d'un HTML en vrai nœud de mention
 * (<span data-type="mention" …>), celui que Tiptap sait relire.
 * Sans ça, « @Nom » reste du texte brut et n'est jamais cliquable.
 */
export function injectMentionSpans(html: string, sheets: SheetResponse[]): string {
  if (!html || sheets.length === 0) return html;
  const sorted = [...sheets].sort((a, b) => b.name.length - a.name.length);
  let output = html;

  for (const target of sorted) {
    const name = target.name.trim();
    if (!name) continue;
    const safeName = escapeHtml(name);
    // Le HTML est déjà échappé : on cherche donc le nom échappé (ex. « & » → « &amp; »).
    const regex = new RegExp(`@${escapeRegExp(safeName)}(?![\\p{L}\\p{N}_-])`, 'gu');
    output = output.replace(
      regex,
      `<span class="${MENTION_HTML_CLASSES}" data-type="mention" data-id="${target.id}" data-label="${safeName}"><span class="mention-at">@</span>${safeName}</span>`,
    );
  }

  return output;
}