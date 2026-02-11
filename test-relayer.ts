/**
 * Quick test: verify zkBob relayer connectivity and pool state
 */

async function main() {
  const USDC_RELAYER = "https://d39zrx7k37xhn.cloudfront.net";
  const TLOS_RELAYER = "https://dsw2020napxes.cloudfront.net";

  console.log("🔒 x402s — zkBob Relayer Test\n");

  for (const [name, url] of [["USDC.e", USDC_RELAYER], ["TLOS", TLOS_RELAYER]]) {
    console.log(`── ${name} Pool ──`);
    
    try {
      const info = await fetch(`${url}/info`).then(r => r.json());
      console.log(`  Merkle root: ${info.root.slice(0, 20)}...`);
      console.log(`  Delta index: ${info.deltaIndex}`);
      
      const fee = await fetch(`${url}/fee`).then(r => r.json());
      const feeUsd = name === "USDC.e" ? (Number(fee.fee) / 1e6).toFixed(4) : `${Number(fee.fee) / 1e18} TLOS`;
      console.log(`  Relayer fee: ${fee.fee} (${feeUsd})`);

      const limits = await fetch(`${url}/limits`).then(r => r.json());
      const depositLimit = name === "USDC.e" 
        ? `$${(Number(limits.deposit.singleOperation) / 1e6).toLocaleString()}`
        : `${(Number(limits.deposit.singleOperation) / 1e18).toLocaleString()} TLOS`;
      console.log(`  Single deposit limit: ${depositLimit}`);
      console.log(`  Pool available: ${name === "USDC.e" ? `$${(Number(limits.deposit.poolLimit.available) / 1e6).toLocaleString()}` : `${(Number(limits.deposit.poolLimit.available) / 1e18).toLocaleString()} TLOS`}`);
      console.log(`  Status: ✅ Online\n`);
    } catch (error: any) {
      console.log(`  Status: ❌ ${error.message}\n`);
    }
  }

  // Test SNARK params availability
  console.log("── SNARK Params ──");
  const paramsUrl = "https://telos-privacy-params-prod.s3.us-east-2.amazonaws.com/transfer_verification_key.json";
  try {
    const resp = await fetch(paramsUrl, { method: "HEAD" });
    console.log(`  Verification key: ${resp.ok ? "✅ Available" : "❌ Not found"} (${resp.status})`);
  } catch (error: any) {
    console.log(`  Verification key: ❌ ${error.message}`);
  }

  const paramsUrlBin = "https://telos-privacy-params-prod.s3.us-east-2.amazonaws.com/transfer_params.bin";
  try {
    const resp = await fetch(paramsUrlBin, { method: "HEAD" });
    const size = resp.headers.get("content-length");
    console.log(`  Transfer params: ${resp.ok ? "✅ Available" : "❌ Not found"} (${size ? `${(Number(size) / 1e6).toFixed(1)}MB` : resp.status})`);
  } catch (error: any) {
    console.log(`  Transfer params: ❌ ${error.message}`);
  }

  // Test prover
  console.log("\n── Delegated Prover ──");
  try {
    const resp = await fetch("https://prover-staging.thgkjlr.website/health", { signal: AbortSignal.timeout(5000) });
    console.log(`  Status: ${resp.ok ? "✅ Online" : `⚠️ ${resp.status}`}`);
  } catch (error: any) {
    console.log(`  Status: ❌ Offline (${error.message})`);
    console.log(`  Note: Local proving will be used as fallback (slower but functional)`);
  }
}

main().catch(console.error);
