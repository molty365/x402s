/**
 * zkBob Pool Configurations for Telos
 *
 * Extracted from https://privacy.telos.protofire.io/ JS bundle
 */

import type { ZkBobPoolConfig } from "../types/index.js";

const SNARK_PARAMS_BASE = "https://telos-privacy-params-prod.s3.us-east-2.amazonaws.com";

/** Telos USDC.e shielded pool */
export const TELOS_USDC_POOL: ZkBobPoolConfig = {
  chainId: 40,
  poolAddress: "0xe47A4F0099cA16d61C678Dc75911F91e11deDAa3",
  tokenAddress: "0xF1815bd50389c46847f0Bda824eC8da914045D14", // USDC.e (Stargate)
  relayerUrls: ["https://d39zrx7k37xhn.cloudfront.net/"],
  delegatedProverUrls: ["https://prover-staging.thgkjlr.website/"],
  depositScheme: "approve",
  snarkParams: {
    transferParamsUrl: `${SNARK_PARAMS_BASE}/transfer_params.bin`,
    transferVkUrl: `${SNARK_PARAMS_BASE}/transfer_verification_key.json`,
  },
};

/** Telos WTLOS shielded pool */
export const TELOS_TLOS_POOL: ZkBobPoolConfig = {
  chainId: 40,
  poolAddress: "0xB5340818eE78D6221f631495346E2e55DA5BcA58",
  tokenAddress: "0xD102cE6A4dB07D247fcc28F366A623Df0938CA9E", // WTLOS
  relayerUrls: ["https://dsw2020napxes.cloudfront.net/"],
  delegatedProverUrls: ["https://prover-staging.thgkjlr.website/"],
  depositScheme: "approve",
  snarkParams: {
    transferParamsUrl: `${SNARK_PARAMS_BASE}/transfer_params.bin`,
    transferVkUrl: `${SNARK_PARAMS_BASE}/transfer_verification_key.json`,
  },
};

/** All available pools indexed by alias */
export const POOLS: Record<string, ZkBobPoolConfig> = {
  "USDC.e-telos": TELOS_USDC_POOL,
  "TLOS-telos": TELOS_TLOS_POOL,
};

/** Telos EVM chain config for zkBob client */
export const TELOS_CHAIN_CONFIG = {
  "40": {
    rpcUrls: ["https://rpc.telos.net/evm"],
  },
};

/** Default prover service URL */
export const DEFAULT_PROVER_URL = process.env.PROVER_URL || "http://localhost:4021";
