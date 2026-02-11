/**
 * x402s Facilitator
 *
 * Server-side component that verifies and settles private payments.
 * Uses the zkBob relayer REST API (no browser/WASM deps).
 *
 * Architecture:
 * - Client (browser): uses zkbob-client-js SDK for SNARK proof generation
 * - Facilitator (server): uses relayer API for verification + on-chain settlement
 * - Relayer: submits proofs to zkBob pool contracts on Telos
 */

import type {
  X402sPayload,
  X402sVerifyResponse,
  X402sSettleResponse,
  X402sPaymentRequirements,
  X402sFacilitatorConfig,
} from "../types/index.js";
import { ZkBobRelayerClient, RELAYERS } from "../zkbob/relayer.js";
import { X402sProverClient } from "../zkbob/prover.js";
import { DEFAULT_PROVER_URL } from "../zkbob/config.js";
import { verify } from "./verify.js";
import { settle } from "./settle.js";

export class X402sFacilitator {
  private relayers: Map<string, ZkBobRelayerClient> = new Map();
  private prover: X402sProverClient;
  private config: X402sFacilitatorConfig;

  constructor(config: X402sFacilitatorConfig) {
    this.config = config;
    this.prover = new X402sProverClient(process.env.PROVER_URL || DEFAULT_PROVER_URL);

    // Initialize relayer clients for configured pools
    for (const poolAlias of Object.keys(config.pools)) {
      const relayer = RELAYERS[poolAlias as keyof typeof RELAYERS];
      if (relayer) {
        this.relayers.set(poolAlias, relayer);
      } else {
        // Custom pool — create client from config
        const poolConfig = config.pools[poolAlias];
        this.relayers.set(
          poolAlias,
          new ZkBobRelayerClient(poolConfig.relayerUrls[0], poolAlias),
        );
      }
    }
  }

  /** Initialize and verify relayer + prover connectivity */
  async init(): Promise<void> {
    for (const [alias, relayer] of this.relayers) {
      const healthy = await relayer.isHealthy();
      if (healthy) {
        console.log(`[x402s] ✅ Pool ${alias}: relayer connected`);
      } else {
        console.warn(`[x402s] ⚠️ Pool ${alias}: relayer unreachable`);
      }
    }

    // Check prover
    const proverReady = await this.prover.isReady();
    if (proverReady) {
      console.log(`[x402s] ✅ Prover: connected (${process.env.PROVER_URL || DEFAULT_PROVER_URL})`);
    } else {
      console.warn(`[x402s] ⚠️ Prover: not ready (shield-on-settle will use direct deposits)`);
    }
  }

  /** Get relayer for a pool */
  private getRelayer(pool: string): ZkBobRelayerClient {
    const relayer = this.relayers.get(pool);
    if (!relayer) {
      throw new Error(`Pool not configured: ${pool}. Available: ${[...this.relayers.keys()].join(", ")}`);
    }
    return relayer;
  }

  /** Verify a private payment */
  async verify(
    payload: X402sPayload,
    requirements: X402sPaymentRequirements,
  ): Promise<X402sVerifyResponse> {
    const relayer = this.getRelayer(payload.pool);
    return verify(relayer, payload, requirements);
  }

  /** Settle a private payment */
  async settle(
    payload: X402sPayload,
    requirements: X402sPaymentRequirements,
  ): Promise<X402sSettleResponse> {
    const relayer = this.getRelayer(payload.pool);
    const poolConfig = this.config.pools[payload.pool];
    return settle(
      {
        relayer,
        prover: this.prover,
        rpcUrl: this.config.rpcUrl,
        privateKey: this.config.privateKey as `0x${string}`,
        permit2ProxyAddress: "0xb378Ec90C9848602875221Ba0911B342821c895A",
        poolAddress: poolConfig?.poolAddress as `0x${string}`,
        tokenAddress: poolConfig?.tokenAddress as `0x${string}`,
      },
      payload,
      requirements,
    );
  }

  /** Get facilitator status with all pool info */
  async status(): Promise<Record<string, any>> {
    const pools: Record<string, any> = {};
    for (const [alias, relayer] of this.relayers) {
      try {
        pools[alias] = await relayer.status();
      } catch (error: any) {
        pools[alias] = { status: "error", error: error.message };
      }
    }
    return { pools, network: "eip155:40", version: "0.1.0" };
  }

  /** Graceful shutdown */
  async shutdown(): Promise<void> {
    console.log("[x402s] Facilitator shutting down...");
  }
}

export { verify } from "./verify.js";
export { settle } from "./settle.js";
