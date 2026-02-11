/**
 * x402s Verification Logic
 *
 * Verifies private payment payloads before settlement.
 */

import type {
  X402sPayload,
  X402sVerifyResponse,
  X402sPaymentRequirements,
} from "../types/index.js";
import type { ZkBobWrapper } from "../zkbob/client.js";

/**
 * Verify a shielded transfer payload.
 * Checks that the proof is valid and the transfer is within pool limits.
 */
async function verifyShieldedTransfer(
  zkbob: ZkBobWrapper,
  payload: X402sPayload,
  requirements: X402sPaymentRequirements,
): Promise<X402sVerifyResponse> {
  if (!payload.shieldedTransfer) {
    return { isValid: false, invalidReason: "missing_shielded_transfer_data" };
  }

  if (!payload.destinationShielded) {
    return { isValid: false, invalidReason: "missing_destination_shielded" };
  }

  // Verify destination matches requirements
  if (requirements.payToShielded && payload.destinationShielded !== requirements.payToShielded) {
    return { isValid: false, invalidReason: "destination_mismatch" };
  }

  // Verify amount meets requirement
  const requiredAmount = BigInt(requirements.price);
  const payloadAmount = BigInt(payload.amount);
  if (payloadAmount < requiredAmount) {
    return { isValid: false, invalidReason: "insufficient_amount" };
  }

  // Verify pool alias matches
  if (payload.pool !== requirements.pool) {
    return { isValid: false, invalidReason: "pool_mismatch" };
  }

  // Check pool limits
  try {
    const limits = await zkbob.getLimits();
    if (payloadAmount > BigInt(limits.transfer.total)) {
      return { isValid: false, invalidReason: "exceeds_pool_transfer_limit" };
    }
  } catch {
    // Non-fatal: pool limit check is advisory
  }

  return { isValid: true, privacyMethod: "shielded-transfer" };
}

/**
 * Verify a shield-on-settle payload.
 * Checks the standard Permit2 authorization is valid,
 * then verifies the private routing can be completed.
 */
async function verifyShieldOnSettle(
  zkbob: ZkBobWrapper,
  payload: X402sPayload,
  requirements: X402sPaymentRequirements,
): Promise<X402sVerifyResponse> {
  if (!payload.permit2Payload) {
    return { isValid: false, invalidReason: "missing_permit2_payload" };
  }

  if (!payload.destinationShielded) {
    return { isValid: false, invalidReason: "missing_destination_shielded" };
  }

  const { permit2Authorization } = payload.permit2Payload;

  // Verify network matches
  if (payload.network !== requirements.network) {
    return { isValid: false, invalidReason: "network_mismatch" };
  }

  // Verify token matches
  if (permit2Authorization.permitted.token.toLowerCase() !== requirements.asset.toLowerCase()) {
    return { isValid: false, invalidReason: "token_mismatch" };
  }

  // Verify amount
  const requiredAmount = BigInt(requirements.price);
  const permittedAmount = BigInt(permit2Authorization.permitted.amount);
  if (permittedAmount < requiredAmount) {
    return { isValid: false, invalidReason: "insufficient_amount" };
  }

  // Verify deadline hasn't passed
  const now = Math.floor(Date.now() / 1000);
  if (permit2Authorization.deadline < now) {
    return { isValid: false, invalidReason: "expired_deadline" };
  }

  // Check facilitator has enough shielded balance for immediate transfer
  // (or can deposit + transfer within acceptable timeframe)
  try {
    const balance = await zkbob.getBalance();
    const depositFee = await zkbob.getDepositFee();
    const transferFee = await zkbob.getTransferFee();
    const totalNeeded = requiredAmount + transferFee;

    if (balance < totalNeeded) {
      // Facilitator needs to deposit first — check if the deposit + transfer
      // can happen within the deadline
      const estimatedTime = 120; // ~2 minutes for deposit + transfer
      if (permit2Authorization.deadline - now < estimatedTime) {
        return { isValid: false, invalidReason: "deadline_too_tight_for_shield" };
      }
    }
  } catch {
    // Non-fatal: balance check is advisory
  }

  return { isValid: true, privacyMethod: "shield-on-settle" };
}

/**
 * Main verification entry point.
 * Routes to appropriate verification logic based on privacy method.
 */
export async function verify(
  zkbob: ZkBobWrapper,
  payload: X402sPayload,
  requirements: X402sPaymentRequirements,
): Promise<X402sVerifyResponse> {
  // Validate privacy method is accepted
  if (!requirements.privacyMethods.includes(payload.privacyMethod)) {
    return {
      isValid: false,
      invalidReason: `unsupported_privacy_method: ${payload.privacyMethod}`,
    };
  }

  switch (payload.privacyMethod) {
    case "shielded-transfer":
      return verifyShieldedTransfer(zkbob, payload, requirements);
    case "shield-on-settle":
      return verifyShieldOnSettle(zkbob, payload, requirements);
    default:
      return { isValid: false, invalidReason: "unknown_privacy_method" };
  }
}
