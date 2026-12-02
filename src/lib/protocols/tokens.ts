import { Decimal } from 'decimal.js';
import { Asset, Networks } from '@stellar/stellar-sdk';
import type { NetworkId } from './registry';

export interface TokenMeta {
  code: string;
  decimals: number;
  icon?: string;
  /** Classic issuer, when the token is a Stellar Asset Contract. */
  issuer?: string;
  /** False when decimals were not resolved. */
  known: boolean;
}

/** Stellar Asset Contracts are always 7-decimal. Nothing is assumed about any other token. */
export const SAC_DECIMALS = 7;

/**
 * Precision of pool LP tokens and DeFindex vault shares. Both contracts report
 * `decimals() == 7`; verified against the deployed mainnet router pair and vault.
 */
export const SHARE_DECIMALS = 7;

const BUILTIN: Record<NetworkId, Record<string, Omit<TokenMeta, 'known'>>> = {
  mainnet: {
    CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA: { code: 'XLM', decimals: 7 },
    CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75: {
      code: 'USDC',
      decimals: 7,
      issuer: 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN',
    },
  },
  testnet: {
    CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC: { code: 'XLM', decimals: 7 },
  },
};

/** Synchronous lookup — works offline. Returns undefined for tokens we don't ship. */
export const getBuiltinToken = (contract: string, network: NetworkId): TokenMeta | undefined => {
  const hit = BUILTIN[network][contract];
  return hit ? { ...hit, known: true } : undefined;
};

const passphrase = (network: NetworkId) => (network === 'testnet' ? Networks.TESTNET : Networks.PUBLIC);

/** The Stellar Asset Contract of a classic asset (native XLM without an issuer); null for an invalid code or issuer. */
export const sacContract = (code: string, issuer: string | undefined, network: NetworkId): string | null => {
  try {
    const asset = issuer ? new Asset(code, issuer) : code === 'XLM' ? Asset.native() : null;
    return asset ? asset.contractId(passphrase(network)) : null;
  } catch {
    return null;
  }
};

/** A token list entry as far as the app can vouch for it. */
export type ListedToken =
  /** A Stellar Asset Contract: code and issuer are bound to the contract address, decimals are 7. */
  | { contract: string; sac: true; code: string; issuer?: string; decimals: typeof SAC_DECIMALS }
  /** Any other contract: its name and decimals are only what the list claims. */
  | { contract: string; sac: false };

/**
 * Check a token list entry against its contract address. An entry naming a
 * classic asset (or XLM) must be that asset's Stellar Asset Contract, which is
 * derived locally; one that is not is dropped (null). Decimals of a Stellar
 * Asset Contract are always 7, whatever the list says.
 */
export const checkListedToken = (
  entry: { contract?: string; code?: string; issuer?: string },
  network: NetworkId,
): ListedToken | null => {
  const { contract, code, issuer } = entry;
  if (!contract) return null;
  if (issuer || contract === sacContract('XLM', undefined, network)) {
    const claimed = issuer ? code : 'XLM';
    if (!claimed || sacContract(claimed, issuer, network) !== contract) return null;
    return { contract, sac: true, code: claimed, ...(issuer ? { issuer } : {}), decimals: SAC_DECIMALS };
  }
  // No issuer: a list entry calling itself XLM must be the native contract.
  if (code === 'XLM') return null;
  return { contract, sac: false };
};

/**
 * A contract integer in the token's decimals, or, without confirmed token metadata, as it is:
 * a guessed precision could misstate an amount by orders of magnitude.
 */
export const tokenAmount = (raw: string, token: TokenMeta | undefined): string =>
  token ? formatTokenAmount(raw, token.decimals) : raw;

/** `tokenAmount` with what it counts: "12.5 USDC", or "125000000 raw units of CAG5…JDDH". */
export const tokenQuantity = (raw: string, contract: string, token: TokenMeta | undefined): string =>
  token
    ? `${tokenAmount(raw, token)} ${token.code}`
    : `${raw} raw units of ${shortenAddress(contract, 4, 4)}`;

/** `CAG5LRYQ…CFAJDDH` — enough to eyeball against a block explorer. */
export const shortenAddress = (address: string, lead = 6, tail = 6): string =>
  address.length <= lead + tail + 1 ? address : `${address.slice(0, lead)}…${address.slice(-tail)}`;

/**
 * A typed decimal ("12.5") as a contract integer, without going through floats.
 * Null when it is not a plain decimal or has more places than the token has.
 */
export const parseUnits = (value: string, decimals: number): bigint | null => {
  const match = /^(\d*)(?:\.(\d*))?$/.exec(value.trim());
  if (!match || !(match[1] || match[2])) return null;
  const [, whole, fraction = ''] = match;
  if (fraction.length > decimals) return null;
  return BigInt(`${whole || '0'}${fraction.padEnd(decimals, '0')}`);
};

/** A contract integer as a plain decimal string ("12.5"): exact, ungrouped, fit for an input field. */
export const formatUnits = (raw: bigint, decimals: number): string => {
  const digits = (raw < 0n ? -raw : raw).toString().padStart(decimals + 1, '0');
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = digits.slice(digits.length - decimals).replace(/0+$/, '');
  return `${raw < 0n ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
};

const grouping = new Intl.NumberFormat('en-US');

/**
 * Render a raw contract integer as a decimal string.
 *
 * Never rounds: on a signing screen a displayed "at least" that reads higher
 * than the guarantee in the XDR is a lie, so every significant digit stays and
 * only trailing zeros are dropped. Thousands are grouped for legibility.
 */
export const formatTokenAmount = (raw: bigint | string, decimals: number): string => {
  const value = new Decimal(raw.toString()).div(new Decimal(10).pow(decimals));
  // Dividing an integer by a power of ten is exact, so toFixed cannot round here.
  const [whole, fraction = ''] = value.abs().toFixed(decimals).split('.');
  const trimmed = fraction.replace(/0+$/, '');
  const grouped = grouping.format(BigInt(whole));
  return `${value.isNegative() ? '-' : ''}${grouped}${trimmed ? `.${trimmed}` : ''}`;
};
