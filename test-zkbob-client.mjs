/**
 * Test zkBob client initialization with Telos USDC.e pool
 * Uses dynamic import to handle the module resolution
 */

// Polyfill IndexedDB for Node.js (zkbob-client-js is browser-first)
import "fake-indexeddb/auto";

// Polyfill Web Worker for Node.js
import Worker from "web-worker";
globalThis.Worker = Worker;

// Patch the module resolution for zkbob-client-js
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// Force CJS loading
const zkbob = require('zkbob-client-js');
const { ZkBobClient, ProverMode, DepositType, TxType, deriveSpendingKeyZkBob } = zkbob;

async function main() {
  console.log("🔒 x402s — zkBob Client Init Test\n");
  console.log("Available exports:", Object.keys(zkbob).join(", "));

  const testMnemonic = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

  const clientConfig = {
    pools: {
      "USDC.e-telos": {
        chainId: 40,
        poolAddress: "0xe47A4F0099cA16d61C678Dc75911F91e11deDAa3",
        tokenAddress: "0xF1815bd50389c46847f0Bda824eC8da914045D14",
        relayerUrls: ["https://d39zrx7k37xhn.cloudfront.net/"],
        delegatedProverUrls: [],
        coldStorageConfigPath: "",
        depositScheme: DepositType.Approve,
      },
    },
    chains: {
      "40": {
        rpcUrls: ["https://rpc.telos.net/evm"],
      },
    },
    snarkParams: {
      transferParamsUrl: "https://telos-privacy-params-prod.s3.us-east-2.amazonaws.com/transfer_params.bin",
      transferVkUrl: "https://telos-privacy-params-prod.s3.us-east-2.amazonaws.com/transfer_verification_key.json",
    },
    supportId: "x402s-test",
    forcedMultithreading: undefined,
  };

  console.log("\nCreating zkBob client...");
  try {
    const client = await ZkBobClient.create(clientConfig, "USDC.e-telos");
    console.log("✅ Client created");

    const depositFee = await client.atomicTxFee(TxType.BridgeDeposit);
    console.log(`  Deposit fee: ${depositFee} (${Number(depositFee) / 1e6} USDC.e)`);

    const transferFee = await client.atomicTxFee(TxType.Transfer);
    console.log(`  Transfer fee: ${transferFee} (${Number(transferFee) / 1e6} USDC.e)`);

    console.log("\nLogging in with test account...");
    const accountConfig = {
      sk: deriveSpendingKeyZkBob(testMnemonic),
      pool: "USDC.e-telos",
      birthindex: -1,
      proverMode: ProverMode.Local,
    };
    await client.login(accountConfig);
    console.log("✅ Logged in");

    const balance = await client.getTotalBalance();
    console.log(`  Shielded balance: ${balance} (${Number(balance) / 1e6} USDC.e)`);

    const address = await client.generateAddress();
    console.log(`  Shielded address: ${address}`);

    await client.logout();
    console.log("\n✅ All tests passed — zkBob client works on Telos!");
  } catch (error) {
    console.error(`\n❌ Error:`, error.message);
    if (error.stack) console.error(error.stack.split("\n").slice(0, 8).join("\n"));
  }
}

main().catch(console.error);
