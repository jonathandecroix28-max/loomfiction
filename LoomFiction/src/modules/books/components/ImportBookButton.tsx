import { Link } from 'react-router-dom';
import { IconImport } from '../../../components/icons';

type Props = {
  variant?: 'primary' | 'secondary';
  size?: 'md' | 'sm';
  className?: string;
  to?: string;
};

const base =
  'font-sans font-medium rounded-xl shadow-md transition-all duration-200 inline-flex items-center justify-center gap-2 cursor-pointer touch-target';

const variants = {
  primary: 'bg-amber-700 hover:bg-amber-600 text-amber-50',
  secondary: 'bg-neutral-900 hover:bg-neutral-800 border border-amber-900/30 text-amber-200',
};

const sizes = {
  md: 'px-5 py-3',
  sm: 'px-5 py-2.5 text-sm',
};

export function ImportBookButton({ variant = 'secondary', size = 'md', className = '', to = '/import' }: Props) {
  return (
    <Link to={to} className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}>
      <IconImport className="size-4 shrink-0" aria-hidden="true" />
      Importer un livre
    </Link>
  );
}