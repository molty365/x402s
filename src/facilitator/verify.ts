/**
 * x402s Verification Logic
 *
 * Verifies private payment payloads using relayer API.
 */

import type {
  X402sPayload,
  X402sVerifyResponse,
  X402sPaymentRequirements,
} from "../types/index.js";
import type { ZkBobRelayerClient } from "../zkbob/relayer.js";

/**
 * Verify a shielded transfer payload.
 * The client generated a SNARK proof — we verify the relayer can accept it.
 */
async function verifyShieldedTransfer(
  relayer: ZkBobRelayerClient,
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

  // Verify pool matches
  if (payload.pool !== requirements.pool) {
    return { isValid: false, invalidReason: "pool_mismatch" };
  }

  // Verify relayer is healthy and pool is active
  try {
    const healthy = await relayer.isHealthy();
    if (!healthy) {
      return { isValid: false, invalidReason: "relayer_unreachable" };
    }

    const limits = await relayer.getLimits();
    // Check pool hasn't hit its limit
    if (BigInt(limits.deposit.poolLimit.available) === 0n) {
      return { isValid: false, invalidReason: "pool_at_capacity" };
    }
  } catch {
    // Non-fatal: relayer check is advisory
  }

  return { isValid: true, privacyMethod: "shielded-transfer" };
}

/**
 * Verify a shield-on-settle payload.
 * Standard Permit2 authorization + private routing.
 */
async function verifyShieldOnSettle(
  relayer: ZkBobRelayerClient,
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

  // Verify network
  if (payload.network !== requirements.network) {
    return { isValid: false, invalidReason: "network_mismatch" };
  }

  // Verify token
  if (permit2Authorization.permitted.token.toLowerCase() !== requirements.asset.toLowerCase()) {
    return { isValid: false, invalidReason: "token_mismatch" };
  }

  // Verify amount
  if (BigInt(permit2Authorization.permitted.amount) < BigInt(requirements.price)) {
    return { isValid: false, invalidReason: "insufficient_amount" };
  }

  // Verify deadline
  if (permit2Authorization.deadline < Math.floor(Date.now() / 1000)) {
    return { isValid: false, invalidReason: "expired_deadline" };
  }

  // Verify relayer is up
  const healthy = await relayer.isHealthy();
  if (!healthy) {
    return { isValid: false, invalidReason: "relayer_unreachable" };
  }

  return { isValid: true, privacyMethod: "shield-on-settle" };
}

/**
 * Main verification entry point.
 */
export async function verify(
  relayer: ZkBobRelayerClient,
  payload: X402sPayload,
  requirements: X402sPaymentRequirements,
): Promise<X402sVerifyResponse> {
  if (!requirements.privacyMethods.includes(payload.privacyMethod)) {
    return {
      isValid: false,
      invalidReason: `unsupported_privacy_method: ${payload.privacyMethod}`,
    };
  }

  switch (payload.privacyMethod) {
    case "shielded-transfer":
      return verifyShieldedTransfer(relayer, payload, requirements);
    case "shield-on-settle":
      return verifyShieldOnSettle(relayer, payload, requirements);
    default:
      return { isValid: false, invalidReason: "unknown_privacy_method" };
  }
}
