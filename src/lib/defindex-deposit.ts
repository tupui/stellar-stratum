import { Address } from '@stellar/stellar-sdk';
import { SupportedNetworks } from '@defindex/sdk';
import { defindexSDK } from '@/lib/defindex-client';
import { readAmount } from '@/lib/protocols/api';
import { readContract } from '@/lib/protocols/onchain';

/** How long either source is waited for. */
export const LOOKUP_TIMEOUT_MS = 8_000;

/** `request`, or a rejection when it does not settle in time. */
export const within = <T>(request: Promise<T>, ms = LOOKUP_TIMEOUT_MS): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('No answer in time.')), ms);
    request.then(resolve, reject).finally(() => clearTimeout(timer));
  });

/**
 * What `account` has deposited in a DeFindex vault, in units of the underlying asset.
 * 0n is a real "nothing"; null is unknown: the account may hold a deposit. Mainnet only.
 */
export const readDeposit = async (vault: string, account: string): Promise<bigint | null> => {
  const reported = await within(defindexSDK.getVaultBalance(vault, account, SupportedNetworks.MAINNET))
    .then((balance) => (readAmount(balance.dfTokens) === 0n ? 0n : readAmount(balance.underlyingBalance?.[0])))
    .catch(() => null);
  if (reported !== null) return reported;

  // The API did not say. The account's vault shares, read from the network, still settle "nothing".
  const shares = await within(readContract('mainnet', vault, 'balance', [new Address(account).toScVal()]))
    .catch(() => null);
  return shares === 0n ? 0n : null;
};
