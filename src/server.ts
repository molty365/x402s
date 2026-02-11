/**
 * x402s Facilitator HTTP Server
 *
 * Exposes /private-verify and /private-settle endpoints
 * compatible with the x402 facilitator interface.
 */

import express from "express";
import { config } from "dotenv";
import { X402sFacilitator } from "./facilitator/index.js";
import { POOLS } from "./zkbob/config.js";
import { RELAYERS } from "./zkbob/relayer.js";
import type { X402sPayload, X402sPaymentRequirements } from "./types/index.js";

config(); // Load .env

const PORT = parseInt(process.env.PORT ?? "4020");
const MNEMONIC = process.env.ZKBOB_MNEMONIC;
const PRIVATE_KEY = process.env.FACILITATOR_PRIVATE_KEY;
const RPC_URL = process.env.TELOS_RPC_URL ?? "https://rpc.telos.net/evm";

if (!MNEMONIC) {
  console.error("❌ ZKBOB_MNEMONIC environment variable required");
  process.exit(1);
}

if (!PRIVATE_KEY) {
  console.error("❌ FACILITATOR_PRIVATE_KEY environment variable required");
  process.exit(1);
}

const app = express();
app.use(express.json());

let facilitator: X402sFacilitator;

// ─── Health / Status ───────────────────────────────────────────────

app.get("/health", (_, res) => {
  res.json({ status: "ok", service: "x402s-facilitator", version: "0.1.0" });
});

app.get("/status", async (_, res) => {
  try {
    const status = await facilitator.status();
    res.json(status);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ─── x402 Compatible Endpoints ─────────────────────────────────────

/**
 * GET /supported-kinds
 * Returns the payment schemes and networks this facilitator supports.
 */
app.get("/supported-kinds", (_, res) => {
  res.json({
    kinds: [
      {
        scheme: "exact",
        network: "eip155:40",
        privacyMethods: ["shielded-transfer", "shield-on-settle"],
        pools: Object.keys(POOLS),
      },
    ],
  });
});

/**
 * POST /private-verify
 * Verify a private payment payload.
 *
 * Body: { payload: X402sPayload, requirements: X402sPaymentRequirements }
 */
app.post("/private-verify", async (req, res) => {
  try {
    const { payload, requirements } = req.body as {
      payload: X402sPayload;
      requirements: X402sPaymentRequirements;
    };

    if (!payload || !requirements) {
      res.status(400).json({ error: "Missing payload or requirements" });
      return;
    }

    const result = await facilitator.verify(payload, requirements);
    res.json(result);
  } catch (error: any) {
    console.error("[x402s] Verify error:", error);
    res.status(500).json({ isValid: false, invalidReason: error.message });
  }
});

/**
 * POST /private-settle
 * Settle a private payment.
 *
 * Body: { payload: X402sPayload, requirements: X402sPaymentRequirements }
 */
app.post("/private-settle", async (req, res) => {
  try {
    const { payload, requirements } = req.body as {
      payload: X402sPayload;
      requirements: X402sPaymentRequirements;
    };

    if (!payload || !requirements) {
      res.status(400).json({ error: "Missing payload or requirements" });
      return;
    }

    // Verify first
    const verifyResult = await facilitator.verify(payload, requirements);
    if (!verifyResult.isValid) {
      res.status(402).json({
        success: false,
        error: `Verification failed: ${verifyResult.invalidReason}`,
      });
      return;
    }

    // Settle
    const settleResult = await facilitator.settle(payload, requirements);
    if (!settleResult.success) {
      res.status(500).json(settleResult);
      return;
    }

    res.json(settleResult);
  } catch (error: any) {
    console.error("[x402s] Settle error:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─── Startup ───────────────────────────────────────────────────────

async function main() {
  console.log("🔒 x402s Facilitator starting...");
  console.log(`   Network: Telos EVM (eip155:40)`);
  console.log(`   Pools: ${Object.keys(POOLS).join(", ")}`);
  console.log(`   Port: ${PORT}`);

  facilitator = new X402sFacilitator({
    mnemonic: MNEMONIC!,
    pools: POOLS,
    rpcUrl: RPC_URL,
    privateKey: PRIVATE_KEY!,
  });

  try {
    await facilitator.init();
    console.log("✅ zkBob pools initialized");
  } catch (error: any) {
    console.error("⚠️  zkBob init failed (server will start, but pools unavailable):", error.message);
  }

  app.listen(PORT, () => {
    console.log(`\n🔒 x402s facilitator listening on http://localhost:${PORT}`);
    console.log(`   POST /private-verify  — Verify private payments`);
    console.log(`   POST /private-settle  — Settle private payments`);
    console.log(`   GET  /supported-kinds — List supported schemes`);
    console.log(`   GET  /status          — Pool balances and fees`);
    console.log(`   GET  /health          — Health check\n`);
  });

  // Graceful shutdown
  process.on("SIGINT", async () => {
    console.log("\nShutting down...");
    await facilitator.shutdown();
    process.exit(0);
  });
}

main().catch(console.error);
