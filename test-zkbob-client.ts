/**
 * Test zkBob client initialization with Telos USDC.e pool
 */

import {
  ZkBobClient,
  ClientConfig,
  AccountConfig,
  ProverMode,
  DepositType,
  TxType,
  deriveSpendingKeyZkBob,
} from "zkbob-client-js";

async function main() {
  console.log("🔒 x402s — zkBob Client Init Test\n");

  // Use a test mnemonic (NOT a real one with funds)
  const testMnemonic = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

  const clientConfig: ClientConfig = {
    pools: {
      "USDC.e-telos": {
        chainId: 40,
        poolAddress: "0xe47A4F0099cA16d61C678Dc75911F91e11deDAa3",
        tokenAddress: "0xF1815bd50389c46847f0Bda824eC8da914045D14",
        relayerUrls: ["https://d39zrx7k37xhn.cloudfront.net/"],
        delegatedProverUrls: [], // prover is offline, skip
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

  console.log("Creating zkBob client...");
  try {
    const client = await ZkBobClient.create(clientConfig, "USDC.e-telos");
    console.log("✅ Client created");

    // Get fees before login
    const depositFee = await client.atomicTxFee(TxType.BridgeDeposit);
    console.log(`  Deposit fee: ${depositFee} (${Number(depositFee) / 1e6} USDC.e)`);
    
    const transferFee = await client.atomicTxFee(TxType.Transfer);
    console.log(`  Transfer fee: ${transferFee} (${Number(transferFee) / 1e6} USDC.e)`);

    const limits = await client.getLimits(undefined);
    console.log(`  Pool deposit limit: $${(Number(limits.deposit.poolLimit.available) / 1e6).toLocaleString()}`);

    // Login with test account
    console.log("\nLogging in with test account...");
    const accountConfig: AccountConfig = {
      sk: deriveSpendingKeyZkBob(testMnemonic),
      pool: "USDC.e-telos",
      birthindex: -1,
      proverMode: ProverMode.Local, // delegated prover is offline
    };
    await client.login(accountConfig);
    console.log("✅ Logged in");

    // Get balance and address
    const balance = await client.getTotalBalance();
    console.log(`  Shielded balance: ${balance} (${Number(balance) / 1e6} USDC.e)`);

    const address = await client.generateAddress();
    console.log(`  Shielded address: ${address}`);

    // Cleanup
    await client.logout();
    console.log("\n✅ All tests passed — zkBob client works on Telos!");
  } catch (error: any) {
    console.error(`\n❌ Error: ${error.message}`);
    console.error(error.stack?.split("\n").slice(0, 5).join("\n"));
  }
}

main().catch(console.error);
