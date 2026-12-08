import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from './icons';

const TONES = {
  primary: 'border-amber-600 bg-amber-700 text-amber-50 hover:bg-amber-600',
  active: 'border-amber-500 bg-amber-700 text-amber-50',
  secondary: 'border-amber-900/40 bg-neutral-900 text-amber-200 hover:bg-neutral-800',
  accent: 'border-amber-800/50 bg-amber-950/60 text-amber-200 hover:bg-amber-900/50',
  ghost: 'border-transparent text-amber-200/70 hover:bg-neutral-900 hover:text-amber-100',
  danger: 'border-transparent text-red-300/75 hover:bg-red-950/40 hover:text-red-200',
} as const;

type Tone = keyof typeof TONES;

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: LucideIcon;
  label: string;
  tone?: Tone;
  /** always : texte toujours visible · sm : texte dès les écrans ≥ 640px (icône seule sur mobile) · never : icône seule */
  labels?: 'always' | 'sm' | 'never';
  suffix?: ReactNode;
}

/** Bouton à icône Lucide, cible tactile de 40px sur mobile, compact sur ordinateur. */
export function ActionButton({
  icon: Icon,
  label,
  tone = 'secondary',
  labels = 'sm',
  suffix,
  className = '',
  type = 'button',
  ...rest
}: Props) {
  const textClass = labels === 'always' ? '' : labels === 'sm' ? 'hidden sm:inline' : 'sr-only';
  const widthClass = labels === 'always' ? 'px-3' : 'min-w-10 px-0 sm:min-w-0 sm:px-3';

  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-8 ${widthClass} ${TONES[tone]} ${className}`}
      {...rest}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span className={textClass}>{label}</span>
      {suffix}
    </button>
  );
}