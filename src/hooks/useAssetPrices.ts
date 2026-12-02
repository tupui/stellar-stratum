import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { lookupAssetPrice, clearPriceCache } from '@/lib/reflector';
import { useNetwork } from '@/contexts/NetworkContext';
import { UNKNOWN_TOTAL, holdingValue, sumHoldings, type Total } from '@/lib/valuation';

export interface AssetBalance {
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
  /** null when unknown (a deposit that could not be read). */
  balance: string | null;
  // Present when the balance is held outside the wallet (e.g. deposited in a DeFindex vault)
  source?: 'defindex';
  sourceName?: string;
  sourceAddress?: string;
}

export interface AssetWithPrice extends AssetBalance {
  /** -1 loading, null the lookup failed, 0 nothing prices the asset, above 0 its price. */
  priceUSD: number | null;
  valueUSD: number | null; // null = unknown, 0 = nothing held
  symbol: string;
}

// Classic liquidity pool shares have no code or issuer and are not priced.
const isPoolShare = (b: AssetBalance): boolean => b.asset_type === 'liquidity_pool_shares';

const assetKey = (b: AssetBalance): string =>
  isPoolShare(b) ? 'LP' : b.asset_issuer ? `${b.asset_code}:${b.asset_issuer}` : (b.asset_code || 'XLM');

const symbolFor = (b: AssetBalance): string =>
  b.asset_type === 'native' ? 'XLM' : isPoolShare(b) ? 'LP shares' : (b.asset_code || 'UNKNOWN');

const quantityOf = (b: AssetBalance): number => parseFloat(b.balance ?? '');

/** What priced rows add up to. An account always holds at least XLM: no rows means nothing is loaded yet. */
export const sumRows = (rows: AssetWithPrice[]): Total =>
  rows.length === 0
    ? UNKNOWN_TOTAL
    : sumHoldings(rows.map((row) => ({ quantity: quantityOf(row), price: row.priceUSD === -1 ? null : row.priceUSD })));

/** `pending` while some holdings are still being looked up: there is no total yet. */
export const useAssetPrices = (balances: AssetBalance[], pending = false) => {
  const { network } = useNetwork();
  const [assetsWithPrices, setAssetsWithPrices] = useState<AssetWithPrice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  // Only the latest pricing run may update state; older runs finish silently.
  const latestRun = useRef(0);

  // Memoize the balances array by a stable content key so callers passing a
  // fresh array reference each render don't re-trigger the price fetch.
  const balancesKey = balances.map((b) => `${b.source ?? ''}|${assetKey(b)}|${b.balance}`).join('~');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by content, not by reference
  const memoizedBalances = useMemo(() => balances, [balancesKey]);

  const resolvePrices = useCallback(async () => {
    const run = ++latestRun.current;
    const toRow = (b: AssetBalance, priceUSD: number | null): AssetWithPrice => ({
      ...b,
      priceUSD,
      valueUSD: holdingValue(quantityOf(b), priceUSD),
      symbol: symbolFor(b),
    });

    if (memoizedBalances.length === 0) {
      setAssetsWithPrices([]);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    // Seed rows with loading sentinel (-1) so per-row UI can show a loading state
    setAssetsWithPrices(memoizedBalances.map((b) => toRow(b, isPoolShare(b) ? 0 : -1)));

    try {
      // Dedupe by unique asset key to avoid redundant oracle calls
      const pricedAssets = new Map<string, AssetBalance>();
      for (const b of memoizedBalances) {
        if (!isPoolShare(b)) pricedAssets.set(assetKey(b), b);
      }

      const priceEntries = await Promise.all(
        Array.from(pricedAssets, async ([k, b]) => {
          // A failed lookup is not "no price": it leaves the price, and the total, unknown
          const price = await lookupAssetPrice(b.asset_code, b.asset_issuer, network).catch(() => null);
          return [k, price === null ? null : Math.max(price, 0)] as const;
        })
      );
      if (run !== latestRun.current) return;
      const priceMap = new Map<string, number | null>(priceEntries);

      const resolved = memoizedBalances.map((b) => toRow(b, isPoolShare(b) ? 0 : priceMap.get(assetKey(b)) ?? null));
      resolved.sort((a, b) => (b.valueUSD ?? -1) - (a.valueUSD ?? -1));
      setAssetsWithPrices(resolved);
    } catch (err) {
      if (run === latestRun.current) setError(err instanceof Error ? err.message : 'Failed to fetch asset prices');
    } finally {
      if (run === latestRun.current) setLoading(false);
    }
  }, [memoizedBalances, network]);

  // Manual refresh: bust caches so the user actually sees a fresh round-trip.
  // Pricing then reruns from the effect, on the balances of the latest render.
  const refetch = useCallback(async () => {
    await clearPriceCache();
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    resolvePrices();
  }, [resolvePrices, refreshKey]);

  const total = useMemo(
    () => (pending ? UNKNOWN_TOTAL : sumRows(assetsWithPrices)),
    [assetsWithPrices, pending]
  );

  return {
    assetsWithPrices,
    total,
    loading: loading || pending,
    error,
    refetch,
  };
};
