import { useState, useEffect, useCallback, useRef } from 'react';
import { defindexSDK } from '@/lib/defindex-client';
import { SupportedNetworks } from '@defindex/sdk';
import { appConfig } from '@/lib/appConfig';
import { readDeposit, within } from '@/lib/defindex-deposit';
import { formatUnits } from '@/lib/protocols/tokens';

export interface DefindexPosition {
  vaultAddress: string;
  vaultName: string;
  assetCode: string;
  assetIssuer: string;
  /** Underlying asset deposited, as a decimal string (e.g. "12.5"); null when unknown. */
  balance: string | null;
}

/** The vault's underlying USDC is a Stellar Asset Contract: 7 decimals. */
const USDC_DECIMALS = 7;

const NONE: DefindexPosition[] = [];

/**
 * The account's DeFindex vault deposits (mainnet only), shown alongside regular wallet
 * assets and counted in the total portfolio value. `positions` is null until this
 * account's deposits have been looked up, and empty when it has none.
 */
export const useDefindexPositions = (
  accountPublicKey: string | undefined,
  network: 'mainnet' | 'testnet'
) => {
  const account = network === 'mainnet' ? accountPublicKey : undefined;
  const [found, setFound] = useState<{ account: string; positions: DefindexPosition[] } | null>(null);
  // Only the latest lookup may update state
  const latestRun = useRef(0);

  const refetch = useCallback(async () => {
    const run = ++latestRun.current;
    if (!account) return;
    const vault = appConfig.DEFINDEX_VAULT_ADDRESS;
    const deposit = await readDeposit(vault, account);
    // The vault's name is optional: the position does not depend on it
    const info = deposit === 0n ? null : await within(defindexSDK.getVaultInfo(vault, SupportedNetworks.MAINNET)).catch(() => null);
    if (run !== latestRun.current) return;
    setFound({
      account,
      positions: deposit === 0n ? NONE : [{
        vaultAddress: vault,
        vaultName: info?.name || appConfig.DEFINDEX_VAULT_NAME,
        assetCode: 'USDC',
        assetIssuer: appConfig.USDC_ISSUER_MAINNET,
        balance: deposit === null ? null : formatUnits(deposit, USDC_DECIMALS),
      }],
    });
  }, [account]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const positions = !account ? NONE : found?.account === account ? found.positions : null;

  return { positions, refetch };
};
