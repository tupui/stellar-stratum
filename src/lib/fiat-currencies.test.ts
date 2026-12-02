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
    expect(plain(amountPrefix({ code: 'INR', symbol: '₹' }))).toBe('INR ');
  });
});

describe('an amount that is zero or unknown', () => {
  it('writes a real zero as zero', () => {
    expect(formatFiatAmount(0, 'USD')).toBe('$0.00');
    expect(formatFiatAmount(0.004, 'USD')).toBe('<$0.01');
    expect(formatFiatAmount(0.006, 'USD')).toBe('$0.01');
  });

  it('writes N/A for what is not known', () => {
    expect(formatFiatAmount(null, 'USD')).toBe('N/A');
    expect(formatFiatAmount(NaN, 'USD')).toBe('N/A');
    expect(formatFiatAmount(-1, 'USD')).toBe('N/A');
  });
});
