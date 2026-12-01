import { describe, expect, it } from 'vitest';
import { amountPrefix, formatFiatAmount } from './fiat-currencies';

// Intl puts a no-break space between a code and its amount.
const plain = (s: string) => s.replace(/\s/g, ' ');

describe('currency signs', () => {
  it('keeps the signs the fonts draw', () => {
    expect(formatFiatAmount(4362.03, 'USD')).toBe('$4,362.03');
    expect(formatFiatAmount(4362.03, 'EUR')).toBe('€4,362.03');
    expect(amountPrefix({ code: 'PLN', symbol: 'zł' })).toBe('zł');
  });

  it('shows the code of a currency whose sign they lack', () => {
    expect(plain(formatFiatAmount(4362.03, 'INR'))).toBe('INR 4,362.03');
    expect(plain(formatFiatAmount(-1, 'KRW'))).toBe('KRW 0.00');
    expect(plain(amountPrefix({ code: 'INR', symbol: '₹' }))).toBe('INR ');
  });
});
