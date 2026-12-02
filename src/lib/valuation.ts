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
