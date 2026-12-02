import { describe, expect, it } from 'vitest';
import { balancesBefore, holdingValue, totalValue } from './valuation';

describe('a real zero and an unknown value', () => {
  it('values nothing held at 0, price or not, and an unpriced holding as unknown', () => {
    expect(holdingValue(0, 0.2)).toBe(0);
    expect(holdingValue(0, 0)).toBe(0);
    expect(holdingValue(10, 0)).toBeNull();
    expect(holdingValue(NaN, 0.2)).toBeNull();
    expect(holdingValue(10, 0.2)).toBeCloseTo(2);
  });

  it('never totals unpriced holdings to zero', () => {
    expect(totalValue([])).toBe(0);
    expect(totalValue([0, 0])).toBe(0);
    expect(totalValue([null])).toBeNull();
    expect(totalValue([0, null])).toBeNull();
    expect(totalValue([5, null, 0])).toBe(5);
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
