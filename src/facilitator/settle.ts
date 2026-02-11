/**
 * x402s Settlement Logic
 *
 * Executes private payments through zkBob shielded pools.
 */

import { createPublicClient, createWalletClient, http, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import type {
  X402sPayload,
  X402sSettleResponse,
  X402sPaymentRequirements,
} from "../types/index.js";
import type { ZkBobWrapper } from "../zkbob/client.js";

// x402 Permit2 proxy ABI (settle function)
const EXACT_PROXY_ABI = parseAbi([
  "function settle(tuple(tuple(address token, uint256 amount) permitted, uint256 nonce, uint256 deadline) permit, address owner, tuple(address to, uint256 validAfter, bytes extra) witness, bytes signature) external",
]);

// ERC20 approve ABI
const ERC20_ABI = parseAbi([
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function balanceOf(address account) external view returns (uint256)",
]);

interface SettleContext {
  zkbob: ZkBobWrapper;
  rpcUrl: string;
  privateKey: `0x${string}`;
  /** x402 Permit2 proxy address on this chain */
  permit2ProxyAddress: `0x${string}`;
}

/**
 * Settle a shielded transfer.
 * The buyer has already prepared a zkBob proof — we just relay it.
 */
async function settleShieldedTransfer(
  ctx: SettleContext,
  payload: X402sPayload,
): Promise<X402sSettleResponse> {
  if (!payload.shieldedTransfer) {
    return { success: false, error: "missing_shielded_transfer_data" };
  }

  try {
    // The proof was prepared client-side; submit to relayer
    // In practice, the client submits directly to the relayer
    // The facilitator just verifies the commitment was included
    const result = await ctx.zkbob.transfer(
      payload.destinationShielded,
      BigInt(payload.amount),
    );

    return {
      success: true,
      jobIds: result.jobIds,
      txHash: result.txHashes[0],
    };
  } catch (error: any) {
    return { success: false, error: `shielded_transfer_failed: ${error.message}` };
  }
}

/**
 * Settle via shield-on-settle flow.
 *
 * Steps:
 * 1. Settle the standard x402 Permit2 payment (tokens go to facilitator)
 * 2. Approve zkBob pool to spend the received tokens
 * 3. Deposit tokens into zkBob pool
 * 4. Transfer privately to seller's shielded address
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

  const publicClient = createPublicClient({
    transport: http(ctx.rpcUrl),
  });

  const walletClient = createWalletClient({
    account,
    transport: http(ctx.rpcUrl),
  });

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

    // Wait for settlement confirmation
    const settleReceipt = await publicClient.waitForTransactionReceipt({
      hash: settleTx,
    });

    if (settleReceipt.status !== "success") {
      return { success: false, error: "permit2_settlement_failed", txHash: settleTx };
    }

    // Step 2: Approve zkBob pool to spend tokens
    const amount = BigInt(payload.amount);
    const poolAddress = requirements.pool === "USDC.e-telos"
      ? "0xe47A4F0099cA16d61C678Dc75911F91e11deDAa3"
      : "0xB5340818eE78D6221f631495346E2e55DA5BcA58";

    const approveTx = await walletClient.writeContract({
      address: permit2Authorization.permitted.token as `0x${string}`,
      abi: ERC20_ABI,
      functionName: "approve",
      args: [poolAddress as `0x${string}`, amount],
    });

    await publicClient.waitForTransactionReceipt({ hash: approveTx });

    // Step 3: Deposit into zkBob pool
    const signFn = async (data: string) => {
      return await walletClient.signMessage({ message: data });
    };
    const depositJobIds = await ctx.zkbob.deposit(amount, signFn);

    // Step 4: Transfer privately to seller
    const transferResult = await ctx.zkbob.transfer(
      payload.destinationShielded,
      amount,
    );

    return {
      success: true,
      txHash: settleTx,
      jobIds: [...depositJobIds, ...transferResult.jobIds],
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
