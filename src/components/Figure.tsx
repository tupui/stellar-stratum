// Anonymous Pro's width per character, and what a comma or a point gives back.
const CHAR_EM = 0.546;
const MARK_EM = 0.24;
const MAX_PX = 64;

/**
 * A large amount that always fits on its line: 64px, or less when it is long. Only the comma and
 * the point close up. Every digit keeps its width, so a changing amount of the same length stays still.
 */
export const Figure = ({ value }: { value: string }) => {
  const parts = value.split(/([,.])/);
  const marks = (parts.length - 1) / 2;
  const ems = value.length * CHAR_EM - marks * MARK_EM;
  return (
    <span className="@container block w-full">
      <span className="figure" style={{ fontSize: `min(${MAX_PX}px, ${(100 / ems).toFixed(2)}cqw)` }}>
        {parts.map((part, i) => (i % 2 === 1 ? <span key={i} className="-mx-[0.12em]">{part}</span> : part))}
      </span>
    </span>
  );
};
