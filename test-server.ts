/**
 * Test the x402s facilitator server end-to-end
 */

import { X402sFacilitator } from "./src/facilitator/index.js";
import { POOLS } from "./src/zkbob/config.js";

async function main() {
  console.log("🔒 x402s — Facilitator Integration Test\n");

  const facilitator = new X402sFacilitator({
    mnemonic: "test test test test test test test test test test test junk",
    pools: POOLS,
    rpcUrl: "https://rpc.telos.net/evm",
    privateKey: "0x0000000000000000000000000000000000000000000000000000000000000001",
  });

  // Init (connects to relayers)
  console.log("Initializing facilitator...");
  await facilitator.init();

  // Get status
  console.log("\nFacilitator status:");
  const status = await facilitator.status();
  for (const [pool, info] of Object.entries(status.pools)) {
    const poolInfo = info as any;
    console.log(`\n  ${pool}:`);
    if (poolInfo.healthy) {
      console.log(`    Relayer: ${poolInfo.relayer}`);
      console.log(`    Delta index: ${poolInfo.deltaIndex}`);
      console.log(`    Fee: ${poolInfo.fee}`);
      console.log(`    Pool available: ${poolInfo.poolAvailable}`);
    } else {
      console.log(`    Error: ${poolInfo.error}`);
    }
  }

  // Test verify with a mock payload
  console.log("\n\n━━━ Verify Tests ━━━");

  // Test 1: Missing privacy method
  const result1 = await facilitator.verify(
    {
      scheme: "exact",
      privacyMethod: "shielded-transfer",
      pool: "USDC.e-telos",
      network: "eip155:40",
      destinationShielded: "zkbob_telos:test123",
      amount: "1000000",
    },
    {
      scheme: "exact",
      network: "eip155:40",
      payTo: "0x0000000000000000000000000000000000000001",
      privacyMethods: ["shield-on-settle"], // doesn't include shielded-transfer
      price: "1000000",
      pool: "USDC.e-telos",
      asset: "0xF1815bd50389c46847f0Bda824eC8da914045D14",
    },
  );
  console.log(`\n1. Unsupported method: ${result1.isValid ? "❌ FAIL" : "✅ PASS"} (${result1.invalidReason})`);

  // Test 2: Missing shielded transfer data
  const result2 = await facilitator.verify(
    {
      scheme: "exact",
      privacyMethod: "shielded-transfer",
      pool: "USDC.e-telos",
      network: "eip155:40",
      destinationShielded: "zkbob_telos:test123",
      amount: "1000000",
      // no shieldedTransfer field
    },
    {
      scheme: "exact",
      network: "eip155:40",
      payTo: "0x0000000000000000000000000000000000000001",
      privacyMethods: ["shielded-transfer"],
      price: "1000000",
      pool: "USDC.e-telos",
      asset: "0xF1815bd50389c46847f0Bda824eC8da914045D14",
    },
  );
  console.log(`2. Missing proof data: ${result2.isValid ? "❌ FAIL" : "✅ PASS"} (${result2.invalidReason})`);

  // Test 3: Insufficient amount
  const result3 = await facilitator.verify(
    {
      scheme: "exact",
      privacyMethod: "shielded-transfer",
      pool: "USDC.e-telos",
      network: "eip155:40",
      destinationShielded: "zkbob_telos:test123",
      amount: "500000", // 0.5 USDC < required 1 USDC
      shieldedTransfer: { proof: "0x", memo: "0x", commitment: "0x" },
    },
    {
      scheme: "exact",
      network: "eip155:40",
      payTo: "0x0000000000000000000000000000000000000001",
      privacyMethods: ["shielded-transfer"],
      price: "1000000", // 1 USDC
      pool: "USDC.e-telos",
      asset: "0xF1815bd50389c46847f0Bda824eC8da914045D14",
    },
  );
  console.log(`3. Insufficient amount: ${result3.isValid ? "❌ FAIL" : "✅ PASS"} (${result3.invalidReason})`);

  // Test 4: Valid shielded transfer (should pass verification)
  const result4 = await facilitator.verify(
    {
      scheme: "exact",
      privacyMethod: "shielded-transfer",
      pool: "USDC.e-telos",
      network: "eip155:40",
      destinationShielded: "zkbob_telos:test123",
      amount: "1000000",
      shieldedTransfer: { proof: "0xdeadbeef", memo: "0x", commitment: "0x" },
    },
    {
      scheme: "exact",
      network: "eip155:40",
      payTo: "0x0000000000000000000000000000000000000001",
      payToShielded: "zkbob_telos:test123",
      privacyMethods: ["shielded-transfer"],
      price: "1000000",
      pool: "USDC.e-telos",
      asset: "0xF1815bd50389c46847f0Bda824eC8da914045D14",
    },
  );
  console.log(`4. Valid shielded transfer: ${result4.isValid ? "✅ PASS" : "❌ FAIL"} (${result4.privacyMethod || result4.invalidReason})`);

  console.log("\n✅ All facilitator tests complete!");
}

main().catch(console.error);
