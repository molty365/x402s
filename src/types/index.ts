/**
 * x402s Type Definitions
 *
 * Extends x402 types with privacy-specific fields.
 */

/** zkBob pool configuration */
export interface ZkBobPoolConfig {
  chainId: number;
  poolAddress: string;
  tokenAddress: string;
  relayerUrls: string[];
  delegatedProverUrls: string[];
  depositScheme: "approve" | "saltedPermit" | "permit2";
  snarkParams: {
    transferParamsUrl: string;
    transferVkUrl: string;
  };
}

/** x402s payment payload — extends x402 with privacy fields */
export interface X402sPayload {
  /** Standard x402 scheme */
  scheme: "exact";
  /** Privacy method used */
  privacyMethod: "shielded-transfer" | "shield-on-settle";
  /** zkBob pool alias (e.g., "USDC.e-telos") */
  pool: string;
  /** Network in CAIP-2 format */
  network: string;

  // For shielded-transfer: buyer is already in pool
  shieldedTransfer?: {
    /** Sender's zkBob proof (serialized) */
    proof: string;
    /** Transfer memo (encrypted) */
    memo: string;
    /** Commitment hash */
    commitment: string;
  };

  // For shield-on-settle: standard x402 Permit2 payload + privacy routing
  permit2Payload?: {
    /** Standard Permit2 authorization from x402 */
    permit2Authorization: {
      from: string;
      spender: string;
      permitted: { token: string; amount: string };
      nonce: string;
      deadline: number;
    };
    signature: string;
    witness: {
      to: string;
      validAfter: number;
      extra: string;
    };
  };

  /** Destination shielded address (zkBob format) */
  destinationShielded: string;
  /** Amount in token units (string to avoid precision loss) */
  amount: string;
}

/** Verify response for x402s */
export interface X402sVerifyResponse {
  isValid: boolean;
  invalidReason?: string;
  privacyMethod?: string;
}

/** Settle response for x402s */
export interface X402sSettleResponse {
  success: boolean;
  /** Transaction hash (for shield-on-settle: deposit tx) */
  txHash?: string;
  /** zkBob job IDs for the private transfer */
  jobIds?: string[];
  /** Error message if failed */
  error?: string;
}

/** x402s facilitator configuration */
export interface X402sFacilitatorConfig {
  /** zkBob spending key mnemonic for the facilitator's shielded account */
  mnemonic: string;
  /** Pool configurations */
  pools: Record<string, ZkBobPoolConfig>;
  /** EVM RPC URL */
  rpcUrl: string;
  /** Facilitator's private key (for on-chain txs in shield-on-settle) */
  privateKey: string;
}

/** Payment requirements with privacy option */
export interface X402sPaymentRequirements {
  scheme: "exact";
  network: string;
  /** Standard payTo address (public fallback) */
  payTo: string;
  /** Shielded payTo address (preferred) */
  payToShielded?: string;
  /** Accepted privacy methods */
  privacyMethods: ("shielded-transfer" | "shield-on-settle")[];
  /** Price in USD string or token amount */
  price: string;
  /** Pool alias */
  pool: string;
  asset: string;
}
