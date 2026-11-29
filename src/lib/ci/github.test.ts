import { describe, expect, it } from 'vitest';
import { checkRef, messageOf, readRequest } from './github';

const inputs: Record<string, string> = {
  'source-account': 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7',
  network: 'testnet',
  operation: 'call',
  contract: 'CABC',
  method: 'upgrade',
  args: '{"new_wasm_hash":"ab"}',
};
const read = (override: Record<string, string> = {}) => readRequest((name) => ({ ...inputs, ...override })[name] ?? '');
const request = { sourceAccount: inputs['source-account'], network: 'testnet', kind: 'call', contractId: 'CABC', method: 'm' } as const;

describe('readRequest', () => {
  it('reads a contract call with its arguments', () => {
    expect(read()).toMatchObject({ kind: 'call', contractId: 'CABC', method: 'upgrade', args: { new_wasm_hash: 'ab' } });
  });

  it('names the input that has a value it does not know', () => {
    expect(() => read({ network: 'futurenet' })).toThrow('The network must be one of testnet, mainnet.');
    expect(() => read({ operation: 'burn' })).toThrow('The operation must be one of upload, deploy, call.');
  });
});

describe('messageOf', () => {
  it('links to the stored transaction', () => {
    const message = messageOf(request, { hash: 'abc', xdr: '', stored: true });
    expect(message).toContain('[Review and sign in Stratum](https://stellar-stratum.xyz/?r=abc)');
  });

  it('says that the CI has signed and a human signature is still missing', () => {
    const message = messageOf(request, { hash: 'abc', xdr: '', stored: true, signed: { weight: 1, threshold: 2 } });
    expect(message).toContain('is signed by the CI (1 of 2) and waits for the human signature');
  });

  it('sends the signers to the Import tab when the transaction is too large for Refractor', () => {
    const message = messageOf(request, { hash: 'abc', xdr: '', stored: false });
    expect(message).toContain('choose Import');
    expect(message).toContain('`abc`');
  });
});

describe('checkRef', () => {
  it('allows every ref when none are listed', () => {
    expect(() => checkRef('', 'refs/heads/anything')).not.toThrow();
  });

  it('allows a tag that matches a pattern and a branch that is listed', () => {
    expect(() => checkRef('refs/tags/v*', 'refs/tags/v1.2.0')).not.toThrow();
    expect(() => checkRef('refs/tags/v*,refs/heads/main', 'refs/heads/main')).not.toThrow();
  });

  it('reads patterns separated by new lines', () => {
    expect(() => checkRef('refs/heads/release\nrefs/tags/v*', 'refs/tags/v2')).not.toThrow();
  });

  it('refuses a ref that is not listed, such as a pull request or another branch', () => {
    expect(() => checkRef('refs/tags/v*', 'refs/heads/main')).toThrow('not one of the allowed refs: refs/tags/v*');
    expect(() => checkRef('refs/heads/main', 'refs/pull/7/merge')).toThrow('refs/pull/7/merge');
  });

  it('keeps a single star inside one name and lets a double star cross slashes', () => {
    expect(() => checkRef('refs/heads/release/*', 'refs/heads/release/1.0/hotfix')).toThrow();
    expect(() => checkRef('refs/heads/release/**', 'refs/heads/release/1.0/hotfix')).not.toThrow();
  });

  it('treats a dot in a pattern as a dot', () => {
    expect(() => checkRef('refs/tags/v1.0', 'refs/tags/v1x0')).toThrow();
  });
});
