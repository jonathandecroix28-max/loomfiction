import { mergeAttributes } from '@tiptap/core';
import { Fragment } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Mention } from '@tiptap/extension-mention';
import { ReactRenderer } from '@tiptap/react';
import tippy, { type Instance as TippyInstance } from 'tippy.js';
import { MentionList, type MentionListRef } from '../components/MentionList';
import type { SheetResponse } from '../../../types/sheet';

const isMobileViewport = () =>
  typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches;

const positionMobilePopup = (instance: TippyInstance) => {
  if (!isMobileViewport()) return;

  Object.assign(instance.popper.style, {
    position: 'fixed',
    top: 'auto',
    right: '12px',
    bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
    left: '12px',
    width: 'auto',
    maxWidth: 'none',
    transform: 'none',
    zIndex: '9999',
  });
};

export interface SheetMentionOptions {
  isSheetMentionable?: (sheetId: number) => boolean;
}

const foreignMentionGuardKey = new PluginKey('foreignMentionGuard');

const MENTION_HTML_CLASSES =
  'inline-flex items-center gap-0.5 font-semibold text-amber-300 underline decoration-amber-600/60 decoration-dotted cursor-pointer hover:bg-amber-950/60 px-1 py-0.5 rounded transition-colors mention-item';

export interface RestorableCard {
  name: string;
  description: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectMentionSpans(html: string, sheets: SheetResponse[]): string {
  if (!html || sheets.length === 0) return html;
  const sorted = [...sheets].sort((a, b) => b.name.length - a.name.length);
  let output = html;

  for (const target of sorted) {
    if (!target.name.trim()) continue;
    const regex = new RegExp(`@${escapeRegExp(target.name)}(?![\\w-])`, 'g');
    output = output.replace(
      regex,
      `<span class="${MENTION_HTML_CLASSES}" data-type="mention" data-id="${target.id}" data-label="${escapeHtmlAttr(target.name)}"><span class="mention-at">@</span>${escapeHtmlAttr(target.name)}</span>`,
    );
  }

  return output;
}

export function applySheetMentions(
  content: string | null | undefined,
  sheets: SheetResponse[],
): RestorableCard[] {
  if (!content) return [];

  try {
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed)) {
      return parsed.map((entry, index) => ({
        name: typeof entry?.name === 'string' && entry.name.trim() ? entry.name : `Duite ${index + 1}`,
        description: injectMentionSpans(
          typeof entry?.description === 'string' ? entry.description : '',
          sheets,
        ),
      }));
    }
  } catch {
    // Contenu texte ou HTML brut : repli sur une duite unique
  }

  return [
    {
      name: 'Contenu archivé',
      description: injectMentionSpans(content, sheets),
    },
  ];
}

export const createSheetMentionExtension = (
  getSheets: () => SheetResponse[],
  options: SheetMentionOptions = {},
) => {
  return Mention.extend({
    addProseMirrorPlugins() {
      const { isSheetMentionable } = options;
      const parentPlugins = this.parent?.() ?? [];
      if (!isSheetMentionable) return parentPlugins;

      const mentionName = this.name;
      const guard = new Plugin({
        key: foreignMentionGuardKey,
        appendTransaction(transactions, _oldState, newState) {
          const external = transactions.some(
            (tr) =>
              tr.docChanged &&
              (tr.getMeta('paste') || tr.getMeta('uiEvent') === 'paste' || tr.getMeta('uiEvent') === 'drop'),
          );
          if (!external) return null;

          const mentionType = newState.schema.nodes[mentionName];
          if (!mentionType) return null;

          const forbidden: Array<{ pos: number; size: number; label: string }> = [];
          newState.doc.descendants((node, pos) => {
            if (node.type !== mentionType) return;
            if (!isSheetMentionable(Number(node.attrs.id))) {
              forbidden.push({ pos, size: node.nodeSize, label: String(node.attrs.label ?? '') });
            }
          });
          if (forbidden.length === 0) return null;

          const tr = newState.tr;
          for (const { pos, size, label } of forbidden.reverse()) {
            tr.replaceWith(pos, pos + size, label ? Fragment.from(newState.schema.text(label)) : Fragment.empty);
          }
          return tr;
        },
      });

      return [...parentPlugins, guard];
    },
    renderHTML({ node, HTMLAttributes }) {
      const label = node.attrs.label ?? node.attrs.id;
      return [
        'span',
        mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
          'data-type': 'mention',
          'data-id': node.attrs.id,
          'data-label': label,
        }),
        ['span', { class: 'mention-at' }, '@'],
        label,
      ];
    },
  }).configure({
    HTMLAttributes: {
      class: MENTION_HTML_CLASSES,
    },
    suggestion: {
      items: ({ query }) => {
        const sheets = getSheets();
        if (!query) return sheets.slice(0, 5);
        return sheets
          .filter((sheet) => sheet.name.toLowerCase().includes(query.toLowerCase()))
          .slice(0, 5);
      },
      render: () => {
        let component: ReactRenderer<MentionListRef> | null = null;
        let popup: TippyInstance[] | null = null;

        return {
          onStart: (props) => {
            component = new ReactRenderer(MentionList, {
              props,
              editor: props.editor,
            });

            if (!props.clientRect) return;

            popup = tippy('body', {
              getReferenceClientRect: props.clientRect as () => DOMRect,
              appendTo: () => document.body,
              content: component.element,
              showOnCreate: true,
              interactive: true,
              trigger: 'manual',
              placement: 'bottom-start',
              theme: 'mention-mobile',
              arrow: false,
              maxWidth: 'none',
              onMount(instance) {
                positionMobilePopup(instance);
              },
            });
          },
          onUpdate(props) {
            component?.updateProps(props);
            if (props.clientRect) {
              popup?.[0]?.setProps({
                getReferenceClientRect: props.clientRect as () => DOMRect,
              });
            }
            if (popup?.[0]) positionMobilePopup(popup[0]);
          },
          onKeyDown(props) {
            if (props.event.key === 'Escape') {
              popup?.[0]?.hide();
              return true;
            }
            return component?.ref?.onKeyDown(props) ?? false;
          },
          onExit() {
            popup?.[0]?.destroy();
            popup = null;
            component?.destroy();
            component = null;
          },
        };
      },
    },
  });
};