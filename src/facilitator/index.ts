/**
 * x402s Facilitator
 *
 * Manages zkBob client lifecycle and routes verify/settle requests.
 */

import type {
  X402sPayload,
  X402sVerifyResponse,
  X402sSettleResponse,
  X402sPaymentRequirements,
  X402sFacilitatorConfig,
} from "../types/index.js";
import { ZkBobWrapper } from "../zkbob/client.js";
import { verify } from "./verify.js";
import { settle } from "./settle.js";

export class X402sFacilitator {
  private zkbobClients: Map<string, ZkBobWrapper> = new Map();
  private config: X402sFacilitatorConfig;

  constructor(config: X402sFacilitatorConfig) {
    this.config = config;
  }

  /** Initialize zkBob clients for configured pools */
  async init(): Promise<void> {
    for (const [alias, poolConfig] of Object.entries(this.config.pools)) {
      const wrapper = new ZkBobWrapper({
        mnemonic: this.config.mnemonic,
        poolAlias: alias,
        poolConfig,
      });
      await wrapper.init();
      this.zkbobClients.set(alias, wrapper);
      console.log(`[x402s] Initialized pool: ${alias}`);
    }
  }

  /** Get zkBob client for a pool */
  private getClient(pool: string): ZkBobWrapper {
    const client = this.zkbobClients.get(pool);
    if (!client) {
      throw new Error(`Pool not initialized: ${pool}. Available: ${[...this.zkbobClients.keys()].join(", ")}`);
    }
    return client;
  }

  /** Verify a private payment */
  async verify(
    payload: X402sPayload,
    requirements: X402sPaymentRequirements,
  ): Promise<X402sVerifyResponse> {
    const client = this.getClient(payload.pool);
    return verify(client, payload, requirements);
  }

  /** Settle a private payment */
  async settle(
    payload: X402sPayload,
    requirements: X402sPaymentRequirements,
  ): Promise<X402sSettleResponse> {
    const client = this.getClient(payload.pool);
    return settle(
      {
        zkbob: client,
        rpcUrl: this.config.rpcUrl,
        privateKey: this.config.privateKey as `0x${string}`,
        permit2ProxyAddress: "0xb378Ec90C9848602875221Ba0911B342821c895A", // Telos deployment
      },
      payload,
      requirements,
    );
  }

  /** Get facilitator status */
  async status(): Promise<Record<string, any>> {
    const pools: Record<string, any> = {};
    for (const [alias, client] of this.zkbobClients) {
      try {
        const balance = await client.getBalance();
        const address = await client.generateAddress();
        const depositFee = await client.getDepositFee();
        const transferFee = await client.getTransferFee();
        pools[alias] = {
          balance: balance.toString(),
          shieldedAddress: address,
          fees: {
            deposit: depositFee.toString(),
            transfer: transferFee.toString(),
          },
          status: "connected",
        };
      } catch (error: any) {
        pools[alias] = { status: "error", error: error.message };
      }
    }
    return { pools, network: "eip155:40" };
  }

  /** Cleanup all connections */
  async shutdown(): Promise<void> {
    for (const [alias, client] of this.zkbobClients) {
      await client.disconnect();
      console.log(`[x402s] Disconnected pool: ${alias}`);
    }
    this.zkbobClients.clear();
  }
}

export { verify } from "./verify.js";
export { settle } from "./settle.js";
