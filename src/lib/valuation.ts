/**
 * What a holding is worth, what holdings add up to and what a balance was. A real zero is 0;
 * `null` is unknown (not loaded, failed) and is shown as N/A, never as a zero.
 *
 * A price is a number above 0, 0 when nothing prices the asset, or null when it is unknown.
 */

/** Worth of `quantity` at `price`: nothing held is worth 0, anything else needs a price. */
export const holdingValue = (quantity: number, price: number | null): number | null => {
  if (!Number.isFinite(quantity)) return null;
  if (quantity === 0) return 0;
  return price !== null && price > 0 ? quantity * price : null;
};

/** What holdings add up to. `atLeast`: some have no price, so the real total is `value` or more. */
export interface Total {
  value: number | null;
  atLeast: boolean;
}

export const UNKNOWN_TOTAL: Total = { value: null, atLeast: false };

/**
 * The total of `holdings`. A quantity or a price that is unknown leaves it unknown. Holdings
 * nothing prices are left out and mark it `atLeast`; when they are all there is, it is unknown.
 */
export const sumHoldings = (holdings: Array<{ quantity: number; price: number | null }>): Total => {
  let sum = 0;
  let unpriced = false;
  for (const { quantity, price } of holdings) {
    if (quantity === 0) continue;
    if (!Number.isFinite(quantity) || price === null) return UNKNOWN_TOTAL;
    if (price > 0) sum += quantity * price;
    else unpriced = true;
  }
  return unpriced && sum === 0 ? UNKNOWN_TOTAL : { value: sum, atLeast: unpriced };
};

/**
 * A total as written, and whether "at least" goes before it. An amount too small to write
 * ("<$0.01") says nothing about a total that may be more: that reads N/A.
 */
export const totalText = ({ value, atLeast }: Total, format: (value: number) => string): { text: string; atLeast: boolean } => {
  const text = value === null ? 'N/A' : format(value);
  if (text === 'N/A' || (atLeast && text.startsWith('<'))) return { text: 'N/A', atLeast: false };
  return { text, atLeast };
};

/**
 * The price a portfolio curve values an asset's moves at: the one its holding counts at in
 * today's total (`held`), or, for an asset no longer held, today's price from the price
 * history (`latest`, undefined when the asset has none). 0 leaves the asset out of the
 * curve, null leaves the balances before the move unknown.
 */
export const curvePrice = (held: number | null | undefined, latest: number | null | undefined): number | null => {
  if (held !== undefined) return held;
  if (latest === undefined) return 0;
  return latest !== null && latest > 0 ? latest : null;
};

/** Whether a holding is known to be worth less than 1 USD: one of unknown value is not. */
export const isUnderOne = (value: number | null): boolean => value !== null && value < 1;

/**
 * `value` to `places` decimals, after `prefix`. An amount too small for them reads "<0.01",
 * never as a zero.
 */
export const toPlaces = (value: number, places: number, prefix = ''): string => {
  const text = value.toFixed(places);
  return value > 0 && Number(text) === 0 ? `<${prefix}${(10 ** -places).toFixed(places)}` : `${prefix}${text}`;
};

// Float error left by adding and removing moves
const DUST = 1e-6;
// Under half a stroop, what is left of a balance rebuilt from its moves is that error
const NOTHING = 5e-8;

/**
 * Balance after each of the time-ordered `moves`, walking back from `endBalance`; the first
 * entry is the balance before them all. A move of unknown size leaves every balance before
 * it unknown, as does a result below zero: movements the history doesn't show (fees, DEX
 * offers, claims) are missing from it.
 */
export const balancesBefore = (endBalance: number | null, moves: Array<number | null>): Array<number | null> => {
  const balances = [endBalance];
  let balance = endBalance;
  for (let i = moves.length - 1; i >= 0; i--) {
    const move = moves[i];
    balance = balance === null || move === null ? null : balance - move;
    balances.unshift(balance);
  }
  return balances.map((b) => (b === null || b < -DUST ? null : b < NOTHING ? 0 : b));
};
