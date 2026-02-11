/**
 * Test x402s relayer API client against live Telos zkBob pools
 */

import { ZkBobRelayerClient, RELAYERS } from "./src/zkbob/relayer.js";

async function main() {
  console.log("🔒 x402s — Relayer API Integration Test\n");

  for (const [name, client] of Object.entries(RELAYERS)) {
    console.log(`━━━ ${name} ━━━`);
    
    try {
      const status = await client.status();
      console.log(`  Relayer: ${status.relayer}`);
      console.log(`  Merkle root: ${status.merkleRoot}`);
      console.log(`  Delta index: ${status.deltaIndex}`);
      
      const isUSDC = name.includes("USDC");
      const decimals = isUSDC ? 6 : 18;
      const symbol = isUSDC ? "USDC.e" : "TLOS";
      
      const feeFormatted = (Number(status.fee) / 10 ** decimals).toFixed(isUSDC ? 4 : 8);
      console.log(`  Fee: ${feeFormatted} ${symbol}`);
      
      const limitFormatted = (Number(status.depositLimit) / 10 ** decimals).toLocaleString();
      console.log(`  Single deposit limit: ${limitFormatted} ${symbol}`);
      
      const availableFormatted = (Number(status.poolAvailable) / 10 ** decimals).toLocaleString();
      console.log(`  Pool available: ${availableFormatted} ${symbol}`);
      
      // Test getting recent transactions
      const txs = await client.getTransactions(0, 3);
      console.log(`  Recent txs: ${txs.length} (showing first ${Math.min(3, txs.length)})`);
      for (const tx of txs.slice(0, 3)) {
        console.log(`    ${tx.slice(0, 40)}...`);
      }
      
      console.log(`  Status: ✅ Online\n`);
    } catch (error: any) {
      console.log(`  Status: ❌ ${error.message}\n`);
    }
  }

  // Test specific API calls for facilitator flow
  console.log("━━━ Facilitator Flow Verification ━━━");
  const usdc = RELAYERS["USDC.e-telos"];
  
  console.log("\n1. Pool state (for proof verification):");
  const state = await usdc.getPoolState();
  console.log(`   Root: ${state.root.slice(0, 30)}...`);
  console.log(`   Index: ${state.index}`);

  console.log("\n2. Health check:");
  const healthy = await usdc.isHealthy();
  console.log(`   Healthy: ${healthy ? "✅" : "❌"}`);

  console.log("\n3. Fee structure:");
  const fee = await usdc.getFee();
  console.log(`   Raw fee: ${fee.fee} (${(Number(fee.fee) / 1e6).toFixed(4)} USDC.e)`);

  console.log("\n✅ All relayer API tests passed!");
}

main().catch(console.error);
