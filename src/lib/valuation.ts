/**
 * What a holding is worth and what a balance was. A real zero is 0; `null` is unknown (no
 * price, not loaded, failed) and is shown as N/A, never as a zero.
 */

/** Worth of `quantity` at `price`. A price of 0 means there is none: nothing is worth that. */
export const holdingValue = (quantity: number, price: number): number | null => {
  if (!Number.isFinite(quantity)) return null;
  if (quantity === 0) return 0;
  return price > 0 ? quantity * price : null;
};

/**
 * Sum of the holdings that have a value. Unknown when some have none and the others add up
 * to nothing, so unpriced holdings never read as a total of zero.
 */
export const totalValue = (values: Array<number | null>): number | null => {
  const sum = values.reduce<number>((total, value) => total + (value ?? 0), 0);
  return sum === 0 && values.includes(null) ? null : sum;
};

// Float error left by adding and removing moves
const DUST = 1e-6;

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
  return balances.map((b) => (b === null || b < -DUST ? null : Math.max(0, b)));
};
