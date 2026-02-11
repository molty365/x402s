/**
 * zkBob Relayer REST API Client
 *
 * Direct HTTP interface to the zkBob relayer — no WASM/browser deps needed.
 * This is the server-side integration point for x402s facilitator.
 *
 * The relayer is the gateway to the zkBob pool. It:
 * 1. Maintains the Merkle tree state
 * 2. Accepts transaction proofs and submits them on-chain
 * 3. Reports pool info, fees, and limits
 */

export interface RelayerInfo {
  root: string;
  optimisticRoot: string;
  deltaIndex: number;
  optimisticDeltaIndex: number;
}

export interface RelayerFee {
  fee: string;
}

export interface RelayerLimits {
  deposit: {
    singleOperation: string;
    dailyForAddress: { total: string; available: string };
    dailyForAll: { total: string; available: string };
    poolLimit: { total: string; available: string };
  };
  withdraw: {
    dailyForAll: { total: string; available: string };
  };
  dd: {
    singleOperation: string;
    dailyForAddress: { total: string; available: string };
  };
  tier: string;
}

export interface JobResponse {
  jobId: string;
}

export interface JobStatus {
  state: "waiting" | "sent" | "mined" | "failed";
  txHash?: string;
  failedReason?: string;
  createdOn?: number;
  finishedOn?: number;
}

export class ZkBobRelayerClient {
  private baseUrl: string;
  private poolName: string;

  constructor(relayerUrl: string, poolName: string) {
    this.baseUrl = relayerUrl.replace(/\/$/, "");
    this.poolName = poolName;
  }

  /** Get pool Merkle tree state */
  async getInfo(): Promise<RelayerInfo> {
    return this.get("/info");
  }

  /** Get relayer fee (in token's smallest unit) */
  async getFee(): Promise<RelayerFee> {
    return this.get("/fee");
  }

  /** Get pool deposit/withdrawal limits */
  async getLimits(): Promise<RelayerLimits> {
    return this.get("/limits");
  }

  /** Get transactions from the pool (hex-encoded) */
  async getTransactions(offset = 0, limit = 100): Promise<string[]> {
    return this.get(`/transactions/v2?offset=${offset}&limit=${limit}`);
  }

  /**
   * Submit transactions to the relayer for on-chain execution.
   * The transactions are pre-computed SNARK proofs + encrypted memos
   * generated client-side by zkbob-client-js.
   *
   * @param txs Array of hex-encoded transaction data
   * @returns Job IDs for tracking
   */
  async sendTransactions(txs: string[]): Promise<JobResponse[]> {
    return this.post("/sendTransactions", txs);
  }

  /** Check status of a submitted job */
  async getJobStatus(jobId: string): Promise<JobStatus> {
    return this.get(`/job/${jobId}`);
  }

  /** Wait for a job to reach terminal state */
  async waitForJob(jobId: string, timeoutMs = 120000, pollMs = 3000): Promise<JobStatus> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const status = await this.getJobStatus(jobId);
      if (status.state === "mined" || status.state === "failed") {
        return status;
      }
      await new Promise(r => setTimeout(r, pollMs));
    }
    throw new Error(`Job ${jobId} timed out after ${timeoutMs}ms`);
  }

  /** Get root and index for proof verification */
  async getPoolState(): Promise<{ root: string; index: number }> {
    const info = await this.getInfo();
    return { root: info.root, index: info.deltaIndex };
  }

  /** Health check */
  async isHealthy(): Promise<boolean> {
    try {
      const info = await this.getInfo();
      return !!info.root;
    } catch {
      return false;
    }
  }

  /** Human-readable status */
  async status(): Promise<Record<string, any>> {
    const [info, fee, limits] = await Promise.all([
      this.getInfo(),
      this.getFee(),
      this.getLimits(),
    ]);
    return {
      pool: this.poolName,
      relayer: this.baseUrl,
      merkleRoot: info.root.slice(0, 20) + "...",
      deltaIndex: info.deltaIndex,
      fee: fee.fee,
      depositLimit: limits.deposit.singleOperation,
      poolAvailable: limits.deposit.poolLimit.available,
      healthy: true,
    };
  }

  private async get<T>(path: string): Promise<T> {
    const resp = await fetch(`${this.baseUrl}${path}`);
    if (!resp.ok) throw new Error(`Relayer ${path}: ${resp.status} ${resp.statusText}`);
    return resp.json() as Promise<T>;
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    const resp = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`Relayer ${path}: ${resp.status} ${text}`);
    }
    return resp.json() as Promise<T>;
  }
}

/** Pre-configured relayer clients for Telos pools */
export const RELAYERS = {
  "USDC.e-telos": new ZkBobRelayerClient("https://d39zrx7k37xhn.cloudfront.net", "USDC.e-telos"),
  "TLOS-telos": new ZkBobRelayerClient("https://dsw2020napxes.cloudfront.net", "TLOS-telos"),
};
