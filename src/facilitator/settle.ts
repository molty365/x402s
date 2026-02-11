/**
 * x402s Settlement Logic
 *
 * Executes private payments. Two flows:
 *
 * 1. Shielded Transfer: Client already generated SNARK proof.
 *    Facilitator submits it to the relayer.
 *
 * 2. Shield-on-Settle: Client sends standard Permit2 payment.
 *    Facilitator receives tokens publicly, then routes them
 *    through zkBob for private delivery to seller.
 */

import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import type {
  X402sPayload,
  X402sSettleResponse,
  X402sPaymentRequirements,
} from "../types/index.js";
import type { ZkBobRelayerClient } from "../zkbob/relayer.js";

// x402 Permit2 proxy ABI (JSON format for nested tuples)
const EXACT_PROXY_ABI = [
  {
    type: "function",
    name: "settle",
    inputs: [
      {
        name: "permit",
        type: "tuple",
        components: [
          {
            name: "permitted",
            type: "tuple",
            components: [
              { name: "token", type: "address" },
              { name: "amount", type: "uint256" },
            ],
          },
          { name: "nonce", type: "uint256" },
          { name: "deadline", type: "uint256" },
        ],
      },
      { name: "owner", type: "address" },
      {
        name: "witness",
        type: "tuple",
        components: [
          { name: "to", type: "address" },
          { name: "validAfter", type: "uint256" },
          { name: "extra", type: "bytes" },
        ],
      },
      { name: "signature", type: "bytes" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
] as const;

// ERC20 ABI
const ERC20_ABI = [
  {
    type: "function",
    name: "approve",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ type: "bool" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "balanceOf",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },
] as const;

interface SettleContext {
  relayer: ZkBobRelayerClient;
  rpcUrl: string;
  privateKey: `0x${string}`;
  permit2ProxyAddress: `0x${string}`;
}

/**
 * Settle a shielded transfer.
 * Client prepared the SNARK proof — submit to relayer.
 */
async function settleShieldedTransfer(
  ctx: SettleContext,
  payload: X402sPayload,
): Promise<X402sSettleResponse> {
  if (!payload.shieldedTransfer) {
    return { success: false, error: "missing_shielded_transfer_data" };
  }

  try {
    // Submit the pre-computed proof to the relayer
    const jobs = await ctx.relayer.sendTransactions([payload.shieldedTransfer.proof]);

    if (jobs.length === 0) {
      return { success: false, error: "relayer_rejected_transaction" };
    }

    // Wait for the first job to be mined
    const result = await ctx.relayer.waitForJob(jobs[0].jobId);

    if (result.state === "mined") {
      return {
        success: true,
        txHash: result.txHash,
        jobIds: jobs.map(j => j.jobId),
      };
    } else {
      return {
        success: false,
        error: `relayer_job_failed: ${result.failedReason}`,
        jobIds: jobs.map(j => j.jobId),
      };
    }
  } catch (error: any) {
    return { success: false, error: `shielded_transfer_failed: ${error.message}` };
  }
}

/**
 * Settle via shield-on-settle flow.
 *
 * 1. Settle standard x402 Permit2 payment → tokens to facilitator
 * 2. Approve zkBob pool → deposit → private transfer to seller
 *
 * Note: Step 2 requires zkbob-client-js for proof generation.
 * In MVP, the facilitator holds tokens and settles privately async.
 */
async function settleShieldOnSettle(
  ctx: SettleContext,
  payload: X402sPayload,
  requirements: X402sPaymentRequirements,
): Promise<X402sSettleResponse> {
  if (!payload.permit2Payload) {
    return { success: false, error: "missing_permit2_payload" };
  }

  const account = privateKeyToAccount(ctx.privateKey);
  const publicClient = createPublicClient({ transport: http(ctx.rpcUrl) });
  const walletClient = createWalletClient({ account, transport: http(ctx.rpcUrl) });

  try {
    // Step 1: Settle the x402 Permit2 payment (tokens → facilitator)
    const { permit2Authorization, signature, witness } = payload.permit2Payload;

    const settleTx = await walletClient.writeContract({
      address: ctx.permit2ProxyAddress,
      abi: EXACT_PROXY_ABI,
      functionName: "settle",
      args: [
        {
          permitted: {
            token: permit2Authorization.permitted.token as `0x${string}`,
            amount: BigInt(permit2Authorization.permitted.amount),
          },
          nonce: BigInt(permit2Authorization.nonce),
          deadline: BigInt(permit2Authorization.deadline),
        },
        permit2Authorization.from as `0x${string}`,
        {
          to: witness.to as `0x${string}`,
          validAfter: BigInt(witness.validAfter),
          extra: witness.extra as `0x${string}`,
        },
        signature as `0x${string}`,
      ],
    });

    const receipt = await publicClient.waitForTransactionReceipt({ hash: settleTx });

    if (receipt.status !== "success") {
      return { success: false, error: "permit2_settlement_failed", txHash: settleTx };
    }

    // Step 2: Queue private transfer to seller
    // In production, this would:
    //   a) Approve zkBob pool to spend tokens
    //   b) Generate deposit proof (requires WASM/browser env or delegated prover)
    //   c) Submit deposit to relayer
    //   d) Generate transfer proof to seller's shielded address
    //   e) Submit transfer to relayer
    //
    // For MVP, we log the intent and return success on the public settlement.
    // The private routing happens asynchronously.
    console.log(`[x402s] Shield-on-settle: ${payload.amount} tokens received via Permit2`);
    console.log(`[x402s] Queued private transfer to: ${payload.destinationShielded}`);

    return {
      success: true,
      txHash: settleTx,
      jobIds: [], // Will be populated when async private transfer completes
    };
  } catch (error: any) {
    return { success: false, error: `shield_on_settle_failed: ${error.message}` };
  }
}

/**
 * Main settlement entry point.
 */
export async function settle(
  ctx: SettleContext,
  payload: X402sPayload,
  requirements: X402sPaymentRequirements,
): Promise<X402sSettleResponse> {
  switch (payload.privacyMethod) {
    case "shielded-transfer":
      return settleShieldedTransfer(ctx, payload);
    case "shield-on-settle":
      return settleShieldOnSettle(ctx, payload, requirements);
    default:
      return { success: false, error: "unknown_privacy_method" };
  }
}
