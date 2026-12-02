import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

/**
 * Before a total that leaves out what has no price: the real amount is this or more. Victor Mono
 * draws the typed >= as one sign.
 */
export const AtLeast = ({ className, style }: { className?: string; style?: CSSProperties }) => (
  <span role="img" aria-label="at least" className={cn('arrow', className)} style={style}>{'>='}</span>
);
