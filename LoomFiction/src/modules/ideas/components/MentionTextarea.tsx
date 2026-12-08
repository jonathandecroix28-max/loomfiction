import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent } from 'react';
import { MentionList, type MentionListRef } from '../../editor/components/MentionList';
import { foldText } from '../../sheets/sheetLinks';
import type { SheetResponse } from '../../../types/sheet';

interface Props {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  sheets: SheetResponse[];
  rows?: number;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

interface Trigger {
  start: number;
  query: string;
}

/** Repère un « @mot » juste avant le curseur (pas dans une adresse e-mail). */
function findTrigger(value: string, caret: number): Trigger | null {
  const before = value.slice(0, caret);
  const at = before.lastIndexOf('@');
  if (at === -1) return null;
  if (at > 0 && !/[\s(«"'’]/u.test(before[at - 1])) return null;
  const query = before.slice(at + 1);
  if (query.length > 40 || query.includes('\n')) return null;
  return { start: at, query };
}

/**
 * <textarea> avec autocomplétion « @fiche » (la page n'utilise pas Tiptap, donc l'extension
 * Mention n'y fonctionne pas). Le texte garde « @Nom » ; il devient une vraie mention à l'enregistrement.
 */
export function MentionTextarea({ value, onChange, onBlur, sheets, rows = 4, placeholder, className, ariaLabel }: Props) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<MentionListRef>(null);
  const [trigger, setTrigger] = useState<Trigger | null>(null);

  const items = useMemo(() => {
    if (!trigger) return [];
    const q = foldText(trigger.query.trim());
    return sheets.filter((s) => !q || foldText(s.name).includes(q)).slice(0, 5);
  }, [trigger, sheets]);

  const open = trigger !== null && items.length > 0;

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    onChange(event.target.value);
    setTrigger(findTrigger(event.target.value, event.target.selectionStart));
  };

  const insert = ({ label }: { id: number; label: string }) => {
    const area = areaRef.current;
    if (!trigger || !area) return;
    const caret = area.selectionStart;
    const next = `${value.slice(0, trigger.start)}@${label} ${value.slice(caret)}`;
    const position = trigger.start + label.length + 2;
    onChange(next);
    setTrigger(null);
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(position, position);
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setTrigger(null);
      return;
    }
    if (listRef.current?.onKeyDown({ event: event.nativeEvent })) event.preventDefault();
  };

  return (
    <div className="relative">
      <textarea
        ref={areaRef}
        rows={rows}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          setTrigger(null);
          onBlur?.();
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={className}
      />
      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 sm:right-auto">
          <MentionList ref={listRef} items={items} command={insert} />
        </div>
      )}
    </div>
  );
}