# x402s Developer Guide

> Add private payments to your API in minutes. Like x402, but with privacy.

## Overview

x402s extends the [x402 protocol](https://github.com/coinbase/x402) with zero-knowledge privacy. When a client hits your paywall, they can choose to pay privately — the server gets paid, the content unlocks, but no one can link the payment to the payer.

**Two privacy modes:**
- **Shielded Transfer** — buyer is already in a zkBob pool. Fully private, zero public footprint.
- **Shield-on-Settle** — buyer pays normally via Permit2. The facilitator handles privacy routing automatically.

## Quick Start

### 1. Install

```bash
npm install x402s
```

### 2. Add a Paywall (Express)

```typescript
import { x402sPaywall } from 'x402s/middleware';

// Protect a route with private payments
app.get('/premium/:id', x402sPaywall({
  price: '0.01',           // 0.01 USDC.e
  asset: 'USDC.e',
  network: 'eip155:40',    // Telos EVM
  pool: 'USDC.e-telos',
  payTo: '0xYourAddress',
  payToShielded: 'zkbob_telos1...',  // Your zkBob address
  facilitatorUrl: 'https://your-facilitator.example.com',
}), (req, res) => {
  res.json({ content: 'Premium content here' });
});
```

### 3. Client-Side Payment

```typescript
import { x402sClient } from 'x402s/client';

const client = new x402sClient({
  walletProvider: window.ethereum,
  preferPrivate: true,  // Default to x402s when available
});

// Fetch with automatic payment handling
const response = await client.fetch('https://api.example.com/premium/123');
const data = await response.json();
```

## Architecture

```
Client                    Server                  Facilitator           zkBob
  |                         |                         |                   |
  |-- GET /premium -------->|                         |                   |
  |<-- 402 + requirements --|                         |                   |
  |                         |                         |                   |
  |-- Sign Permit2 ------->|                         |                   |
  |                         |-- POST /private-verify ->|                  |
  |                         |<-- { isValid: true } ---|                   |
  |                         |                         |                   |
  |                         |-- POST /private-settle ->|                  |
  |                         |                         |-- Permit2 settle ->|
  |                         |                         |-- Approve pool --->|
  |                         |                         |-- Direct Deposit ->|
  |                         |<-- { success: true } ---|                   |
  |                         |                         |                   |
  |<-- 200 + content ------|                         |                   |
```

## Payment Requirements

When a client requests a protected resource, the server returns HTTP 402 with requirements:

```json
{
  "scheme": "exact",
  "network": "eip155:40",
  "asset": "USDC.e",
  "price": "0.01",
  "payTo": "0xSellerPublicAddress",
  "payToShielded": "zkbob_telos1...",
  "privacyMethods": ["shielded-transfer", "shield-on-settle"],
  "pool": "USDC.e-telos",
  "facilitator": "https://facilitator.example.com"
}
```

### Fields

| Field | Type | Description |
|-------|------|-------------|
| `scheme` | `"exact"` | Payment scheme (exact amount) |
| `network` | `string` | CAIP-2 network ID (`eip155:40` for Telos) |
| `asset` | `string` | Token symbol (`USDC.e`, `TLOS`) |
| `price` | `string` | Amount in token units |
| `payTo` | `string` | Public payment address (fallback) |
| `payToShielded` | `string` | zkBob shielded address (preferred) |
| `privacyMethods` | `string[]` | Accepted privacy methods |
| `pool` | `string` | zkBob pool alias |
| `facilitator` | `string` | x402s facilitator URL |

## Running Your Own Facilitator

The facilitator is the server-side component that verifies and settles payments.

### Prerequisites
- Node.js 18+
- Bun 1.0+ (for the prover service)
- A funded Telos wallet (for gas on shield-on-settle transactions)
- A zkBob account (mnemonic) for the shielded pool

### Setup

```bash
# Clone and install
git clone https://github.com/molty365/x402s.git
cd x402s
npm install

# Configure
cp .env.example .env
# Edit .env with your keys:
#   ZKBOB_MNEMONIC=your twelve word mnemonic phrase here
#   FACILITATOR_PRIVATE_KEY=0x...
#   PROVER_URL=http://localhost:4021

# Start prover (separate terminal)
git clone https://github.com/molty365/x402s-prover.git
cd x402s-prover
bun install
bun run src/server.ts

# Start facilitator
cd x402s
npm start
```

### API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health check |
| `/status` | GET | Pool info and balances |
| `/supported-kinds` | GET | Supported payment schemes |
| `/private-verify` | POST | Verify a payment payload |
| `/private-settle` | POST | Settle a payment |

### Verify Request

```json
POST /private-verify
{
  "payload": {
    "scheme": "exact",
    "privacyMethod": "shield-on-settle",
    "pool": "USDC.e-telos",
    "network": "eip155:40",
    "amount": "10000",
    "destinationShielded": "zkbob_telos1...",
    "permit2Payload": {
      "permit2Authorization": { ... },
      "signature": "0x...",
      "witness": { ... }
    }
  },
  "requirements": { ... }
}
```

### Settle Request

Same body as verify. On success:

```json
{
  "success": true,
  "txHash": "0x...",
  "jobIds": ["0x..."]
}
```

## Supported Pools

| Pool | Token | Decimals | Pool Address |
|------|-------|----------|-------------|
| `USDC.e-telos` | USDC.e (Stargate) | 6 | `0xe47A4F0099cA16d61C678Dc75911F91e11deDAa3` |
| `TLOS-telos` | WTLOS | 18 | `0xB5340818eE78D6221f631495346E2e55DA5BcA58` |

## Deployed Contracts (Telos Mainnet)

| Contract | Address |
|----------|---------|
| x402 Exact Permit2 Proxy | `0xb378Ec90C9848602875221Ba0911B342821c895A` |
| x402 Upto Permit2 Proxy | `0x1517752e331575fFF01009Ab9E8615C0C7927A3f` |
| Permit2 | `0x000000000022D473030F116dDEE9F6B43aC78BA3` |
| USDC.e | `0xF1815bd50389c46847f0Bda824eC8da914045D14` |

## Privacy Guarantees

### Shielded Transfer (Full Privacy)
- ✅ No public link between payer and payee
- ✅ Amount hidden inside the pool
- ✅ Proof generated client-side (never leaves browser)
- ✅ Only Merkle root commitment visible on-chain

### Shield-on-Settle (Practical Privacy)
- ✅ Seller receives payment privately
- ⚠️ Payer → facilitator link is visible (Permit2 on-chain)
- ✅ Facilitator → seller link is private (via zkBob)
- ✅ No direct on-chain link between payer and seller

## FAQ

**Q: Do users need to be in a zkBob pool to pay?**
No. Shield-on-settle lets anyone pay with standard USDC.e. The facilitator handles the privacy routing.

**Q: What does it cost?**
Telos gas (~0.01 TLOS per tx) + relayer fee (~0.11 USDC.e). The facilitator can absorb these or pass them to the buyer.

**Q: Is it audited?**
The zkBob contracts on Telos are the same audited contracts deployed by Protofire. The x402s facilitator and prover are new and should be reviewed before production use with significant funds.

**Q: Can I use this on other chains?**
x402s is currently Telos-only (where zkBob pools exist). The architecture is portable to any EVM chain with shielded pool infrastructure.

## Links

- **x402s Facilitator:** https://github.com/molty365/x402s
- **x402s Prover:** https://github.com/molty365/x402s-prover
- **x402 (Coinbase):** https://github.com/coinbase/x402
- **Telos Privacy App:** https://privacy.telos.protofire.io
- **Telos Network:** https://telos.net
