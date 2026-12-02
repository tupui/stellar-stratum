import { NavLink, useLocation } from 'react-router-dom';
import { LEGAL_PAGES } from '@/lib/legal';
import { cn } from '@/lib/utils';

/**
 * The legal pages, at the bottom of every page; the Impressum names the operator. Outside the
 * legal pages the links open a new tab: the account and a transaction being signed live in this one.
 */
export const Footer = () => {
  const onLegalPage = useLocation().pathname.startsWith('/legal');

  return (
    <footer className="border-t border-line bg-ink">
      <nav
        aria-label="Legal"
        className="mx-auto flex w-full max-w-[1120px] gap-2 px-2 py-1 sm:px-6 sm:py-3"
      >
        {LEGAL_PAGES.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            target={onLegalPage ? undefined : '_blank'}
            className={({ isActive }) =>
              cn(
                'flex min-h-11 items-center px-2 text-xs underline decoration-line-2 underline-offset-[3px] hover:decoration-current',
                isActive ? 'text-foreground' : 'text-muted-foreground',
              )
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
    </footer>
  );
};
