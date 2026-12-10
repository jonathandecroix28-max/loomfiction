import type { ArcLinkType } from '../../../types/arc';

export function describeRelation(type: ArcLinkType, outgoing: boolean): string {
  switch (type) {
    case 'then':
      return outgoing ? 'Puis' : 'Après';
    case 'parallel':
      return 'En même temps';
    case 'past':
      return outgoing ? 'Passé' : 'Passé de';
    default:
      return 'Lié';
  }
}