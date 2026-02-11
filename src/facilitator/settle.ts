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
import type { X402sProverClient } from "../zkbob/prover.js";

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
  prover?: X402sProverClient;
  rpcUrl: string;
  privateKey: `0x${string}`;
  permit2ProxyAddress: `0x${string}`;
  /** zkBob pool contract address for deposits */
  poolAddress?: `0x${string}`;
  /** Token address for ERC20 approvals */
  tokenAddress?: `0x${string}`;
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
  const walletClient = createWalletClient({ account, chain: { id: 40, name: "Telos", nativeCurrency: { name: "TLOS", symbol: "TLOS", decimals: 18 }, rpcUrls: { default: { http: [ctx.rpcUrl] } } }, transport: http(ctx.rpcUrl) });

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

    console.log(`[x402s] Permit2 settlement confirmed: ${settleTx}`);
    console.log(`[x402s] Tokens received. Starting private routing...`);

    // Step 2: Route tokens through zkBob for private delivery
    // This is async — the public settlement already succeeded
    const privateResult = await routePrivately(ctx, payload, requirements).catch(err => {
      console.error(`[x402s] Private routing failed (tokens safe in facilitator): ${err.message}`);
      return null;
    });

    return {
      success: true,
      txHash: settleTx,
      jobIds: privateResult?.jobIds || [],
      ...(privateResult ? {} : { error: "public_settlement_ok_private_routing_pending" }),
    };
  } catch (error: any) {
    return { success: false, error: `shield_on_settle_failed: ${error.message}` };
  }
}

// zkBob pool ABI for deposits
const ZKBOB_POOL_ABI = [
  {
    type: "function",
    name: "appendDirectDeposit",
    inputs: [
      { name: "_fallbackUser", type: "address" },
      { name: "_amount", type: "uint256" },
      { name: "_zkAddress_diversifier", type: "bytes10" },
      { name: "_zkAddress_pk", type: "bytes32" },
    ],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "nonpayable",
  },
] as const;

/**
 * Route tokens privately through zkBob.
 * 
 * Uses Direct Deposit (no SNARK proof needed for deposit):
 *   1. Approve pool to spend tokens
 *   2. Call appendDirectDeposit on pool contract
 *   3. Relayer processes the deposit into the Merkle tree
 *   4. (Future) Transfer within pool to seller's shielded address
 * 
 * Direct Deposit is the server-friendly path — no SNARK proof needed
 * for the deposit itself. The pool contract handles it.
 * 
 * For full privacy (deposit → in-pool transfer → withdraw), the prover
 * service generates SNARK proofs for the in-pool transfer step.
 */
async function routePrivately(
  ctx: SettleContext,
  payload: X402sPayload,
  requirements: X402sPaymentRequirements,
): Promise<{ jobIds: string[] } | null> {
  if (!ctx.poolAddress || !ctx.tokenAddress) {
    console.log("[x402s] Pool/token address not configured — skipping private routing");
    return null;
  }

  const account = privateKeyToAccount(ctx.privateKey);
  const publicClient = createPublicClient({ transport: http(ctx.rpcUrl) });
  const walletClient = createWalletClient({ account, chain: { id: 40, name: "Telos", nativeCurrency: { name: "TLOS", symbol: "TLOS", decimals: 18 }, rpcUrls: { default: { http: [ctx.rpcUrl] } } }, transport: http(ctx.rpcUrl) });

  const amount = BigInt(payload.amount);

  // Step 2a: Approve zkBob pool to spend tokens
  console.log(`[x402s] Approving pool ${ctx.poolAddress} to spend ${amount} tokens...`);
  const approveTx = await walletClient.writeContract({
    address: ctx.tokenAddress,
    abi: ERC20_ABI,
    functionName: "approve",
    args: [ctx.poolAddress, amount],
  });
  await publicClient.waitForTransactionReceipt({ hash: approveTx });
  console.log(`[x402s] Approval confirmed: ${approveTx}`);

  // Step 2b: Direct deposit into zkBob pool
  // Parse the shielded address into diversifier + pk components
  // zkBob addresses are base58-encoded: diversifier (10 bytes) + pk (32 bytes)
  const zkAddr = payload.destinationShielded;
  console.log(`[x402s] Direct deposit ${amount} to shielded address: ${zkAddr}`);

  // For direct deposit, the zkAddress is parsed by the pool contract
  // The fallback user is our facilitator address (gets tokens back if DD fails)
  const ddTx = await walletClient.writeContract({
    address: ctx.poolAddress,
    abi: ZKBOB_POOL_ABI,
    functionName: "appendDirectDeposit",
    args: [
      account.address, // fallback to facilitator
      amount,
      zkAddr.slice(0, 22) as `0x${string}`, // diversifier (10 bytes = 20 hex + 0x)
      zkAddr.slice(22) as `0x${string}`, // pk (32 bytes = 64 hex)
    ],
  });

  const ddReceipt = await publicClient.waitForTransactionReceipt({ hash: ddTx });
  console.log(`[x402s] Direct deposit submitted: ${ddTx} (status: ${ddReceipt.status})`);

  if (ddReceipt.status !== "success") {
    throw new Error(`Direct deposit failed: ${ddTx}`);
  }

  // The relayer will process the direct deposit and include it in the Merkle tree.
  // The recipient can then withdraw or transfer within the pool.
  console.log(`[x402s] ✅ Private routing complete. Tokens deposited to shielded address.`);

  return { jobIds: [ddTx] };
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
