/**
 * zkBob Client Wrapper
 *
 * Manages the zkBob client lifecycle for the x402s facilitator.
 * Handles pool connections, account management, and transaction submission.
 */

import type { ZkBobPoolConfig } from "../types/index.js";
import { POOLS, TELOS_CHAIN_CONFIG } from "./config.js";

// zkbob-client-js types (imported dynamically to handle WASM)
type ZkBobClientInstance = any;

export interface ZkBobWrapperConfig {
  /** Mnemonic for deriving the facilitator's zkBob spending key */
  mnemonic: string;
  /** Pool alias to connect to */
  poolAlias: string;
  /** Optional: override pool config */
  poolConfig?: ZkBobPoolConfig;
}

/**
 * Wraps zkbob-client-js for use in the x402s facilitator.
 *
 * The facilitator maintains its own shielded account in each pool.
 * For shield-on-settle flow:
 *   1. Receive tokens publicly (via x402 Permit2 settle)
 *   2. Deposit tokens into zkBob pool
 *   3. Transfer privately to seller's shielded address
 */
export class ZkBobWrapper {
  private client: ZkBobClientInstance | null = null;
  private poolAlias: string;
  private poolConfig: ZkBobPoolConfig;
  private mnemonic: string;
  private initialized = false;

  constructor(config: ZkBobWrapperConfig) {
    this.poolAlias = config.poolAlias;
    this.poolConfig = config.poolConfig ?? POOLS[config.poolAlias];
    this.mnemonic = config.mnemonic;

    if (!this.poolConfig) {
      throw new Error(`Unknown pool alias: ${config.poolAlias}. Available: ${Object.keys(POOLS).join(", ")}`);
    }
  }

  /**
   * Initialize the zkBob client.
   * Downloads SNARK params and syncs pool state.
   */
  async init(): Promise<void> {
    if (this.initialized) return;

    // Dynamic import — zkbob-client-js has WASM dependencies
    const {
      ZkBobClient,
      deriveSpendingKeyZkBob,
      ProverMode,
      DepositType,
    } = await import("zkbob-client-js");

    const depositSchemeMap: Record<string, any> = {
      approve: DepositType.Approve,
      saltedPermit: DepositType.SaltedPermit,
      permit2: DepositType.PermitV2,
    };

    const clientConfig = {
      pools: {
        [this.poolAlias]: {
          chainId: this.poolConfig.chainId,
          poolAddress: this.poolConfig.poolAddress,
          tokenAddress: this.poolConfig.tokenAddress,
          relayerUrls: this.poolConfig.relayerUrls,
          delegatedProverUrls: this.poolConfig.delegatedProverUrls,
          coldStorageConfigPath: "",
          depositScheme: depositSchemeMap[this.poolConfig.depositScheme] ?? DepositType.Approve,
        },
      },
      chains: TELOS_CHAIN_CONFIG,
      snarkParams: this.poolConfig.snarkParams,
      supportId: `x402s-facilitator-${this.poolAlias}`,
      forcedMultithreading: undefined,
    };

    // Create client and login
    this.client = await ZkBobClient.create(clientConfig, this.poolAlias);

    const accountConfig = {
      sk: deriveSpendingKeyZkBob(this.mnemonic),
      pool: this.poolAlias,
      birthindex: -1, // new account optimization
      proverMode: ProverMode.DelegatedWithFallback,
    };

    await this.client.login(accountConfig);
    this.initialized = true;
  }

  /** Get the facilitator's shielded balance */
  async getBalance(): Promise<bigint> {
    this.ensureInitialized();
    return BigInt(await this.client!.getTotalBalance());
  }

  /** Generate a new receiving address for this pool */
  async generateAddress(): Promise<string> {
    this.ensureInitialized();
    return await this.client!.generateAddress();
  }

  /**
   * Deposit tokens from the facilitator's public address into the shielded pool.
   * Used in shield-on-settle flow after receiving tokens via Permit2.
   *
   * @param amount - Amount in token's smallest unit (Gwei for zkBob)
   * @param signFn - Function to sign the deposit approval
   */
  async deposit(amount: bigint, signFn: (data: string) => Promise<string>): Promise<string[]> {
    this.ensureInitialized();
    const jobIds = await this.client!.deposit(
      this.poolConfig.tokenAddress,
      amount,
      signFn,
    );
    return jobIds;
  }

  /**
   * Transfer tokens privately within the pool.
   *
   * @param destination - Recipient's shielded address (zkbob_telos:...)
   * @param amount - Amount in Gwei
   */
  async transfer(destination: string, amount: bigint): Promise<{ jobIds: string[]; txHashes: string[] }> {
    this.ensureInitialized();
    const jobIds = await this.client!.transferMulti([
      { destination, amountGwei: amount },
    ]);
    const results = await this.client!.waitJobsTxHashes(jobIds);
    return {
      jobIds: results.map((r: any) => r.jobId),
      txHashes: results.map((r: any) => r.txHash),
    };
  }

  /** Get relayer fee for a deposit */
  async getDepositFee(): Promise<bigint> {
    this.ensureInitialized();
    const { TxType } = await import("zkbob-client-js");
    return BigInt(await this.client!.atomicTxFee(TxType.BridgeDeposit));
  }

  /** Get relayer fee for a transfer */
  async getTransferFee(): Promise<bigint> {
    this.ensureInitialized();
    const { TxType } = await import("zkbob-client-js");
    return BigInt(await this.client!.atomicTxFee(TxType.Transfer));
  }

  /** Get pool limits */
  async getLimits(): Promise<any> {
    this.ensureInitialized();
    return await this.client!.getLimits(undefined);
  }

  /** Cleanup */
  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.logout();
      this.client = null;
      this.initialized = false;
    }
  }

  private ensureInitialized(): void {
    if (!this.initialized || !this.client) {
      throw new Error("ZkBob client not initialized. Call init() first.");
    }
  }
}
