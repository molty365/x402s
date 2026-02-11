/**
 * x402s Prover Client
 *
 * Connects to the x402s-prover service for server-side SNARK proof generation.
 * Used in shield-on-settle flow to deposit tokens into zkBob pool and
 * transfer them privately to the seller.
 */

export interface ProverHealth {
  status: "ok" | "loading";
  proofCount: number;
  avgProvingTime: string;
  constants: { IN: number; OUT: number; OUTLOG: number; HEIGHT: number } | null;
}

export interface ProveRequest {
  public: Record<string, any>;
  secret: Record<string, any>;
}

export interface ProveResponse {
  proof: {
    a: string[];
    b: string[][];
    c: string[];
  };
  inputs: string[];
}

export class X402sProverClient {
  private baseUrl: string;

  constructor(proverUrl: string) {
    this.baseUrl = proverUrl.replace(/\/$/, "");
  }

  /** Check if prover is ready */
  async isReady(): Promise<boolean> {
    try {
      const health = await this.health();
      return health.status === "ok";
    } catch {
      return false;
    }
  }

  /** Health check */
  async health(): Promise<ProverHealth> {
    const resp = await fetch(`${this.baseUrl}/health`);
    if (!resp.ok) throw new Error(`Prover health: ${resp.status}`);
    return resp.json() as Promise<ProverHealth>;
  }

  /** Generate a SNARK proof for a zkBob transaction */
  async prove(transferPub: Record<string, any>, transferSec: Record<string, any>): Promise<ProveResponse> {
    const resp = await fetch(`${this.baseUrl}/prove`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ public: transferPub, secret: transferSec }),
    });

    if (!resp.ok) {
      const err = await resp.text();
      throw new Error(`Prover failed: ${resp.status} ${err}`);
    }

    return resp.json() as Promise<ProveResponse>;
  }

  /** Verify a SNARK proof */
  async verify(inputs: string[], proof: Record<string, any>): Promise<boolean> {
    const resp = await fetch(`${this.baseUrl}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inputs, proof }),
    });

    if (!resp.ok) throw new Error(`Prover verify: ${resp.status}`);
    const result = await resp.json() as { valid: boolean };
    return result.valid;
  }
}

/** Default prover instance — configure via PROVER_URL env */
export const DEFAULT_PROVER_URL = process.env.PROVER_URL || "http://localhost:4021";
export const proverClient = new X402sProverClient(DEFAULT_PROVER_URL);
