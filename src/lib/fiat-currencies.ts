// Supported fiat currencies — fetched dynamically from the Reflector FX oracle.
// The FX oracle is a mainnet-only contract; there is no testnet variant, so
// none of the public API here takes a network argument.

import { OracleClient } from './reflector-client';
import { appConfig } from './appConfig';

export interface FiatCurrency {
  code: string;
  symbol: string;
  name: string;
}

// Symbol + display name for currencies the oracle may return.
const CURRENCY_INFO: Record<string, { symbol: string; name: string }> = {
  USD: { symbol: '$', name: 'US Dollar' },
  EUR: { symbol: '€', name: 'Euro' },
  GBP: { symbol: '£', name: 'British Pound' },
  JPY: { symbol: '¥', name: 'Japanese Yen' },
  CAD: { symbol: 'C$', name: 'Canadian Dollar' },
  AUD: { symbol: 'A$', name: 'Australian Dollar' },
  CHF: { symbol: 'CHF', name: 'Swiss Franc' },
  CNY: { symbol: '¥', name: 'Chinese Yuan' },
  SEK: { symbol: 'kr', name: 'Swedish Krona' },
  NZD: { symbol: 'NZ$', name: 'New Zealand Dollar' },
  NOK: { symbol: 'kr', name: 'Norwegian Krone' },
  DKK: { symbol: 'kr', name: 'Danish Krone' },
  PLN: { symbol: 'zł', name: 'Polish Zloty' },
  CZK: { symbol: 'Kč', name: 'Czech Koruna' },
  HUF: { symbol: 'Ft', name: 'Hungarian Forint' },
  RUB: { symbol: '₽', name: 'Russian Ruble' },
  BRL: { symbol: 'R$', name: 'Brazilian Real' },
  MXN: { symbol: '$', name: 'Mexican Peso' },
  INR: { symbol: '₹', name: 'Indian Rupee' },
  KRW: { symbol: '₩', name: 'South Korean Won' },
  SGD: { symbol: 'S$', name: 'Singapore Dollar' },
  HKD: { symbol: 'HK$', name: 'Hong Kong Dollar' },
  TWD: { symbol: 'NT$', name: 'Taiwan Dollar' },
  THB: { symbol: '฿', name: 'Thai Baht' },
  MYR: { symbol: 'RM', name: 'Malaysian Ringgit' },
  IDR: { symbol: 'Rp', name: 'Indonesian Rupiah' },
  PHP: { symbol: '₱', name: 'Philippine Peso' },
  VND: { symbol: '₫', name: 'Vietnamese Dong' },
  ZAR: { symbol: 'R', name: 'South African Rand' },
  TRY: { symbol: '₺', name: 'Turkish Lira' },
  ILS: { symbol: '₪', name: 'Israeli Shekel' },
  AED: { symbol: 'د.إ', name: 'UAE Dirham' },
  SAR: { symbol: '﷼', name: 'Saudi Riyal' },
  EGP: { symbol: '£', name: 'Egyptian Pound' },
};

const FX_ORACLE = {
  contract: appConfig.ORACLE_CONTRACT,
  base: 'USD',
  decimals: 14,
} as const;

// The FX oracle publishes rates as USD per 1 target unit (e.g. rate for EUR
// ≈ 1.05, meaning 1 EUR = 1.05 USD).

const FX_CACHE_DURATION_MS = 5 * 60 * 1000;
const ORACLE_ASSETS_TTL_MS = 24 * 60 * 60 * 1000;

const fxRatesCache = new Map<string, { rate: number; timestamp: number }>();
const inflightFxRateRequests = new Map<string, Promise<number>>();

let availableCurrenciesCache: FiatCurrency[] | null = null;
let availableCurrenciesTimestamp = 0;
let oracleAssetsCache: string[] | null = null;
let oracleAssetsCacheTimestamp = 0;

let fxClient: OracleClient | null = null;
const getFxClient = (): OracleClient => {
  if (!fxClient) fxClient = new OracleClient(FX_ORACLE.contract);
  return fxClient;
};

const refreshOracleAssets = async (): Promise<string[]> => {
  const assets = await getFxClient().getAssets();
  oracleAssetsCache = assets.map((a) => a.toUpperCase());
  oracleAssetsCacheTimestamp = Date.now();
  return oracleAssetsCache;
};

// Amounts are set in faces that draw $, €, £, ¥ and Latin letters. A sign they lack (₹, ₩) would
// come from another font, so that currency shows its code.
const DRAWN = /^[\u0020-\u017f€]*$/;

/** What to write right before an amount: the currency's sign, or its code. */
export const amountPrefix = ({ code, symbol }: Pick<FiatCurrency, 'code' | 'symbol'>): string =>
  DRAWN.test(symbol) ? symbol : `${code}\u00a0`;

// Format `amount` in `currencyCode` using Intl.NumberFormat, with a safe fallback.
// An unknown amount (`null`, or not a value a balance can have) reads N/A, never zero.
export const formatFiatAmount = (amount: number | null, currencyCode: string): string => {
  if (amount === null || Number.isNaN(amount) || amount < 0) return 'N/A';
  // Too small for two decimals is not nothing
  if (amount > 0 && amount < 0.005) return `<${formatFiatAmount(0.01, currencyCode)}`;
  const code = currencyCode?.toUpperCase();
  const info = CURRENCY_INFO[code];
  const symbol = info ? amountPrefix({ code, symbol: info.symbol }) : '$';
  if (amount > Number.MAX_SAFE_INTEGER) return `${symbol}∞`;
  try {
    const options = {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    } as const;
    const format = new Intl.NumberFormat('en-US', options);
    const sign = format.formatToParts(0).find((part) => part.type === 'currency')?.value ?? '';
    if (DRAWN.test(sign)) return format.format(amount);
    return new Intl.NumberFormat('en-US', { ...options, currencyDisplay: 'code' }).format(amount);
  } catch {
    return `${symbol}${amount.toFixed(2)}`;
  }
};

export const getAvailableFiatCurrencies = async (): Promise<FiatCurrency[]> => {
  if (availableCurrenciesCache && Date.now() - availableCurrenciesTimestamp < ORACLE_ASSETS_TTL_MS) {
    return availableCurrenciesCache;
  }

  try {
    const assets = await refreshOracleAssets();
    const currencies: FiatCurrency[] = [{ code: 'USD', symbol: '$', name: 'US Dollar' }];
    for (const upperAsset of assets) {
      if (upperAsset !== 'USD' && CURRENCY_INFO[upperAsset]) {
        currencies.push({
          code: upperAsset,
          symbol: CURRENCY_INFO[upperAsset].symbol,
          name: CURRENCY_INFO[upperAsset].name,
        });
      }
    }
    availableCurrenciesCache = currencies;
    availableCurrenciesTimestamp = Date.now();
    return currencies;
  } catch {
    return [{ code: 'USD', symbol: '$', name: 'US Dollar' }];
  }
};

// Exchange rate expressed as USD per 1 unit of `targetCurrency`. Rejects when
// the oracle has no usable rate.
export const getFxRate = async (targetCurrency: string): Promise<number> => {
  if (targetCurrency === 'USD') return 1;

  const upperCurrency = targetCurrency.toUpperCase();

  const existing = inflightFxRateRequests.get(upperCurrency);
  if (existing) return existing;

  const cached = fxRatesCache.get(upperCurrency);
  if (cached && Date.now() - cached.timestamp < FX_CACHE_DURATION_MS) {
    return cached.rate;
  }

  const promise = (async () => {
    try {
      if (!oracleAssetsCache || Date.now() - oracleAssetsCacheTimestamp > ORACLE_ASSETS_TTL_MS) {
        await refreshOracleAssets();
      }
      if (!oracleAssetsCache!.includes(upperCurrency)) {
        throw new Error(`Currency ${upperCurrency} not supported by oracle`);
      }

      const rawRate = await getFxClient().getLastPrice(upperCurrency);
      if (!rawRate || rawRate <= 0n) throw new Error(`Oracle returned no rate for ${upperCurrency}`);

      const rate = Number(rawRate) / 10 ** FX_ORACLE.decimals;
      fxRatesCache.set(upperCurrency, { rate, timestamp: Date.now() });
      return rate;
    } finally {
      inflightFxRateRequests.delete(upperCurrency);
    }
  })();

  inflightFxRateRequests.set(upperCurrency, promise);
  return promise;
};

// Convert a USD amount to `targetCurrency`. Rejects when the rate is unavailable,
// so callers can show the USD amount with a '$' instead of the target's symbol.
export const convertFromUSD = async (usdAmount: number, targetCurrency: string): Promise<number> => {
  if (!Number.isFinite(usdAmount) || usdAmount < 0) throw new Error('Not an amount');
  if (targetCurrency === 'USD') return usdAmount;

  // rate = USD per 1 target unit ⇒ target = USD / rate
  const rate = await getFxRate(targetCurrency);
  return usdAmount / rate;
};
