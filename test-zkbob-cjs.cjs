// Test with pure CJS - no ESM at all
const path = require('path');

// The issue is zkbob-client-js uses ESM syntax but without .js extensions
// We need to either patch it or use a different approach

// Let's try the relayer API directly instead - no SDK needed for basic operations
const https = require('https');

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });
}

async function main() {
  console.log("🔒 x402s — Direct Relayer API Test\n");

  const USDC_RELAYER = "https://d39zrx7k37xhn.cloudfront.net";

  // Test all relayer endpoints we'll need
  const endpoints = [
    ["/info", "Pool info"],
    ["/fee", "Relayer fee"],
    ["/limits", "Pool limits"],
    ["/transactions/v2", "Transaction format"],
  ];

  for (const [endpoint, name] of endpoints) {
    try {
      const data = await fetchJson(`${USDC_RELAYER}${endpoint}`);
      console.log(`✅ ${name} (${endpoint}):`, JSON.stringify(data).slice(0, 200));
    } catch (err) {
      console.log(`❌ ${name} (${endpoint}): ${err.message}`);
    }
    console.log();
  }
}

main().catch(console.error);
