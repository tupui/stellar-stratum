import { Fragment } from 'react';
import { cn } from '@/lib/utils';

/**
 * An arrow between two things. Victor Mono draws the typed -> as one sign; `label` is what a
 * screen reader says instead. Only for an arrow the app writes itself.
 */
export const Arrow = ({ label, className }: { label: string; className?: string }) => (
  <span role="img" aria-label={label} className={cn('arrow', className)}>{'->'}</span>
);

/** Things in order, with an arrow between each. */
export const Steps = ({ items }: { items: readonly string[] }) => (
  <>
    {items.map((item, i) => (
      <Fragment key={i}>
        {i > 0 && <Arrow label="to" className="mx-1 text-muted-foreground" />}
        {item}
      </Fragment>
    ))}
  </>
);
