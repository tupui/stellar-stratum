# Stratum architecture

Stratum is a multisig wallet for Stellar. This document describes how it works today, how it will
handle smart (C) accounts, who holds which authority, and how each part is tested. How the app is
used, screen by screen, is in [USER_FLOWS.md](../USER_FLOWS.md).

## Today

Stratum is a React app built with Vite, on stellar-sdk 17 and Stellar Wallets Kit. It runs entirely in
the browser and has no server of its own.

- It builds classic transactions for G accounts: payments, path payments, contract calls, signer and
  threshold changes, and DeFi through Soroswap and DeFindex.
- The review screen explains every operation before anyone signs. A `setOptions` is explained in plain
  language, and a change that would lock the account is refused. For a contract call, the screen shows
  everything the signature authorizes, including nested token transfers. A transaction built by the
  Soroswap or DeFindex API is checked against the request before it can be signed.
- Signatures are counted only when they verify against the transaction, for every account involved and
  at the threshold its operations need.
- A value that is unknown is carried as `null`, never as 0, and nothing is decided as if it were 0. A
  check against an unknown balance is left to the network, a withdrawal from an unknown position is not
  built, and a swap whose rate the screen showed as checked against the Reflector oracle is not built
  when the oracle stops answering.
- A total (`lib/valuation.ts`) tells an asset nothing prices from a price that did not load: the first
  is left out and the total reads "at least", the second leaves the total unknown. The portfolio curve
  values moves at the prices of the total, so both cover the same assets. A DeFindex deposit the API
  does not report is checked against the account's vault shares on the network: no shares is no
  deposit, anything else is a deposit of unknown size.
- Co-signers exchange a partly signed transaction through Refractor or through QR codes. The `/sign`
  page signs on an offline device.
- A call that needs an authorization entry signed by another address is refused. Collecting these
  entries is the first step of the plan below.
- Planned: contract calls described through the draft SEP for contract display descriptors, and a
  warning before paying an address that StellarExpert's public directory flags as malicious or unsafe.

The interface follows the design canvas (see `AGENTS.md`). Its tokens, type scale and shared parts are in
[`src/index.css`](../src/index.css); the primitives in `src/components/ui` and the brand parts in
`src/components/brand` (the mark, the header, notices, the signature strip, the phone's bottom bar) build
every screen from them. The fonts (Victor Mono, Anonymous Pro, Chivo, Jersey 15) are bundled, so no
page loads a font from another site. The logo and the mountain under it are SVG files in
`public/brand`, drawn from the settled logo. Motion is stepped, plays once, and is off when the system
asks for reduced motion.

The app is served from Radicle Pages. The host publishes the commit it serves and the hash of every file
in its [manifest](https://consulting-manao.radicle.page/stellar-stratum/.git-pages/manifest.json). The
Content Security Policy is sent as a header from [`public/_headers`](../public/_headers), with
`frame-ancestors 'none'`.

## Air-gapped signing

The online device and the `/sign` page exchange QR codes. Out goes the transaction: a SEP-7 `tx`
link, which other wallets read too, when it fits a QR code of version 15 or less; otherwise an
animated QR. Back comes a Signature QR with only the signatures added on `/sign`, or the whole signed
envelope, which Import loads.

The animated QR is a multipart Uniform Resource (BCR-2020-005, BCR-2024-001), the format of Keystone
and xBull. Its parts are fountain-coded and carry a CRC-32, so they are read in any order and a missed
frame costs little. A frame holds 200 bytes, a QR code of version 12 or 13, and changes every 250 ms.
Two UR types carry the data, as CBOR maps with integer keys that are decoded strictly:

| Type | Fields |
|---|---|
| `stellar-envelope` | 1: network ID (SHA-256 of the passphrase), 2: transaction envelope XDR |
| `stellar-signature-set` | 1: transaction hash, 2: list of DecoratedSignature XDR |

Both are bound to a network, since the network ID and the hash depend on it. The online device adds
a returned signature only when it verifies for a signer of the transaction and adds weight.
Keystone's `stellar-sign-request` does not fit `/sign`: it carries what is signed, not the envelope,
and needs the key path of the device. A hardware QR signer would need its own pairing first.

Measured on testnet: a SAC transfer with three signatures is 812 bytes, a version 28 code when static
and 5 frames (1.25 s a loop) when animated. 25 payments with three signatures do not fit one code and
take 9 frames. One signature comes back in a version 9 code. `@ngraveio/bc-ur` 1.1.13 does the UR
encoding, pinned and wrapped in `src/lib/airgap/ur.ts`.

## Accounts

Stratum handles two kinds of shared accounts.

- A G account uses classic multisig: signers with weights, and a threshold per type of operation. The
  protocol defines how signatures are counted, so any wallet can co-sign.
- A C account is a [Perch](https://github.com/stellar-registry/perch) smart account. Its rules are a
  policy document in canonical JSON, identified by its SHA-256 hash. The document says who may call
  which contract and function, with how many signatures, until which ledger and under which spending
  cap. Perch compiles it into OpenZeppelin context rules, with an interpreter whose semantics are
  proven in Lean 4.

Since protocol 27, CAP-0071 lets a C account delegate its authorization to other accounts inside one
authorization entry. Hence the same Ledger key or passkey can sign for a G account and be a member of a
C account. The members all sign the same payload, which names the C account, so a signature cannot be
reused for another account. Each entry must also name the Perch rule it relies on, which is why only
Perch's own deployment tool builds such entries today.

## Signing a C account operation

```mermaid
sequenceDiagram
  participant M as Member who proposes
  participant S as Stratum
  participant R as Stellar RPC
  participant Re as Refractor
  participant C as Co-signers (phone, Ledger, custodian)
  M->>S: build the operation
  S->>R: read the policy hash installed on the account
  S->>S: show the policy only if the hash matches
  S->>R: simulate, fix call tree, nonce and expiry ledger
  S->>Re: store the pending authorization entry
  C->>Re: fetch, check the policy hash, sign
  Re->>S: signatures, until the threshold is met
  S->>R: submit, fee paid by a G account
```

1. A member builds the operation. Every contract call is decoded from pinned addresses.
2. Stratum reads the policy hash installed on the account and shows the policy only if it matches.
3. Stratum simulates the call and fixes the authorization entry: call tree, nonce and expiry ledger.
4. Each co-signer signs on their device. All the signatures go into the one entry CAP-0071 defines.
5. The transaction waits in Refractor, or travels by link or QR code without it.
6. Once the threshold is met, any co-signer submits the transaction and pays the fee from a G account.

A G account follows the same steps with the transaction hash instead of the authorization entry.

## Members

The C account column describes the plan. Today Stratum signs for G accounts only.

| Member | G account | C account |
|---|---|---|
| Ledger | Through Stellar Wallets Kit | Directly, Stellar app 6.1.0 or later |
| Other wallets | Through Stellar Wallets Kit, as the kit adds them | Only if the wallet signs CAP-0071 entries |
| Passkey | ghostsig, a G key derived from the passkey (SEP-52) | Perch's WebAuthn verifier, or ghostsig as a delegated G key |
| Custodian vault | As a classic signer | If the custodian signs entries for a delegated member |
| ML-DSA-65 key | Not possible | Perch's ML-DSA-65 verifier, key on an offline device |
| Smart account (a Nido wallet) | Not possible | As a delegated member, through CAP-0071 |

ML-DSA has no authenticator yet. The key lives on an offline device, which signs with
`@noble/post-quantum` and answers with a sequence of QR codes, since a signature is 3,309 bytes. Since
protocol 30, Stellar verifies ML-DSA natively (CAP-0087), with the same context string Perch's
verifier uses, so members keep their keys. Where the host function is not available, Perch's verifier
runs in the contract for 95.0M instructions, 23.8% of the transaction limit.

## Recovery

- A member who loses a passkey restores the key from SLIP-39 shares made by ghostsig.
- The quorum replaces a lost member with a normal policy change.
- If too many members are lost, Perch's recovery controller recovers a C account with guardians, a
  zero-knowledge proof, or both, after a delay. Under the `Loss` profile the account keeps working and
  the quorum can veto an attempt. Under `Protected` the account freezes while an attempt is authorized,
  and only the recovery evidence can cancel it.

## DeFi from a shared account

A swap quote expires long before three people have signed, so a policy can let one operator swap alone.
A swap from a C account authorizes two calls, the router call and the token transfer inside it, so the
operator gets two rules. The router rule allows the swap functions with the account as recipient, and
the token rule carries the spending cap. From a G account, swaps route through Soroswap, Aquarius,
Phoenix, Sushi and SDEX. From a C account they use Soroban pools only, since an SDEX leg is a classic
path payment that a C account cannot send.

## Refractor and custodians

Refractor stores a partly signed transaction until its threshold is met or it expires, verifies each
signature and cannot change the transaction, since a link names its hash. It merges the signatures of a
G transaction. On a C account, each member's signature goes inside the authorization entry and changes
the transaction hash. Refractor adds authorization entries and CAP-0071 in its Public Goods work
([plan](https://scf-public-goods-maintenance.github.io/projects/refractorspace/)), and until then a C
entry travels by link or QR code. Custodians connect through an interface modelled on Ripple's
simpleXRPL. A Fordefi vault co-signed a 2-of-2 Stellar account with us on mainnet in July 2026.

## Privacy and safety

Stratum keeps no data about its users and runs no server of its own. There is no account, no analytics
and no telemetry. Hardware wallet makers have leaked customer lists, and a compromised front-end library
has drained wallets, so we hold nothing that could leak.

The app is served from Radicle Pages, whose
[manifest](https://consulting-manao.radicle.page/stellar-stratum/.git-pages/manifest.json) gives the
commit and the hash of every file, with bundled libraries and a strict Content Security Policy. Every
outside service the app calls is listed in the [privacy
policy](https://stellar-stratum.xyz/legal/privacy). Partly signed transactions wait in Refractor. The
directory lookup sends StellarExpert the destination of a payment and nothing else, on mainnet only and
never from the air-gapped signer, and a failed lookup changes nothing.

## Who holds which authority

| Party | Can | Cannot |
|---|---|---|
| Members (quorum) | Approve operations within the policy, change the policy, enroll recovery | Act alone above the threshold a rule requires |
| An operator on a DeFi rule | Swap alone, to the account, within its cap | Send the output elsewhere, exceed the cap |
| Guardians | Approve a recovery statement | Move funds, change the policy outside recovery |
| Refractor | Store a partly signed transaction and collect signatures | Change it, since the link names its hash |
| Custodian | Sign as one member | Sign for the others |
| Perch's WebAuthn and ML-DSA verifiers | Check a signature | Nothing else: they have no admin |

## Contracts

Stratum adds no contract of its own. It uses Perch's stack, deployed on testnet and, as a beta, on
mainnet since 26 October 2026. The addresses and wasm hashes are in Perch's manifests,
[testnet](https://github.com/stellar-registry/perch/blob/main/deployments/testnet.json) and
[mainnet](https://github.com/stellar-registry/perch/blob/main/deployments/mainnet.json), which
`scripts/verify-deployment.sh` checks against the chain.

| Contract | Role |
|---|---|
| `perch-account`, `perch-account-factory` | The C account, deployed by the factory with its admin signers |
| `perch-doc-compiler`, `perch-interpreter` | Turn the policy document into rules, and evaluate what stock policies cannot |
| `perch-spending-limit` | Cumulative caps |
| `perch-ed25519-verifier`, `perch-webauthn-verifier` | Ed25519 and passkey members |
| `perch-mldsa-verifier` | ML-DSA-65 members, released, on mainnet after the audit |
| `perch-recovery`, `perch-zk-pool`, `perch-zk-adapter` | Recovery with guardians or a zero-knowledge proof |

Perch's audit goes through the Audit Bank, with the scope in
[docs/audit-scope.md](https://github.com/stellar-registry/perch/blob/main/docs/audit-scope.md). Until it
is published, C accounts on mainnet use only rules that lower to stock OpenZeppelin policies.

## What is built and what is reused

| Built in Stratum | Reused |
|---|---|
| Collecting and counting CAP-0071 entries for a quorum | Perch: policy document, compiler, contracts, TypeScript packages |
| Co-signer onboarding by link and passkey | ghostsig, in Stellar Wallets Kit since 2.7.0 |
| Policy view, diff and hash check, templates | Nido's passkey SDK |
| Offline ML-DSA signer with QR sequences | The Soroswap and DeFindex integration |
| Migration of a G multisig to a C quorum, quantum report | Refractor, and its planned authorization entries |
| Recovery screens for shared accounts | |
| DeFi from C accounts with an operator rule | |
| Custodian interface | |
| Directory warnings and contract display descriptors | |
| A SEP draft for multisig on C accounts | |

## Tests

- Unit tests run in CI on every push: typecheck, lint, Vitest and the build.
- End-to-end tests run on testnet with Playwright, on throwaway accounts funded by friendbot. Any
  request to a mainnet endpoint fails the test. They cover a payment signed outside the app, the
  sequence check, a 2-of-2 multisig where one signature is not enough, a Refractor link, the
  air-gapped signer, an animated QR read frame by frame with a Signature QR sent back, and `/sign`
  reading an animated QR through a camera (a generated video) with the browser offline.
- New flows come with negative tests: a key outside the quorum is refused, a tampered or outdated policy
  is refused before signing, a member removed after approving no longer counts, an expired entry is
  refused before submission, and a lock-out `setOptions` is refused.
- The offline ML-DSA signer passes the NIST ACVP ML-DSA-65 key generation and signing vectors in CI.

## Use of Stellar

Classic multisig is native to G accounts, and Soroban custom accounts make C accounts programmable.
CAP-0071 lets a G key be a member of a C account inside the account's own entry. Protocol 30 verifies
ML-DSA natively (CAP-0087) and lets a shared C account label its deposits with muxed addresses
(CAP-0084). SEP-52 defines the passkey key derivation and its backup, and the Stellar Registry publishes
our contracts with verified builds.

## Open questions

We settle a few design choices while building. How a half-signed entry moves between wallets is the
subject of the SEP discussion, and with custodians we work out signing for a delegated member. The teams
that test Stratum will help us choose recovery profiles for groups and how narrow an operator rule can
be.

## Risks

- Perch's contracts wait for their Audit Bank audit, which is part of Perch's own work. Until then, C
  accounts on mainnet use only rules that stock OpenZeppelin policies cover.
- Perch pins our CAP-0071 patch of OpenZeppelin's stellar-accounts. If it is not merged upstream, we
  keep maintaining the fork.
- A hardware wallet or a custodian that cannot sign CAP-0071 entries stays a G-account signer.
- Until Refractor accepts authorization entries, C entries travel by link or QR code.

## Limits

- The transaction is still paid and signed with Ed25519 by a G account, until stage 2 of the Quantum
  Preparedness Plan. Only the authorization of a C account can be post-quantum today.
- Perch binds a policy change to the revision it replaces, but not yet an ordinary approval. A rule
  edited in place between signing and inclusion applies to the pending operation. Stratum checks the
  policy hash on every device and keeps signature expirations short.
- Perch policies govern C accounts only, since governing a G account by contract would need CAP-72,
  which is not scheduled. Moving from G to C changes the address, so it stays optional.
- ghostsig is beta software and has not been audited. In a quorum its key is one signer among several.
