import { describe, expect, it } from 'vitest';
import { balancesBefore, holdingValue, isUnderOne, toPlaces, totalValue } from './valuation';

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
