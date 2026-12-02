import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// No DeFindex API or RPC call leaves the test.
const sdk = vi.hoisted(() => ({ getVaultBalance: vi.fn() }));
vi.mock('@/lib/defindex-client', () => ({ defindexSDK: sdk }));
const chain = vi.hoisted(() => ({ readContract: vi.fn() }));
vi.mock('@/lib/protocols/onchain', () => chain);

import { LOOKUP_TIMEOUT_MS, readDeposit } from './defindex-deposit';

const VAULT = 'CA2FIPJ7U6BG3N7EOZFI74XPJZOEOD4TYWXFVCIO5VDCHTVAGS6F4UKK';
const ACCOUNT = 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7';

beforeEach(() => {
  sdk.getVaultBalance.mockReset();
  chain.readContract.mockReset();
});
afterEach(() => vi.useRealTimers());

describe('a DeFindex deposit', () => {
  it('is what the API reports as underlying the shares', async () => {
    sdk.getVaultBalance.mockResolvedValue({ dfTokens: '900', underlyingBalance: ['125000000'] });
    expect(await readDeposit(VAULT, ACCOUNT)).toBe(125000000n);
    expect(chain.readContract).not.toHaveBeenCalled();
  });

  it('is a real 0 without shares, whatever the list of underlying amounts holds', async () => {
    sdk.getVaultBalance.mockResolvedValue({ dfTokens: '0', underlyingBalance: [] });
    expect(await readDeposit(VAULT, ACCOUNT)).toBe(0n);
  });

  it('is a real 0 when the API fails and the account holds no shares', async () => {
    sdk.getVaultBalance.mockRejectedValue({ message: 'Not found' });
    chain.readContract.mockResolvedValue(0n);
    expect(await readDeposit(VAULT, ACCOUNT)).toBe(0n);
    expect(chain.readContract.mock.calls[0].slice(0, 3)).toEqual(['mainnet', VAULT, 'balance']);
  });

  it('is unknown, not 0, when the API does not say and shares are held', async () => {
    sdk.getVaultBalance.mockResolvedValue({ dfTokens: '900', underlyingBalance: [] });
    chain.readContract.mockResolvedValue(900n);
    expect(await readDeposit(VAULT, ACCOUNT)).toBeNull();
  });

  it('is unknown when neither the API nor the network answers', async () => {
    sdk.getVaultBalance.mockRejectedValue(new Error('down'));
    chain.readContract.mockRejectedValue(new Error('down'));
    expect(await readDeposit(VAULT, ACCOUNT)).toBeNull();
  });

  it('stops waiting for a source that never answers', async () => {
    vi.useFakeTimers();
    sdk.getVaultBalance.mockReturnValue(new Promise(() => {}));
    chain.readContract.mockReturnValue(new Promise(() => {}));
    const deposit = readDeposit(VAULT, ACCOUNT);
    await vi.advanceTimersByTimeAsync(2 * LOOKUP_TIMEOUT_MS);
    expect(await deposit).toBeNull();
  });
});
