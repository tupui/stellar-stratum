import { describe, expect, it } from 'vitest';
import { balancesBefore, curvePrice, holdingValue, isUnderOne, sumHoldings, toPlaces, totalText } from './valuation';

describe('a real zero and an unknown value', () => {
  it('values nothing held at 0, price or not, and an unpriced holding as unknown', () => {
    expect(holdingValue(0, 0.2)).toBe(0);
    expect(holdingValue(0, 0)).toBe(0);
    expect(holdingValue(10, 0)).toBeNull();
    expect(holdingValue(NaN, 0.2)).toBeNull();
    expect(holdingValue(10, 0.2)).toBeCloseTo(2);
  });

  it('totals what is priced, and says when the rest makes it more', () => {
    const of = (...holdings: Array<[number, number | null]>) =>
      sumHoldings(holdings.map(([quantity, price]) => ({ quantity, price })));
    expect(of()).toEqual({ value: 0, atLeast: false });
    // Nothing held adds 0, whatever is known about its price
    expect(of([0, null], [0, 0])).toEqual({ value: 0, atLeast: false });
    expect(of([10, 0.5], [3, 1])).toEqual({ value: 8, atLeast: false });
    expect(of([10, 0.5], [3, 0])).toEqual({ value: 5, atLeast: true });
  });

  it('knows no total when a price or a quantity is unknown, or nothing held is priced', () => {
    const unknown = { value: null, atLeast: false };
    expect(sumHoldings([{ quantity: 10, price: 0.5 }, { quantity: 3, price: null }])).toEqual(unknown);
    expect(sumHoldings([{ quantity: 10, price: 0.5 }, { quantity: NaN, price: 1 }])).toEqual(unknown);
    expect(sumHoldings([{ quantity: 3, price: 0 }])).toEqual(unknown);
  });

  it('writes "at least" only before an amount that says something', () => {
    const cents = (value: number) => (value > 0 && value < 0.01 ? '<$0.01' : `$${value.toFixed(2)}`);
    expect(totalText({ value: 5, atLeast: true }, cents)).toEqual({ text: '$5.00', atLeast: true });
    expect(totalText({ value: 0, atLeast: false }, cents)).toEqual({ text: '$0.00', atLeast: false });
    expect(totalText({ value: 0.001, atLeast: false }, cents)).toEqual({ text: '<$0.01', atLeast: false });
    expect(totalText({ value: 0.001, atLeast: true }, cents)).toEqual({ text: 'N/A', atLeast: false });
    expect(totalText({ value: null, atLeast: false }, cents)).toEqual({ text: 'N/A', atLeast: false });
    expect(totalText({ value: 5, atLeast: true }, () => 'N/A')).toEqual({ text: 'N/A', atLeast: false });
  });

  it('values a curve move at the price of the total, so both cover the same assets', () => {
    expect(curvePrice(0.5, 0.4)).toBe(0.5);
    // Held and unpriced in the total: left out of the curve, even with a price history
    expect(curvePrice(0, 0.4)).toBe(0);
    expect(curvePrice(null, 0.4)).toBeNull();
    // No longer held
    expect(curvePrice(undefined, 0.4)).toBe(0.4);
    expect(curvePrice(undefined, null)).toBeNull();
    expect(curvePrice(undefined, undefined)).toBe(0);
  });

  it('knows a holding is small only when its value is known', () => {
    expect(isUnderOne(0)).toBe(true);
    expect(isUnderOne(0.99)).toBe(true);
    expect(isUnderOne(1)).toBe(false);
    expect(isUnderOne(null)).toBe(false);
  });

  it('never rounds an amount down to zero', () => {
    expect(toPlaces(0, 2)).toBe('0.00');
    expect(toPlaces(0.004, 2)).toBe('<0.01');
    expect(toPlaces(0.006, 2)).toBe('0.01');
    expect(toPlaces(0.0000001, 2, '$')).toBe('<$0.01');
    expect(toPlaces(0.3, 0)).toBe('<1');
    expect(toPlaces(12.5, 2, '$')).toBe('$12.50');
  });

  it('reads the float error left by moves as zero, and a single stroop as a stroop', () => {
    expect(balancesBefore(0, [0.1, 0.2, -0.3])[0]).toBe(0);
    expect(balancesBefore(0.0000001, [])).toEqual([0.0000001]);
  });

  it('walks balances back, keeping real zeros', () => {
    expect(balancesBefore(5, [10, -5])).toEqual([0, 10, 5]);
    expect(balancesBefore(0, [-5])).toEqual([5, 0]);
  });

  it('leaves a balance unknown rather than zero', () => {
    expect(balancesBefore(null, [1])).toEqual([null, null]);
    expect(balancesBefore(5, [null, 2])).toEqual([null, 3, 5]);
    // Rebuilt below zero: something is missing from the history
    expect(balancesBefore(1, [4])).toEqual([null, 1]);
  });
});
