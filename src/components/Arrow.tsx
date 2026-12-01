import { cn } from '@/lib/utils';

/**
 * An arrow between two things. Victor Mono draws the typed -> as one sign; `label` is what a
 * screen reader says instead. Only for an arrow the app writes itself.
 */
export const Arrow = ({ label, className }: { label: string; className?: string }) => (
  <span role="img" aria-label={label} className={cn('arrow', className)}>{'->'}</span>
);
