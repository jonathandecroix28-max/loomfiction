import type { ReactNode } from 'react';
import type { SheetResponse } from '../../../types/sheet';
import { IconSheet, IconHistory, IconClose } from '../../../components/icons';
import { SwipeableRow } from './SwipeableRow';

interface Props {
  sheet: SheetResponse;
  children: ReactNode;
  onOpenFullPage: (sheet: SheetResponse) => void;
  onVersion: (sheet: SheetResponse) => void;
  onDelete: (sheet: SheetResponse) => void;
}


export function SheetSwipeRow({ sheet, children, onOpenFullPage, onVersion, onDelete }: Props) {
  return (
    <SwipeableRow
      leftActions={[
        { key: 'open', label: 'Ouvrir', icon: IconSheet, tone: 'primary', onSelect: () => onOpenFullPage(sheet) },
      ]}
      rightActions={[
        { key: 'version', label: 'Versionner', icon: IconHistory, tone: 'neutral', onSelect: () => onVersion(sheet) },
        { key: 'delete', label: 'Supprimer', icon: IconClose, tone: 'danger', onSelect: () => onDelete(sheet) },
      ]}
    >
      {children}
    </SwipeableRow>
  );
}