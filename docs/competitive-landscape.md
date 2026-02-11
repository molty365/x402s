# x402s Competitive Landscape

> Last updated: February 11, 2026

## The Opportunity

No one is combining HTTP-layer payment protocols with zero-knowledge privacy. x402s is first to market in this intersection.

---

## x402 Ecosystem (Payment Protocol Layer)

### Coinbase x402
- **What:** HTTP 402 payment protocol for APIs and digital content. V2 launched Dec 2025.
- **Chains:** Base, Base Sepolia, Ethereum, Arbitrum, Solana + more via PRs (MegaETH, Telos pending)
- **Key partners:** Cloudflare (x402 Foundation co-founder), AI agent frameworks
- **Privacy:** None. All payments are public on-chain.
- **Our angle:** x402s extends x402, not competes. We're adding the privacy layer Coinbase didn't build. Our PR #1152 brings Telos into the standard ecosystem.

### Cloudflare x402 Integration
- **What:** x402 support in Cloudflare Workers, Agents SDK, and MCP Servers
- **Impact:** Massive distribution — any Cloudflare-powered site can add paywalls
- **Privacy:** None.
- **Our angle:** When Cloudflare sites use x402, x402s can be the privacy option alongside standard payments.

---

## Privacy Protocols (ZK/Shielded Layer)

### Railgun
- **What:** On-chain ZK privacy for DeFi on Ethereum, BSC, Polygon, Arbitrum
- **How it works:** zk-SNARKs shielded pool, similar to zkBob. Shield → transact → unshield.
- **Strengths:** Multi-chain, active DeFi integrations, Proof of Innocence compliance feature
- **Weakness:** No payment protocol integration. Pure DeFi privacy toolkit. No HTTP/API layer.
- **Our differentiation:** Railgun makes DeFi private. x402s makes *commerce* private. Different use case entirely.

### Aztec Network
- **What:** Privacy-first L2 on Ethereum. Building Noir (ZK language) and a private execution environment.
- **Status:** Still in development/testnet as of early 2026. Long-term play.
- **Strengths:** Full programmable privacy, not just transfers. Huge technical ambition.
- **Weakness:** Not live on mainnet. No payment protocol. Years away from HTTP-layer integration.
- **Our differentiation:** x402s works today on Telos mainnet. Aztec is building the future; we're shipping the present.

### zkBob (Our Infrastructure)
- **What:** Shielded token pools using zk-SNARKs. Deployed on Polygon, Optimism, Telos.
- **Status:** Live on Telos with USDC.e and TLOS pools. Proven infrastructure.
- **Relationship:** x402s builds ON TOP of zkBob. We use their pool contracts, relayers, and SNARK circuits.
- **Note:** zkBob itself has no payment protocol — it's purely a transfer privacy tool.

### Tornado Cash (defunct/sanctioned)
- **What:** Was the dominant Ethereum mixer before OFAC sanctions (Aug 2022).
- **Status:** Smart contracts still exist but sanctioned. Community forks exist.
- **Relevance:** Proved demand for on-chain privacy. Also proved the regulatory risk.
- **Our differentiation:** x402s uses Direct Deposits (not mixing) and could integrate compliance (Proof of Innocence-style) in the future. Very different architecture from a mixer.

---

## Payment Protocols (Non-Privacy)

### Lightning Network (Bitcoin)
- **What:** L2 payment channels for Bitcoin. Fast, cheap, somewhat private (channel state is off-chain).
- **Privacy:** Better than on-chain Bitcoin, but not ZK-private. Channel opens/closes are public.
- **Payment integration:** LNURL, Lightning Address, Bolt11/Bolt12 — well-established payment UX
- **Our differentiation:** Lightning is Bitcoin-only and requires channel management. x402s is EVM-native, uses stablecoins, and provides cryptographic privacy guarantees (ZK proofs, not just obscurity).

### Superfluid / Sablier (Streaming)
- **What:** Token streaming protocols for subscriptions and payroll.
- **Privacy:** None.
- **Relevance:** Different payment model (streaming vs. one-shot). Not competing directly.

### Request Network
- **What:** Decentralized payment request protocol. Invoicing, accounting, payroll.
- **Privacy:** Has "confidential payments" using ZK proofs, but focused on invoicing, not HTTP-layer.
- **Our differentiation:** Request is B2B invoicing. x402s is API/content monetization. Different market.

---

## "Private Commerce" / Privacy-as-a-Service

### Nym (Mixnet)
- **What:** Network-level privacy (like Tor but incentivized). Protects metadata, not payment content.
- **Relevance:** Complementary — Nym hides *who* is connecting, x402s hides *who* is paying.

### Secret Network
- **What:** Privacy-first L1 with encrypted smart contract state.
- **Payment integration:** None at HTTP layer.
- **Our differentiation:** Secret is a whole separate chain. x402s works on existing EVM infrastructure.

### Firo (formerly Zcoin)
- **What:** Privacy coin with Lelantus protocol.
- **Relevance:** Pure currency play, no programmable payments or HTTP integration.

---

## Why x402s Is Unique

**No one else occupies our intersection:**

```
                    Privacy
                       ↑
                       |
           Railgun  •  |  • x402s ← WE ARE HERE
           Aztec    •  |
                       |
          ─────────────┼──────────── Payment Protocol
                       |
                    •  |  • x402 (Coinbase)
            Lightning  |  • Cloudflare x402
                       |
```

1. **Only private HTTP 402 implementation** — nobody else has combined x402 with ZK privacy
2. **Works today** — live on Telos mainnet, not testnet or roadmap
3. **Extends the standard** — builds on Coinbase's x402, not a fork or competitor
4. **Two privacy tiers** — shielded transfer (full) and shield-on-settle (practical)
5. **Server-side proving** — our prover service enables automation that browser-only solutions can't
6. **Stablecoin-first** — USDC.e payments, not volatile tokens

### The Thesis

> Privacy protocols exist. Payment protocols exist. Nobody connected them at the HTTP layer. x402s is that connection — making payments as private as the browsing that HTTPS already protects.

The market is wide open. The closest competitor would need to: build zkBob-level infrastructure, integrate with x402, deploy proxy contracts, build a prover service, and create facilitator software. We've done all of that.
