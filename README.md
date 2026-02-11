# x402s — Private HTTP 402 Payments

**x402s** extends the [x402](https://github.com/coinbase/x402) protocol with privacy-preserving payments using zero-knowledge proofs. Like HTTPS added encryption to HTTP, x402s adds privacy to x402.

The "s" stands for **secure/shielded/stealth**.

## How It Works

Standard x402 payments are transparent — anyone can see who paid whom and how much. x402s routes payments through [zkBob](https://zkbob.com/) shielded pools, breaking the on-chain link between payer and payee.

```
Standard x402:  Buyer → [visible on-chain transfer] → Seller
x402s:          Buyer → [deposit to shielded pool] → [private transfer] → Seller withdraws
```

## Architecture

x402s is a **facilitator extension** for x402. It adds two private settlement flows:

### Flow 1: Shielded Transfer (both parties in pool)
1. Buyer has funds in zkBob shielded pool
2. Buyer signs a private transfer to seller's shielded address
3. Facilitator verifies the transfer proof and submits to relayer
4. Seller receives funds in their shielded balance

### Flow 2: Shield-on-Settle (buyer has regular tokens)
1. Buyer approves tokens + signs x402 payment header
2. Facilitator receives payment via standard Permit2 flow
3. Facilitator deposits received tokens into zkBob pool
4. Facilitator transfers to seller's shielded address
5. Net effect: buyer paid publicly, but seller received privately

## Supported Networks

| Network | Token | Pool | Status |
|---------|-------|------|--------|
| Telos EVM (chain 40) | USDC.e | `0xe47A...deDAa3` | ✅ Live |
| Telos EVM (chain 40) | TLOS | `0xB534...cA58` | 🔜 Planned |

## Quick Start

```typescript
import { x402sClient } from "x402s/client";
import { x402sFacilitator } from "x402s/facilitator";

// Client: create a private payment
const payment = await x402sClient.createPrivatePayment({
  pool: "USDC.e-telos",
  destination: "zkbob_telos:...", // seller's shielded address
  amount: "1000000", // 1 USDC.e (6 decimals)
});

// Facilitator: verify and settle privately
const facilitator = new x402sFacilitator({ mnemonic: "..." });
await facilitator.privateSettle(payment);
```

## Configuration

### zkBob Pool Config (Telos USDC.e)
```json
{
  "chainId": 40,
  "poolAddress": "0xe47A4F0099cA16d61C678Dc75911F91e11deDAa3",
  "tokenAddress": "0xF1815bd50389c46847f0Bda824eC8da914045D14",
  "relayerUrls": ["https://d39zrx7k37xhn.cloudfront.net/"],
  "delegatedProverUrls": ["https://prover-staging.thgkjlr.website/"],
  "depositScheme": "approve"
}
```

## License

MIT — Built by [Telos Foundation](https://telos.net)
