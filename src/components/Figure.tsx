import { AtLeast } from '@/components/AtLeast';

// Anonymous Pro's width per character, and what a comma or a point gives back.
const CHAR_EM = 0.546;
const MARK_EM = 0.24;
const MAX_PX = 64;
// The "at least" sign is set at half size (two Victor Mono characters of 0.6em), then a gap.
const SIGN_SIZE = 0.5;
const SIGN_GAP = 0.2;
const SIGN_EM = 2 * 0.6 * SIGN_SIZE + SIGN_GAP;

/**
 * A large amount that always fits on its line: 64px, or less when it is long. Only the comma and
 * the point close up. Every digit keeps its width, so a changing amount of the same length stays still.
 */
export const Figure = ({ value, atLeast = false }: { value: string; atLeast?: boolean }) => {
  const parts = value.split(/([,.])/);
  const marks = (parts.length - 1) / 2;
  const ems = value.length * CHAR_EM - marks * MARK_EM + (atLeast ? SIGN_EM : 0);
  return (
    <span className="@container block w-full">
      <span className="figure" style={{ fontSize: `min(${MAX_PX}px, ${(100 / ems).toFixed(2)}cqw)` }}>
        {atLeast && <AtLeast style={{ fontSize: `${SIGN_SIZE}em`, marginRight: `${SIGN_GAP / SIGN_SIZE}em` }} />}
        {parts.map((part, i) => (i % 2 === 1 ? <span key={i} className="-mx-[0.12em]">{part}</span> : part))}
      </span>
    </span>
  );
};
